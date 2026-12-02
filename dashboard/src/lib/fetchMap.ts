import type { Map } from "@/types/map.type";

export const fetchMap = async (circuitKey: number): Promise<Map | null> => {
	try {
		const year = new Date().getFullYear();

		let mapRequest = await fetch(`https://api.multiviewer.app/api/v1/circuits/${circuitKey}/${year}`, {
			next: { revalidate: 60 * 60 * 2 },
		});

		// Si el trazado aún no figura en MultiViewer bajo el año actual, probar años anteriores del MISMO circuitKey
		for (const fallbackYear of [year - 1, year - 2]) {
			if (mapRequest.ok) break;
			mapRequest = await fetch(`https://api.multiviewer.app/api/v1/circuits/${circuitKey}/${fallbackYear}`, {
				next: { revalidate: 60 * 60 * 2 },
			});
		}

		if (!mapRequest.ok) {
			console.error("Failed to fetch map", mapRequest);
			return null;
		}

		return mapRequest.json();
	} catch (error) {
		console.error("Failed to fetch map", error);
		return null;
	}
};