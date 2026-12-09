"use client";

import { useState, useEffect, useId } from "react";
import clsx from "clsx";
import { AnimatePresence } from "motion/react";
import {
	Radio,
	Activity,
	Gauge,
	ChevronRight,
	Timer,
	Flame,
} from "lucide-react";

import type { Round as RoundType } from "@/types/schedule.type";
import { groupSessionByDay } from "@/lib/groupSessionByDay";
import { formatDayRange, formatMonth, formatDayMonthShort } from "@/lib/dateFormatter";
import Flag from "@/components/Flag";
import ResultsModal from "@/components/schedule/ResultsModal";
import { translateGpName, getCountryCodeForGp, translateCountry, translateSessionName } from "@/lib/f1Translations";
import { useTranslation } from "@/hooks/useTranslation";
import { findCalendarRound } from "@/lib/sessionSchedule";
import { getCircuitDetails } from "@/lib/circuitBackdrops";

type Props = {
	round: RoundType;
	nextName?: string;
	hideBadge?: boolean;
};

const countryCodeMap: Record<string, string> = {
	Australia: "aus", Austria: "aut", Azerbaijan: "aze", Bahrain: "brn",
	Belgium: "bel", Brazil: "bra", Canada: "can", China: "chn", Spain: "esp",
	France: "fra", "Great Britain": "gbr", "United Kingdom": "gbr", UK: "gbr", Germany: "ger",
	Hungary: "hun", Italy: "ita", Japan: "jpn", "Saudi Arabia": "ksa",
	Mexico: "mex", Monaco: "mon", Netherlands: "ned", Portugal: "por",
	Qatar: "qat", Singapore: "sgp", "United Arab Emirates": "uae", "United States": "usa",
	USA: "usa", "Las Vegas": "usa", Miami: "usa", Austin: "usa",
	UAE: "uae", "Emiratos Árabes Unidos": "uae", "Emiratos Árabes": "uae",
	Malaysia: "mys", Malasia: "mys", Sepang: "mys",
	Turkey: "tur", Turquía: "tur", Istanbul: "tur", Estambul: "tur",
	Madrid: "esp", Madring: "esp", Portimão: "por", Portimao: "por"
};

const WEEKDAYS_EN = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function formatLocalTime12h(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "--:-- --";
	let h = d.getHours();
	const m = String(d.getMinutes()).padStart(2, "0");
	const ampm = h >= 12 ? "PM" : "AM";
	h = h % 12 || 12;
	return `${String(h).padStart(2, "0")}:${m} ${ampm}`;
}

