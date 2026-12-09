"use client";

import { useState, useEffect } from "react";
import clsx from "clsx";

import { useTranslation } from "@/hooks/useTranslation";
import { translateSessionName } from "@/lib/f1Translations";
import { groupSessionByDay } from "@/lib/groupSessionByDay";
import type { Session } from "@/types/schedule.type";

type Props = {
	sessions: Session[];
};

const WEEKDAYS_EN = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const dayTranslation: Record<string, string> = {
	monday: "Lunes",
	tuesday: "Martes",
	wednesday: "Miércoles",
	thursday: "Jueves",
	friday: "Viernes",
	saturday: "Sábado",
	sunday: "Domingo",
};

function formatLocalHHMM(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "--:--";
	return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function WeekendSchedule({ sessions }: Props) {
	const { t, language } = useTranslation();
	const [mounted, setMounted] = useState(false);

	useEffect(() => {
		setMounted(true);
	}, []);

	const nowMs = Date.now();

	return (
		<div className="grid grid-cols-3 gap-6 pt-4">
			{groupSessionByDay(sessions).map((day, i) => {
				const d = new Date(day.date);
				const dayNameEnglish = WEEKDAYS_EN[mounted ? d.getDay() : d.getUTCDay()] || "friday";

				return (
					<div className="flex flex-col border-r border-zinc-900/60 last:border-0 pr-2 last:pr-0" key={`next.round.day.${i}`}>
						{/* Nombre del Día */}
						<p className="text-xs font-black uppercase tracking-widest text-zinc-500">
							{mounted ? (
								t(`schedule_page.days_${dayNameEnglish}` as any, dayTranslation[dayNameEnglish] || dayNameEnglish)
							) : (
								<span className="inline-block h-3 w-16 rounded bg-zinc-800/80 animate-pulse align-middle" />
							)}
						</p>

						{/* Lista de Sesiones */}
						<div className="flex flex-col gap-3.5 mt-2.5">
							{day.sessions.map((session, j) => {
								const isPast = Date.parse(session.end) < nowMs;

								return (
									<div
										className={clsx("flex flex-col transition-opacity duration-200", isPast && "opacity-30")}
										key={`next.round.day.${i}.session.${j}`}
									>
										{/* Tipo de Sesión */}
										<p className="w-28 overflow-hidden text-ellipsis whitespace-nowrap text-xs font-bold text-neutral-300 sm:w-auto uppercase tracking-wide">
											{translateSessionName(session.kind, language)}
										</p>

										{/* Horario */}
										<p className="text-[11px] text-amber-400/80 font-mono mt-0.5" suppressHydrationWarning>
											{mounted ? (
												`${formatLocalHHMM(session.start)} - ${formatLocalHHMM(session.end)}`
											) : (
												<span className="inline-block h-3 w-20 rounded bg-zinc-800/80 animate-pulse align-middle" />
											)}
										</p>
									</div>
								);
							})}
						</div>
					</div>
				);
			})}
		</div>
	);
}
