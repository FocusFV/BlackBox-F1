import { translateSessionName, getCountryCodeForGp } from "./f1Translations";
import {
	getActiveCalendarSync,
	getActiveSeason,
	getCalendarForSeasonSync,
	type CalendarRaceEntry,
} from "./seasonCalendar";

export type { CalendarRaceEntry };

export interface ScheduleSession {
	name: string;
	start: number; // ms
	end: number;   // ms
}

export interface SessionStatusResult {
	isLiveWindow: boolean;
	activeSessionName: string | null;
	nextSessionName: string | null;
	nextSessionStart: number | null;
}

// 🏎️ Parser seguro de fechas ISO/UTC
export function parseDateToMs(dateStr?: string, timeStr?: string): number | null {
	if (!dateStr) return null;
	const cleanTime = (timeStr || "12:00:00Z").trim();
	const cleanTimeZ = cleanTime.endsWith("Z") ? cleanTime : `${cleanTime}Z`;
	const fullStr = `${dateStr.trim()}T${cleanTimeZ}`;
	const timestamp = new Date(fullStr).getTime();
	return isNaN(timestamp) ? null : timestamp;
}

function extractSessionsFromRaces(races: any[], now: number = Date.now()): ScheduleSession[] {
	for (const race of races) {
		const raceStart = parseDateToMs(race.date, race.time);
		if (!raceStart) continue;

		const raceEnd = raceStart + 3.5 * 3600 * 1000; // ~3h30m de carrera (con margen de bandera roja y lluvia)

		// Si el fin de semana está en curso o es el próximo
		if (raceEnd >= now - 12 * 3600 * 1000) {
			const sessions: ScheduleSession[] = [];

			if (race.isPreSeasonTesting && Array.isArray(race.TestingSessions) && race.TestingSessions.length > 0) {
				for (const ts of race.TestingSessions) {
					const start = parseDateToMs(ts.date, ts.time);
					const explicitEnd = ts.endDate ? parseDateToMs(ts.endDate, ts.endTime || ts.time) : null;
					if (start) {
						sessions.push({
							name: ts.name || "Tests Pretemporada",
							start,
							end: explicitEnd && explicitEnd > start ? explicitEnd : start + 8 * 3600 * 1000,
						});
					}
				}
				sessions.sort((a, b) => a.start - b.start);
				return sessions;
			}

			const sessionDefs = [
				{ key: "FirstPractice", name: "Práctica 1", dur: 2 },
				{ key: "SecondPractice", name: "Práctica 2", dur: 2 },
				{ key: "ThirdPractice", name: "Práctica 3", dur: 2 },
				{ key: "SprintQualifying", name: "Sprint Shootout", dur: 2 },
				{ key: "Sprint", name: "Carrera Sprint", dur: 2 },
				{ key: "Qualifying", name: "Clasificación", dur: 3 },
			];

			for (const def of sessionDefs) {
				if (race[def.key]) {
					const start = parseDateToMs(race[def.key].date, race[def.key].time);
					if (start) {
						sessions.push({
							name: def.name,
							start,
							end: start + def.dur * 3600 * 1000,
						});
					}
				}
			}

			sessions.push({
				name: "Gran Premio (Carrera)",
				start: raceStart,
				end: raceEnd,
			});

			sessions.sort((a, b) => a.start - b.start);
			return sessions;
		}
	}
	return [];
}

