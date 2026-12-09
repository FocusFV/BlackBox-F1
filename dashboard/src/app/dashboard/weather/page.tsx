"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Map from "@/components/dashboard/Map";
import { useDataStore } from "@/stores/useDataStore";
import { useTranslation } from "@/hooks/useTranslation";
import { simulator } from "@/lib/simulatorFeed";
import { getNextCalendarSessionSync } from "@/lib/sessionSchedule";
import { ACTIVE_SEASON } from "@/lib/seasonCalendar";
import { getCircuitDetails } from "@/lib/circuitBackdrops";
import { translateGpName, translateCountry } from "@/lib/f1Translations";

const WeatherMap = dynamic(
	() => import("@/app/dashboard/weather/map").then((mod) => mod.WeatherMap),
	{
		ssr: false,
		loading: () => (
			<div className="w-full h-full flex items-center justify-center bg-black text-zinc-500 font-mono text-xs">
				<span className="w-2 h-2 rounded-full bg-[#00A19B] animate-ping mr-2" />
				Cargando radar satelital...
			</div>
		),
	}
);

export default function WeatherPage() {
	const { t, language } = useTranslation();
	// 📡 Feed oficial en vivo
	const weatherData = useDataStore((state) => state?.state?.WeatherData);
	const trackStatus = useDataStore((state) => state?.state?.TrackStatus);
	const sessionStatus = useDataStore((state) => state?.state?.SessionStatus?.Status);
	const mensajesControl = useDataStore((state) => state?.state?.RaceControlMessages?.Messages) ?? [];
	const sessionInfo = useDataStore((state) => state?.state?.SessionInfo);
	const infoSesionMilitar = sessionInfo as any;
	const nextCal = getNextCalendarSessionSync();
	const calCircuit = getCircuitDetails(nextCal.raceName, nextCal.country, nextCal.circuitId);

	// 🌦️ Telemetría meteorológica de alta precisión (Open-Meteo, solo respaldo para sesión activa)
	const [backupWeather, setBackupWeather] = useState<{
		airTemp: string;
		trackTemp: string;
		humidity: string;
		pressure: string;
		windSpeed: string;
		windDir: string;
		rainfall: boolean;
	}>({
		airTemp: "23.8",
		trackTemp: "38.5",
		humidity: "46",
		pressure: "1014.2",
		windSpeed: "3.4",
		windDir: "190",
		rainfall: false,
	});

	useEffect(() => {
		let isMounted = true;
		async function fetchBackupWeather() {
			try {
				const isSim = typeof window !== "undefined" && (
					sessionStorage.getItem("f1_pitwall_sim") === "active" || simulator.getActive()
				);
				const lat = isSim ? 19.4042 : (nextCal.lat ?? 26.0325);
				const lon = isSim ? -99.0907 : (nextCal.lon ?? 50.5106);
				const res = await fetch(
					`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m,precipitation&timezone=auto`
				);
				if (res.ok) {
					const data = await res.json();
					const c = data?.current;
					if (c && isMounted) {
						const defaultAir = isSim ? 21.4 : 23.8;
						const trackDelta = isSim ? 12.8 : 14.7;
						const aTemp = Number(c.temperature_2m || defaultAir).toFixed(1);
						const tTemp = (Number(c.temperature_2m || defaultAir) + trackDelta).toFixed(1);
						setBackupWeather({
							airTemp: aTemp,
							trackTemp: tTemp,
							humidity: String(Math.round(c.relative_humidity_2m ?? (isSim ? 38 : 46))),
							pressure: String(Math.round(c.surface_pressure ?? (isSim ? 1022 : 1014))),
							windSpeed: String(Math.round(c.wind_speed_10m ?? (isSim ? 4.1 : 3.4))),
							windDir: String(Math.round(c.wind_direction_10m ?? (isSim ? 140 : 190))),
							rainfall: Boolean(c.precipitation && c.precipitation > 0),
						});
					}
				}
			} catch (e) {
				console.warn("[WeatherPage] Error cargando clima de respaldo:", e);
			}
		}
		fetchBackupWeather();
		return () => {
			isMounted = false;
		};
	}, []);

	useEffect(() => {
		if (typeof window !== "undefined") {
			const isSimActive = sessionStorage.getItem("f1_pitwall_sim") === "active";
			if (isSimActive && !simulator.getActive()) {
				simulator.start();
			}
		}
	}, []);

	const isSimActive = typeof window !== "undefined" && (sessionStorage.getItem("f1_pitwall_sim") === "active" || simulator.getActive());

	const isSessionArchived = Boolean(
		sessionStatus === "Ends" ||
		sessionStatus === "Finalised" ||
		sessionStatus === "Finished" ||
		infoSesionMilitar?.SessionStatus === "Finalised" ||
		infoSesionMilitar?.SessionStatus === "Ends" ||
		infoSesionMilitar?.SessionStatus === "Complete" ||
		infoSesionMilitar?.ArchiveStatus?.Status === "Complete"
	);

	const isLiveSessionRunning = Boolean(
		isSimActive ||
		(!isSessionArchived &&
			infoSesionMilitar?.Name &&
			(sessionStatus === "Started" ||
				sessionStatus === "Running" ||
				sessionStatus === "PitsOpen" ||
				sessionStatus === "StartedOnTime"))
	);

	// Alinear siempre con el próximo evento de la cabecera cuando no hay sesión en curso (nunca mostrar datos archivados de la última carrera como actuales)
	const gpNombre = isSimActive
		? "GRAN PREMIO DE LA CIUDAD DE MÉXICO 2026"
		: isLiveSessionRunning && infoSesionMilitar?.Meeting?.OfficialName
		? infoSesionMilitar.Meeting.OfficialName.toUpperCase()
		: `${translateGpName(nextCal.raceName, language).toUpperCase()} ${ACTIVE_SEASON}`;

	const sesionNombre = isSimActive
		? "CARRERA"
		: isLiveSessionRunning && infoSesionMilitar?.Name
		? (infoSesionMilitar.Name === "Race" ? "CARRERA" : infoSesionMilitar.Name.toUpperCase())
		: language === "en"
		? "STANDBY · NO LIVE SESSION"
		: language === "pt"
		? "EM ESPERA · SEM SESSÃO ATIVA"
		: "EN ESPERA · SIN SESIÓN EN CURSO";

	const circuitoNombre = isSimActive
		? "AUTÓDROMO HERMANOS RODRÍGUEZ"
		: isLiveSessionRunning && infoSesionMilitar?.Meeting?.Circuit?.ShortName
		? infoSesionMilitar.Meeting.Circuit.ShortName.toUpperCase()
		: (nextCal.circuitName || calCircuit.name).toUpperCase();

	const paisGP = isSimActive
		? "MÉXICO"
		: isLiveSessionRunning && infoSesionMilitar?.Meeting?.Country?.Name
		? infoSesionMilitar.Meeting.Country.Name.toUpperCase()
		: translateCountry(nextCal.country || calCircuit.country, language).toUpperCase();

	// 🌡️ Variables climáticas activas (solo se usan datos FIA en vivo si hay sesión en curso)
	const tempAire = isLiveSessionRunning ? (weatherData?.AirTemp ?? backupWeather.airTemp) : null;
	const tempPista = isLiveSessionRunning ? (weatherData?.TrackTemp ?? backupWeather.trackTemp) : null;
	const humedad = isLiveSessionRunning ? (weatherData?.Humidity ?? backupWeather.humidity) : null;
	const presion = isLiveSessionRunning ? (weatherData?.Pressure ?? backupWeather.pressure) : null;
	const velViento = isLiveSessionRunning ? (weatherData?.WindSpeed ?? backupWeather.windSpeed) : null;
	const dirVientoGrados = isLiveSessionRunning ? (weatherData?.WindDirection ?? backupWeather.windDir) : null;
	const tieneLluvia = isLiveSessionRunning
		? (weatherData?.Rainfall ? weatherData.Rainfall === "1" : backupWeather.rainfall)
		: false;

	// 🧭 Conversión de grados a coordenadas cardinales
	const obtenerPuntoCardinal = (grados: string | number | null) => {
		if (grados === null) return "--";
		const g = Number(grados);
		if (isNaN(g)) return "NORESTE (NE) ↗";
		const direcciones = [
			t("weather.wind_n", "NORTE (N) ↑"),
			t("weather.wind_ne", "NORESTE (NE) ↗"),
			t("weather.wind_e", "ESTE (E) →"),
			t("weather.wind_se", "SURESTE (SE) ↘"),
			t("weather.wind_s", "SUR (S) ↓"),
			t("weather.wind_sw", "SUROESTE (SO) ↙"),
			t("weather.wind_w", "OESTE (O) ←"),
			t("weather.wind_nw", "NOROESTE (NO) ↖")
		];
		const indice = Math.round(((g % 360) / 45)) % 8;
		return direcciones[indice];
	};

	const vientoCardinal = obtenerPuntoCardinal(dirVientoGrados);
	const estadoPistaMensaje = isLiveSessionRunning
		? (trackStatus?.Message ? trackStatus.Message.toUpperCase() : "PISTA HABILITADA")
		: language === "en"
		? "STANDBY · AWAITING NEXT TRACK SESSION"
		: language === "pt"
		? "EM ESPERA · AGUARDANDO PRÓXIMA SESSÃO"
		: "EN ESPERA · AGUARDANDO PRÓXIMA SESIÓN EN PISTA";

	const ultimosMensajes = isLiveSessionRunning ? [...mensajesControl].reverse().slice(0, 5) : [];

	return (
		<div className="relative h-full w-full bg-[#030305] text-zinc-200 font-mono text-sm overflow-y-auto md:overflow-hidden p-3 flex flex-col md:grid md:grid-cols-12 md:grid-rows-6 gap-3.5 sm:gap-4">
			
			{/* 🛰️ MONITOR ALFA: RADAR SATELITAL DE PRECIPITACIÓN */}
			<div className="md:col-span-5 md:row-span-4 relative border border-zinc-900 rounded-xl overflow-hidden bg-black shadow-2xl min-h-[300px] md:min-h-0">
				<WeatherMap isLiveSessionRunning={isLiveSessionRunning} />
				<div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 z-10 bg-black/90 border border-[#00A19B]/30 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded text-[10px] sm:text-xs text-[#00A19B] tracking-wider sm:tracking-widest font-bold max-w-[calc(100%-20px)] truncate shadow-lg backdrop-blur-md">
					<span className="sm:hidden">🛰️ {t("weather.radar_compact", "RADAR DOPPLER · NUBOSIDAD")}</span>
					<span className="hidden sm:inline">🛰️ {t("weather.radar_title", "RADAR SATELITAL DOPPLER // CAPA NUBOSA")}</span>
				</div>
			</div>

			{/* 🏎️ MONITOR BRAVO: MAPA DE TELEMETRÍA Y TRAZADA EXACTA EN VIVO */}
			<div className="md:col-span-3 md:row-span-4 relative border border-[#00A19B]/30 rounded-xl overflow-hidden bg-[#050608] flex items-center justify-center pt-12 pb-4 px-4 sm:p-6 shadow-2xl min-h-[260px] md:min-h-0">
				<div className="absolute inset-0 bg-[linear-gradient(to_right,#0c0e12_1px,transparent_1px),linear-gradient(to_bottom,#0c0e12_1px,transparent_1px)] bg-[size:1.5rem_1.5rem] opacity-60" />
				
				<div className="w-full h-full relative z-10 flex items-center justify-center filter drop-shadow-[0_0_15px_rgba(0,161,155,0.25)]">
					<Map circuitKey={isSimActive ? 65 : isLiveSessionRunning ? (infoSesionMilitar?.Meeting?.Circuit?.Key || calCircuit.circuitKey) : calCircuit.circuitKey} />
				</div>

				<div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 z-10 bg-black/90 border border-zinc-800 px-2 py-1 sm:px-3 sm:py-1.5 rounded text-[8.5px] min-[360px]:text-[9px] min-[400px]:text-[10px] sm:text-xs text-zinc-300 tracking-normal sm:tracking-widest font-bold shadow-lg backdrop-blur-md whitespace-nowrap">
					<span className="sm:hidden">🏎️ {t("weather.track_layout_compact", "TRAZADA REAL")} · {circuitoNombre}</span>
					<span className="hidden sm:inline">🏎️ {t("weather.track_layout_title", "TRAZADA REAL")} // {circuitoNombre}</span>
				</div>
			</div>

			{/* 🌡️ MONITOR CHARLIE: PANEL DE ESTADO ATMOSFÉRICO DE BOXES */}
			<div className="md:col-span-4 md:row-span-4 bg-[#07080a] border border-zinc-900 rounded-xl p-3.5 sm:p-4 flex flex-col justify-between shadow-2xl overflow-y-auto no-scrollbar">
				<div className="space-y-3 sm:space-y-4">
					<div className="border-b border-zinc-900 pb-2.5 flex flex-wrap items-center justify-between gap-2">
						<span className="text-[#00A19B] font-bold tracking-wider text-xs shrink-0">{t("weather.weather_control", "// CONTROL METEOROLÓGICO")}</span>
						<span className="text-[10px] sm:text-[11px] text-zinc-400 font-bold px-2 py-0.5 rounded bg-zinc-900/90 border border-zinc-800 shrink-0">
							{isLiveSessionRunning ? t("common.live_badge", "● EN VIVO") : t("common.paused_badge", "● EN ESPERA")}
						</span>
					</div>

					{/* Bloque de Ubicación y Evento Real */}
					<div className="bg-black/60 border border-zinc-900 p-3 rounded-lg border-l-4 border-l-[#00A19B] flex flex-col gap-1.5">
						<div className="flex items-center justify-between gap-2">
							<p className="text-[10px] text-zinc-500 tracking-wider uppercase font-bold">
								{isLiveSessionRunning ? t("weather.fia_event", "EVENTO OFICIAL FIA") : (language === "en" ? "NEXT OFFICIAL EVENT" : language === "pt" ? "PRÓXIMO EVENTO OFICIAL" : "PRÓXIMO EVENTO OFICIAL")}
							</p>
							<span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#00A19B]/10 text-[#00A19B] border border-[#00A19B]/20 shrink-0">
								{sesionNombre}
							</span>
						</div>
						<h3 className="text-xs sm:text-sm font-bold text-zinc-100 leading-snug break-words">
							{gpNombre}
						</h3>
						<div className="text-[11px] text-zinc-400 font-sans font-medium flex items-center gap-1.5 pt-0.5">
							<span className="text-zinc-300 font-semibold">{circuitoNombre}</span>
							<span className="text-zinc-600">·</span>
							<span className="text-zinc-400">{paisGP}</span>
						</div>
					</div>
					
					{/* Matriz Completa de Variables (En vivo) o Estado de Espera (Sin sesión en curso) */}
					{isLiveSessionRunning ? (
						<div className="space-y-2 sm:space-y-2.5">
							<div className="grid grid-cols-2 gap-2">
								<div className="bg-black/40 border border-zinc-900 p-2 sm:p-2.5 rounded-lg">
									<p className="text-[11px] text-zinc-500 uppercase tracking-wider font-bold">{t("weather.air_temp", "Temp. Aire")}</p>
									<p className="text-xl sm:text-2xl font-bold text-zinc-100 font-mono mt-0.5">{tempAire}<span className="text-xs text-zinc-500">°C</span></p>
								</div>
								<div className="bg-black/40 border border-zinc-900 p-2 sm:p-2.5 rounded-lg border-b-2 border-b-amber-500">
									<p className="text-[11px] text-zinc-500 uppercase tracking-wider font-bold">{t("weather.track_temp", "Temp. Pista")}</p>
									<p className="text-xl sm:text-2xl font-bold text-amber-400 font-mono mt-0.5">{tempPista}<span className="text-xs text-amber-500/60">°C</span></p>
								</div>
							</div>

							<div className="grid grid-cols-2 gap-2">
								<div className="bg-black/40 border border-zinc-900 p-2 sm:p-2.5 rounded-lg">
									<p className="text-[11px] text-zinc-500 uppercase tracking-wider font-bold">{t("weather.humidity", "Humedad")}</p>
									<p className="text-lg sm:text-xl font-bold text-zinc-200 mt-0.5">{humedad}<span className="text-xs text-zinc-400">%</span></p>
								</div>
								<div className="bg-black/40 border border-zinc-900 p-2 sm:p-2.5 rounded-lg">
									<p className="text-[11px] text-zinc-500 uppercase tracking-wider font-bold">{t("weather.pressure", "Presión Atm.")}</p>
									<p className="text-lg sm:text-xl font-bold text-zinc-200 mt-0.5">{presion}<span className="text-[10px] text-zinc-500"> hPa</span></p>
								</div>
							</div>

							<div className="bg-black/40 border border-zinc-900 p-2.5 sm:p-3 rounded-lg flex items-center justify-between">
								<div>
									<p className="text-[11px] text-zinc-500 uppercase tracking-wider font-bold">{t("weather.wind", "Vel. Viento")}</p>
									<p className="text-xl sm:text-2xl font-bold text-zinc-100 mt-0.5">{velViento}<span className="text-xs text-zinc-500"> km/h</span></p>
								</div>
								<div className="text-right">
									<p className="text-[10px] text-zinc-600 uppercase tracking-wider font-bold">{t("weather.wind_dir", "Dirección")}</p>
									<p className="text-[11px] font-bold text-[#00A19B] mt-1 tracking-tight">{vientoCardinal}</p>
									<p className="text-[10px] text-zinc-500 font-sans font-semibold">{t("weather.azimuth", "Azimut:")} {dirVientoGrados}°</p>
								</div>
							</div>

							{/* Estado de Precipitación */}
							<div className={`p-2 sm:p-2.5 rounded-lg border text-center font-bold text-xs ${tieneLluvia ? "bg-blue-950/40 border-blue-800 text-blue-400 animate-pulse" : "bg-black/40 border-zinc-900 text-zinc-400"}`}>
								{tieneLluvia ? t("weather.water_detected", "⚠️ ADVERTENCIA: DETECCIÓN DE AGUA ACTIVA") : t("weather.track_dry", "✓ MONITOREO AMBIENTAL: PISTA SECA")}
							</div>
						</div>
					) : (
						<div className="bg-black/50 border border-zinc-800/80 rounded-xl p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-2.5 my-2">
							<span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[10px] font-bold uppercase tracking-widest">
								<span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
								{language === "en" ? "METEOROLOGY STANDBY" : language === "pt" ? "METEOROLOGIA EM ESPERA" : "METEOROLOGÍA EN ESPERA"}
							</span>
							<p className="text-xs text-zinc-300 font-sans leading-relaxed">
								{language === "en"
									? "No official F1 session is currently running on track. Live FIA track temperature, wind and rain telemetry will activate automatically when the next session begins."
									: language === "pt"
									? "Nenhuma sessão oficial da F1 está em andamento na pista. A telemetria meteorológica FIA (pista, ar, vento e chuva) será ativada automaticamente ao iniciar a próxima sessão."
									: "No hay ninguna sesión oficial en pista en este momento. Los sensores meteorológicos FIA (temperatura de asfalto, aire, viento y lluvia) se activarán automáticamente al iniciar la próxima sesión."}
							</p>
						</div>
					)}
				</div>

				<div className={`text-[10px] sm:text-[11px] font-bold tracking-wider border border-zinc-900 py-2 sm:py-2.5 rounded-lg bg-black/40 shadow-inner text-center mt-3 px-2 break-words ${isLiveSessionRunning ? "text-emerald-400" : "text-amber-400/90"}`}>
					● {estadoPistaMensaje}
				</div>
			</div>

			{/* 🖥️ MONITOR DEL PITWALL: INFORME DE DIRECCIÓN DE CARRERA */}
			<div className="md:col-span-12 md:row-span-2 bg-[#07080a] border border-zinc-900 rounded-xl p-4 flex flex-col justify-between shadow-2xl">
				<div className="text-xs text-[#00A19B] font-bold tracking-wider border-b border-zinc-900 pb-2 mb-2 flex justify-between items-center">
					<span>// REGISTRO_DE_INCIDENTES_FIA // RACE_CONTROL_FEED</span>
					<span className="text-[11px] text-zinc-600 uppercase tracking-widest font-bold">{t("weather.auto_update", "Actualización Automática")}</span>
				</div>
				
				<div className="flex-1 flex flex-col justify-center space-y-2 overflow-hidden">
					{ultimosMensajes.length > 0 ? (
						ultimosMensajes.map((msg, idx) => {
							const msgAny = msg as any;
							const marcaTiempo = msgAny.Time || msgAny.Utc || "00:00:00";
							
							return (
								<div key={idx} className="flex items-center gap-4 text-xs font-mono bg-black/50 border border-zinc-900/80 px-3 py-2 rounded-lg transition duration-200 hover:border-zinc-800">
									<span className="text-amber-500 font-bold bg-zinc-900 px-2 py-0.5 rounded border border-zinc-800 shadow-inner">[{marcaTiempo}]</span>
									<span className="text-zinc-500 font-bold uppercase tracking-wider text-[11px]">{t("weather.category_label", "Categoría:")} {msgAny.Category ?? "GENERAL"}</span>
									<span className="text-zinc-200 flex-1 font-sans font-semibold tracking-wide border-l border-zinc-800 pl-4">{msgAny.Message ?? ""}</span>
								</div>
							);
						})
					) : (
						<div className="text-center text-zinc-500 text-xs py-4 uppercase tracking-widest font-mono">
							{isSimActive
								? t("weather.monitoring_active_mexico", "Monitoreo meteorológico oficial FIA activo para el Gran Premio de la Ciudad de México. Sin incidentes en pista.")
								: t("weather.monitoring_active_gp", "Monitoreo meteorológico oficial FIA activo para {gpName}. Sin incidentes en pista.").replace("{gpName}", translateGpName(nextCal.raceName, language))}
						</div>
					)}
				</div>
			</div>

		</div>
	);
}
