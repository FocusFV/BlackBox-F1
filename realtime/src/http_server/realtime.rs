use std::{convert::Infallible, sync::Arc};

use tokio_stream::wrappers::BroadcastStream;

use axum::{
    extract::State,
    http::StatusCode,
    response::{
        IntoResponse, Response, Sse,
        sse::{Event, KeepAlive},
    },
};
use futures::{StreamExt, stream};
use tracing::{debug, error, info, warn};

use crate::http_server::Context;

pub async fn sse_stream(State(ctx): State<Arc<Context>>) -> Response {
    debug!("sse stream starting");

    let max_connections: usize = std::env::var("MAX_SSE_CONNECTIONS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(2000);

    let connections = ctx.tx.receiver_count();
    if connections >= max_connections {
        warn!(connections, max_connections, "SSE connection limit reached");
        return (StatusCode::SERVICE_UNAVAILABLE, "Too many active connections").into_response();
    }

    let initial_state = ctx
        .state_service
        .get_state_string()
        .await
        .unwrap_or_else(|e| {
            error!(?e, "failed to get initial state");
            "{}".to_string()
        });

    let rx = ctx.tx.subscribe();

    info!(?connections, "connection stats");

    let initial = stream::once(async {
        debug!("streaming current initial");
        Ok::<Event, Infallible>(Event::default().event("initial").data(initial_state))
    });

    let updates = BroadcastStream::new(rx)
        .filter_map(|result| async move {
            match result {
                Ok(msg) => Some(msg),
                Err(e) => {
                    error!(?e, "broadcast stream error");
                    None
                }
            }
        })
        .map(|data| Event::default().event("update").data(data))
        .map(Ok::<Event, Infallible>);

    let stream = initial.chain(updates);
    let keep_alive = KeepAlive::new().text("keep-alive-text");

    Sse::new(stream).keep_alive(keep_alive).into_response()
}