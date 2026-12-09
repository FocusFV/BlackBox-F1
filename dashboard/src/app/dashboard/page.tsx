"use client";

import { useTranslation } from "@/hooks/useTranslation";
import { useHeadToHeadStore } from "@/stores/useHeadToHeadStore";
import { useCircuitStore } from "@/stores/useCircuitStore";

import { useEffect, useState, useRef } from "react";
import LeaderBoard from "@/components/dashboard/LeaderBoard";
import RaceControl from "@/components/dashboard/RaceControl";
import TeamRadios from "@/components/dashboard/TeamRadios";
import TrackViolations from "@/components/dashboard/TrackViolations";
import Map from "@/components/dashboard/Map";
import Footer from "@/components/Footer";
import dynamic from "next/dynamic";
import { ParcFerme } from "@/components/dashboard/ParcFerme";
import { useDataStore } from "@/stores/useDataStore";
import { useReplayStore } from "@/stores/useReplayStore";
import { TvSyncControl } from "@/components/dashboard/TvSyncControl";
import { ReplayPlayerBar } from "@/components/dashboard/ReplayPlayerBar";
import { ReplayLauncherModal } from "@/components/dashboard/ReplayLauncherModal";
import { TestingDashboardBanner } from "@/components/dashboard/TestingDashboardBanner";
import { RaceControlAlertBanner } from "@/components/dashboard/RaceControlAlertBanner";
import { TeamRadioAlertPopup } from "@/components/dashboard/TeamRadioAlertPopup";
import { CircuitBackdrop } from "@/components/dashboard/CircuitBackdrop";
import { LocalDevSwitch, type DevViewMode } from "@/components/dashboard/LocalDevSwitch";
import { simulator } from "@/lib/simulatorFeed";
import AdSlot from "@/components/ads/AdSlot";
import { env } from "@/env";

const YouTubeFeed = dynamic(
	() => import("@/components/dashboard/YouTubeFeed").then((mod) => mod.YouTubeFeed),
	{ ssr: false }
);
const HeadToHeadModal = dynamic(
	() => import("@/components/dashboard/HeadToHeadModal").then((mod) => mod.HeadToHeadModal),
	{ ssr: false }
);
const DriverProfileModal = dynamic(
	() => import("@/components/driver/DriverProfileModal"),
	{ ssr: false }
);
import { Swords, Radio, Flag, AlertTriangle, Film } from "lucide-react";
import { translateSessionName, translateCountry, translateGpName, getCountryCodeForGp } from "@/lib/f1Translations";
import { triggerHaptic } from "@/lib/haptics";
import {
	getUpcomingSessions,
	evaluateSessionStatus,
	formatCountdown,
	getCalendarGpContextSync,
	type ScheduleSession,
	type SessionStatusResult,
} from "@/lib/sessionSchedule";

