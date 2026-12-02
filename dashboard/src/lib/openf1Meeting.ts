import { findCalendarRound, type CalendarRaceEntry } from "./sessionSchedule";

const SESSIONS_TTL_MS = 15 * 60 * 1000;

const sessionsCache = new Map<string, { timestamp: number; data: any[] }>();
const inFlightSessionFetches = new Map<string, Promise<any[]>>();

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

function sessionMatchesRoundWindow(session: any, round: CalendarRaceEntry): boolean {
	if (!session?.date_start) return false;
	const { startMs, endMs } = getRoundWindowMs(round);
	const sStart = new Date(session.date_start).getTime();
	return Number.isFinite(sStart) && sStart >= startMs && sStart <= endMs;
}

async function fetchSessionsCached(cacheKey: string, url: string): Promise<any[]> {
	const cached = sessionsCache.get(cacheKey);
	if (cached && Date.now() - cached.timestamp < SESSIONS_TTL_MS) {
		return cached.data;
	}
	const existing = inFlightSessionFetches.get(cacheKey);
	if (existing) return existing;

	const promise = (async () => {
		const res = await fetchOpenF1WithRetry(url, 2, 900);
		if (res?.ok) {
			const json = await res.json();
			if (Array.isArray(json)) {
				sessionsCache.set(cacheKey, { timestamp: Date.now(), data: json });
				return json;
			}
		}
		return [];
	})();

	inFlightSessionFetches.set(cacheKey, promise);
	try {
		return await promise;
	} finally {
		inFlightSessionFetches.delete(cacheKey);
	}
}

export interface ResolvedRoundSessions {
	round: CalendarRaceEntry;
	meetingKey: string | null;
	meeting: any | null;
	sessions: any[];
}

/**
 * Resuelve el meeting_key explícito y las sesiones en OpenF1 para una ronda del calendario
 * en una sola consulta a /v1/sessions (sin usar nunca `meeting_key=latest`).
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
	const rawExplicitKey = options?.meetingKey?.trim();
	const hasExplicitNumericKey = Boolean(rawExplicitKey && /^\d{1,6}$/.test(rawExplicitKey));

	// 1. Si el llamador pasó un meeting_key numérico explícito, obtenemos sus sesiones en 1 sola llamada y validamos ventana
	if (hasExplicitNumericKey && rawExplicitKey) {
		const explicitSessions = await fetchSessionsCached(
			`mk_${rawExplicitKey}`,
			`https://api.openf1.org/v1/sessions?meeting_key=${rawExplicitKey}`
		);
		const matchesTargetRound =
			explicitSessions.length === 0 ||
			(!options?.date && !options?.gpName) ||
			explicitSessions.some((s) => sessionMatchesRoundWindow(s, round));

		if (matchesTargetRound && explicitSessions.length > 0) {
			return {
				round,
				meetingKey: rawExplicitKey,
				meeting: explicitSessions[0] || null,
				sessions: explicitSessions,
			};
		}
	}

	// 2. Consulta directa a /v1/sessions acotada a la ventana exacta del fin de semana de calendar2026.json (1 sola llamada)
	const { startMs, endMs } = getRoundWindowMs(round);
	const minDate = new Date(startMs).toISOString().split("T")[0];
	const maxDate = new Date(endMs).toISOString().split("T")[0];
	const windowSessions = await fetchSessionsCached(
		`window_${minDate}_${maxDate}`,
		`https://api.openf1.org/v1/sessions?date_start>=${minDate}&date_start<=${maxDate}`
	);

	if (windowSessions.length > 0) {
		const derivedKey = windowSessions[0]?.meeting_key ? String(windowSessions[0].meeting_key) : null;
		return {
			round,
			meetingKey: derivedKey,
			meeting: windowSessions[0] || null,
			sessions: windowSessions,
		};
	}

	return {
		round,
		meetingKey: null,
		meeting: null,
		sessions: [],
	};
}
