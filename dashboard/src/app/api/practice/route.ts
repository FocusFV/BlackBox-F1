import { NextResponse } from "next/server";
import { fetchOpenF1WithRetry, resolveOpenF1SessionsForRound } from "@/lib/openf1Meeting";

export const dynamic = "force-dynamic";

// 🏎️ Caché en memoria + deduplicación en vuelo para evitar rate-limits de OpenF1 (3 req/segundo)
const sessionResultsCache: Record<string, { timestamp: number; data: any }> = {};
const inFlightRequests = new Map<string, Promise<{ status: number; body: any }>>();
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hora de validez en memoria

const EDGE_CACHE_HEADERS = {
	"Cache-Control": "public, max-age=60, s-maxage=1800, stale-while-revalidate=3600",
};
const NO_STORE_HEADERS = {
	"Cache-Control": "no-store",
};

const VALID_SESSIONS = new Set(["FP1", "FP2", "FP3", "QUALY", "RACE", "SPRINT", "SQ"]);

export async function GET(request: Request) {
	const { searchParams } = new URL(request.url);
	const rawSession = (searchParams.get("session") || "FP1").toUpperCase();
	const rawMeetingKeyParam = searchParams.get("meeting_key")?.trim() || null;
	const rawDateParam = searchParams.get("date")?.trim() || null;
	const rawGpName = searchParams.get("gp_name")?.trim().slice(0, 80) || null;

	if (!VALID_SESSIONS.has(rawSession)) {
		return NextResponse.json({ error: "Sesión inválida" }, { status: 400, headers: NO_STORE_HEADERS });
	}
	if (rawMeetingKeyParam && rawMeetingKeyParam !== "latest" && !/^\d{1,6}$/.test(rawMeetingKeyParam)) {
		return NextResponse.json({ error: "Parámetro meeting_key inválido" }, { status: 400, headers: NO_STORE_HEADERS });
	}
	if (rawDateParam && !/^\d{4}-\d{2}-\d{2}$/.test(rawDateParam)) {
		return NextResponse.json({ error: "Parámetro date inválido" }, { status: 400, headers: NO_STORE_HEADERS });
	}

	const sessionName = rawSession;
	// Jamás usar meeting_key=latest: si se omitió o llegó "latest", lo resolvemos explícitamente desde calendar2026.json
	const explicitMeetingKey =
		rawMeetingKeyParam && rawMeetingKeyParam !== "latest" ? rawMeetingKeyParam : null;
	const cacheKey = `${explicitMeetingKey || "cal"}_${rawDateParam || "auto"}_${rawGpName || "auto"}_${sessionName}`;

	// 1. Si ya tenemos los resultados reales en caché de memoria reciente, devolver inmediatamente con caché Edge
	if (
		sessionResultsCache[cacheKey] &&
		Date.now() - sessionResultsCache[cacheKey].timestamp < CACHE_TTL_MS &&
		Array.isArray(sessionResultsCache[cacheKey].data?.results) &&
		sessionResultsCache[cacheKey].data.results.length > 0
	) {
		return NextResponse.json(sessionResultsCache[cacheKey].data, { headers: EDGE_CACHE_HEADERS });
	}

	// 1.B Si ya hay una consulta idéntica en vuelo, reutilizarla para no duplicar pedidos a OpenF1
	const existingInFlight = inFlightRequests.get(cacheKey);
	if (existingInFlight) {
		const shared = await existingInFlight;
		const hasRows = Array.isArray(shared.body?.results) && shared.body.results.length > 0;
		return NextResponse.json(shared.body, {
			status: shared.status,
			headers: hasRows ? EDGE_CACHE_HEADERS : NO_STORE_HEADERS,
		});
	}

	const workPromise = (async (): Promise<{ status: number; body: any }> => {
	try {
		// 2. Resolver explícitamente el meeting_key y las sesiones desde el calendario oficial
		const resolved = await resolveOpenF1SessionsForRound({
			meetingKey: explicitMeetingKey,
			date: rawDateParam,
			gpName: rawGpName,
		});
		const sessionsData = resolved.sessions;

		const matchingSession = Array.isArray(sessionsData)
			? sessionsData.find((s: any) => {
					const sName = (s.session_name || "").toLowerCase();
					const sType = (s.session_type || "").toLowerCase();
					if (sessionName === "FP1") return sName.includes("practice 1") || sName.includes("fp1");
					if (sessionName === "FP2") return sName.includes("practice 2") || sName.includes("fp2");
					if (sessionName === "FP3") return sName.includes("practice 3") || sName.includes("fp3");
					if (sessionName === "QUALY") return sName === "qualifying" || sType === "qualifying";
					if (sessionName === "SQ") return sName.includes("shootout") || sName.includes("sprint qual") || sType.includes("qualifying");
					if (sessionName === "SPRINT") return sName === "sprint" || sType === "sprint";
					if (sessionName === "RACE") return sName === "race" || sType === "race";
					return false;
			  })
			: null;

		if (!matchingSession) {
			return {
				status: 200,
				body: {
					session: sessionName,
					meeting_key: resolved.meetingKey,
					round: parseInt(resolved.round.round, 10) || null,
					gp: resolved.round.raceName,
					circuit: resolved.round.Circuit?.circuitName || null,
					notStarted: true,
					total: 0,
					results: [],
				},
			};
		}

		const sessionStartMs = matchingSession.date_start ? new Date(matchingSession.date_start).getTime() : NaN;
		if (Number.isFinite(sessionStartMs) && sessionStartMs > Date.now()) {
			return {
				status: 200,
				body: {
					session: sessionName,
					meeting_key: resolved.meetingKey,
					round: parseInt(resolved.round.round, 10) || null,
					gp: resolved.round.raceName,
					circuit: matchingSession.circuit_short_name || resolved.round.Circuit?.circuitName || null,
					notStarted: true,
					total: 0,
					results: [],
				},
			};
		}

		const sessionKey = matchingSession.session_key;

		// 3. Si es CARRERA o SPRINT, procesamos por posiciones finales e intervalos
		if (sessionName === "RACE" || sessionName === "SPRINT") {
			const driversRes = await fetchOpenF1WithRetry(`https://api.openf1.org/v1/drivers?session_key=${sessionKey}`, 2, 1800);
			const posRes = await fetchOpenF1WithRetry(`https://api.openf1.org/v1/position?session_key=${sessionKey}`, 2, 1800);
			const intRes = await fetchOpenF1WithRetry(`https://api.openf1.org/v1/intervals?session_key=${sessionKey}`, 2, 1800);

			if (driversRes?.status === 404 || posRes?.status === 404) {
				return {
					status: 200,
					body: {
						session: sessionName,
						meeting_key: resolved.meetingKey,
						round: parseInt(resolved.round.round, 10) || null,
						gp: resolved.round.raceName,
						circuit: matchingSession.circuit_short_name || resolved.round.Circuit?.circuitName || null,
						notStarted: true,
						total: 0,
						results: [],
					},
				};
			}

			if (!driversRes?.ok || !posRes?.ok) {
				return { status: 502, body: { error: "Error obteniendo posiciones de OpenF1" } };
			}

			const drivers: any[] = await driversRes.json();
			const pos: any[] = await posRes.json();
			const intervals: any[] = intRes && intRes.ok ? await intRes.json() : [];

			const driverMap: Record<string, any> = {};
			for (const d of drivers) driverMap[d.driver_number] = d;

			const lastPos: Record<string, any> = {};
			for (const p of pos) lastPos[p.driver_number] = p;

			const lastInt: Record<string, any> = {};
			for (const i of intervals) lastInt[i.driver_number] = i;

			const f1Points = sessionName === "RACE"
				? [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
				: [8, 7, 6, 5, 4, 3, 2, 1];

			const ranked = Object.values(lastPos).sort((a, b) => a.position - b.position);

			const results = ranked.map((p) => {
				const d = driverMap[p.driver_number];
				const intr = lastInt[p.driver_number];
				const isP1 = p.position === 1;

				let gap = "";
				if (isP1) {
					gap = "FINAL";
				} else if (intr && intr.gap_to_leader !== undefined && intr.gap_to_leader !== null) {
					const g = intr.gap_to_leader;
					gap = typeof g === "number" ? `+${g.toFixed(3)}s` : String(g);
				} else {
					gap = "INTERVAL";
				}

				const pts = p.position <= f1Points.length ? `+${f1Points[p.position - 1]} PTS` : "";

				return {
					pos: String(p.position),
					number: String(p.driver_number),
					code: d?.name_acronym || `P${p.driver_number}`,
					name: d?.full_name || `Piloto #${p.driver_number}`,
					team: d?.team_name || "Equipo",
					constructorId: (d?.team_name || "").toLowerCase().replaceAll(" ", "-"),
					gapTime: gap,
					points: pts,
					isDNF: false,
				};
			});

			const payload = {
				session: sessionName,
				circuit: matchingSession.circuit_short_name || null,
				total: results.length,
				results,
			};

			if (results.length > 0) {
				sessionResultsCache[cacheKey] = { timestamp: Date.now(), data: payload };
			}
			return { status: 200, body: payload };
		}

		// 4. Para PRÁCTICAS y CLASIFICACIÓN (FP1, FP2, FP3, QUALY, SQ), calculamos mejor vuelta por piloto
		// Consultamos secuencialmente con retry automático para respetar el rate-limit de OpenF1 (3 req/s)
		const driversRes = await fetchOpenF1WithRetry(`https://api.openf1.org/v1/drivers?session_key=${sessionKey}`, 2, 1800);
		const lapsRes = await fetchOpenF1WithRetry(`https://api.openf1.org/v1/laps?session_key=${sessionKey}&is_pit_out_lap=false`, 2, 1800);

		if (driversRes?.status === 404 || lapsRes?.status === 404) {
			return {
				status: 200,
				body: {
					session: sessionName,
					meeting_key: resolved.meetingKey,
					round: parseInt(resolved.round.round, 10) || null,
					gp: resolved.round.raceName,
					circuit: matchingSession.circuit_short_name || resolved.round.Circuit?.circuitName || null,
					notStarted: true,
					total: 0,
					results: [],
				},
			};
		}

		if (!driversRes?.ok || !lapsRes?.ok) {
			return { status: 502, body: { error: "Error obteniendo datos de vueltas de OpenF1" } };
		}

		const [drivers, laps] = await Promise.all([driversRes.json(), lapsRes.json()]);

		if (!Array.isArray(drivers) || !Array.isArray(laps)) {
			return { status: 502, body: { error: "Respuesta inválida de OpenF1" } };
		}

		const bestLaps: Record<string, number> = {};
		const totalLapsMap: Record<string, number> = {};
		for (const l of laps) {
			const drv = String(l.driver_number);
			totalLapsMap[drv] = (totalLapsMap[drv] || 0) + 1;
			if (l.lap_duration && l.lap_duration > 55 && l.lap_duration < 240 && (!bestLaps[drv] || l.lap_duration < bestLaps[drv])) {
				bestLaps[drv] = l.lap_duration;
			}
		}

		const driverMap: Record<string, any> = {};
		for (const d of drivers) {
			driverMap[d.driver_number] = d;
		}

		const ranked = Object.entries(bestLaps)
			.map(([num, dur]) => ({
				number: String(num),
				duration: dur,
				driver: driverMap[num],
			}))
			.sort((a, b) => a.duration - b.duration);

		const p1Time = ranked[0]?.duration || 0;

		const results = ranked.map((r, idx) => {
			const mins = Math.floor(r.duration / 60);
			const secs = (r.duration % 60).toFixed(3);
			const timeFormatted = `${mins}:${Number(secs) < 10 ? "0" : ""}${secs}`;
			const gap = idx === 0 ? timeFormatted : `+${(r.duration - p1Time).toFixed(3)}s`;

			return {
				pos: String(idx + 1),
				number: r.number,
				code: r.driver?.name_acronym || `P${r.number}`,
				name: r.driver?.full_name || `Piloto #${r.number}`,
				team: r.driver?.team_name || "Equipo",
				constructorId: (r.driver?.team_name || "").toLowerCase().replaceAll(" ", "-"),
				gapTime: gap,
				points: "",
				isDNF: false,
				laps: totalLapsMap[r.number] || 0,
			};
		});

		let finalResults: any[] = [];

		if (results.length > 0) {
			finalResults = results;
		} else if (Array.isArray(drivers) && drivers.length > 0) {
			// Sesión sin tiempos cronometrados (lluvia intensa / bandera roja): ordenar por última posición real en OpenF1
			let posData: any[] = [];
			const posRes = await fetchOpenF1WithRetry(`https://api.openf1.org/v1/position?session_key=${sessionKey}`, 2, 1800);
			if (posRes?.ok) {
				posData = await posRes.json();
			}

			if (Array.isArray(posData) && posData.length > 0) {
				const lastPosMap: Record<string, any> = {};
				for (const p of posData) {
					lastPosMap[String(p.driver_number)] = p;
				}

				finalResults = drivers
					.slice()
					.sort((a, b) => {
						const posA = lastPosMap[String(a.driver_number)]?.position ?? 99;
						const posB = lastPosMap[String(b.driver_number)]?.position ?? 99;
						if (posA !== posB) return posA - posB;
						return Number(a.driver_number) - Number(b.driver_number);
					})
					.map((d, idx) => ({
						pos: String(idx + 1),
						number: String(d.driver_number),
						code: d.name_acronym || `P${d.driver_number}`,
						name: d.full_name || `Piloto #${d.driver_number}`,
						team: d.team_name || "Equipo",
						constructorId: (d.team_name || "").toLowerCase().replaceAll(" ", "-"),
						gapTime: "S/T",
						points: "",
						isDNF: false,
						laps: totalLapsMap[String(d.driver_number)] || 0,
					}));
			}
		}

		const payload = {
			session: sessionName,
			circuit: matchingSession.circuit_short_name || null,
			total: finalResults.length,
			results: finalResults,
		};

		if (finalResults.length > 0) {
			sessionResultsCache[cacheKey] = { timestamp: Date.now(), data: payload };
		}
		return { status: 200, body: payload };
	} catch (error: any) {
		console.error("Error en API practice/session:", error);
		return { status: 500, body: { error: "Error interno al obtener resultados de la sesión" } };
	}
	})();

	inFlightRequests.set(cacheKey, workPromise);
	try {
		const outcome = await workPromise;
		const hasRows = Array.isArray(outcome.body?.results) && outcome.body.results.length > 0;
		return NextResponse.json(outcome.body, {
			status: outcome.status,
			headers: hasRows ? EDGE_CACHE_HEADERS : NO_STORE_HEADERS,
		});
	} finally {
		inFlightRequests.delete(cacheKey);
	}
}