// 📡 Obtiene todas las sesiones del fin de semana actual/próximo
export async function getUpcomingSessions(): Promise<ScheduleSession[]> {
	try {
		// 1. Intentamos consultar la API interna o Next.js API
		const apiUrl = process.env.NEXT_PUBLIC_API_URL || "";
		if (apiUrl) {
			const res = await fetch(`${apiUrl}/api/schedule`, { next: { revalidate: 600 } }).catch(() => null);
			if (res && res.ok) {
				const rounds = await res.json();
				if (Array.isArray(rounds) && rounds.length > 0) {
					const now = Date.now();
					// Buscamos la ronda que no esté finalizada o la más próxima
					const activeRound = rounds.find((r: any) => new Date(r.end).getTime() >= now - 3600000) || rounds[0];
					if (activeRound && Array.isArray(activeRound.sessions)) {
						return activeRound.sessions
							.map((s: any) => ({
								name: translateSessionName(s.kind || s.name || "Sesión Oficial"),
								start: new Date(s.start).getTime(),
								end: new Date(s.end).getTime(),
							}))
							.filter((s: ScheduleSession) => !isNaN(s.start) && !isNaN(s.end));
					}
				}
			}
		}

		// 2. Calendario inteligente propio (OpenF1 + fallback local)
		const calRes = await fetch(`/api/calendar?season=${getActiveSeason()}`, {
			next: { revalidate: 1800 },
		}).catch(() => null);

		if (calRes && calRes.ok) {
			const data = await calRes.json();
			const races = data?.races || [];
			const parsed = extractSessionsFromRaces(races);
			if (parsed.length > 0) return parsed;
		}

		// 3. Fallback resiliente con Jolpica / Ergast
		const ergastRes = await fetch(`https://api.jolpi.ca/ergast/f1/${getActiveSeason()}.json`, {
			next: { revalidate: 3600 },
		}).catch(() => null);

		if (ergastRes && ergastRes.ok) {
			const data = await ergastRes.json();
			const races = data?.MRData?.RaceTable?.Races || [];
			const parsed = extractSessionsFromRaces(races);
			if (parsed.length > 0) return parsed;
		}
	} catch (e) {
		console.error("Error obteniendo calendario de sesiones:", e);
	}

	// 4. Fallback local desde el calendario oficial activo
	return extractSessionsFromRaces(getActiveCalendarSync() as any[]);
}

// ⏱️ Evalúa si en este instante hay alguna sesión activa o cuál es la próxima
export function evaluateSessionStatus(
	sessions: ScheduleSession[],
	preWindowMs: number = 15 * 60 * 1000
): SessionStatusResult {
	const now = Date.now();
	const POST_WINDOW = 45 * 60 * 1000; // 45m de margen post-sesión para celebrar y ver entrevistas

	// 🟢 1. ¿Hay alguna sesión cuya ventana esté activa ahora? (desde preWindowMs antes hasta el final + 15m)
	const active = sessions.find((s) => now >= s.start - preWindowMs && now <= s.end + POST_WINDOW);

	if (active) {
		return {
			isLiveWindow: true,
			activeSessionName: translateSessionName(active.name),
			nextSessionName: null,
			nextSessionStart: null,
		};
	}

	// ⏳ 2. Si no hay sesión activa, buscamos la siguiente
	const upcoming = sessions.find((s) => s.start > now);
	if (upcoming) {
		return {
			isLiveWindow: false,
			activeSessionName: null,
			nextSessionName: translateSessionName(upcoming.name),
			nextSessionStart: upcoming.start,
		};
	}

	return {
		isLiveWindow: false,
		activeSessionName: null,
		nextSessionName: null,
		nextSessionStart: null,
	};
}

// ⏳ Da formato amigable a la cuenta regresiva hasta un timestamp en ms
export function formatCountdown(targetMs: number | null): string {
	if (!targetMs) return "";
	const diff = targetMs - Date.now();
	if (diff <= 0) return "¡Iniciando ahora!";

	const hours = Math.floor(diff / (1000 * 60 * 60));
	const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
	const days = Math.floor(hours / 24);

	if (days > 1) {
		return `${days}d ${hours % 24}h`;
	}
	if (hours > 0) {
		return `${hours.toString().padStart(2, "0")}h ${minutes.toString().padStart(2, "0")}m`;
	}
	const seconds = Math.floor((diff % (1000 * 60)) / 1000);
	return `${minutes.toString().padStart(2, "0")}m ${seconds.toString().padStart(2, "0")}s`;
}

