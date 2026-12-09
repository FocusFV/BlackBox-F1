"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import clsx from "clsx";
import { Timer, CheckCircle2 } from "lucide-react";

import Round from "@/components/schedule/Round";
import type { Round as RoundType } from "@/types/schedule.type";
import { useTranslation } from "@/hooks/useTranslation";
import { ACTIVE_SEASON } from "@/lib/seasonCalendar";

type Props = {
	schedule: RoundType[];
	nextName?: string;
	season?: number;
};

function isRoundFinished(round: RoundType): boolean {
	const nowMs = Date.now();
	const raceSession = round.sessions?.find((s) => s.kind.toLowerCase() === "race");
	const lastSession = round.sessions?.[round.sessions.length - 1];
	const endMs = raceSession
		? Date.parse(raceSession.end)
		: lastSession
		? Date.parse(lastSession.end)
		: Date.parse(round.end);
	return round.over || endMs < nowMs;
}

export default function RoundListClient({ schedule, nextName, season = ACTIVE_SEASON }: Props) {
	const { t, language } = useTranslation();
	const [filtro, setFiltro] = useState<"proximas" | "completadas">("proximas");

	const championshipRounds = schedule.filter((r) => !r.isPreSeasonTesting);
	const testingRounds = schedule.filter((r) => r.isPreSeasonTesting);
	const testingDays = testingRounds.reduce((acc, r) => acc + (r.sessions?.length || 0), 0);

	const completedCount = schedule.filter(isRoundFinished).length;
	const pendingCount = schedule.length - completedCount;

	const completedGpCount = championshipRounds.filter(isRoundFinished).length;
	const pendingGpCount = championshipRounds.length - completedGpCount;

	const rondasFiltradas = schedule.filter((round) => {
		const isOver = isRoundFinished(round);
		return filtro === "completadas" ? isOver : !isOver;
	});

	return (
		<div className="space-y-6">
			{/* CONTROLES DESLIZANTES EN ORO PURO Y RESUMEN OFICIAL */}
			<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-mono">
				<div className="flex bg-black/40 border border-zinc-900/80 p-1 rounded-xl max-w-xs shadow-inner">
					<button
						onClick={() => setFiltro("proximas")}
						className={clsx(
							"flex-1 relative py-2 px-3 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-colors duration-300 z-10 flex items-center justify-center gap-1.5 cursor-pointer",
							filtro === "proximas" ? "text-amber-100" : "text-zinc-500 hover:text-zinc-300"
						)}
					>
						<Timer className="w-3.5 h-3.5" />
						{t("schedule_page.tab_upcoming", "Próximas")} ({pendingCount})
						{filtro === "proximas" && (
							<motion.div
								layoutId="activeScheduleTab"
								className="absolute inset-0 bg-gradient-to-r from-amber-500/15 to-transparent border border-amber-500/30 rounded-lg -z-10"
								transition={{ type: "spring", stiffness: 380, damping: 30 }}
							/>
						)}
					</button>

					<button
						onClick={() => setFiltro("completadas")}
						className={clsx(
							"flex-1 relative py-2 px-3 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-colors duration-300 z-10 flex items-center justify-center gap-1.5 cursor-pointer",
							filtro === "completadas" ? "text-amber-100" : "text-zinc-500 hover:text-zinc-300"
						)}
					>
						<CheckCircle2 className="w-3.5 h-3.5" />
						{t("schedule_page.tab_completed", "Completadas")} ({completedCount})
						{filtro === "completadas" && (
							<motion.div
								layoutId="activeScheduleTab"
								className="absolute inset-0 bg-gradient-to-r from-amber-500/15 to-transparent border border-amber-500/30 rounded-lg -z-10"
								transition={{ type: "spring", stiffness: 380, damping: 30 }}
							/>
						)}
					</button>
				</div>

				<div className="text-xs text-zinc-400 font-bold uppercase tracking-wider">
					{language === "en" ? (
						<>
							{season} Season · <span className="text-amber-400">{championshipRounds.length} Grands Prix</span>
							{testingRounds.length > 0
								? ` + ${testingRounds.length} ${testingRounds.length === 1 ? "Test" : "Tests"}${testingDays > 0 ? ` (${testingDays} days)` : ""}`
								: ""}{" "}
							({completedGpCount} completed · {pendingGpCount} to go)
						</>
					) : language === "pt" ? (
						<>
							Temporada {season} · <span className="text-amber-400">{championshipRounds.length} Grandes Prêmios</span>
							{testingRounds.length > 0
								? ` + ${testingRounds.length} ${testingRounds.length === 1 ? "Teste" : "Testes"}${testingDays > 0 ? ` (${testingDays} dias)` : ""}`
								: ""}{" "}
							({completedGpCount} concluídos · {pendingGpCount} a disputar)
						</>
					) : (
						<>
							Temporada {season} · <span className="text-amber-400">{championshipRounds.length} Grandes Premios</span>
							{testingRounds.length > 0
								? ` + ${testingRounds.length} ${testingRounds.length === 1 ? "Test" : "Tests"}${testingDays > 0 ? ` (${testingDays} días)` : ""}`
								: ""}{" "}
							({completedGpCount} completados · {pendingGpCount} por disputar)
						</>
					)}
				</div>
			</div>

			{/* CONTENEDOR DE TARJETAS ANIMADAS */}
			<motion.div layout className="grid grid-cols-1 gap-6 md:grid-cols-2">
				<AnimatePresence mode="popLayout">
					{rondasFiltradas.map((round, roundI) => (
						<motion.div
							key={`${round.name || "round"}-${round.start || roundI}-${roundI}`}
							layout
							initial={{ opacity: 0, scale: 0.97, y: 12 }}
							animate={{ opacity: 1, scale: 1, y: 0 }}
							exit={{ opacity: 0, scale: 0.97, y: -12 }}
							transition={{ duration: 0.22, ease: "easeInOut" }}
						>
							<Round nextName={nextName} round={round} hideBadge={true} />
						</motion.div>
					))}
				</AnimatePresence>
			</motion.div>
		</div>
	);
}
