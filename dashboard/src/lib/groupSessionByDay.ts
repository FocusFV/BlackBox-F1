import type { Session } from "@/types/schedule.type";

type SessionDayGroup = { date: string; sessions: Session[] };

function getDayKey(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
	if (typeof window !== "undefined") {
		const y = d.getFullYear();
		const m = String(d.getMonth() + 1).padStart(2, "0");
		const day = String(d.getDate()).padStart(2, "0");
		return `${y}-${m}-${day}`;
	}
	return d.toISOString().slice(0, 10);
}

export const groupSessionByDay = (sessions: Session[]): SessionDayGroup[] => {
	return sessions.reduce((groups: SessionDayGroup[], next) => {
		const nextDate = getDayKey(next.start);
		const groupIndex = groups.findIndex((group) => getDayKey(group.date) === nextDate);

		if (groupIndex < 0) {
			groups = [...groups, { date: next.start, sessions: [next] }];
		} else {
			groups[groupIndex] = { ...groups[groupIndex], sessions: [...groups[groupIndex].sessions, next] };
		}

		return groups;
	}, []);
};
