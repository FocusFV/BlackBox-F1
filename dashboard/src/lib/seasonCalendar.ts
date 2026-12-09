import calendar2026 from "@/data/calendar2026.json";
import calendar2027 from "@/data/calendar2027.json";
import type { Round as RoundType, Session as SessionType } from "@/types/schedule.type";

export interface TestingSessionEntry {
	name: string;
	date: string;
	time?: string;
	endDate?: string;
	endTime?: string;
}

export interface CalendarRaceEntry {
	season?: string;
	round: string;
	meetingKey?: number;
	circuitKey?: number;
	isPreSeasonTesting?: boolean;
	raceName: string;
	date: string;
	time?: string;
	Circuit?: {
		circuitId?: string;
		circuitName?: string;
		Location?: {
			lat?: string;
			long?: string;
			locality?: string;
			country?: string;
		};
	};
	TestingSessions?: TestingSessionEntry[];
	FirstPractice?: { date?: string; time?: string };
	SecondPractice?: { date?: string; time?: string };
	ThirdPractice?: { date?: string; time?: string };
	SprintQualifying?: { date?: string; time?: string };
	SprintShootout?: { date?: string; time?: string };
	Sprint?: { date?: string; time?: string };
	Qualifying?: { date?: string; time?: string };
}

// Fin oficial de la última carrera de 2026 (Abu Dabi 2026-12-06 13:00Z + 48h de transición)
const SEASON_2026_ROLLOVER_MS = Date.parse("2026-12-08T13:00:00Z");

export function getActiveSeason(now: number = Date.now()): number {
	const currentYear = new Date(now).getUTCFullYear();
	if (currentYear >= 2027) return currentYear;
	if (now >= SEASON_2026_ROLLOVER_MS) return 2027;
	return 2026;
}

export const ACTIVE_SEASON = getActiveSeason();

export function getCalendarForSeasonSync(season: number): CalendarRaceEntry[] {
	if (season <= 2026) {
		return calendar2026 as CalendarRaceEntry[];
	}
	return calendar2027 as CalendarRaceEntry[];
}

export function getActiveCalendarSync(now: number = Date.now()): CalendarRaceEntry[] {
	return getCalendarForSeasonSync(getActiveSeason(now));
}

const COUNTRY_NAME_MAP: Record<string, string> = {
	Bahrain: "Bahrain",
	"Saudi Arabia": "Saudi Arabia",
	Australia: "Australia",
	Japan: "Japan",
	China: "China",
	"United States": "United States",
	USA: "United States",
	Canada: "Canada",
	Monaco: "Monaco",
	Portugal: "Portugal",
	Spain: "Spain",
	Austria: "Austria",
	"Great Britain": "Great Britain",
	"United Kingdom": "Great Britain",
	UK: "Great Britain",
	Hungary: "Hungary",
	Belgium: "Belgium",
	Netherlands: "Netherlands",
	Italy: "Italy",
	Azerbaijan: "Azerbaijan",
	Turkey: "Turkey",
	Singapore: "Singapore",
	Mexico: "Mexico",
	Brazil: "Brazil",
	Qatar: "Qatar",
	"Abu Dhabi": "United Arab Emirates",
	UAE: "United Arab Emirates",
	"United Arab Emirates": "United Arab Emirates",
	Malaysia: "Malaysia",
};

function toIsoMs(dateStr?: string, timeStr?: string): number {
	if (!dateStr) return NaN;
	const cleanTime = (timeStr || "12:00:00Z").trim();
	const withZ = cleanTime.endsWith("Z") ? cleanTime : `${cleanTime}Z`;
	return Date.parse(`${dateStr.trim()}T${withZ}`);
}

export function adaptCalendarEntriesToRounds(races: CalendarRaceEntry[], now: number = Date.now()): RoundType[] {
	return races
		.map((race) => {
			const sessions: SessionType[] = [];

			const addSession = (
				name: string,
				obj?: { date?: string; time?: string; endDate?: string; endTime?: string },
				durationHours: number = 1
			) => {
				if (!obj?.date) return;
				const startMs = toIsoMs(obj.date, obj.time);
				if (!Number.isFinite(startMs)) return;
				const explicitEndMs = obj.endDate ? toIsoMs(obj.endDate, obj.endTime || obj.time) : NaN;
				const endMs = Number.isFinite(explicitEndMs) && explicitEndMs > startMs
					? explicitEndMs
					: startMs + durationHours * 3600 * 1000;
				sessions.push({
					kind: name,
					start: new Date(startMs).toISOString(),
					end: new Date(endMs).toISOString(),
				});
			};

			const isTesting = Boolean(race.isPreSeasonTesting || /pre-season|testing/i.test(race.raceName || ""));

			if (isTesting && Array.isArray(race.TestingSessions) && race.TestingSessions.length > 0) {
				for (const ts of race.TestingSessions) {
					addSession(ts.name || "Testing", ts, 8);
				}
			} else {
				addSession("practice 1", race.FirstPractice, 1);
				addSession("practice 2", race.SecondPractice, 1);
				addSession("practice 3", race.ThirdPractice, 1);
				addSession("sprint qualification", race.SprintQualifying || race.SprintShootout, 0.75);
				addSession("sprint", race.Sprint, 1);
				addSession("qualifying", race.Qualifying, 1);

				const raceStartMs = toIsoMs(race.date, race.time || "14:00:00Z");
				if (Number.isFinite(raceStartMs)) {
					sessions.push({
						kind: "race",
						start: new Date(raceStartMs).toISOString(),
						end: new Date(raceStartMs + 2.5 * 3600 * 1000).toISOString(),
					});
				}
			}

			sessions.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

			const firstStart = sessions[0]?.start || new Date(toIsoMs(race.date, race.time || "12:00:00Z")).toISOString();
			const lastSessionEnd = sessions[sessions.length - 1]?.end || firstStart;
			const raceSession = sessions.find((s) => s.kind === "race");
			const endMs = raceSession
				? Date.parse(raceSession.end) + 6 * 3600 * 1000
				: Date.parse(lastSessionEnd) + 4 * 3600 * 1000;
			const isOver = Number.isFinite(endMs) && endMs < now;

			const countryRaw = race.Circuit?.Location?.country || "F1";
			const countryNormalized = COUNTRY_NAME_MAP[countryRaw] || countryRaw;

			return {
				name: race.raceName,
				countryName: countryNormalized,
				countryKey: null,
				roundNumber: parseInt(race.round, 10) || 0,
				meetingKey: race.meetingKey ?? (parseInt(race.round, 10) || 1),
				circuitKey: race.circuitKey,
				season: parseInt(race.season || String(ACTIVE_SEASON), 10) || ACTIVE_SEASON,
				isPreSeasonTesting: isTesting || undefined,
				start: firstStart,
				end: new Date(endMs).toISOString(),
				sessions,
				over: isOver,
			};
		})
		.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}
