"use client";

import { useEffect, useRef, useState } from "react";
import { X, Film, Play, Loader2, Calendar, Upload, Link as LinkIcon, Cloud } from "lucide-react";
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

interface R2CassetteItem {
	id: string;
	label: string;
	url: string;
	date?: string;
}

interface Props {
	isOpen: boolean;
	onClose: () => void;
}

export function ReplayLauncherModal({ isOpen, onClose }: Props) {
	const { language } = useTranslation();
	const [activeTab, setActiveTab] = useState<"catalog" | "cassette">("catalog");
	const [sessionFilter, setSessionFilter] = useState<"all" | "Race" | "Sprint" | "Qualifying" | "Practice">("Race");
	const [year, setYear] = useState<number>(2026);
	const [sessions, setSessions] = useState<ReplaySessionItem[]>([]);
	const [r2Cassettes, setR2Cassettes] = useState<R2CassetteItem[]>([]);
	const [r2BaseUrl, setR2BaseUrl] = useState<string>("");
	const [loading, setLoading] = useState<boolean>(false);
	const [cassetteUrl, setCassetteUrl] = useState<string>("");
	const [draggingFile, setDraggingFile] = useState<boolean>(false);
	const fileInputRef = useRef<HTMLInputElement | null>(null);

	useEffect(() => {
		if (!isOpen) return;
		let mounted = true;
		setLoading(true);
		Promise.all([
			fetch(`/api/replay?list=1&year=${year}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
			fetch(`/api/replay?r2_catalog=1`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
		]).then(([openf1Data, r2Data]) => {
			if (!mounted) return;
			setSessions(Array.isArray(openf1Data?.sessions) ? openf1Data.sessions : []);
			setR2Cassettes(Array.isArray(r2Data?.cassettes) ? r2Data.cassettes : []);
			setR2BaseUrl(r2Data?.baseUrl || "");
			setLoading(false);
		});
		return () => {
			mounted = false;
		};
	}, [isOpen, year]);

	if (!isOpen) return null;

	const resolveGpHint = (s: ReplaySessionItem): string => {
		const loc = (s.location || "").toLowerCase();
		const cir = (s.circuit_short_name || "").toLowerCase();
		if (loc.includes("kuala lumpur") || cir.includes("sepang") || cir.includes("kuala lumpur")) return "malaysia";
		if (loc.includes("miami") || cir.includes("miami")) return "miami";
		if (loc.includes("las vegas") || cir.includes("las vegas")) return "las vegas";
		if (loc.includes("madrid") || cir.includes("madring")) return "madrid";
		if (loc.includes("barcelona") || cir.includes("catalunya")) return "barcelona";
		return s.country_name || s.location;
	};

	const handleSelect = (s: ReplaySessionItem) => {
		const gpLabel = translateGpName(resolveGpHint(s), language);
		const sessLabel = translateSessionName(s.session_name, language);
		const label = `${gpLabel} ${s.year} · ${sessLabel}`;
		onClose();
		replayEngine.loadAndStart(s.session_key, label);
	};

	const filteredSessions = sessions.filter((s) => {
		if (sessionFilter === "all") return true;
		const sn = (s.session_name || "").toLowerCase();
		if (sessionFilter === "Race") return sn === "race";
		if (sessionFilter === "Sprint") return sn.includes("sprint");
		if (sessionFilter === "Qualifying") return sn === "qualifying";
		if (sessionFilter === "Practice") return sn.includes("practice") || sn.includes("day ");
		return true;
	});

	const handleCassetteFile = (file?: File | null) => {
		if (!file) return;
		onClose();
		replayEngine.loadCassetteFile(file);
	};

	const handleCassetteUrl = (url: string, label?: string) => {
		const clean = url.trim();
		if (!clean) return;
		onClose();
		replayEngine.loadCassetteFromUrl(clean, label);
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
									? "Stream from OpenF1 / Cloudflare R2 or insert your own local cassette (.jsonl / .gz / .json)."
									: language === "pt"
									? "Reproduza da OpenF1 / Cloudflare R2 ou insira seu próprio cassete local (.jsonl / .gz / .json)."
									: "Reproducí desde OpenF1 / Cloudflare R2 o insertá tu propio cassette (.jsonl / .gz / .json)."}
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

				{/* Pestañas: Catálogo Online vs Insertar Cassette */}
				<div className="flex items-center justify-between gap-2 px-5 py-3 border-b border-zinc-900 bg-zinc-950/80 flex-wrap">
					<div className="flex items-center gap-1.5">
						<button
							type="button"
							onClick={() => setActiveTab("catalog")}
							className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-black uppercase cursor-pointer transition-colors ${
								activeTab === "catalog"
									? "bg-violet-600 text-white"
									: "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"
							}`}
						>
							<Cloud className="w-3.5 h-3.5" />
							{language === "en" ? "Online Archive" : "Archivo Online"}
						</button>
						<button
							type="button"
							onClick={() => setActiveTab("cassette")}
							className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-black uppercase cursor-pointer transition-colors ${
								activeTab === "cassette"
									? "bg-amber-500 text-black"
									: "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"
							}`}
						>
							<Upload className="w-3.5 h-3.5" />
							{language === "en" ? "Insert Cassette" : "Cargar Cassette"}
						</button>
					</div>

					{activeTab === "catalog" && (
						<div className="flex items-center gap-1.5 flex-wrap">
							<div className="flex items-center gap-1 mr-1">
								{[
									{ id: "Race", label: language === "en" ? "Races" : "Carreras" },
									{ id: "Qualifying", label: "Qualy" },
									{ id: "Sprint", label: "Sprint" },
									{ id: "Practice", label: language === "en" ? "FP / Tests" : "FP / Tests" },
									{ id: "all", label: language === "en" ? "All" : "Todas" },
								].map((f) => (
									<button
										key={f.id}
										type="button"
										onClick={() => setSessionFilter(f.id as any)}
										className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase cursor-pointer transition-colors ${
											sessionFilter === f.id
												? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
												: "text-zinc-500 hover:text-zinc-200"
										}`}
									>
										{f.label}
									</button>
								))}
							</div>
							<Calendar className="w-3.5 h-3.5 text-amber-400 mr-0.5" />
							{[2027, 2026, 2025].map((y) => (
								<button
									key={y}
									type="button"
									onClick={() => setYear(y)}
									className={`px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer transition-colors ${
										year === y
											? "bg-violet-600 text-white"
											: "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"
									}`}
								>
									{y}
								</button>
							))}
						</div>
					)}
				</div>

				{/* Contenido según pestaña */}
				{activeTab === "cassette" ? (
					<div className="p-5 space-y-4 overflow-y-auto no-scrollbar">
						{/* Zona Drag & Drop de archivo local (PC / Google Drive) */}
						<div
							onDragOver={(e) => {
								e.preventDefault();
								setDraggingFile(true);
							}}
							onDragLeave={() => setDraggingFile(false)}
							onDrop={(e) => {
								e.preventDefault();
								setDraggingFile(false);
								handleCassetteFile(e.dataTransfer.files?.[0]);
							}}
							onClick={() => fileInputRef.current?.click()}
							className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center transition-all cursor-pointer ${
								draggingFile
									? "border-amber-400 bg-amber-500/10"
									: "border-zinc-700/80 bg-zinc-900/40 hover:border-amber-500/50 hover:bg-zinc-900/70"
							}`}
						>
							<input
								ref={fileInputRef}
								type="file"
								accept=".jsonl,.gz,.json,.blackbox"
								className="hidden"
								onChange={(e) => handleCassetteFile(e.target.files?.[0])}
							/>
							<div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-400">
								<Upload className="w-6 h-6" />
							</div>
							<p className="text-xs font-black uppercase tracking-wider text-white">
								{language === "en"
									? "Drop or choose a cassette file (.jsonl, .jsonl.gz, .json)"
									: "Arrastrá o elegí tu cassette (.jsonl, .jsonl.gz, .json)"}
							</p>
							<p className="text-[11px] font-sans text-zinc-400 max-w-md">
								{language === "en"
									? "Plays 100% locally in your browser (ideal for your Google Drive backups or custom simulations like Spain 2027)."
									: "Se reproduce 100% local en tu navegador sin subirlo a ningún servidor (ideal para tus backups de Drive o simulaciones como España 2027)."}
							</p>
						</div>

						{/* Carga por URL directa (Cloudflare R2 / CDN) */}
						<div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3.5 space-y-2">
							<label className="text-[10px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
								<LinkIcon className="w-3.5 h-3.5 text-violet-400" />
								{language === "en" ? "Or load from URL (Cloudflare R2 / CDN)" : "O cargar desde URL directa (Cloudflare R2 / CDN)"}
							</label>
							<div className="flex gap-2">
								<input
									type="url"
									value={cassetteUrl}
									onChange={(e) => setCassetteUrl(e.target.value)}
									placeholder="https://.../spain_2027_race.jsonl.gz"
									className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-violet-500"
								/>
								<button
									type="button"
									onClick={() => handleCassetteUrl(cassetteUrl)}
									disabled={!cassetteUrl.trim()}
									className="rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 px-4 py-2 text-xs font-black uppercase text-white cursor-pointer"
								>
									Play
								</button>
							</div>
						</div>
					</div>
				) : (
					<div className="flex-1 overflow-y-auto p-4 space-y-2 no-scrollbar">
						{/* Grabaciones completas propias en Cloudflare R2 (si están configuradas) */}
						{r2Cassettes.length > 0 && (
							<div className="mb-3 space-y-1.5">
								<p className="text-[10px] font-black uppercase tracking-widest text-emerald-400 px-1">
									Cassettes Completos en Cloudflare R2 (Con GPS + Pedales)
								</p>
								{r2Cassettes.map((c) => {
									const targetUrl = c.url.startsWith("http") ? c.url : `${r2BaseUrl}/${c.url.replace(/^\/+/, "")}`;
									return (
										<button
											key={c.id}
											type="button"
											onClick={() => handleCassetteUrl(targetUrl, c.label)}
											className="w-full flex items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-950/20 hover:bg-emerald-950/40 px-3.5 py-2.5 text-left transition-all cursor-pointer"
										>
											<div>
												<p className="text-xs font-black uppercase text-white">{c.label}</p>
												{c.date && <p className="text-[10px] text-zinc-400">{c.date}</p>}
											</div>
											<span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1 text-[10px] font-black uppercase text-emerald-300">
												<Play className="w-3 h-3" />
												R2 Play
											</span>
										</button>
									);
								})}
							</div>
						)}

						{loading ? (
							<div className="flex flex-col items-center justify-center py-12 text-zinc-400 gap-2">
								<Loader2 className="w-6 h-6 animate-spin text-violet-400" />
								<span className="text-xs">
									{language === "en" ? "Fetching OpenF1 sessions..." : "Consultando sesiones oficiales en OpenF1..."}
								</span>
							</div>
						) : filteredSessions.length === 0 ? (
							<div className="flex flex-col items-center justify-center py-12 text-zinc-500 text-xs text-center">
								{language === "en"
									? `No completed sessions available yet for ${year}. Select 2026 or insert a cassette.`
									: `Todavía no hay sesiones finalizadas para ${year}. Seleccioná 2026 o cargá un cassette propio.`}
							</div>
						) : (
							filteredSessions.map((s) => {
								const hint = resolveGpHint(s);
								const code = getCountryCodeForGp(hint, hint) || "";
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
													{translateGpName(hint, language)} ·{" "}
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
				)}
			</div>
		</div>
	);
}
