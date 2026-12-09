use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::process::Stdio;
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{json, Value};
use tokio::io::AsyncWriteExt;
use tokio::process::Command;
use tokio::sync::mpsc;
use tracing::{info, warn};

/// Grabador ligero en segundo plano para sesiones en vivo de F1 SignalR Core.
/// Variables de entorno soportadas en Railway:
/// - `ENABLE_RECORDING=true`           -> activa la grabación local en `.jsonl` (y `.jsonl.gz` al cerrar)
/// - `RECORDINGS_DIR=./recordings`     -> carpeta de salida (por defecto `./recordings`)
/// - `R2_UPLOAD_ENDPOINT=https://...`  -> (opcional) endpoint HTTP PUT (Cloudflare R2 / Worker)
///                                        al que se sube automáticamente `<session_id>.jsonl.gz` al finalizar
/// - `R2_UPLOAD_TOKEN=...`             -> (opcional) Bearer token para autorizar el PUT al endpoint de archivo
#[derive(Clone)]
pub struct SessionRecorder {
    tx: Option<mpsc::Sender<RecordMsg>>,
}

enum RecordMsg {
    Initial { session_id: String, payload: Value },
    Update { topic: String, payload: Value },
}

fn now_epoch_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

fn sanitize_filename(raw: &str) -> String {
    raw.chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .collect()
}

fn is_session_ended_update(topic: &str, payload: &Value) -> bool {
    if topic == "SessionStatus" {
        if let Some(st) = payload.get("Status").and_then(|v| v.as_str()) {
            return matches!(st, "Ends" | "Finalised");
        }
    }
    if topic == "SessionInfo" {
        if let Some(st) = payload
            .get("ArchiveStatus")
            .and_then(|a| a.get("Status"))
            .and_then(|v| v.as_str())
        {
            return st == "Complete";
        }
    }
    false
}

async fn try_gzip_bytes(raw: &[u8]) -> Option<Vec<u8>> {
    let mut child = Command::new("gzip")
        .arg("-c")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;

    if let Some(mut stdin) = child.stdin.take() {
        if stdin.write_all(raw).await.is_err() {
            return None;
        }
        drop(stdin);
    }

    let output = child.wait_with_output().await.ok()?;
    if output.status.success() && !output.stdout.is_empty() {
        Some(output.stdout)
    } else {
        None
    }
}

async fn finalize_and_upload_recording(file_path: PathBuf, session_id: String) {
    let raw_bytes = match tokio::fs::read(&file_path).await {
        Ok(b) if !b.is_empty() => b,
        Ok(_) => return,
        Err(e) => {
            warn!(?e, path = %file_path.display(), "No se pudo leer grabación para archivar");
            return;
        }
    };

    // Comprimir a .jsonl.gz usando gzip del sistema (~85-90% menos peso, ~5-10 MB por GP)
    let (upload_bytes, ext, content_type, content_encoding) = match try_gzip_bytes(&raw_bytes).await {
        Some(gz) => {
            let gz_path = file_path.with_extension("jsonl.gz");
            let _ = tokio::fs::write(&gz_path, &gz).await;
            info!(
                raw_kb = raw_bytes.len() / 1024,
                gz_kb = gz.len() / 1024,
                path = %gz_path.display(),
                "Cassette de sesión comprimido (.jsonl.gz)"
            );
            (gz, "jsonl.gz", "application/gzip", Some("gzip"))
        }
        None => (raw_bytes, "jsonl", "application/x-ndjson", None),
    };

    let endpoint = match std::env::var("R2_UPLOAD_ENDPOINT") {
        Ok(v) if !v.trim().is_empty() => v.trim().trim_end_matches('/').to_string(),
        _ => return,
    };
    let token = std::env::var("R2_UPLOAD_TOKEN").unwrap_or_default();

    let url = format!("{}/{}.{}", endpoint, session_id, ext);
    let client = reqwest::Client::new();
    let mut req = client
        .put(&url)
        .header("Content-Type", content_type)
        .body(upload_bytes);

    if let Some(enc) = content_encoding {
        req = req.header("Content-Encoding", enc);
    }
    if !token.trim().is_empty() {
        req = req.header("Authorization", format!("Bearer {}", token.trim()));
    }

    match req.send().await {
        Ok(res) if res.status().is_success() => {
            info!(url = %url, "Cassette de sesión archivado exitosamente en Cloudflare R2");
        }
        Ok(res) => {
            warn!(status = %res.status(), url = %url, "Falló la subida del cassette a Cloudflare R2");
        }
        Err(e) => {
            warn!(?e, url = %url, "Error de red subiendo cassette a Cloudflare R2");
        }
    }
}

