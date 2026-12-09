import type { Map } from "@/types/map.type";
import { getActiveSeason } from "@/lib/seasonCalendar";

export const fetchMap = async (circuitKey: number): Promise<Map | null> => {
	try {
		const activeSeason = getActiveSeason();
		const currentYear = new Date().getFullYear();
		const candidateYears = Array.from(
			new Set([activeSeason, currentYear, currentYear - 1, currentYear - 2])
		);

		for (const y of candidateYears) {
			const mapRequest = await fetch(`https://api.multiviewer.app/api/v1/circuits/${circuitKey}/${y}`, {
				next: { revalidate: 60 * 60 * 2 },
			});
			if (mapRequest.ok) {
				return mapRequest.json();
			}
		}

		return null;
	} catch (error) {
		console.error("Failed to fetch map", error);
		return null;
	}
};
