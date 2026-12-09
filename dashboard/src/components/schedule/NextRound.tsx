"use client";

import { useEffect, useState } from "react";

import Countdown from "@/components/schedule/Countdown";
import Round from "@/components/schedule/Round";
import { getSchedule } from "@/components/schedule/Schedule";
import type { Round as RoundType } from "@/types/schedule.type";
import { useTranslation } from "@/hooks/useTranslation";
import { ACTIVE_SEASON, adaptCalendarEntriesToRounds } from "@/lib/seasonCalendar";

export default function NextRound() {
	const { t } = useTranslation();
	const [schedule, setSchedule] = useState<RoundType[]>(() => getSchedule());

	useEffect(() => {
		let isMounted = true;
		fetch(`/api/calendar?season=${ACTIVE_SEASON}`)
			.then((res) => (res.ok ? res.json() : null))
			.then((data) => {
				if (isMounted && Array.isArray(data?.races) && data.races.length > 0) {
					setSchedule(adaptCalendarEntriesToRounds(data.races));
				}
			})
			.catch(() => {});
		return () => {
			isMounted = false;
		};
	}, []);

	if (!schedule || schedule.length === 0) {
		return (
			<div className="flex h-44 flex-col items-center justify-center border border-dashed border-zinc-800 rounded-2xl bg-zinc-950/30">
				<p className="text-zinc-500 font-medium tracking-wide">
					{t("schedule_page.no_upcoming_sessions", "Sin próximas sesiones")}
				</p>
			</div>
		);
	}

	const nowMs = Date.now();
	const next =
		schedule.find((round) => {
			const raceSession = round.sessions.find((s) => s.kind.toLowerCase() === "race");
			const lastSession = round.sessions[round.sessions.length - 1];
			const endMs = raceSession
				? Date.parse(raceSession.end)
				: lastSession
				? Date.parse(lastSession.end)
				: Date.parse(round.end);
			return endMs > nowMs;
		}) || schedule.filter((round) => !round.over)[0];

	if (!next) {
		return (
			<div className="flex h-44 flex-col items-center justify-center border border-dashed border-zinc-800 rounded-2xl bg-zinc-950/30">
				<p className="text-zinc-500 font-medium tracking-wide">
					{t("schedule_page.no_upcoming_sessions", "Sin próximas sesiones")}
				</p>
			</div>
		);
	}

	const isTesting = Boolean(next.isPreSeasonTesting);

	if (isTesting) {
		const nextTestDay =
			next.sessions.find((s) => Date.parse(s.end) > nowMs) || next.sessions[0];
		const isTestingOver = !nextTestDay || Date.parse(next.end) < nowMs;

		return (
			<div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
				{!isTestingOver && nextTestDay ? (
					<div className="flex flex-col gap-5 justify-center bg-gradient-to-b from-zinc-900 via-neutral-950 to-black p-6 rounded-2xl border border-cyan-500/30 shadow-xl transition-all duration-300 hover:border-cyan-400/50">
						<div className="inline-flex w-fit items-center gap-2 rounded-full border border-cyan-500/40 bg-cyan-950/50 px-3 py-1 text-[10px] font-mono font-black uppercase tracking-widest text-cyan-300">
							<span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
							{t("schedule_page.preseason_testing_badge", "Tests Oficiales Pretemporada · Sin Puntos")}
						</div>
						<Countdown next={nextTestDay} type="other" eventName={next.name} countryName={next.countryName} />
					</div>
				) : (
					<div className="flex flex-col items-center justify-center bg-gradient-to-b from-zinc-900 to-black p-6 rounded-2xl border border-zinc-800/60">
						<p className="text-zinc-500 font-medium tracking-wide">
							{t("schedule_page.no_upcoming_sessions", "Sin próximas sesiones")}
						</p>
					</div>
				)}

				<Round round={next} nextName={next.name} />
			</div>
		);
	}

	const nextSession =
		next.sessions.find((s) => Date.parse(s.end) > nowMs && s.kind.toLowerCase() !== "race") ||
		next.sessions.find((s) => Date.parse(s.start) > nowMs && s.kind.toLowerCase() !== "race");

	const finalRaceSession =
		next.sessions.find((s) => s.kind.toLowerCase() === "race") || {
			start: next.start,
			end: next.end,
			kind: "Race",
		};

	const isRaceOver = Date.parse(finalRaceSession.end) < nowMs;

	return (
		<div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
			{!isRaceOver ? (
				<div className="flex flex-col gap-5 justify-center bg-gradient-to-b from-zinc-900 via-neutral-950 to-black p-6 rounded-2xl border border-zinc-800/60 shadow-xl transition-all duration-300 hover:border-amber-500/30">
					{nextSession && <Countdown next={nextSession} type="other" eventName={next.name} />}
					{finalRaceSession && <Countdown next={finalRaceSession} type="race" countryName={next.countryName} eventName={next.name} />}
				</div>
			) : (
				<div className="flex flex-col items-center justify-center bg-gradient-to-b from-zinc-900 to-black p-6 rounded-2xl border border-zinc-800/60">
					<p className="text-zinc-500 font-medium tracking-wide">
						{t("schedule_page.no_upcoming_sessions", "Sin próximas sesiones")}
					</p>
				</div>
			)}

			<Round round={next} nextName={next.name} />
		</div>
	);
}
