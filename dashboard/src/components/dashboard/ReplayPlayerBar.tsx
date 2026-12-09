"use client";

import { Play, Pause, X, FastForward, RotateCcw, Film, Loader2, Download } from "lucide-react";
import { useReplayStore, type ReplaySpeed } from "@/stores/useReplayStore";
import { replayEngine } from "@/lib/replayEngine";
import { useTranslation } from "@/hooks/useTranslation";

function fmtElapsed(ms: number): string {
	const totalSecs = Math.max(0, Math.floor(ms / 1000));
	const h = Math.floor(totalSecs / 3600);
	const m = Math.floor((totalSecs % 3600) / 60);
	const s = totalSecs % 60;
	const pad = (n: number) => String(n).padStart(2, "0");
	return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

const SPEEDS: ReplaySpeed[] = [1, 2, 4, 10];

export function ReplayPlayerBar() {
	const { language } = useTranslation();
	const active = useReplayStore((s) => s.active);
	const loading = useReplayStore((s) => s.loading);
	const error = useReplayStore((s) => s.error);
	const sessionLabel = useReplayStore((s) => s.sessionLabel);
	const playing = useReplayStore((s) => s.playing);
	const speed = useReplayStore((s) => s.speed);
	const currentTimeMs = useReplayStore((s) => s.currentTimeMs);
	const startTimeMs = useReplayStore((s) => s.startTimeMs);
	const endTimeMs = useReplayStore((s) => s.endTimeMs);
	const currentLap = useReplayStore((s) => s.currentLap);
	const totalLaps = useReplayStore((s) => s.totalLaps);
	const markers = useReplayStore((s) => s.markers);
	const togglePlaying = useReplayStore((s) => s.togglePlaying);
	const setSpeed = useReplayStore((s) => s.setSpeed);
	const seekToMs = useReplayStore((s) => s.seekToMs);
	const seekToLap = useReplayStore((s) => s.seekToLap);

	if (!active) return null;

	const durationMs = Math.max(1, endTimeMs - startTimeMs);
	const elapsedMs = Math.max(0, currentTimeMs - startTimeMs);
	const pct = Math.max(0, Math.min(100, (elapsedMs / durationMs) * 100));

	return (
		<div className="w-full rounded-xl border border-violet-500/40 bg-gradient-to-r from-violet-950/60 via-zinc-950/95 to-zinc-950 px-3.5 py-2.5 shadow-[0_0_30px_rgba(139,92,246,0.18)] font-mono">
			<div className="flex flex-wrap items-center justify-between gap-2.5">
				{/* Badge + Sesión */}
				<div className="flex items-center gap-2 min-w-0">
					<span className="inline-flex items-center gap-1.5 rounded-md bg-violet-500/20 border border-violet-400/40 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-violet-300 shrink-0">
						<Film className="w-3 h-3" />
						REPLAY DVR
					</span>
					<span className="text-xs font-bold text-white truncate">{sessionLabel}</span>
					{totalLaps > 1 && (
						<span className="text-[11px] font-black text-amber-400 shrink-0">
							{language === "en" ? "Lap" : language === "pt" ? "Volta" : "Vuelta"} {currentLap}/{totalLaps}
						</span>
					)}
				</div>

				{/* Controles de reproducción */}
				<div className="flex items-center gap-1.5 flex-wrap">
					{loading ? (
						<span className="inline-flex items-center gap-1.5 text-xs text-violet-300 px-2">
							<Loader2 className="w-3.5 h-3.5 animate-spin" />
							{language === "en" ? "Loading telemetry..." : language === "pt" ? "Carregando telemetria..." : "Cargando telemetría..."}
						</span>
					) : error ? (
						<span className="text-xs text-red-400 px-2">{error}</span>
					) : (
						<>
							<button
								type="button"
								onClick={() => seekToMs(startTimeMs)}
								className="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white cursor-pointer"
								title={language === "en" ? "Restart" : "Reiniciar"}
							>
								<RotateCcw className="w-3.5 h-3.5" />
							</button>

							<button
								type="button"
								onClick={togglePlaying}
								className="inline-flex items-center gap-1 rounded-lg border border-violet-500/50 bg-violet-600/30 hover:bg-violet-600/50 px-2.5 py-1 text-xs font-black text-white cursor-pointer"
							>
								{playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
								<span>{playing ? (language === "en" ? "Pause" : "Pausa") : "Play"}</span>
							</button>

							{/* Velocidad */}
							<div className="flex items-center rounded-lg border border-zinc-800 bg-zinc-900/90 p-0.5">
								<FastForward className="w-3 h-3 text-zinc-500 mx-1" />
								{SPEEDS.map((sp) => (
									<button
										key={sp}
										type="button"
										onClick={() => setSpeed(sp)}
										className={`px-1.5 py-0.5 rounded text-[10px] font-black cursor-pointer transition-colors ${
											speed === sp
												? "bg-amber-500 text-black"
												: "text-zinc-400 hover:text-white"
										}`}
									>
										{sp}x
									</button>
								))}
							</div>

							{/* Salto rápido por vuelta */}
							{totalLaps > 1 && (
								<select
									value={currentLap}
									onChange={(e) => seekToLap(parseInt(e.target.value, 10))}
									className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-[10px] font-bold text-zinc-200 cursor-pointer"
									title={language === "en" ? "Jump to lap" : "Saltar a vuelta"}
								>
									{Array.from({ length: totalLaps }, (_, i) => i + 1).map((lap) => (
										<option key={lap} value={lap}>
											{language === "en" ? `Lap ${lap}` : `V${lap}`}
										</option>
									))}
								</select>
							)}
						</>
					)}

					<button
						type="button"
						onClick={() => replayEngine.exportCassette()}
						disabled={loading || Boolean(error) || !replayEngine.canExportCassette()}
						className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/40 hover:bg-emerald-900/50 px-2 py-1 text-[10px] font-black uppercase text-emerald-300 cursor-pointer disabled:opacity-40"
						title={language === "en" ? "Download cassette (.gz) for Drive / offline replay" : "Guardar cassette (.gz) para tu Drive o replay offline"}
					>
						<Download className="w-3.5 h-3.5" />
						<span className="hidden md:inline">{language === "en" ? "Save" : "Guardar"}</span>
					</button>

					<button
						type="button"
						onClick={() => replayEngine.stop(true)}
						className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-950/40 hover:bg-red-900/50 px-2 py-1 text-[10px] font-black uppercase text-red-300 cursor-pointer"
					>
						<X className="w-3.5 h-3.5" />
						<span className="hidden sm:inline">{language === "en" ? "Exit" : "Salir"}</span>
					</button>
				</div>
			</div>

			{/* Barra de progreso interactiva + marcadores de Safety Car / Bandera Roja */}
			{!loading && !error && endTimeMs > startTimeMs && (
				<div className="mt-2.5 flex items-center gap-3">
					<span className="text-[10px] font-bold text-zinc-400 tabular-nums shrink-0">
						{fmtElapsed(elapsedMs)}
					</span>

					<div className="relative flex-1 h-4 flex items-center">
						<input
							type="range"
							min={startTimeMs}
							max={endTimeMs}
							step={1000}
							value={currentTimeMs}
							onChange={(e) => seekToMs(Number(e.target.value))}
							className="w-full h-1.5 accent-violet-400 bg-zinc-800 rounded-lg cursor-pointer relative z-10"
						/>
						{/* Marcadores de eventos clave */}
						{markers.map((m, idx) => {
							const leftPct = Math.max(0, Math.min(100, ((m.timeMs - startTimeMs) / durationMs) * 100));
							const color =
								m.type === "RED"
									? "bg-red-500"
									: m.type === "SC" || m.type === "VSC"
									? "bg-amber-400"
									: "bg-white";
							return (
								<button
									key={`${m.type}-${idx}`}
									type="button"
									onClick={() => seekToMs(m.timeMs)}
									title={m.label}
									style={{ left: `${leftPct}%` }}
									className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full ${color} border border-black shadow z-20 hover:scale-125 transition-transform cursor-pointer`}
								/>
							);
						})}
					</div>

					<span className="text-[10px] font-bold text-zinc-500 tabular-nums shrink-0">
						{fmtElapsed(durationMs)}
					</span>
				</div>
			)}
		</div>
	);
}
