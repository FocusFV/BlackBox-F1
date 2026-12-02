import { findCalendarRound, type CalendarRaceEntry } from "./sessionSchedule";

const MEETINGS_TTL_MS = 15 * 60 * 1000;
const SESSIONS_TTL_MS = 15 * 60 * 1000;

const meetingsByYearCache = new Map<string, { timestamp: number; data: any[] }>();
const sessionsByMeetingCache = new Map<string, { timestamp: number; data: any[] }>();

export async function fetchOpenF1WithRetry(
	url: string,
	retries: number = 2,
	revalidateSeconds: number = 900
): Promise<Response | null> {
	for (let attempt = 0; attempt <= retries; attempt++) {
		const controller = new AbortController();
		const timeoutId = setTimeout(() => controller.abort(), 6500);
		try {
			const res = await fetch(url, {
				headers: {
					"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) BlackboxF1/4.1",
					Accept: "application/json",
				},
				signal: controller.signal,
				next: { revalidate: revalidateSeconds },
			});
			clearTimeout(timeoutId);
			if (res.ok) return res;
			if ((res.status === 429 || res.status >= 500) && attempt < retries) {
				await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
				continue;
			}
			return res;
		} catch {
			clearTimeout(timeoutId);
			if (attempt < retries) {
				await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
				continue;
			}
			return null;
		}
	}
	return null;
}

function getRoundWindowMs(round: CalendarRaceEntry): { startMs: number; endMs: number } {
	const fp1Str = round.FirstPractice?.date || round.date;
	const fp1Ms = new Date(`${fp1Str}T00:00:00Z`).getTime();
	const raceMs = new Date(`${round.date}T23:59:59Z`).getTime();
	return {
		startMs: fp1Ms - 2 * 86400000,
		endMs: raceMs + 2 * 86400000,
	};
}

function meetingMatchesRound(meeting: any, round: CalendarRaceEntry): boolean {
	if (!meeting) return false;
	const { startMs, endMs } = getRoundWindowMs(round);
	const mStart = meeting.date_start ? new Date(meeting.date_start).getTime() : NaN;
	if (!Number.isFinite(mStart)) return false;
	return mStart >= startMs && mStart <= endMs;
}

function scoreMeetingAgainstRound(meeting: any, round: CalendarRaceEntry): number {
	let score = 0;
	if (meetingMatchesRound(meeting, round)) score += 10;
	const mName = String(meeting?.meeting_name || "").toLowerCase();
	const mCountry = String(meeting?.country_name || "").toLowerCase();
	const mLocation = String(meeting?.location || "").toLowerCase();
	const mCircuit = String(meeting?.circuit_short_name || "").toLowerCase();

	const rName = round.raceName.toLowerCase();
	const rCountry = (round.Circuit?.Location?.country || "").toLowerCase();
	const rLocation = (round.Circuit?.Location?.locality || "").toLowerCase();
	const rCircuit = (round.Circuit?.circuitName || "").toLowerCase();

	if (rName && (mName.includes(rName) || rName.includes(mName))) score += 5;
	if (rLocation && (mLocation.includes(rLocation) || rLocation.includes(mLocation))) score += 4;
	if (rCountry && (mCountry.includes(rCountry) || rCountry.includes(mCountry))) score += 3;
	if (rCircuit && mCircuit && (rCircuit.includes(mCircuit) || mCircuit.includes(rCircuit))) score += 2;
	return score;
}

async function getMeetingsForYear(year: string): Promise<any[]> {
	const cached = meetingsByYearCache.get(year);
	if (cached && Date.now() - cached.timestamp < MEETINGS_TTL_MS) {
		return cached.data;
	}
	const res = await fetchOpenF1WithRetry(`https://api.openf1.org/v1/meetings?year=${year}`, 2, 900);
	if (res?.ok) {
		const json = await res.json();
		if (Array.isArray(json)) {
			meetingsByYearCache.set(year, { timestamp: Date.now(), data: json });
			return json;
		}
	}
	return [];
}

export interface ResolvedRoundSessions {
	round: CalendarRaceEntry;
	meetingKey: string | null;
	meeting: any | null;
	sessions: any[];
}

/**
 * Resuelve el meeting_key explícito y las sesiones en OpenF1 para una ronda del calendario
 * (sin usar nunca `meeting_key=latest`, evitando devolver sesiones de carreras pasadas).
 */
