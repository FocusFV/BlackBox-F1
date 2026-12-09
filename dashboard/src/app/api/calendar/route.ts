import { NextResponse } from "next/server";
import {
	getActiveSeason,
	getCalendarForSeasonSync,
	type CalendarRaceEntry,
} from "@/lib/seasonCalendar";

export const revalidate = 3600;

function toUtcParts(iso: string): { date: string; time: string } {
	const d = new Date(iso);
	const s = d.toISOString();
	return { date: s.slice(0, 10), time: `${s.slice(11, 19)}Z` };
}

async function fetchOpenF1SeasonCalendar(
	season: number,
	localFallback: CalendarRaceEntry[]
): Promise<CalendarRaceEntry[] | null> {
	const controller = new AbortController();
	const timeoutId = setTimeout(() => controller.abort(), 5000);
	try {
		const [meetingsRes, sessionsRes] = await Promise.all([
			fetch(`https://api.openf1.org/v1/meetings?year=${season}`, {
				signal: controller.signal,
				next: { revalidate: 3600 },
			}),
			fetch(`https://api.openf1.org/v1/sessions?year=${season}`, {
				signal: controller.signal,
				next: { revalidate: 3600 },
			}),
		]);
		clearTimeout(timeoutId);

		if (!meetingsRes.ok || !sessionsRes.ok) return null;

		const [meetings, sessions] = await Promise.all([meetingsRes.json(), sessionsRes.json()]);
		if (!Array.isArray(meetings) || meetings.length === 0 || !Array.isArray(sessions)) {
			return null;
		}

		const sessionsByMk = new Map<number, any[]>();
		for (const s of sessions) {
			const list = sessionsByMk.get(s.meeting_key) || [];
			list.push(s);
			sessionsByMk.set(s.meeting_key, list);
		}

		const localByCircuitKey = new Map<number, CalendarRaceEntry>();
		const localByMeetingKey = new Map<number, CalendarRaceEntry>();
		for (const entry of localFallback) {
			if (entry.circuitKey) localByCircuitKey.set(entry.circuitKey, entry);
			if (entry.meetingKey) localByMeetingKey.set(entry.meetingKey, entry);
		}

		let roundCounter = 0;
		return meetings.map((m: any): CalendarRaceEntry => {
			const mSessions = (sessionsByMk.get(m.meeting_key) || []).sort(
				(a, b) => Date.parse(a.date_start) - Date.parse(b.date_start)
			);
			const isTesting = /pre-season|testing/i.test(m.meeting_name || "");
			const roundNum = isTesting ? "0" : String(++roundCounter);

			const ref = localByMeetingKey.get(m.meeting_key) || localByCircuitKey.get(m.circuit_key);
			const entry: CalendarRaceEntry = {
				season: String(season),
				round: roundNum,
				meetingKey: m.meeting_key,
				circuitKey: m.circuit_key,
				isPreSeasonTesting: isTesting || undefined,
				raceName: isTesting ? "Bahrain Pre-Season Testing" : m.meeting_name,
				Circuit: ref?.Circuit || {
					circuitId: (m.circuit_short_name || "circuit").toLowerCase().replace(/[^a-z0-9]+/g, "_"),
					circuitName: m.circuit_short_name || m.location || m.meeting_name,
					Location: {
						locality: m.location || "",
						country: m.country_name || "",
					},
				},
				date: "",
			};

			if (isTesting) {
				const last = mSessions[mSessions.length - 1];
				const endDt = toUtcParts(last ? last.date_start : m.date_end);
				entry.date = endDt.date;
				entry.time = endDt.time;
				entry.TestingSessions = mSessions.map((s: any) => ({
					name: s.session_name,
					...toUtcParts(s.date_start),
					endDate: toUtcParts(s.date_end).date,
					endTime: toUtcParts(s.date_end).time,
				}));
				if (mSessions[0]) {
					entry.FirstPractice = toUtcParts(mSessions[0].date_start);
				}
			} else {
				for (const s of mSessions) {
					const dt = toUtcParts(s.date_start);
					const sn = String(s.session_name || "").toLowerCase();
					if (sn === "practice 1") entry.FirstPractice = dt;
					else if (sn === "practice 2") entry.SecondPractice = dt;
					else if (sn === "practice 3") entry.ThirdPractice = dt;
					else if (sn === "sprint qualifying" || sn === "sprint shootout") entry.SprintQualifying = dt;
					else if (sn === "sprint") entry.Sprint = dt;
					else if (sn === "qualifying") entry.Qualifying = dt;
					else if (sn === "race") {
						entry.date = dt.date;
						entry.time = dt.time;
					}
				}
				if (!entry.date) {
					const dt = toUtcParts(m.date_end);
					entry.date = dt.date;
					entry.time = dt.time;
				}
			}

			return entry;
		});
	} catch {
		clearTimeout(timeoutId);
		return null;
	}
}

export async function GET(request: Request) {
	const { searchParams } = new URL(request.url);
	const rawSeason = searchParams.get("season");
	const season =
		rawSeason && /^\d{4}$/.test(rawSeason) ? parseInt(rawSeason, 10) : getActiveSeason();

	const localFallback = getCalendarForSeasonSync(season);
	const liveOpenF1 = await fetchOpenF1SeasonCalendar(season, localFallback);

	return NextResponse.json(
		{
			season,
			source: liveOpenF1 ? "openf1" : "local-fallback",
			races: liveOpenF1 || localFallback,
		},
		{
			headers: {
				"Cache-Control": "public, s-maxage=3600, stale-while-revalidate=7200",
			},
		}
	);
}