// 🧠 Contexto inteligente de Fin de Semana vs Entre Semana para ParcFerme y YouTube
export interface SmartGpContext {
	isWeekendActive: boolean; // ¿Estamos entre miércoles noche previo y domingo/lunes madrugada del GP?
	round: number;            // Número de ronda activa o última completada
	raceName: string;         // Nombre del GP (ej: "Mexico City Grand Prix")
	country: string;          // País (ej: "Mexico")
	countryCode: string;      // Código para bandera (ej: "mex")
	circuitId: string;        // Identificador del circuito en calendario (ej: "yas_marina")
	circuitName: string;      // Nombre oficial del trazado (ej: "Yas Marina Circuit")
	location: string;         // Ciudad / localidad (ej: "Abu Dhabi")
	lat?: number;             // Latitud oficial del circuito
	lon?: number;             // Longitud oficial del circuito
	stage: "PRE_WEEKEND" | "FRIDAY" | "SATURDAY" | "SUNDAY" | "POST_RACE" | "OFF_WEEK";
	defaultTab: "FP1" | "FP2" | "FP3" | "QUALY" | "SPRINT" | "SQ" | "RACE";
	availableTabs: ("FP1" | "FP2" | "FP3" | "QUALY" | "SPRINT" | "SQ" | "RACE")[];
	hasSprint: boolean;
	raceDate: string;         // YYYY-MM-DD
	raceTime?: string;        // HH:MM:SSZ
	firstPracticeDate: string;// YYYY-MM-DD
}

function getCalendarMetaForRace(race: any) {
	const activeCalendar = getActiveCalendarSync();
	const calMatch = activeCalendar.find(
		(c) => String(c.round) === String(race?.round) || (race?.date && c.date === race.date)
	);
	const circuit = race?.Circuit || calMatch?.Circuit || {};
	const loc = circuit.Location || calMatch?.Circuit?.Location || {};
	const latNum = loc.lat ? parseFloat(loc.lat) : NaN;
	const lonNum = loc.long ? parseFloat(loc.long) : NaN;
	return {
		calMatch,
		circuitId: circuit.circuitId || calMatch?.Circuit?.circuitId || "",
		circuitName: circuit.circuitName || calMatch?.Circuit?.circuitName || "",
		location: loc.locality || calMatch?.Circuit?.Location?.locality || "",
		country: loc.country || calMatch?.Circuit?.Location?.country || "",
		lat: Number.isFinite(latNum) ? latNum : undefined,
		lon: Number.isFinite(lonNum) ? lonNum : undefined,
	};
}

