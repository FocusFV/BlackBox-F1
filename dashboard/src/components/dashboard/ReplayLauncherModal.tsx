"use client";

import { useEffect, useState } from "react";
import { X, Film, Play, Loader2, Calendar } from "lucide-react";
import Flag from "@/components/Flag";
import { replayEngine } from "@/lib/replayEngine";
import { getCountryCodeForGp, translateGpName, translateSessionName } from "@/lib/f1Translations";
import { useTranslation } from "@/hooks/useTranslation";

interface ReplaySessionItem {
	session_key: number;
	meeting_key: number;
	circuit_key: number;
	session_name: string;
	session_type: string;
	country_name: string;
	country_code: string;
	location: string;
	circuit_short_name: string;
	date_start: string;
	year: number;
}

interface Props {
	isOpen: boolean;
	onClose: () => void;
}

export function ReplayLauncherModal({ isOpen, onClose }: Props) {
	const { language } = useTranslation();
	const [year, setYear] = useState<number>(2026);
	const [sessions, setSessions] = useState<ReplaySessionItem[]>([]);
	const [loading, setLoading] = useState<boolean>(false);

	useEffect(() => {
		if (!isOpen) return;
		let mounted = true;
		setLoading(true);
		fetch(`/api/replay?list=1&year=${year}`)
			.then((r) => (r.ok ? r.json() : null))
			.then((data) => {
				if (mounted) {
					setSessions(Array.isArray(data?.sessions) ? data.sessions : []);
					setLoading(false);
				}
			})
			.catch(() => {
				if (mounted) {
					setSessions([]);
					setLoading(false);
				}
			});
		return () => {
			mounted = false;
		};
	}, [isOpen, year]);

	if (!isOpen) return null;

	const handleSelect = (s: ReplaySessionItem) => {
		const gpLabel = translateGpName(s.country_name || s.location, language);
		const sessLabel = translateSessionName(s.session_name, language);
		const label = `${gpLabel} ${s.year} · ${sessLabel}`;
		onClose();
		replayEngine.loadAndStart(s.session_key, label);
	};

	return (
		<div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md font-mono">
			<div className="relative w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden rounded-2xl border border-violet-500/40 bg-zinc-950 shadow-2xl">
				{/* Header */}
				<div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
					<div className="flex items-center gap-2.5">
						<div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/20 border border-violet-500/40 text-violet-300">
							<Film className="h-4 w-4" />
						</div>
						<div>
							<h2 className="text-sm font-black uppercase tracking-wider text-white">
								{language === "en" ? "Telemetry Replay Mode (DVR)" : language === "pt" ? "Modo Replay Telemetria (DVR)" : "Modo Replay Telemetría (DVR)"}
							</h2>
							<p className="text-[11px] font-sans text-zinc-400">
								{language === "en"
									? "Replay completed F1 sessions in real time with live leaderboard, track map, tyres & race control."
									: language === "pt"
									? "Reviva sessões concluídas da F1 em tempo real com tabela, mapa, pneus e direção de prova."
									: "Reviví sesiones completadas de F1 en tiempo real con tabla, mapa, gomas y dirección de carrera."}
							</p>
						</div>
					</div>
					<button
						type="button"
						onClick={onClose}
						className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
					>
						<X className="h-4 w-4" />
					</button>
				</div>

				{/* Selector de año */}
				<div className="flex items-center justify-between px-5 py-3 border-b border-zinc-900 bg-zinc-950/80">
					<span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
						<Calendar className="w-3.5 h-3.5 text-amber-400" />
						{language === "en" ? "Season Archive" : "Archivo de Temporada"}
					</span>
					<div className="flex items-center gap-1.5">
						{[2027, 2026, 2025].map((y) => (
							<button
								key={y}
								type="button"
								onClick={() => setYear(y)}
								className={`px-3 py-1 rounded-lg text-xs font-black cursor-pointer transition-colors ${
									year === y
										? "bg-violet-600 text-white"
										: "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"
								}`}
							>
								{y}
							</button>
						))}
					</div>
				</div>

				{/* Lista de sesiones */}
				<div className="flex-1 overflow-y-auto p-4 space-y-2 no-scrollbar">
					{loading ? (
						<div className="flex flex-col items-center justify-center py-12 text-zinc-400 gap-2">
							<Loader2 className="w-6 h-6 animate-spin text-violet-400" />
							<span className="text-xs">
								{language === "en" ? "Fetching OpenF1 sessions..." : "Consultando sesiones oficiales en OpenF1..."}
							</span>
						</div>
					) : sessions.length === 0 ? (
						<div className="flex flex-col items-center justify-center py-12 text-zinc-500 text-xs text-center">
							{language === "en"
								? `No completed sessions available yet for ${year}. Select 2026 to replay finished races.`
								: `Todavía no hay sesiones finalizadas para ${year}. Seleccioná 2026 para reproducir carreras completas.`}
						</div>
					) : (
						sessions.map((s) => {
							const code = getCountryCodeForGp(s.country_name, s.country_name) || "";
							const dateStr = s.date_start ? s.date_start.slice(0, 10) : "";
							return (
								<button
									key={s.session_key}
									type="button"
									onClick={() => handleSelect(s)}
									className="w-full flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-zinc-900/50 hover:bg-violet-950/30 hover:border-violet-500/50 px-3.5 py-2.5 text-left transition-all cursor-pointer group"
								>
									<div className="flex items-center gap-3 min-w-0">
										<Flag countryCode={code} className="h-5 w-8 rounded object-cover shrink-0 ring-1 ring-zinc-700" />
										<div className="min-w-0">
											<p className="text-xs font-black uppercase text-white truncate group-hover:text-violet-200">
												{translateGpName(s.country_name || s.location, language)} ·{" "}
												<span className="text-amber-400">{translateSessionName(s.session_name, language)}</span>
											</p>
											<p className="text-[10px] text-zinc-400 truncate">
												{s.circuit_short_name} · {dateStr}
											</p>
										</div>
									</div>
									<span className="inline-flex items-center gap-1 rounded-lg bg-violet-500/20 border border-violet-500/40 px-2.5 py-1 text-[10px] font-black uppercase text-violet-300 group-hover:bg-violet-500 group-hover:text-white transition-colors shrink-0">
										<Play className="w-3 h-3" />
										Play
									</span>
								</button>
							);
						})
					)}
				</div>
			</div>
		</div>
	);
}
