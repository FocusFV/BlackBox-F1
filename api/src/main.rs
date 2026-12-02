use std::env;

use anyhow::Error;
use axum::{
    Json,
    Router,
    http::{HeaderValue, Method},
    routing::get,
};
use serde::Serialize;

use tokio::net::TcpListener;
use tower_http::cors::{AllowOrigin, Any, CorsLayer};
use tracing::info;

use shared::tracing_subscriber;

mod endpoints;

#[derive(Serialize)]
struct StreamsConfig {
    disney7: String,
    disney8: String,
}

async fn get_streams_config() -> Json<StreamsConfig> {
    let disney7 = env::var("DISNEY7_DRIVER").unwrap_or_else(|_| "RUS".to_string());
    let disney8 = env::var("DISNEY8_DRIVER").unwrap_or_else(|_| "HAM".to_string());
    Json(StreamsConfig { disney7, disney8 })
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    tracing_subscriber();

    let port = env::var("PORT").unwrap_or_else(|_| "8080".to_string());
    let addr = env::var("ADDRESS").unwrap_or_else(|_| format!("0.0.0.0:{}", port));

    let app = Router::new()
        .route("/api/schedule", get(endpoints::schedule::get))
        .route("/api/schedule/next", get(endpoints::schedule::get_next))
        .route("/api/health", get(endpoints::health::check))
        .route("/api/insights", get(endpoints::insights::get_live_insights))
        .route("/api/streams-config", get(get_streams_config))
        .route("/api/videos", get(endpoints::videos::get_official_highlights))
        .layer(cors_layer()?); 

    info!(addr, "starting api http server");

    axum::serve(TcpListener::bind(&addr).await?, app).await?;

    Ok(())
}

pub fn cors_layer() -> Result<CorsLayer, anyhow::Error> {
    let mut origins: Vec<HeaderValue> = vec![
        HeaderValue::from_static("https://blackboxf1.com"),
        HeaderValue::from_static("https://www.blackboxf1.com"),
        HeaderValue::from_static("https://blackboxf1.fvillalba4423.workers.dev"),
        HeaderValue::from_static("http://localhost:3000"),
        HeaderValue::from_static("http://127.0.0.1:3000"),
    ];

    if let Ok(extra) = env::var("ALLOWED_ORIGINS") {
        for raw in extra.split(',') {
            let trimmed = raw.trim();
            if !trimmed.is_empty() {
                if let Ok(val) = HeaderValue::from_str(trimmed) {
                    origins.push(val);
                }
            }
        }
    }

    Ok(CorsLayer::new()
        .allow_origin(AllowOrigin::list(origins))
        .allow_methods([Method::GET, Method::OPTIONS])
        .allow_headers(Any))
}