export default function Round({ round, nextName, hideBadge = false }: Props) {
	const { t, language } = useTranslation();
	const [mounted, setMounted] = useState(false);
	const [modalOpen, setModalOpen] = useState(false);
	const patternId = useId();

	const countryCode = countryCodeMap[round.countryName] || getCountryCodeForGp(round.name, round.countryName) || "";
	const translatedCountry = translateCountry(round.countryName, language);
	const calRound = findCalendarRound({ gpName: round.name });
	const circuitInfo = getCircuitDetails(round.name, round.countryName, calRound?.Circuit?.circuitId);

	useEffect(() => {
		setMounted(true);
	}, []);

	const nowMs = Date.now();
	const raceSession = round.sessions.find((s) => s.kind.toLowerCase() === "race");
	const lastSession = round.sessions[round.sessions.length - 1];
	const isRoundOver = raceSession
		? Date.parse(raceSession.end) < nowMs
		: lastSession
		? Date.parse(lastSession.end) < nowMs
		: Date.parse(round.end) < nowMs;

	const isTargetRound = nextName ? round.name === nextName : !hideBadge;
	// 🟢 CORRECCIÓN: Solo está en vivo si hay una sesión actualmente transcurriendo en pista
	const liveSession = round.sessions.find((s) => {
		const sStart = Date.parse(s.start);
		const sEnd = Date.parse(s.end);
		return nowMs >= sStart && nowMs <= sEnd;
	});
	const isLiveNow = Boolean(liveSession);

	const upcomingSession = isTargetRound
		? round.sessions.filter((s) => Date.parse(s.start) > nowMs)[0]
		: undefined;

	const displayStart = round.sessions[0]?.start || round.start;
	const displayEnd = round.sessions[round.sessions.length - 1]?.start || round.end;
	const isCrossMonth =
		mounted &&
		new Date(displayStart).getMonth() !== new Date(displayEnd).getMonth();

	return (
		<div
			onClick={() => {
				if (isRoundOver) setModalOpen(true);
			}}
			className={clsx(
				"group/card relative overflow-hidden rounded-3xl border font-mono select-none flex flex-col justify-between p-5 sm:p-6 transition-all duration-500",
				isRoundOver && "cursor-pointer",
				isTargetRound
					? isLiveNow
						? "border-emerald-500/50 bg-zinc-950/95 shadow-[0_0_35px_rgba(16,185,129,0.1)] ring-1 ring-emerald-500/30"
						: "border-amber-500/40 bg-zinc-950/95 shadow-[0_0_35px_rgba(245,158,11,0.08)] ring-1 ring-amber-500/20"
					: "border-zinc-800/60 bg-gradient-to-b from-zinc-950 via-zinc-900/60 to-black hover:border-zinc-700 hover:shadow-[0_10px_30px_rgba(0,0,0,0.8)]"
			)}
		>
			{/* FIBRA DE CARBONO */}
			<div className="pointer-events-none absolute inset-0 opacity-[0.035] group-hover/card:opacity-[0.06] transition-opacity duration-700">
				<svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
					<defs>
						<pattern id={patternId} width="12" height="12" patternUnits="userSpaceOnUse">
							<path d="M0 0h6v6H0z" fill="#fff" fillOpacity="0.08" />
							<path d="M6 6h6v6H6z" fill="#fff" fillOpacity="0.08" />
							<path d="M6 0h6v6H6z" fill="#000" fillOpacity="0.4" />
							<path d="M0 6h6v6H0z" fill="#000" fillOpacity="0.4" />
							<line x1="0" y1="0" x2="12" y2="12" stroke="#fff" strokeWidth="0.5" strokeOpacity="0.04" />
						</pattern>
					</defs>
					<rect width="100%" height="100%" fill={`url(#${patternId})`} />
				</svg>
			</div>

			{/* ESQUINEROS DECORATIVOS */}
			<div className="pointer-events-none absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-amber-500/30 rounded-tl-3xl group-hover/card:border-amber-400 transition-colors" />
			<div className="pointer-events-none absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-zinc-800 rounded-tr-3xl group-hover/card:border-zinc-600 transition-colors" />
			<div className="pointer-events-none absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-zinc-800 rounded-bl-3xl group-hover/card:border-zinc-600 transition-colors" />
			<div className="pointer-events-none absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-amber-500/30 rounded-br-3xl group-hover/card:border-amber-400 transition-colors" />

			{/* HEADER */}
			<div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between border-b border-zinc-800/80 pb-3 sm:pb-4 gap-2 sm:gap-3">
				<div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
					<Flag
						countryCode={countryCode}
						className="h-6 w-9 rounded object-cover shadow-2xl ring-1 ring-zinc-700/80 shrink-0 mt-0.5 sm:mt-0"
					/>

					<div className="flex flex-col min-w-0 flex-1">
						<div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
							<h3 className="text-sm sm:text-base font-black tracking-tight text-white uppercase font-sans leading-snug">
								{translateGpName(round.name, language, calRound?.Circuit?.circuitId)}
							</h3>

							{round.name === nextName && !hideBadge && (
								<>
									{isLiveNow ? (
										<span className="flex items-center gap-1 text-[8px] font-black uppercase tracking-widest text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-500/40 animate-pulse shrink-0">
											<Radio className="w-2.5 h-2.5" /> {t("common.live", "EN VIVO")}
										</span>
									) : (
										<span className="flex items-center gap-1 text-[8px] font-black uppercase tracking-widest text-amber-300 bg-amber-950/70 px-2 py-0.5 rounded-full border border-amber-500/40 shadow-[0_0_10px_rgba(245,158,11,0.2)] shrink-0">
											<Flame className="w-2.5 h-2.5 text-amber-400 animate-bounce" /> {t("schedule_page.next_badge", "PRÓXIMO")}
										</span>
									)}
								</>
							)}

							{round.isPreSeasonTesting && (
								<span className="text-[8px] font-black uppercase tracking-widest text-cyan-300 bg-cyan-950/70 px-2 py-0.5 rounded-full border border-cyan-500/40 shrink-0">
									{language === "en" ? "TESTING · NO POINTS" : language === "pt" ? "TESTES · SEM PONTOS" : "TESTS · SIN PUNTOS"}
								</span>
							)}

							{isRoundOver && (
								<span className="text-[8px] font-bold uppercase tracking-widest text-zinc-500 bg-zinc-900/80 px-2 py-0.5 rounded-full border border-zinc-800 shrink-0">
									{t("common.finished", "FINALIZADO")}
								</span>
							)}
						</div>

						<div className="flex items-center justify-between sm:justify-start gap-2 mt-1 sm:mt-0.5">
							<span className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">
								{translatedCountry} · {calRound?.Circuit?.circuitName || circuitInfo.name} ·{" "}
								{round.isPreSeasonTesting
									? (language === "en" ? "Pre-Season Official" : language === "pt" ? "Pré-Temporada Oficial" : "Pretemporada Oficial")
									: round.roundNumber
									? `${t("schedule_page.round_label", "Ronda")} ${round.roundNumber}`
									: ""}
							</span>
							{/* Fecha móvil visible y completa sin competir con el título */}
							<span className="sm:hidden text-[11px] font-black uppercase tracking-wider text-amber-400 font-mono shrink-0">
								{mounted ? (
									isCrossMonth
										? formatDayRange(displayStart, displayEnd, language)
										: `${formatMonth(displayStart, displayEnd, language)} ${formatDayRange(displayStart, displayEnd, language)}`
								) : (
									<span className="inline-block h-3 w-16 rounded bg-zinc-800/80 animate-pulse align-middle" />
								)}
							</span>
						</div>
					</div>
				</div>

				{/* Miniatura del circuito desde calendar2026 + circuitBackdrops en tarjeta de próxima ronda */}
				{isTargetRound && !hideBadge && (
					<div className="hidden md:block relative w-28 h-12 rounded-xl overflow-hidden border border-zinc-800/90 bg-zinc-950 shrink-0 shadow-md">
						<img
							src={circuitInfo.imageUrl}
							alt={calRound?.Circuit?.circuitName || circuitInfo.name}
							className="w-full h-full object-cover opacity-85"
						/>
						<div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
					</div>
				)}

				{/* Fecha en desktop (columna derecha clásica) */}
				<div className="hidden sm:flex text-right flex-col items-end shrink-0 whitespace-nowrap pl-2">
					{mounted ? (
						isCrossMonth ? (
							<span className="text-xs font-black uppercase tracking-wider text-amber-400">
								{formatDayRange(displayStart, displayEnd, language)}
							</span>
						) : (
							<>
								<span className="text-xs font-black uppercase tracking-wider text-amber-400">
									{formatMonth(displayStart, displayEnd, language)}
								</span>
								<span className="text-[10px] font-bold text-zinc-400 tracking-wider">
									{formatDayRange(displayStart, displayEnd, language)}
								</span>
							</>
						)
					) : (
						<span className="inline-block h-4 w-20 rounded bg-zinc-800/80 animate-pulse" />
					)}
				</div>
			</div>

			{/* GRILLA DE SESIONES */}
			<div className="relative z-10 flex-1 py-4">
				{!isRoundOver ? (
					<div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
						{groupSessionByDay(round.sessions).map((day, i) => {
							const dayDate = new Date(day.date);
							const dayNameEnglish = WEEKDAYS_EN[mounted ? dayDate.getDay() : dayDate.getUTCDay()] || "friday";

							return (
								<div
									key={`round.day.${i}`}
									className="relative flex flex-col bg-zinc-950/80 rounded-2xl p-3 border border-zinc-900/80 md:backdrop-blur-sm group/col hover:border-zinc-800 transition-colors"
								>
									{/* ENCABEZADO DEL DÍA */}
									<div className="flex items-center justify-center gap-2 mb-3 pb-2 border-b border-zinc-900/80 text-center">
										<span className="text-xs font-black tracking-widest uppercase text-white font-sans">
											{mounted ? t(`schedule_page.days_${dayNameEnglish}` as any, dayNameEnglish).toUpperCase() : <span className="inline-block h-3 w-14 rounded bg-zinc-800/80 animate-pulse align-middle" />}
										</span>
										<span className="text-[11px] font-mono font-bold text-amber-400/90 tracking-wide bg-zinc-900/90 px-2 py-0.5 rounded-md border border-zinc-800">
											{mounted ? formatDayMonthShort(dayDate, language) : <span className="inline-block h-3 w-12 rounded bg-zinc-800/80 animate-pulse align-middle" />}
										</span>
									</div>

									{/* LISTA DE SESIONES */}
									<div className="flex flex-col gap-2.5 flex-1 justify-around">
										{day.sessions.map((session, j) => {
											const sStartMs = Date.parse(session.start);
											const sEndMs = Date.parse(session.end);
											const isCurrentLive = nowMs >= sStartMs && nowMs <= sEndMs;
											const isPast = sEndMs < nowMs;
											const isNextTarget =
												!isCurrentLive &&
												isTargetRound &&
												upcomingSession &&
												upcomingSession.start === session.start &&
												upcomingSession.kind === session.kind;

											return (
												<div
													key={`round.day.${i}.session.${j}`}
													className={clsx(
														"relative overflow-hidden flex flex-col items-center justify-center text-center p-2.5 rounded-xl transition-all duration-300",
														isCurrentLive
															? "bg-gradient-to-b from-emerald-500/25 via-emerald-500/10 to-transparent border border-emerald-500/60 shadow-[0_0_18px_rgba(16,185,129,0.22)]"
															: isNextTarget
																? "bg-gradient-to-b from-amber-500/20 via-amber-500/10 to-transparent border border-amber-500/60 shadow-[0_0_18px_rgba(245,158,11,0.18)]"
																: isPast
																	? "bg-zinc-900/20 border border-zinc-900/50 opacity-40 hover:opacity-75"
																	: "bg-zinc-900/40 border border-zinc-900/80 hover:bg-zinc-900/70 hover:border-zinc-800"
													)}
												>
													{/* Badge de En Vivo o Próximo */}
													{isCurrentLive ? (
														<span className="absolute top-1.5 right-1.5 flex items-center gap-1 text-[7px] font-black uppercase tracking-wider text-emerald-300 bg-emerald-950/90 border border-emerald-500/40 px-1.5 py-0.2 rounded shadow-sm animate-pulse">
															<Radio className="w-2 h-2" /> {t("common.live", "EN VIVO")}
														</span>
													) : isNextTarget ? (
														<span className="absolute top-1.5 right-1.5 flex items-center gap-1 text-[7px] font-black uppercase tracking-wider text-black bg-gradient-to-r from-amber-300 to-amber-500 px-1.5 py-0.2 rounded shadow-sm">
															<Activity className="w-2 h-2 animate-spin" /> {t("schedule_page.next_short_badge", "PRÓX")}
														</span>
													) : null}

													{/* Nombre de la Sesión */}
													<span
														className={clsx(
															"uppercase tracking-wide",
															isCurrentLive
																? "text-xs font-black text-emerald-300 font-sans"
																: isNextTarget
																	? "text-xs font-black text-amber-300 font-sans"
																	: isPast
																		? "text-[11px] font-medium text-zinc-400"
																		: "text-[11px] font-bold text-zinc-200"
														)}
													>
														{translateSessionName(session.kind, language, true)}
													</span>

													{/* Horario completo perfectamente centrado */}
													<span
														className={clsx(
															"font-mono tracking-tight text-center mt-1 w-full",
															isCurrentLive
																? "text-sm font-black text-emerald-400 drop-shadow-[0_0_10px_rgba(16,185,129,0.6)]"
																: isNextTarget
																	? "text-sm font-black text-amber-400 drop-shadow-[0_0_10px_rgba(245,158,11,0.6)]"
																	: isPast
																		? "text-xs font-medium text-zinc-500"
																		: "text-xs font-bold text-amber-400/90"
														)}
														suppressHydrationWarning
													>
														{mounted ? (
															formatLocalTime12h(session.start)
														) : (
															<span className="inline-block h-3.5 w-16 rounded bg-zinc-800/80 animate-pulse align-middle" />
														)}
													</span>
												</div>
											);
										})}
									</div>
								</div>
							);
						})}
					</div>
				) : (
					<div className="py-2">
						<button
							onClick={() => setModalOpen(true)}
							className="w-full flex items-center justify-between p-4 rounded-2xl border border-amber-500/20 bg-gradient-to-r from-zinc-950 via-zinc-900 to-black hover:border-amber-500/40 hover:from-amber-950/20 hover:to-zinc-950 transition-all duration-300 group/btn shadow-lg cursor-pointer"
						>
							<div className="flex items-center gap-3">
								<div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 group-hover/btn:scale-110 transition-transform">
									<Gauge className="w-5 h-5" />
								</div>
								<div className="flex flex-col text-left">
									<span className="text-xs font-black uppercase tracking-widest text-zinc-100 group-hover/btn:text-amber-300 transition-colors">
										{t("schedule_page.telemetry_and_results", "Telemetría & Resultados")}
									</span>
									<span className="text-[9px] text-zinc-500 font-mono">
										{t("schedule_page.telemetry_results_sub", "Tiempos por sector, vueltas y podio")}
									</span>
								</div>
							</div>

							<ChevronRight className="w-4 h-4 text-amber-500 group-hover/btn:translate-x-1 transition-transform" />
						</button>
					</div>
				)}
			</div>

			{/* FOOTER */}
			<div className="relative z-10 flex items-center justify-between pt-3 border-t border-zinc-900/90 text-[9px] text-zinc-600 font-mono">
				<span className="flex items-center gap-1.5">
					<Timer className="w-3 h-3 text-zinc-500" />
					{t("schedule_page.local_time_zone", "ZONA HORARIA LOCAL")}
				</span>
				<span className="text-zinc-500 font-bold uppercase tracking-wider">
					BLACKBOX // F1
				</span>
			</div>

			<AnimatePresence>
				{modalOpen && (
					<ResultsModal
						meetingKey={round.meetingKey}
						roundNumber={round.roundNumber || (round.meetingKey > 100 ? ((round.name || "").toLowerCase().includes("brazil") || (round.name || "").toLowerCase().includes("paulo") ? 20 : undefined) : round.meetingKey)}
						raceName={round.name}
						countryName={round.countryName}
						onClose={() => setModalOpen(false)}
					/>
				)}
			</AnimatePresence>
		</div>
	);
}