function resolveSmartGpContextFromRaces(races: any[], now: number = Date.now()): SmartGpContext | null {
	if (!Array.isArray(races) || races.length === 0) return null;

	// 1. Buscamos si estamos dentro de un fin de semana de GP en curso (desde el inicio de FP1 hasta el cierre del domingo/lunes)
	for (const race of races) {
		const fp1Date = race.FirstPractice?.date || race.date;
		const fp1Start = parseDateToMs(race.FirstPractice?.date, race.FirstPractice?.time) || new Date(`${fp1Date}T12:00:00Z`).getTime();
		const weekendStart = fp1Start;
		const raceStart = parseDateToMs(race.date, race.time || "14:00:00Z");
		const weekendEnd = (raceStart || new Date(`${race.date}T23:59:59Z`).getTime()) + 14 * 3600 * 1000;

		if (now >= weekendStart && now <= weekendEnd) {
			const satSession = race.ThirdPractice || race.Sprint || race.Qualifying;
			const satDate = satSession?.date || race.date;
			const satStart = new Date(`${satDate}T00:00:00Z`).getTime();
			const sunStart = new Date(`${race.date}T00:00:00Z`).getTime();

			const calMatch = (getActiveCalendarSync() as any[]).find((c: any) => String(c.round) === String(race.round));
			const hasSprint = Boolean(
				race.Sprint ||
				race.SprintQualifying ||
				race.SprintShootout ||
				(Array.isArray(race.SprintResults) && race.SprintResults.length > 0) ||
				calMatch?.Sprint ||
				calMatch?.SprintQualifying
			);

			const fp2Start = parseDateToMs(race.SecondPractice?.date, race.SecondPractice?.time) || fp1Start + 4 * 3600 * 1000;
			const fp3Start = parseDateToMs(race.ThirdPractice?.date, race.ThirdPractice?.time) || fp2Start + 20 * 3600 * 1000;
			const sqStart = parseDateToMs(race.SprintQualifying?.date, race.SprintQualifying?.time) ||
				parseDateToMs(race.SprintShootout?.date, race.SprintShootout?.time) || fp1Start + 4 * 3600 * 1000;
			const sprintStart = parseDateToMs(race.Sprint?.date, race.Sprint?.time) || fp3Start;
			const qualyStart = parseDateToMs(race.Qualifying?.date, race.Qualifying?.time) || fp3Start + 3.5 * 3600 * 1000;
			const raceStartMs = raceStart || qualyStart + 24 * 3600 * 1000;

			const availableTabs: ("FP1" | "FP2" | "FP3" | "QUALY" | "SPRINT" | "SQ" | "RACE")[] = [];

			if (now >= fp1Start + 55 * 60 * 1000) availableTabs.push("FP1");

			if (hasSprint) {
				if (now >= sqStart + 44 * 60 * 1000) availableTabs.push("SQ");
				if (now >= sprintStart + 40 * 60 * 1000) availableTabs.push("SPRINT");
			} else {
				if (now >= fp2Start + 55 * 60 * 1000) availableTabs.push("FP2");
				if (now >= fp3Start + 55 * 60 * 1000) availableTabs.push("FP3");
			}

			if (now >= qualyStart + 55 * 60 * 1000) availableTabs.push("QUALY");
			if (now >= raceStartMs + 90 * 60 * 1000) availableTabs.push("RACE");

			if (availableTabs.length === 0) {
				availableTabs.push("FP1");
			}

			let stage: "PRE_WEEKEND" | "FRIDAY" | "SATURDAY" | "SUNDAY" | "POST_RACE" = "SUNDAY";
			if (now < fp1Start) {
				stage = "PRE_WEEKEND";
			} else if (now < satStart) {
				stage = "FRIDAY";
			} else if (now < sunStart) {
				stage = "SATURDAY";
			} else if (now < raceStartMs + 90 * 60 * 1000) {
				stage = "SUNDAY";
			} else {
				stage = "POST_RACE";
			}

			const defaultTab = availableTabs[availableTabs.length - 1];
			const meta = getCalendarMetaForRace(race);

			return {
				isWeekendActive: true,
				round: parseInt(race.round, 10),
				raceName: race.raceName,
				country: meta.country,
				countryCode: getCountryCodeForGp(race.raceName, meta.country) || "",
				circuitId: meta.circuitId,
				circuitName: meta.circuitName,
				location: meta.location,
				lat: meta.lat,
				lon: meta.lon,
				stage,
				defaultTab,
				availableTabs,
				hasSprint,
				raceDate: race.date,
				raceTime: race.time || calMatch?.time,
				firstPracticeDate: fp1Date,
			};
		}
	}

	// 2. Si no es fin de semana de GP (lunes a miércoles entre carreras), buscamos la última carrera completada
	let lastCompleted = races[0];
	for (const race of races) {
		const raceStart = parseDateToMs(race.date, race.time || "14:00:00Z");
		if (raceStart && raceStart <= now) {
			lastCompleted = race;
		}
	}

	if (lastCompleted) {
		const calMatch = (getActiveCalendarSync() as any[]).find((c: any) => String(c.round) === String(lastCompleted.round));
		const meta = getCalendarMetaForRace(lastCompleted);
		const isSprint = Boolean(
			lastCompleted.Sprint ||
			lastCompleted.SprintQualifying ||
			(Array.isArray(lastCompleted.SprintResults) && lastCompleted.SprintResults.length > 0) ||
			calMatch?.Sprint ||
			calMatch?.SprintQualifying
		);
		const allTabs: ("FP1" | "FP2" | "FP3" | "QUALY" | "SPRINT" | "SQ" | "RACE")[] = isSprint
			? ["FP1", "SQ", "SPRINT", "QUALY", "RACE"]
			: ["FP1", "FP2", "FP3", "QUALY", "RACE"];

		return {
			isWeekendActive: false,
			round: parseInt(lastCompleted.round, 10),
			raceName: lastCompleted.raceName,
			country: meta.country,
			countryCode: getCountryCodeForGp(lastCompleted.raceName, meta.country) || "",
			circuitId: meta.circuitId,
			circuitName: meta.circuitName,
			location: meta.location,
			lat: meta.lat,
			lon: meta.lon,
			stage: "OFF_WEEK",
			defaultTab: "RACE",
			availableTabs: allTabs,
			hasSprint: isSprint,
			raceDate: lastCompleted.date,
			raceTime: lastCompleted.time || calMatch?.time,
			firstPracticeDate: lastCompleted.FirstPractice?.date || lastCompleted.date,
		};
	}

	return null;
}

