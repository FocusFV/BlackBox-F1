"use client";

import { useEffect, useState } from "react";
import { Calendar, Clock, MapPin, Flag as FlagIcon } from "lucide-react";
import Flag from "@/components/Flag";
import { useTranslation } from "@/hooks/useTranslation";
import { translateGpName, translateSessionName, translateCountry } from "@/lib/f1Translations";
import { getNextCalendarSessionSync } from "@/lib/sessionSchedule";
import { getCircuitDetails } from "@/lib/circuitBackdrops";

interface PreSessionEmptyStateProps {
	sessionLabel?: string;
	compact?: boolean;
}

function formatDetailedCountdown(target: Date | null): string {
	if (!target) return "";
	const diff = target.getTime() - Date.now();
	if (diff <= 0) return "00:00:00";
	const days = Math.floor(diff / (1000 * 60 * 60 * 24));
	const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
	const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
	const seconds = Math.floor((diff % (1000 * 60)) / 1000);
	const pad = (n: number) => n.toString().padStart(2, "0");
	return days > 0
		? `${days}D ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
		: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function PreSessionEmptyState({ sessionLabel, compact = false }: PreSessionEmptyStateProps) {
	const { t, language } = useTranslation();
	const [nextInfo, setNextInfo] = useState(() => getNextCalendarSessionSync());
	const [countdown, setCountdown] = useState<string>("");
	const [mounted, setMounted] = useState(false);

	useEffect(() => {
		setMounted(true);
		const updateTick = () => {
			const fresh = getNextCalendarSessionSync();
			setNextInfo(fresh);
			setCountdown(formatDetailedCountdown(fresh.targetDate));
		};
		updateTick();
		const id = setInterval(updateTick, 1000);
		return () => clearInterval(id);
	}, []);

	const circuit = getCircuitDetails(nextInfo.raceName, nextInfo.country, nextInfo.circuitId);
	const translatedGp = translateGpName(nextInfo.raceName, language);
	const translatedCountry = nextInfo.country ? translateCountry(nextInfo.country, language) : "";
	const translatedSession = translateSessionName(nextInfo.sessionName, language);
	const locale = language === "en" ? "en-US" : language === "pt" ? "pt-BR" : "es-AR";

	const formattedSessionDate =
		mounted && nextInfo.targetDate
			? nextInfo.targetDate.toLocaleString(locale, {
					weekday: "short",
					day: "numeric",
					month: "short",
					hour: "2-digit",
					minute: "2-digit",
			  })
			: nextInfo.raceDate || "--";

	const formattedRaceDate =
		mounted && nextInfo.raceDate
			? new Date(`${nextInfo.raceDate}T12:00:00Z`).toLocaleDateString(locale, {
					day: "numeric",
					month: "short",
					year: "numeric",
			  })
			: nextInfo.raceDate || "--";

	return (
		<div
			className={`w-full rounded-2xl border border-zinc-800/90 bg-zinc-950/85 overflow-hidden shadow-2xl font-mono ${
				compact ? "p-4" : "p-5 sm:p-6"
			}`}
		>
			{/* Encabezado honesto sin torre inventada */}
			<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800/80">
				<div className="flex items-start gap-3">
					<div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-400">
						<Clock className="w-4 h-4" />
					</div>
					<div>
						<div className="flex items-center gap-2 flex-wrap">
							<span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
								{t("parc_ferme.session_not_started", "La sesión todavía no comenzó")}
							</span>
							{sessionLabel && (
								<span className="text-[10px] px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300 font-bold uppercase">
									{sessionLabel}
								</span>
							)}
						</div>
						<p className="text-xs text-zinc-400 font-sans mt-1 leading-relaxed">
							{t(
								"parc_ferme.session_not_started_desc",
								"No hay posiciones ni tiempos en vivo todavía. La torre de tiempos aparecerá automáticamente en cuanto comience la actividad oficial en pista."
							)}
						</p>
					</div>
				</div>

				{/* Cuenta regresiva en vivo */}
				<div className="flex flex-col items-start sm:items-end bg-zinc-900/80 border border-zinc-800 rounded-xl px-3.5 py-2 shrink-0">
					<span className="text-[9px] font-bold uppercase tracking-widest text-zinc-400">
						{t("parc_ferme.countdown_to", "Cuenta regresiva")} · {translatedSession}
					</span>
					<span className="text-lg sm:text-xl font-black text-amber-400 tracking-wider tabular-nums mt-0.5" suppressHydrationWarning>
						{countdown || <span className="inline-block h-5 w-28 rounded bg-zinc-800/80 animate-pulse align-middle" />}
					</span>
				</div>
			</div>

			{/* Tarjeta de la Próxima Ronda (100% desde calendar2026.json) */}
			<div className="mt-4 relative rounded-xl overflow-hidden border border-zinc-800/80 bg-zinc-900/50">
				<div className="grid grid-cols-1 md:grid-cols-12">
					{/* Imagen aérea del circuito */}
					<div className="md:col-span-5 relative h-36 md:h-auto min-h-[140px] bg-black overflow-hidden">
						<img
							src={circuit.imageUrl}
							alt={nextInfo.circuitName || circuit.name}
							className="w-full h-full object-cover opacity-80"
						/>
						<div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-zinc-950/90 via-zinc-950/35 to-transparent" />
						<div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 bg-black/80 backdrop-blur-md border border-zinc-700/70 px-2.5 py-1 rounded-lg">
							<FlagIcon className="w-3 h-3 text-amber-400" />
							<span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
								{nextInfo.isPreSeasonTesting
									? (language === "en" ? "Pre-Season Testing · Official" : language === "pt" ? "Testes Pré-Temporada · Oficial" : "Tests Pretemporada · Oficial")
									: `${t("parc_ferme.next_round", "Próxima Ronda")} · R${nextInfo.round}`}
							</span>
						</div>
					</div>

					{/* Datos oficiales del calendario */}
					<div className="md:col-span-7 p-4 flex flex-col justify-between gap-3">
						<div className="flex items-start gap-3">
							<div className="overflow-hidden rounded-md border border-zinc-700/70 bg-zinc-950 shrink-0 mt-0.5">
								<Flag countryCode={nextInfo.countryCode} className="h-6 w-9 object-cover" />
							</div>
							<div className="min-w-0">
								<h3 className="text-sm sm:text-base font-black text-white uppercase tracking-wide leading-tight">
									{translatedGp}
								</h3>
								<p className="text-xs text-zinc-300 mt-1 flex items-center gap-1.5 font-sans">
									<MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
									<span className="truncate">
										{nextInfo.circuitName || circuit.name}
										{nextInfo.location ? ` · ${nextInfo.location}` : ""}
										{translatedCountry ? ` (${translatedCountry})` : ""}
									</span>
								</p>
							</div>
						</div>

						<div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-zinc-800/70 text-[11px]">
							<div className="flex items-center gap-2 text-zinc-300 bg-zinc-950/60 border border-zinc-800/70 rounded-lg px-2.5 py-1.5">
								<Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
								<div className="min-w-0">
									<span className="block text-[9px] uppercase text-zinc-500">
										{translatedSession}
									</span>
									<span className="font-bold text-zinc-100 truncate block" suppressHydrationWarning>
										{formattedSessionDate}
									</span>
								</div>
							</div>
							<div className="flex items-center gap-2 text-zinc-300 bg-zinc-950/60 border border-zinc-800/70 rounded-lg px-2.5 py-1.5">
								<Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
								<div className="min-w-0">
									<span className="block text-[9px] uppercase text-zinc-500">
										{t("parc_ferme.race_date_label", "Fecha del GP")}
									</span>
									<span className="font-bold text-zinc-100 truncate block" suppressHydrationWarning>
										{formattedRaceDate}
									</span>
								</div>
							</div>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}
