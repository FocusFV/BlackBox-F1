import { NextResponse } from "next/server";
import startingGridsOverrides from "@/data/startingGrids.json";
import { fetchOpenF1WithRetry, resolveOpenF1SessionsForRound } from "@/lib/openf1Meeting";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
	try {
		const { searchParams } = new URL(req.url);
		const meetingKeyParam = searchParams.get("meeting_key")?.trim() || null;
		const dateParam = searchParams.get("date")?.trim() || null;
		const gpNameParam = searchParams.get("gp_name")?.trim().slice(0, 80) || null;

		if (meetingKeyParam && meetingKeyParam !== "latest" && !/^\d{1,6}$/.test(meetingKeyParam)) {
			return NextResponse.json({ available: false, error: "Parámetro meeting_key inválido" }, { status: 400 });
		}
		if (dateParam && !/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
			return NextResponse.json({ available: false, error: "Parámetro date inválido" }, { status: 400 });
		}

		// Jamás usar meeting_key=latest: resolvemos explícitamente el meeting_key oficial desde calendar2026.json
		const explicitMeetingKey =
			meetingKeyParam && meetingKeyParam !== "latest" ? meetingKeyParam : null;

		const resolved = await resolveOpenF1SessionsForRound({
			meetingKey: explicitMeetingKey,
			date: dateParam,
			gpName: gpNameParam,
		});

		const resolvedMeetingKey = resolved.meetingKey;
		const sessions = resolved.sessions;
		const meetingLocation =
			resolved.meeting?.location ||
			sessions[0]?.location ||
			resolved.round.Circuit?.Location?.locality ||
			"";
		const meetingName =
			resolved.meeting?.meeting_name ||
			sessions[0]?.meeting_name ||
			resolved.round.raceName ||
			"";

		let raceSessionKey: number | null = null;
		let qualySessionKey: number | null = null;

		if (Array.isArray(sessions) && sessions.length > 0) {
			const raceSession = sessions.find(
				(s: any) => s.session_type === "Race" && !String(s.session_name || "").toLowerCase().includes("sprint")
			);
			if (raceSession) raceSessionKey = raceSession.session_key;

			const qualySession = sessions.find(
				(s: any) => s.session_type === "Qualifying" && !String(s.session_name || "").toLowerCase().includes("sprint")
			);
			if (qualySession) qualySessionKey = qualySession.session_key;
		}

		// 1. Intentar consultar la grilla oficial definitiva publicada por OpenF1 FIA (/v1/starting_grid)
		if (raceSessionKey) {
			try {
				const gridRes = await fetchOpenF1WithRetry(
					`https://api.openf1.org/v1/starting_grid?session_key=${raceSessionKey}`,
					1,
					60
				);
				if (gridRes?.ok) {
					const gridData = await gridRes.json();
					if (Array.isArray(gridData) && gridData.length > 0) {
						const sortedGrid = [...gridData]
							.filter((g) => g.position && g.driver_number)
							.sort((a, b) => a.position - b.position);

						return NextResponse.json({
							available: true,
							source: "openf1_official",
							session_key: raceSessionKey,
							meeting_key: resolvedMeetingKey,
							gp: meetingLocation || meetingName || "Gran Premio",
							grid: sortedGrid.map((g) => ({
								position: g.position,
								driver_number: String(g.driver_number),
								penalty: null,
							})),
						});
					}
				}
			} catch (e) {
				console.warn("[API Starting Grid] OpenF1 starting_grid not yet published:", e);
			}
		}

		const raceDateMs = resolved.round?.date ? Date.parse(`${resolved.round.date}T00:00:00Z`) : NaN;
		const isPastRace = Number.isFinite(raceDateMs) && raceDateMs < Date.now();
		const targetSeason = resolved.round?.season || (dateParam ? dateParam.slice(0, 4) : null);

		// 2. Chequear si existe un dataset/override homologado únicamente para este GP específico (nunca usar "latest" ni mezclar temporadas)
		const overrides = startingGridsOverrides as Record<string, any>;
		let currentOverride = resolvedMeetingKey ? overrides[resolvedMeetingKey] : null;

		if (!currentOverride) {
			const targetSearch = (gpNameParam || meetingName || meetingLocation || "").toLowerCase();
			if (targetSearch) {
				for (const [key, val] of Object.entries(overrides)) {
					if (key === "latest" || !val?.gp) continue;
					if (val.season && targetSeason && String(val.season) !== String(targetSeason)) continue;
					if (val.date && dateParam && val.date !== dateParam) continue;
					if (val.date && !dateParam && !isPastRace) continue;
					if (targetSearch.includes(val.gp.toLowerCase()) || val.gp.toLowerCase().includes(targetSearch)) {
						currentOverride = val;
						break;
					}
				}
			}
		}

		if (
			currentOverride &&
			Array.isArray(currentOverride.grid) &&
			currentOverride.grid.length > 0
		) {
			return NextResponse.json({
				available: true,
				source: isPastRace ? "official_homologation" : "provisional_homologation",
				meeting_key: resolvedMeetingKey,
				gp: currentOverride.gp,
				notes: currentOverride.notes,
				grid: currentOverride.grid,
			});
		}

		// 3. Derivación automática a partir de la Clasificación (Qualifying) oficial de este mismo meeting
		if (qualySessionKey) {
			try {
				const posRes = await fetchOpenF1WithRetry(
					`https://api.openf1.org/v1/position?session_key=${qualySessionKey}`,
					1,
					60
				);
				if (posRes?.ok) {
					const posData = await posRes.json();
					if (Array.isArray(posData) && posData.length > 0) {
						const latestPosByDriver = new Map<string, number>();
						for (const p of posData) {
							if (p.driver_number && p.position) {
								latestPosByDriver.set(String(p.driver_number), p.position);
							}
						}
						const derivedGrid = Array.from(latestPosByDriver.entries())
							.map(([num, pos]) => ({
								position: pos,
								driver_number: num,
								penalty: null,
							}))
							.sort((a, b) => a.position - b.position);

						if (derivedGrid.length > 0) {
							return NextResponse.json({
								available: true,
								source: "qualifying_provisional",
								meeting_key: resolvedMeetingKey,
								gp: meetingLocation || meetingName || "Gran Premio",
								notes: "Grilla provisional oficial basada en la Clasificación oficial FIA",
								grid: derivedGrid,
							});
						}
					}
				}
			} catch (qErr) {
				console.warn("[API Starting Grid] Failed to derive grid from qualifying:", qErr);
			}
		}

		// 4. Para carreras ya disputadas, consultar la grilla oficial definitiva en Jolpica/Ergast
		if (isPastRace && targetSeason && resolved.round?.round) {
			try {
				const jRes = await fetch(
					`https://api.jolpi.ca/ergast/f1/${targetSeason}/${resolved.round.round}/results.json`,
					{ next: { revalidate: 3600 } }
				);
				if (jRes.ok) {
					const jData = await jRes.json();
					const jResults = jData?.MRData?.RaceTable?.Races?.[0]?.Results || [];
					const jolpicaGrid = jResults
						.map((r: any) => ({
							position: parseInt(r.grid, 10),
							driver_number: String(r.number || "").trim(),
							penalty: null,
						}))
						.filter((g: any) => Number.isFinite(g.position) && g.position > 0 && g.driver_number)
						.sort((a: any, b: any) => a.position - b.position);

					if (jolpicaGrid.length > 0) {
						return NextResponse.json({
							available: true,
							source: "jolpica_official",
							meeting_key: resolvedMeetingKey,
							gp: meetingName || resolved.round.raceName || "Gran Premio",
							notes: "Grilla oficial definitiva FIA",
							grid: jolpicaGrid,
						});
					}
				}
			} catch (jErr) {
				console.warn("[API Starting Grid] Jolpica fallback failed:", jErr);
			}
		}

		return NextResponse.json({
			available: false,
			meeting_key: resolvedMeetingKey,
			gp: meetingName || resolved.round.raceName,
			message: "Grilla oficial en proceso de homologación por los comisarios de la FIA",
		});
	} catch (err: any) {
		console.error("[API Starting Grid] Unexpected error:", err);
		return NextResponse.json(
			{ available: false, error: "Error interno al obtener la grilla de salida" },
			{ status: 500 }
		);
	}
}