export function getCalendarGpContextSync(now: number = Date.now()): SmartGpContext {
	const activeCalendar = getActiveCalendarSync(now);
	const resolved = resolveSmartGpContextFromRaces(activeCalendar as any[], now);
	if (resolved) return resolved;

	const firstRace = (activeCalendar as any[])[0];
	const meta = getCalendarMetaForRace(firstRace);
	return {
		isWeekendActive: false,
		round: parseInt(firstRace?.round || "1", 10),
		raceName: firstRace?.raceName || "Formula 1 Grand Prix",
		country: meta.country,
		countryCode: getCountryCodeForGp(firstRace?.raceName, meta.country) || "",
		circuitId: meta.circuitId,
		circuitName: meta.circuitName,
		location: meta.location,
		lat: meta.lat,
		lon: meta.lon,
		stage: "OFF_WEEK",
		defaultTab: "RACE",
		availableTabs: ["FP1", "FP2", "FP3", "QUALY", "RACE"],
		hasSprint: false,
		raceDate: firstRace?.date || "",
		raceTime: firstRace?.time,
		firstPracticeDate: firstRace?.FirstPractice?.date || firstRace?.date || "",
	};
}

export function getNextCalendarSessionSync(now: number = Date.now()): {
	round: number;
	isPreSeasonTesting?: boolean;
	raceName: string;
	country: string;
	countryCode: string;
	circuitId: string;
	circuitName: string;
	location: string;
	raceDate: string;
	firstPracticeDate: string;
	lat?: number;
	lon?: number;
	sessionName: string;
	targetDate: Date | null;
} {
	const races = getActiveCalendarSync(now) as any[];
	for (const race of races) {
		const raceStart = parseDateToMs(race.date, race.time || "14:00:00Z");
		if (!raceStart) continue;
		const isTesting = Boolean(race.isPreSeasonTesting || /pre-season|testing/i.test(race.raceName || ""));
		const raceEnd = isTesting ? raceStart + 8 * 3600 * 1000 : raceStart + 3 * 3600 * 1000;
		if (raceEnd < now) continue;

		const candidateDefs = isTesting && Array.isArray(race.TestingSessions) && race.TestingSessions.length > 0
			? race.TestingSessions.map((ts: any) => ({
					name: ts.name || "Tests Pretemporada",
					ms: parseDateToMs(ts.date, ts.time),
			  }))
					.filter((s: any): s is { name: string; ms: number } => s.ms !== null)
					.sort((a: any, b: any) => a.ms - b.ms)
			: [
					{ name: "Práctica 1", ms: parseDateToMs(race.FirstPractice?.date, race.FirstPractice?.time) },
					{ name: "Práctica 2", ms: parseDateToMs(race.SecondPractice?.date, race.SecondPractice?.time) },
					{ name: "Práctica 3", ms: parseDateToMs(race.ThirdPractice?.date, race.ThirdPractice?.time) },
					{
						name: "Sprint Shootout",
						ms: parseDateToMs(
							race.SprintQualifying?.date || race.SprintShootout?.date,
							race.SprintQualifying?.time || race.SprintShootout?.time
						),
					},
					{ name: "Carrera Sprint", ms: parseDateToMs(race.Sprint?.date, race.Sprint?.time) },
					{ name: "Clasificación", ms: parseDateToMs(race.Qualifying?.date, race.Qualifying?.time) },
					{ name: "Gran Premio (Carrera)", ms: raceStart },
			  ]
					.filter((s): s is { name: string; ms: number } => s.ms !== null)
					.sort((a, b) => a.ms - b.ms);

		const upcoming = candidateDefs.find((s: { name: string; ms: number }) => s.ms > now) || candidateDefs[candidateDefs.length - 1];
		const meta = getCalendarMetaForRace(race);
		return {
			round: parseInt(race.round, 10) || 0,
			isPreSeasonTesting: isTesting || undefined,
			raceName: race.raceName,
			country: meta.country,
			countryCode: getCountryCodeForGp(race.raceName, meta.country) || "",
			circuitId: meta.circuitId,
			circuitName: meta.circuitName,
			location: meta.location,
			raceDate: race.date || "",
			firstPracticeDate: race.FirstPractice?.date || race.date || "",
			lat: meta.lat,
			lon: meta.lon,
			sessionName: upcoming?.name || (isTesting ? "Day 1" : "Práctica 1"),
			targetDate: upcoming ? new Date(upcoming.ms) : null,
		};
	}

	const lastRace = races[races.length - 1];
	const meta = getCalendarMetaForRace(lastRace);
	return {
		round: parseInt(lastRace?.round, 10) || races.length,
		isPreSeasonTesting: Boolean(lastRace?.isPreSeasonTesting) || undefined,
		raceName: lastRace?.raceName || "Formula 1 Grand Prix",
		country: meta.country,
		countryCode: getCountryCodeForGp(lastRace?.raceName, meta.country) || "",
		circuitId: meta.circuitId,
		circuitName: meta.circuitName,
		location: meta.location,
		raceDate: lastRace?.date || "",
		firstPracticeDate: lastRace?.FirstPractice?.date || lastRace?.date || "",
		lat: meta.lat,
		lon: meta.lon,
		sessionName: "Gran Premio (Carrera)",
		targetDate: null,
	};
}

