"use client";

import { useMemo } from "react";
import { FlaskConical, Gauge, Repeat, Timer } from "lucide-react";
import { useDataStore } from "@/stores/useDataStore";
import { parseLapTimeToMs } from "@/lib/lapTime";
import { useTranslation } from "@/hooks/useTranslation";

export function TestingDashboardBanner() {
	const { language } = useTranslation();
	const session = useDataStore((s) => s.state?.SessionInfo);
	const drivers = useDataStore((s) => s.state?.DriverList);
	const timingLines = useDataStore((s) => s.state?.TimingData?.Lines);
	const appLines = useDataStore((s) => s.state?.TimingAppData?.Lines);

	const isTesting = Boolean(
		/testing|pre-season|day\s*\d/i.test(session?.Name || "") ||
			/testing|pre-season/i.test(session?.Meeting?.Name || "")
	);

	const summary = useMemo(() => {
		if (!isTesting || !drivers || !timingLines) return null;

		let mostLaps = { tla: "--", laps: 0 };
		let fastest = { tla: "--", time: "--", ms: Infinity, compound: "" };
		let topSpeed = { tla: "--", speed: 0 };

		for (const [num, line] of Object.entries(timingLines)) {
			const drv = drivers[num];
			if (!drv) continue;
			const laps = Number((line as any)?.NumberOfLaps || 0);
			if (laps > mostLaps.laps) {
				mostLaps = { tla: drv.Tla, laps };
			}

			const bestVal = (line as any)?.BestLapTime?.Value;
			const bestMs = parseLapTimeToMs(bestVal);
			if (bestMs !== null && bestMs < fastest.ms) {
				const stints = appLines?.[num]?.Stints;
				const lastComp = stints?.[stints.length - 1]?.Compound || "";
				fastest = { tla: drv.Tla, time: bestVal, ms: bestMs, compound: lastComp };
			}

			const rawSt = Number((line as any)?.Speeds?.ST?.Value || (line as any)?.Speeds?.St?.Value || 0);
			if (rawSt > topSpeed.speed) {
				topSpeed = { tla: drv.Tla, speed: rawSt };
			}
		}

		return { mostLaps, fastest, topSpeed };
	}, [isTesting, drivers, timingLines, appLines]);

	if (!isTesting || !summary) return null;

	return (
		<div className="w-full rounded-xl border border-cyan-500/35 bg-gradient-to-r from-cyan-950/40 via-zinc-950/90 to-zinc-950 px-4 py-3 font-mono shadow-lg">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-2">
					<span className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500/20 border border-cyan-400/40 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-cyan-300">
						<FlaskConical className="w-3 h-3" />
						{language === "en" ? "PRE-SEASON TESTING · NO POINTS" : language === "pt" ? "TESTES PRÉ-TEMPORADA · SEM PONTOS" : "TESTS PRETEMPORADA · SIN PUNTOS"}
					</span>
					<span className="text-xs font-bold text-zinc-300 hidden sm:inline">
						{session?.Name || "Testing"}
					</span>
				</div>

				<div className="flex flex-wrap items-center gap-4 text-xs">
					<div className="flex items-center gap-1.5">
						<Repeat className="w-3.5 h-3.5 text-cyan-400" />
						<span className="text-zinc-500 uppercase text-[10px]">
							{language === "en" ? "Most Laps:" : "Más Vueltas:"}
						</span>
						<span className="font-black text-white">{summary.mostLaps.tla}</span>
						<span className="text-cyan-300 font-bold">({summary.mostLaps.laps}v)</span>
					</div>

					<div className="flex items-center gap-1.5">
						<Timer className="w-3.5 h-3.5 text-purple-400" />
						<span className="text-zinc-500 uppercase text-[10px]">
							{language === "en" ? "Fastest:" : "Más Rápido:"}
						</span>
						<span className="font-black text-white">{summary.fastest.tla}</span>
						<span className="text-purple-300 font-bold">{summary.fastest.time}</span>
						{summary.fastest.compound && (
							<span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-amber-300">
								{summary.fastest.compound}
							</span>
						)}
					</div>

					{summary.topSpeed.speed > 0 && (
						<div className="flex items-center gap-1.5">
							<Gauge className="w-3.5 h-3.5 text-amber-400" />
							<span className="text-zinc-500 uppercase text-[10px]">Top Speed:</span>
							<span className="font-black text-white">{summary.topSpeed.tla}</span>
							<span className="text-amber-300 font-bold">{summary.topSpeed.speed} km/h</span>
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