export default function Page() {
	const { t, language } = useTranslation();
	const session = useDataStore((s) => s.state?.SessionInfo);
	const lapCount = useDataStore((s) => s.state?.LapCount);
	const sessionStatus = useDataStore((s) => s.state?.SessionStatus?.Status);
	const sessionStatusStarted = useDataStore((s) => (s.state?.SessionStatus as any)?.Started);
	const trackStatus = useDataStore((s) => s.state?.TrackStatus?.Status);
	const heartbeatUtc = useDataStore((s) => s.state?.Heartbeat?.Utc);
	const sessionPartRaw = useDataStore((s) => s.state?.TimingData?.SessionPart);
	const hasTimingData = useDataStore((s) => Boolean(s.state?.TimingData?.Lines && Object.keys(s.state.TimingData.Lines).length > 0));
	const hasCarData = useDataStore((s) => Boolean(s.carsData && Object.keys(s.carsData).length > 0));
	const hasPositionData = useDataStore((s) => Boolean(s.positions && Object.keys(s.positions).length > 0));

	// 📅 Detección de calendario inteligente
	const [sessions, setSessions] = useState<ScheduleSession[]>([]);
	const [scheduleStatus, setScheduleStatus] = useState<SessionStatusResult>({
		isLiveWindow: false,
		activeSessionName: null,
		nextSessionName: null,
		nextSessionStart: null,
	});
	const [countdownText, setCountdownText] = useState<string>("");

	// 🎞️ Modo Replay DVR
	const isReplayActive = useReplayStore((state) => state.active);
	const [isReplayModalOpen, setIsReplayModalOpen] = useState(false);

	// ⚔️ Modal Cara a Cara
	const isH2HOpen = useHeadToHeadStore((state) => state.isOpen);
	const openH2H = useHeadToHeadStore((state) => state.open);
	const h2hDriver1 = useHeadToHeadStore((state) => state.first);
	const h2hDriver2 = useHeadToHeadStore((state) => state.second);
	const closeH2H = useHeadToHeadStore((state) => state.close);

	// 🛰️ Modo Cinemático de Circuito Aéreo (pantalla completa sin resultados)
	const calendarCtx = getCalendarGpContextSync();
	const defaultGpName = translateGpName(calendarCtx.raceName);
	const defaultCountryCode = calendarCtx.countryCode || "";
	const [isCinematicTrackMode, setIsCinematicTrackMode] = useState(false);
	const [activeCircuit, setActiveCircuit] = useState<{ gpName?: string; country?: string }>({
		gpName: session?.Meeting?.Name ? translateGpName(session.Meeting.Name) : defaultGpName,
		country: session?.Meeting?.Country?.Name ? (getCountryCodeForGp(session.Meeting.Name, session.Meeting.Country.Name) || defaultCountryCode) : defaultCountryCode,
	});

	// 🛰️ Sincronización inteligente con Zustand Circuit Store (INFO CIRCUITO)
	const isCircuitOpen = useCircuitStore((state) => state.isOpen);
	const circuitStoreGpName = useCircuitStore((state) => state.gpName);
	const circuitStoreCountry = useCircuitStore((state) => state.countryCode);
	const closeCircuitStore = useCircuitStore((state) => state.closeCircuit);

	useEffect(() => {
		if (isCircuitOpen && circuitStoreGpName) {
			setActiveCircuit({ gpName: circuitStoreGpName, country: circuitStoreCountry });
			setIsCinematicTrackMode(true);
		}
	}, [isCircuitOpen, circuitStoreGpName, circuitStoreCountry]);

	useEffect(() => {
		if (!isCinematicTrackMode && isCircuitOpen) {
			closeCircuitStore();
		}
	}, [isCinematicTrackMode, isCircuitOpen, closeCircuitStore]);

	const [currentTime, setCurrentTime] = useState<number>(0);

	// 🔒 SWITCH EXCLUSIVO PARA DESARROLLO LOCAL (Inexistente e inaccesible en producción/Vercel)
	const [isLocalDev, setIsLocalDev] = useState(false);
	const [devMode, setDevMode] = useState<DevViewMode>("auto");

	useEffect(() => {
		const isLocal =
			process.env.NODE_ENV === "development" ||
			(typeof window !== "undefined" &&
				(window.location.hostname === "localhost" ||
					window.location.hostname === "127.0.0.1" ||
					window.location.hostname.endsWith(".local")));
		setIsLocalDev(isLocal);

		if (typeof window !== "undefined") {
			const isSimActive = sessionStorage.getItem("f1_pitwall_sim") === "active";
			if (isSimActive && !simulator.getActive()) {
				simulator.start();
			}
		}

		if (isLocal && typeof window !== "undefined") {
			const saved = sessionStorage.getItem("f1_dev_view_mode") as DevViewMode;
			if (saved === "telemetry" || saved === "parc_ferme" || saved === "auto") {
				setDevMode(saved);
				if (saved === "telemetry" && !simulator.getActive()) {
					simulator.start();
				}
			}
		}
	}, []);

	const handleDevModeChange = (newMode: DevViewMode) => {
		setDevMode(newMode);
		if (typeof window !== "undefined") {
			sessionStorage.setItem("f1_dev_view_mode", newMode);
		}

		if (newMode === "telemetry") {
			if (!simulator.getActive()) {
				simulator.start();
			}
		} else {
			if (simulator.getActive()) {
				simulator.stop();
			}
		}
	};

	useEffect(() => {
		setCurrentTime(Date.now());
		const timer = setInterval(() => setCurrentTime(Date.now()), 5000);
		return () => clearInterval(timer);
	}, []);

	useEffect(() => {
		let isMounted = true;
		getUpcomingSessions().then((data) => {
			if (isMounted && data.length > 0) {
				setSessions(data);
				// ⏱️ 5 minutos antes para telemetría en vivo
				const status = evaluateSessionStatus(data, 5 * 60 * 1000);
				setScheduleStatus(status);
				if (status.nextSessionStart) {
					setCountdownText(formatCountdown(status.nextSessionStart));
				}
			}
		});

		return () => {
			isMounted = false;
		};
	}, []);

	useEffect(() => {
		if (sessions.length === 0) return;

		const timer = setInterval(() => {
			// ⏱️ 5 minutos antes para telemetría en vivo
			const status = evaluateSessionStatus(sessions, 5 * 60 * 1000);
			setScheduleStatus(status);
			if (status.nextSessionStart) {
				setCountdownText(formatCountdown(status.nextSessionStart));
			}
		}, 30000);

		return () => clearInterval(timer);
	}, [sessions]);

	// ⌨️ Salir de modo cinemático con tecla Escape
	useEffect(() => {
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape" && isCinematicTrackMode) {
				setIsCinematicTrackMode(false);
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [isCinematicTrackMode]);

	// 📡 Verificamos flujo de datos reales de telemetría
	const hasLiveTelemetry = hasTimingData || hasCarData || hasPositionData;

	const isQualy = session?.Name?.toLowerCase().includes("qual") || Boolean(sessionPartRaw);
	const sessionPart = sessionPartRaw || 1;
	const isQualyEarlyPart = Boolean(
		isQualy &&
		sessionPart < 3 &&
		session?.ArchiveStatus?.Status !== "Complete"
	);

	const isSessionFinished = Boolean(
		!isQualyEarlyPart &&
		(session?.ArchiveStatus?.Status === "Complete" ||
			sessionStatus === "Ends" ||
			sessionStatus === "Finalised" ||
			(sessionStatus === "Finished" && (!isQualy || sessionPart >= 3)) ||
			(session as any)?.SessionStatus === "Finalised" ||
			(session as any)?.SessionStatus === "Ends" ||
			(session?.Name === "Race" && !!lapCount && lapCount.CurrentLap >= lapCount.TotalLaps && lapCount.TotalLaps > 0))
	);

	// Guardamos el timestamp de fin de sesión para mantener la vista de resultados por 15 minutos
	const [sessionEndTime, setSessionEndTime] = useState<number | null>(null);
	const isArchived = session?.ArchiveStatus?.Status === "Complete";

	useEffect(() => {
		if (isSessionFinished && !isArchived && session?.Name) {
			const storageKey = `f1_session_end_${session?.Key || session?.Name}`;
			const stored = typeof window !== "undefined" ? sessionStorage.getItem(storageKey) : null;
			if (stored) {
				setSessionEndTime(parseInt(stored, 10));
			} else {
				const now = Date.now();
				if (typeof window !== "undefined") sessionStorage.setItem(storageKey, String(now));
				setSessionEndTime(now);
			}
		} else {
			setSessionEndTime(null);
		}
	}, [isSessionFinished, isArchived, session?.Key, session?.Name]);

	// ¿Estamos en los 15 minutos posteriores al fin de la sesión? (15 min = 900,000 ms)
	const isPostSessionWindow = Boolean(
		!isArchived &&
		isSessionFinished &&
		sessionEndTime &&
		currentTime > 0 &&
		currentTime - sessionEndTime < 15 * 60 * 1000
	);

	// Telemetría con heartbeat activo en los últimos 8 minutos (descarta datos viejos cacheados)
	const isRecentHeartbeat = Boolean(
		heartbeatUtc &&
		currentTime > 0 &&
		Math.abs(currentTime - new Date(heartbeatUtc).getTime()) < 8 * 60 * 1000
	);

	const isTrackActive = Boolean(
		trackStatus &&
		trackStatus !== "0" &&
		trackStatus !== "3" &&
		isRecentHeartbeat
	);

	const isSessionStarted =
		sessionStatus === "Started" ||
		sessionStatus === "Running" ||
		sessionStatus === "Aborted" ||
		sessionStatus === "Suspended" ||
		(session as any)?.SessionStatus === "Started" ||
		sessionStatusStarted === "Started";

	// 🏎️ Sesión activa transmitida por la F1 oficial (incluso con bandera roja, pausa o demora por lluvia)
	const isF1ActiveSession = Boolean(
		session?.Name &&
		session.Name !== "None" &&
		session?.ArchiveStatus?.Status !== "Complete" &&
		(isRecentHeartbeat || hasLiveTelemetry)
	);

	// Sesión activa por calendario (ventana de ±15 minutos)
	const isCalendarLive = scheduleStatus.isLiveWindow;

	// Determinación de modo en vivo automática: Si la sesión está activa por F1 oficial, por calendario o en ventana post-sesión
	const isLiveAuto =
		(!isSessionFinished && (isCalendarLive || isF1ActiveSession || (isTrackActive && isSessionStarted))) ||
		isPostSessionWindow;

	const isSimActive =
		simulator.getActive() ||
		(typeof window !== "undefined" && sessionStorage.getItem("f1_pitwall_sim") === "active");

	// Vista activa: en local respeta el switch exclusivo de dev, en modo simulación o Replay se activa, en producción es 100% automático
	const showTelemetry = isReplayActive
		? true
		: isLocalDev && devMode !== "auto"
		? devMode === "telemetry"
		: (isSimActive || isLiveAuto);

	return (
		<div className="flex w-full max-w-full overflow-x-hidden flex-col gap-4 px-4 py-4 text-zinc-100 relative">
			{/* 🎞️ Barra DVR de Modo Replay cuando hay una sesión histórica reproduciéndose */}
			<ReplayPlayerBar />

			{showTelemetry && (
				<>
					{/* 🏎️ Barra de estado HUD en Vivo o Resultados Finales */}
					{isPostSessionWindow ? (
						<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-zinc-950 to-zinc-950 px-4 py-2.5 backdrop-blur-md">
							<div className="flex items-center gap-2.5">
								<span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-500/20 border border-amber-500/40 text-xs">
									🏁
								</span>
								<div className="flex flex-col">
									<span className="text-[10px] font-black uppercase tracking-widest text-amber-400 font-mono">{t("dashboard.session_finished", "SESIÓN FINALIZADA")}</span>
									<span className="text-xs sm:text-sm font-black uppercase tracking-wider text-white font-mono">
										{t("dashboard.final_results_of", "RESULTADOS FINALES DE {session} {country}").replace("{session}", session?.Name ? translateSessionName(session.Name, language) : t("dashboard.session_word", "SESIÓN")).replace("{country}", session?.Meeting?.Country?.Name ? translateCountry(session.Meeting.Country.Name, language) : translateCountry(calendarCtx.country || "", language))}
									</span>
								</div>
							</div>

							<div className="flex flex-wrap items-center gap-2">
								<button
									type="button"
									onClick={() => openH2H()}
									className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 px-2.5 py-1.5 text-xs font-semibold text-zinc-300 hover:border-red-500/50 hover:bg-zinc-800 hover:text-white transition-all cursor-pointer"
									title={t("modals.h2h_open_tooltip", "Abrir comparador Cara a Cara entre dos pilotos")}
								>
									<Swords className="h-3.5 w-3.5 text-red-500" />
									<span>{t("modals.h2h_title", "Cara a Cara")}</span>
								</button>
							</div>
						</div>
					) : (
						<div className="relative z-30 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950/80 px-4 py-2.5 backdrop-blur-md">
							<div className="flex items-center gap-2">
								<span className="relative flex h-3 w-3">
									<span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
									<span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500"></span>
								</span>
								<span className="text-xs font-bold tracking-wider text-emerald-400 uppercase">
									{translateSessionName(scheduleStatus.activeSessionName || session?.Name || t("common.live_telemetry", "Telemetría en Vivo"), language)}
								</span>
							</div>

							{/* Controles de la derecha: Replay DVR, Cara a Cara y TV Sync */}
							<div className="flex flex-wrap items-center gap-2">
								<button
									type="button"
									onClick={() => setIsReplayModalOpen(true)}
									className="flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-950/40 px-2.5 py-1.5 text-xs font-semibold text-violet-200 hover:border-violet-400 hover:bg-violet-900/50 hover:text-white transition-all cursor-pointer"
									title={language === "en" ? "Open Replay Mode (DVR)" : "Abrir Modo Replay (DVR)"}
								>
									<Film className="h-3.5 w-3.5 text-violet-400" />
									<span>Replay</span>
								</button>

								<button
									type="button"
									onClick={() => openH2H()}
									className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 px-2.5 py-1.5 text-xs font-semibold text-zinc-300 hover:border-red-500/50 hover:bg-zinc-800 hover:text-white transition-all cursor-pointer"
									title={t("modals.compare_h2h", "Abrir comparador Cara a Cara entre dos pilotos")}
								>
									<Swords className="h-3.5 w-3.5 text-red-500" />
									<span>{t("modals.h2h_title", "Cara a Cara")}</span>
								</button>

								<TvSyncControl />
							</div>
						</div>
					)}

					{/* Alertas dinámicas de Dirección de Carrera (SC, VSC, Banderas, Sanciones) */}
					<RaceControlAlertBanner />

					{/* Popup flotante de Team Radios en vivo */}
					<TeamRadioAlertPopup />
				</>
			)}

			{/* 🛰️ Overlay Cinemático de Circuito Aéreo (Siempre accesible, incluso en sesión activa) */}
			{isCinematicTrackMode && (
				<CircuitBackdrop
					gpName={circuitStoreGpName || activeCircuit?.gpName || session?.Meeting?.Name || defaultGpName}
					country={circuitStoreCountry || activeCircuit?.country || session?.Meeting?.Country?.Code || session?.Meeting?.Country?.Name || defaultCountryCode}
					isCinematic={isCinematicTrackMode}
					onToggleCinematic={() => {
						setIsCinematicTrackMode(false);
						closeCircuitStore();
					}}
				/>
			)}

			{/* Contenido principal */}
			{!showTelemetry ? (
				<div
					onClick={(e) => {
						if (e.target === e.currentTarget && !isCinematicTrackMode) {
							setIsCinematicTrackMode(true);
						}
					}}
					className="flex flex-col gap-6 w-full relative min-h-screen"
				>
					{/* 🏎️ Fondo inteligente del circuito aéreo (detrás de Parque Cerrado cuando no está en modo cinemático) */}
					{!isCinematicTrackMode && (
						<CircuitBackdrop
							gpName={activeCircuit?.gpName || session?.Meeting?.Name || defaultGpName}
							country={activeCircuit?.country || session?.Meeting?.Country?.Name || defaultCountryCode}
							isCinematic={false}
							onToggleCinematic={() => {
								setIsCinematicTrackMode(true);
							}}
						/>
					)}

					{/* Contenedor de resultados que se oculta suavemente en Modo Cinemático */}
					<div
						className={`flex flex-col gap-6 w-full relative z-10 transition-all duration-500 ${
							isCinematicTrackMode
								? "opacity-0 pointer-events-none scale-95 translate-y-6"
								: "opacity-100 scale-100"
						}`}
					>
						{/* Acceso rápido a Modo Replay DVR entre carreras */}
						<div className="relative w-full z-20 pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-500/35 bg-gradient-to-r from-violet-950/50 via-zinc-950/90 to-zinc-950/90 px-4 py-3 shadow-xl backdrop-blur-md">
							<div className="flex items-center gap-3">
								<div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/20 border border-violet-400/40 text-violet-300 shrink-0">
									<Film className="h-4 w-4" />
								</div>
								<div>
									<p className="text-xs font-mono font-black uppercase tracking-wider text-white">
										{language === "en" ? "Telemetry Replay Mode (DVR)" : language === "pt" ? "Modo Replay Telemetria (DVR)" : "Modo Replay Telemetría (DVR)"}
									</p>
									<p className="text-[11px] text-zinc-400">
										{language === "en"
											? "Watch completed races like Abu Dhabi 2026 live on the track map with 1x–10x speed."
											: language === "pt"
											? "Assista corridas concluídas como Abu Dhabi 2026 no mapa em 1x–10x."
											: "Reviví carreras completas como Abu Dabi 2026 en el mapa y tabla en vivo (1x a 10x)."}
									</p>
								</div>
							</div>
							<button
								type="button"
								onClick={() => setIsReplayModalOpen(true)}
								className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/50 bg-violet-600/30 hover:bg-violet-600/50 px-3.5 py-2 text-xs font-mono font-black uppercase tracking-wider text-white transition-all cursor-pointer"
							>
								<Film className="h-3.5 w-3.5" />
								<span>{language === "en" ? "Launch Replay" : language === "pt" ? "Abrir Replay" : "Abrir Replay"}</span>
							</button>
						</div>

						{/* Historial y resultados oficiales (100% interactivo y reactivo sin bloqueos) */}
						<div className="relative w-full z-20 pointer-events-auto">
							<ParcFerme
								onGpLoaded={(gp, country) => {
									setActiveCircuit((prev) => {
										if (isCinematicTrackMode) return prev;
										return { gpName: gp, country };
									});
								}}
								onOpenCircuit={(gp, country) => {
									if (gp) {
										useCircuitStore.getState().openCircuit(gp, country);
										setActiveCircuit({ gpName: gp, country });
										setIsCinematicTrackMode(true);
									}
								}}
							/>
						</div>

						{/* Feed oficial de YouTube (100% libre para interactuar, scrollear y ver videos) */}
						<YouTubeFeed />
					</div>
				</div>
			) : (
				<>
					{/* 🧪 Banner especial para Tests de Pretemporada (más vueltas, mejor tiempo y compuesto) */}
					<TestingDashboardBanner />

					{/* HUD de comando en vivo */}
					<div className="flex w-full flex-col gap-2 2xl:flex-row">
						<div className="overflow-x-auto">
							<LeaderBoard />
						</div>
						<div className="flex-1 2xl:max-h-[50rem]">
							<Map />
						</div>
					</div>

					{/* 🏎️ Paneles Pit-Wall: Mensajes FIA, Radios oficiales e Infracciones */}
					<div className="grid grid-cols-1 gap-4 lg:grid-cols-3 font-mono">
						{/* Panel 1: Dirección de Carrera */}
						<div className="flex flex-col rounded-2xl border border-zinc-800/80 bg-zinc-950/70 p-4 shadow-xl backdrop-blur-md">
							<div className="flex items-center justify-between border-b border-zinc-800/80 pb-3 mb-3">
								<div className="flex items-center gap-2">
									<div className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-500/10 border border-red-500/30 text-red-400">
										<Flag className="h-3.5 w-3.5" />
									</div>
									<div>
										<h3 className="text-xs font-black uppercase tracking-wider text-zinc-100">{t("dashboard.panel_race_control", "Dirección de Carrera")}</h3>
										<p className="text-[10px] text-zinc-500 font-sans">{t("dashboard.panel_race_control_desc", "Avisos y banderas FIA")}</p>
									</div>
								</div>
								<span className="rounded bg-zinc-900 border border-zinc-800 px-2 py-0.5 text-[9px] font-bold text-zinc-400">{t("dashboard.badge_official", "OFICIAL")}</span>
							</div>
							<div className="flex-1 overflow-y-auto max-h-[30rem] no-scrollbar">
								<RaceControl />
							</div>
						</div>

						{/* Panel 2: Radios de Equipo */}
						<div className="flex flex-col rounded-2xl border border-zinc-800/80 bg-zinc-950/70 p-4 shadow-xl backdrop-blur-md">
							<div className="flex items-center justify-between border-b border-zinc-800/80 pb-3 mb-3">
								<div className="flex items-center gap-2">
									<div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400">
										<Radio className="h-3.5 w-3.5" />
									</div>
									<div>
										<h3 className="text-xs font-black uppercase tracking-wider text-zinc-100">{t("dashboard.panel_team_radios", "Radios de Equipo")}</h3>
										<p className="text-[10px] text-zinc-500 font-sans">{t("dashboard.panel_team_radios_desc", "Comunicaciones de boxes")}</p>
									</div>
								</div>
								<span className="flex items-center gap-1.5 rounded bg-emerald-950/40 border border-emerald-500/30 px-2 py-0.5 text-[9px] font-black text-emerald-400">
									<span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
									{t("dashboard.badge_live", "EN VIVO")}
								</span>
							</div>
							<div className="flex-1 overflow-y-auto max-h-[30rem] no-scrollbar">
								<TeamRadios />
							</div>
						</div>

						{/* Panel 3: Límites de Pista */}
						<div className="flex flex-col rounded-2xl border border-zinc-800/80 bg-zinc-950/70 p-4 shadow-xl backdrop-blur-md">
							<div className="flex items-center justify-between border-b border-zinc-800/80 pb-3 mb-3">
								<div className="flex items-center gap-2">
									<div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/10 border border-sky-500/30 text-sky-400">
										<AlertTriangle className="h-3.5 w-3.5" />
									</div>
									<div>
										<h3 className="text-xs font-black uppercase tracking-wider text-zinc-100">{t("dashboard.panel_track_limits", "Límites de Pista")}</h3>
										<p className="text-[10px] text-zinc-500 font-sans">{t("dashboard.panel_track_limits_desc", "Infracciones y sanciones")}</p>
									</div>
								</div>
								<span className="rounded bg-zinc-900 border border-zinc-800 px-2 py-0.5 text-[9px] font-bold text-zinc-400">{t("dashboard.badge_table", "TABLA")}</span>
							</div>
							<div className="flex-1 overflow-y-auto max-h-[30rem] no-scrollbar">
								<TrackViolations />
							</div>
						</div>
					</div>
				</>
			)}

			{/* 🎞️ Modal Selector de Sesiones para Modo Replay */}
			<ReplayLauncherModal isOpen={isReplayModalOpen} onClose={() => setIsReplayModalOpen(false)} />

			{/* ⚔️ Modal Comparador Cara a Cara */}
			<HeadToHeadModal isOpen={isH2HOpen} onClose={closeH2H} initialDriver1={h2hDriver1 || undefined} initialDriver2={h2hDriver2 || undefined} />

			{/* 🏎️ Ficha Oficial del Piloto */}
			<DriverProfileModal />

			{/* 🛠️ Switch de Control exclusivo para Localhost (Nunca se renderiza en producción) */}
			<LocalDevSwitch mode={devMode} onModeChange={handleDevModeChange} />

			{/* 📢 Desktop Leaderboard Display Ad (728x90) - Zona de descanso visual inferior */}
			<div className="relative z-10 hidden md:flex justify-center items-center w-full mt-8 mb-4">
				<AdSlot
					key={`dashboard-leaderboard-ad-${showTelemetry ? "live" : "parc-ferme"}`}
					slotId={env.NEXT_PUBLIC_AD_SLOT_LEADERBOARD}
					format="leaderboard"
					className="mx-auto"
				/>
			</div>

			<Footer />
		</div>
	);
}