function hasToken(haystack: string, needle: string): boolean {
	if (!haystack || !needle) return false;
	const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	return new RegExp(`(?:^|[^a-z0-9áéíóúãõñç])${escaped}(?:$|[^a-z0-9áéíóúãõñç])`, "i").test(haystack);
}

export function findCalendarRound(options?: {
	date?: string | null;
	gpName?: string | null;
	now?: number;
}): CalendarRaceEntry {
	const cleanDate = options?.date?.trim();
	const dateYearMatch = cleanDate?.match(/^(\d{4})-/);
	const races = dateYearMatch
		? getCalendarForSeasonSync(parseInt(dateYearMatch[1], 10))
		: getActiveCalendarSync(options?.now ?? Date.now());

	if (cleanDate) {
		const byExactDate = races.find(
			(r) =>
				r.date === cleanDate ||
				r.FirstPractice?.date === cleanDate ||
				r.SecondPractice?.date === cleanDate ||
				r.ThirdPractice?.date === cleanDate ||
				r.Qualifying?.date === cleanDate ||
				r.Sprint?.date === cleanDate ||
				r.SprintQualifying?.date === cleanDate ||
				r.TestingSessions?.some((ts) => ts.date === cleanDate)
		);
		if (byExactDate) return byExactDate;

		const targetMs = new Date(`${cleanDate}T12:00:00Z`).getTime();
		if (!isNaN(targetMs)) {
			const byRange = races.find((r) => {
				const fp1Str = r.FirstPractice?.date || r.date;
				const fp1Ms = new Date(`${fp1Str}T00:00:00Z`).getTime();
				const raceMs = new Date(`${r.date}T23:59:59Z`).getTime();
				return targetMs >= fp1Ms - 2 * 86400000 && targetMs <= raceMs + 2 * 86400000;
			});
			if (byRange) return byRange;
		}
	}

	const cleanGp = options?.gpName?.toLowerCase().trim();
	if (cleanGp) {
		// 1. Coincidencia exacta por nombre de carrera primero
		const byExactName = races.find((r) => r.raceName.toLowerCase() === cleanGp);
		if (byExactName) return byExactName;

		// 2. Coincidencia por tokens completos (evita que cId "spa" haga match con "spanish grand prix")
		const byName = races.find((r) => {
			const rName = r.raceName.toLowerCase();
			const loc = (r.Circuit?.Location?.locality || "").toLowerCase();
			const country = (r.Circuit?.Location?.country || "").toLowerCase();
			const cId = (r.Circuit?.circuitId || "").toLowerCase();
			return (
				cleanGp.includes(rName) ||
				rName.includes(cleanGp) ||
				(loc && hasToken(cleanGp, loc)) ||
				(country && hasToken(cleanGp, country)) ||
				(cId && hasToken(cleanGp, cId)) ||
				(cleanGp.includes("abu dabi") && rName.includes("abu dhabi")) ||
				(cleanGp.includes("baréin") && rName.includes("bahrain")) ||
				(cleanGp.includes("españa") && (rName.includes("spain") || rName.includes("spanish"))) ||
				(cleanGp.includes("países bajos") && rName.includes("dutch")) ||
				(cleanGp.includes("reino unido") && rName.includes("british")) ||
				(cleanGp.includes("estados unidos") && rName.includes("united states")) ||
				(cleanGp.includes("ciudad de méxico") && rName.includes("mexico")) ||
				(cleanGp.includes("portugal") && rName.includes("portuguese")) ||
				(cleanGp.includes("portim") && (rName.includes("portuguese") || cId.includes("portimao"))) ||
				(cleanGp.includes("turqu") && rName.includes("turkish")) ||
				(cleanGp.includes("estambul") && (rName.includes("turkish") || cId.includes("istanbul"))) ||
				(cleanGp.includes("madrid") && (rName.includes("spanish") || cId.includes("madring")))
			);
		});
		if (byName) return byName;
	}

	const ctx = getCalendarGpContextSync(options?.now ?? Date.now());
	return races.find((r) => String(r.round) === String(ctx.round)) || races[races.length - 1];
}