export async function resolveOpenF1SessionsForRound(options?: {
	meetingKey?: string | null;
	date?: string | null;
	gpName?: string | null;
}): Promise<ResolvedRoundSessions> {
	const round = findCalendarRound({
		date: options?.date,
		gpName: options?.gpName,
	});
	const year = (round.date || "2026").slice(0, 4);
	const rawExplicitKey = options?.meetingKey?.trim();
	const hasExplicitNumericKey = Boolean(rawExplicitKey && /^\d{1,6}$/.test(rawExplicitKey));

	const meetings = await getMeetingsForYear(year);

	// 1. Si el llamador pasó un meeting_key numérico explícito, validamos que pertenezca a la ronda objetivo
	if (hasExplicitNumericKey && rawExplicitKey) {
		let explicitMeeting = meetings.find((m) => String(m.meeting_key) === rawExplicitKey) || null;
		if (!explicitMeeting) {
			const mRes = await fetchOpenF1WithRetry(
				`https://api.openf1.org/v1/meetings?meeting_key=${rawExplicitKey}`,
				1,
				900
			);
			if (mRes?.ok) {
				const arr = await mRes.json();
				if (Array.isArray(arr) && arr.length > 0) explicitMeeting = arr[0];
			}
		}

		// Si no se especificó fecha ni gp_name, o si el meeting coincide con la ventana de fechas de la ronda, lo aceptamos
		const matchesTargetRound =
			!explicitMeeting ||
			(!options?.date && !options?.gpName) ||
			meetingMatchesRound(explicitMeeting, round);

		if (matchesTargetRound) {
			const sessions = await fetchSessionsByMeetingKey(rawExplicitKey);
			return {
				round,
				meetingKey: rawExplicitKey,
				meeting: explicitMeeting,
				sessions,
			};
		}
	}

	// 2. Buscar explícitamente en la lista oficial de meetings de OpenF1 por ventana de fechas de calendar2026.json
	const matchingMeetings = meetings
		.filter((m) => meetingMatchesRound(m, round))
		.sort((a, b) => scoreMeetingAgainstRound(b, round) - scoreMeetingAgainstRound(a, round));

	const resolvedMeeting = matchingMeetings[0] || null;
	if (resolvedMeeting?.meeting_key) {
		const resolvedKey = String(resolvedMeeting.meeting_key);
		const sessions = await fetchSessionsByMeetingKey(resolvedKey);
		return {
			round,
			meetingKey: resolvedKey,
			meeting: resolvedMeeting,
			sessions,
		};
	}

	// 3. Último respaldo por ventana exacta de fechas en OpenF1 /v1/sessions (acotada únicamente al fin de semana de la ronda)
	const { startMs, endMs } = getRoundWindowMs(round);
	const minDate = new Date(startMs).toISOString().split("T")[0];
	const maxDate = new Date(endMs).toISOString().split("T")[0];
	const dateCacheKey = `window_${minDate}_${maxDate}`;
	const cachedWindow = sessionsByMeetingCache.get(dateCacheKey);
	let windowSessions: any[] = [];

	if (cachedWindow && Date.now() - cachedWindow.timestamp < SESSIONS_TTL_MS) {
		windowSessions = cachedWindow.data;
	} else {
		const dateRes = await fetchOpenF1WithRetry(
			`https://api.openf1.org/v1/sessions?date_start>=${minDate}&date_start<=${maxDate}`,
			1,
			900
		);
		if (dateRes?.ok) {
			const json = await dateRes.json();
			if (Array.isArray(json)) {
				windowSessions = json;
				sessionsByMeetingCache.set(dateCacheKey, { timestamp: Date.now(), data: json });
			}
		}
	}

	if (windowSessions.length > 0) {
		const derivedKey = windowSessions[0]?.meeting_key ? String(windowSessions[0].meeting_key) : null;
		return {
			round,
			meetingKey: derivedKey,
			meeting: null,
			sessions: windowSessions,
		};
	}

	// La ronda del calendario todavía no tiene meeting/sesiones en OpenF1 (ej. pre-sesión antes de que inicie el GP)
	return {
		round,
		meetingKey: null,
		meeting: null,
		sessions: [],
	};
}

async function fetchSessionsByMeetingKey(meetingKey: string): Promise<any[]> {
	const cached = sessionsByMeetingCache.get(meetingKey);
	if (cached && Date.now() - cached.timestamp < SESSIONS_TTL_MS) {
		return cached.data;
	}
	const res = await fetchOpenF1WithRetry(
		`https://api.openf1.org/v1/sessions?meeting_key=${meetingKey}`,
		2,
		900
	);
	if (res?.ok) {
		const json = await res.json();
		if (Array.isArray(json)) {
			sessionsByMeetingCache.set(meetingKey, { timestamp: Date.now(), data: json });
			return json;
		}
	}
	return [];
}
