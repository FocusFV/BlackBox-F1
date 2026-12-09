/**
 * Script privado para el dueño de Blackbox F1:
 * Descarga TODAS las sesiones completadas de una temporada (Tests, FP1, FP2, FP3,
 * Sprint Shootout, Sprint, Qualy y Carrera) comprimidas en .blackbox.json.gz
 * y las organiza automáticamente en subcarpetas por Gran Premio.
 *
 * Uso (desde la carpeta del repo):
 *   node dashboard/scripts/backup-cassettes.mjs 2026 "C:\Users\fvill\Desktop\BlackboxF1_2026"
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const year = process.argv[2] || "2026";
const outDir = path.resolve(process.argv[3] || `./cassettes_${year}`);
const baseApi = process.env.BLACKBOX_API_URL || "https://blackboxf1.com";

fs.mkdirSync(outDir, { recursive: true });

function slugify(str) {
	return String(str || "")
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9]+/g, "_")
		.replace(/^_|_$/g, "");
}

async function fetchWithRetry(url, retries = 3) {
	for (let attempt = 0; attempt <= retries; attempt++) {
		try {
			const res = await fetch(url);
			if (res.ok) return res;
			if ((res.status === 429 || res.status >= 500) && attempt < retries) {
				const wait = 2000 * (attempt + 1);
				console.warn(`  -> HTTP ${res.status}, reintentando en ${wait / 1000}s...`);
				await new Promise((r) => setTimeout(r, wait));
				continue;
			}
			return res;
		} catch (e) {
			if (attempt < retries) {
				await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
				continue;
			}
			throw e;
		}
	}
}

console.log(`Consultando TODAS las sesiones de ${year} en OpenF1...`);
const sessionsRes = await fetchWithRetry(`https://api.openf1.org/v1/sessions?year=${year}`);
if (!sessionsRes || !sessionsRes.ok) {
	console.error(`Error listando sesiones: HTTP ${sessionsRes?.status}`);
	process.exit(1);
}

const rawSessions = await sessionsRes.json();
const now = Date.now();
const allSessions = (Array.isArray(rawSessions) ? rawSessions : [])
	.filter((s) => {
		const endMs = Date.parse(s.date_end || s.date_start || "");
		return Number.isFinite(endMs) && endMs < now && !s.is_cancelled;
	})
	.sort((a, b) => Date.parse(a.date_start) - Date.parse(b.date_start));

// Numerar carpetas por meeting_key en orden cronológico
const meetingOrder = new Map();
let gpCounter = 0;
for (const s of allSessions) {
	if (!meetingOrder.has(s.meeting_key)) {
		gpCounter++;
		const countryHint =
			String(s.location || "").toLowerCase().includes("kuala lumpur")
				? "malaysia"
				: s.country_name || s.location;
		const folder = `${String(gpCounter).padStart(2, "0")}_${slugify(countryHint)}_${slugify(s.location)}`;
		meetingOrder.set(s.meeting_key, { folder, count: 0 });
	}
}

console.log(`Encontradas ${allSessions.length} sesiones totales en ${gpCounter} eventos de ${year}.`);
console.log(`Destino: ${outDir}\n`);

let savedCount = 0;
let skippedCount = 0;
let failedCount = 0;

for (let i = 0; i < allSessions.length; i++) {
	const s = allSessions[i];
	const mMeta = meetingOrder.get(s.meeting_key);
	mMeta.count++;

	const gpDir = path.join(outDir, mMeta.folder);
	fs.mkdirSync(gpDir, { recursive: true });

	const fileName = `${String(mMeta.count).padStart(2, "0")}_${slugify(s.session_name)}.blackbox.json.gz`;
	const dest = path.join(gpDir, fileName);

	if (fs.existsSync(dest)) {
		skippedCount++;
		console.log(`[${i + 1}/${allSessions.length}] Ya existe: ${mMeta.folder}/${fileName}`);
		continue;
	}

	try {
		const res = await fetchWithRetry(`${baseApi}/api/replay?session_key=${s.session_key}`);
		if (!res || !res.ok) {
			failedCount++;
			console.warn(`[${i + 1}/${allSessions.length}] Error HTTP ${res?.status} en ${mMeta.folder}/${fileName} (sk=${s.session_key})`);
			await new Promise((r) => setTimeout(r, 1500));
			continue;
		}
		const bundle = await res.json();
		const payload = JSON.stringify({
			...bundle,
			format: "blackbox-replay-v1",
			label: `${s.country_name} ${s.year} · ${s.session_name}`,
		});
		const gz = zlib.gzipSync(payload);
		fs.writeFileSync(dest, gz);
		savedCount++;
		console.log(`[${i + 1}/${allSessions.length}] Guardado ${(gz.length / 1024).toFixed(1)} KB -> ${mMeta.folder}/${fileName}`);
	} catch (err) {
		failedCount++;
		console.warn(`[${i + 1}/${allSessions.length}] Falló ${mMeta.folder}/${fileName}:`, err.message);
	}

	// Pausa breve para respetar rate limits de OpenF1
	await new Promise((r) => setTimeout(r, 1200));
}

console.log(`\nBackup completo: ${savedCount} guardadas, ${skippedCount} ya existían, ${failedCount} errores.`);