export async function getSmartGpContext(): Promise<SmartGpContext> {
	if (typeof window !== "undefined" && (
		sessionStorage.getItem("f1_pitwall_sim") === "active"
	)) {
		return {
			isWeekendActive: true,
			round: 20,
			raceName: "Mexico City Grand Prix",
			country: "Mexico",
			countryCode: "mex",
			circuitId: "rodriguez",
			circuitName: "Autódromo Hermanos Rodríguez",
			location: "Mexico City",
			lat: 19.4042,
			lon: -99.0907,
			stage: "SUNDAY",
			defaultTab: "RACE",
			availableTabs: ["FP1", "FP2", "FP3", "QUALY", "RACE"],
			hasSprint: false,
			raceDate: "2026-10-25",
			raceTime: "20:00:00Z",
			firstPracticeDate: "2026-10-23",
		};
	}

	try {
		const res = await fetch("https://api.jolpi.ca/ergast/f1/current.json", {
			next: { revalidate: 1800 },
		}).catch(() => null);

		if (res && res.ok) {
			const data = await res.json();
			const races: any[] = data?.MRData?.RaceTable?.Races || [];
			const resolved = resolveSmartGpContextFromRaces(races, Date.now());
			if (resolved) return resolved;
		}
	} catch (e) {
		console.error("Error resolviendo SmartGpContext:", e);
	}

	// Resolución automática desde el calendario oficial de la temporada
	return getCalendarGpContextSync(Date.now());
}
