"use client";

import { useEffect, useState } from "react";
import { utc } from "moment";

import RoundListClient from "@/components/schedule/RoundListClient";
import type { Round as RoundType } from "@/types/schedule.type";
import {
	ACTIVE_SEASON,
	adaptCalendarEntriesToRounds,
	getActiveCalendarSync,
} from "@/lib/seasonCalendar";

export const getSchedule = (): RoundType[] => {
	return adaptCalendarEntriesToRounds(getActiveCalendarSync());
};

export default function Schedule() {
	const [schedule, setSchedule] = useState<RoundType[]>(() => getSchedule());
	const [season, setSeason] = useState<number>(ACTIVE_SEASON);

	useEffect(() => {
		let isMounted = true;
		fetch(`/api/calendar?season=${ACTIVE_SEASON}`)
			.then((res) => (res.ok ? res.json() : null))
			.then((data) => {
				if (isMounted && Array.isArray(data?.races) && data.races.length > 0) {
					setSchedule(adaptCalendarEntriesToRounds(data.races));
					if (data.season) setSeason(data.season);
				}
			})
			.catch(() => {});
		return () => {
			isMounted = false;
		};
	}, []);

	// 🧠 Buscamos el evento activo/próximo comparando con el endMoment corregido
	const next =
		schedule.find((round) => {
			return utc(round.end) > utc();
		}) || schedule[schedule.length - 1];

	return (
		<div className="space-y-6 mb-20">
			<RoundListClient schedule={schedule} nextName={next?.name} season={season} />
		</div>
	);
}