impl SessionRecorder {
    pub fn from_env() -> Self {
        let enabled = std::env::var("ENABLE_RECORDING")
            .map(|v| matches!(v.trim().to_lowercase().as_str(), "1" | "true" | "yes"))
            .unwrap_or(false);

        if !enabled {
            return Self { tx: None };
        }

        let dir = std::env::var("RECORDINGS_DIR").unwrap_or_else(|_| "./recordings".to_string());
        let base_dir = PathBuf::from(dir);
        if let Err(e) = fs::create_dir_all(&base_dir) {
            warn!(?e, "No se pudo crear directorio de grabaciones, desactivando recorder");
            return Self { tx: None };
        }

        let (tx, mut rx) = mpsc::channel::<RecordMsg>(512);
        info!(dir = %base_dir.display(), "SessionRecorder activado para archivar cassettes en vivo (.jsonl -> .jsonl.gz)");

        tokio::spawn(async move {
            let mut active_file: Option<std::fs::File> = None;
            let mut active_path: Option<PathBuf> = None;
            let mut active_session_id = String::new();
            let mut uploaded_current = false;

            while let Some(msg) = rx.recv().await {
                match msg {
                    RecordMsg::Initial { session_id, payload } => {
                        let safe_id = sanitize_filename(&session_id);
                        if safe_id != active_session_id || active_file.is_none() {
                            let file_path = base_dir.join(format!("{}.jsonl", safe_id));
                            match OpenOptions::new().create(true).append(true).open(&file_path) {
                                Ok(f) => {
                                    active_session_id = safe_id;
                                    active_path = Some(file_path.clone());
                                    active_file = Some(f);
                                    uploaded_current = false;
                                    info!(path = %file_path.display(), "Grabando cassette de telemetría de sesión");
                                }
                                Err(e) => {
                                    warn!(?e, "Error abriendo archivo de cassette");
                                    continue;
                                }
                            }
                        }

                        if let Some(f) = active_file.as_mut() {
                            let line = json!({
                                "kind": "initial",
                                "ts": now_epoch_ms(),
                                "data": payload,
                            });
                            let _ = writeln!(f, "{}", line);
                        }
                    }
                    RecordMsg::Update { topic, payload } => {
                        if let Some(f) = active_file.as_mut() {
                            let line = json!({
                                "kind": "update",
                                "ts": now_epoch_ms(),
                                "topic": topic,
                                "data": payload,
                            });
                            let _ = writeln!(f, "{}", line);
                            let _ = f.flush();
                        }

                        if !uploaded_current && is_session_ended_update(&topic, &payload) {
                            if let Some(path) = active_path.clone() {
                                uploaded_current = true;
                                let sid = active_session_id.clone();
                                tokio::spawn(finalize_and_upload_recording(path, sid));
                            }
                        }
                    }
                }
            }
        });

        Self { tx: Some(tx) }
    }

    pub fn record_initial(&self, full_initial: &Value) {
        let Some(tx) = &self.tx else { return };
        let session_id = full_initial
            .get("SessionInfo")
            .and_then(|s| {
                s.get("Path")
                    .and_then(|v| v.as_str())
                    .or_else(|| s.get("Key").and_then(|v| v.as_str()))
            })
            .map(|s| s.to_string())
            .unwrap_or_else(|| format!("session_{}", now_epoch_ms()));

        let _ = tx.try_send(RecordMsg::Initial {
            session_id,
            payload: full_initial.clone(),
        });
    }

    pub fn record_update(&self, topic: &str, payload: &Value) {
        let Some(tx) = &self.tx else { return };
        let _ = tx.try_send(RecordMsg::Update {
            topic: topic.to_string(),
            payload: payload.clone(),
        });
    }
}
