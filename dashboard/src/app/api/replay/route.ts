import { NextResponse } from "next/server";
import { fetchOpenF1WithRetry } from "@/lib/openf1Meeting";
import { env } from "@/env";

export const dynamic = "force-dynamic";

const CACHE_HEADERS = {
	"Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
};

async function safeJson(url: string): Promise<any[]> {
	const res = await fetchOpenF1WithRetry(url, 2, 3600);
	if (!res || !res.ok) return [];
	try {
		const json = await res.json();
		return Array.isArray(json) ? json : [];
	} catch {
		return [];
	}
}

const delayMs = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function GET(request: Request) {
	const { searchParams } = new URL(request.url);
	const listMode = searchParams.get("list") === "1";
	const rawYear = searchParams.get("year") || "2026";
	const rawSessionKey = searchParams.get("session_key");
	const downloadMode = searchParams.get("download") === "1";
	const adminKey = searchParams.get("admin_key")?.trim() || "";

	// Protección estricta para descarga privada de cassettes
	if (downloadMode) {
		const configuredKey = env.REPLAY_ADMIN_KEY?.trim() || "";
		if (!configuredKey || adminKey !== configuredKey) {
			return NextResponse.json({ error: "No autorizado" }, { status: 403, headers: { "Cache-Control": "no-store" } });
		}
	}

	// 0. Proxy opcional para cargar o listar cassettes alojados en Cloudflare R2 (evita problemas CORS)
	const rawR2Catalog = searchParams.get("r2_catalog") === "1";
	const rawCassetteUrl = searchParams.get("cassette_url")?.trim();
	const r2Base = env.R2_PUBLIC_URL?.trim().replace(/\/+$/, "") || "";

	if (rawR2Catalog) {
		if (!r2Base) {
			return NextResponse.json({ enabled: false, cassettes: [] }, { headers: CACHE_HEADERS });
		}
		try {
			const idxRes = await fetch(`${r2Base}/index.json`, { next: { revalidate: 300 } });
			if (idxRes.ok) {
				const list = await idxRes.json();
				return NextResponse.json(
					{ enabled: true, baseUrl: r2Base, cassettes: Array.isArray(list) ? list : [] },
					{ headers: CACHE_HEADERS }
				);
			}
		} catch {}
		return NextResponse.json({ enabled: true, baseUrl: r2Base, cassettes: [] }, { headers: CACHE_HEADERS });
	}

	if (rawCassetteUrl) {
		try {
			const parsed = new URL(rawCassetteUrl);
			if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
				return NextResponse.json({ error: "URL inválida" }, { status: 400 });
			}
			const upstream = await fetch(parsed.toString());
			if (!upstream.ok) {
				return NextResponse.json({ error: `HTTP ${upstream.status}` }, { status: upstream.status });
			}
			const buf = await upstream.arrayBuffer();
			const isGz = parsed.pathname.endsWith(".gz") || upstream.headers.get("content-type")?.includes("gzip");
			return new NextResponse(buf, {
				headers: {
					"Content-Type": isGz ? "application/gzip" : "application/octet-stream",
					...CACHE_HEADERS,
				},
			});
		} catch {
			return NextResponse.json({ error: "No se pudo descargar el cassette" }, { status: 400 });
		}
	}

	// 1. Listar sesiones disponibles para reproducir en Modo Replay
	if (listMode) {
		const year = /^\d{4}$/.test(rawYear) ? parseInt(rawYear, 10) : 2026;
		const sessions = await safeJson(`https://api.openf1.org/v1/sessions?year=${year}`);
		const now = Date.now();
		const completed = sessions
			.filter((s: any) => {
				const endMs = Date.parse(s.date_end || s.date_start || "");
				return Number.isFinite(endMs) && endMs < now && !s.is_cancelled;
			})
			.sort((a: any, b: any) => Date.parse(b.date_start) - Date.parse(a.date_start))
			.map((s: any) => ({
				session_key: s.session_key,
				meeting_key: s.meeting_key,
				circuit_key: s.circuit_key,
				session_name: s.session_name,
				session_type: s.session_type,
				country_name: s.country_name,
				country_code: s.country_code,
				location: s.location,
				circuit_short_name: s.circuit_short_name,
				date_start: s.date_start,
				date_end: s.date_end,
				year: s.year,
			}));

		return NextResponse.json({ year, sessions: completed }, { headers: CACHE_HEADERS });
	}

	// 2. Descargar paquete compacto de telemetría histórica para una sesión puntual
	if (!rawSessionKey || !/^\d{1,6}$/.test(rawSessionKey)) {
		return NextResponse.json({ error: "Parámetro session_key inválido" }, { status: 400 });
	}

	const sk = rawSessionKey;
	// Escalonar consultas a OpenF1 en tandas pequeñas para respetar el límite de 3 req/s y evitar 429/404 fantasma
	const sessions = await safeJson(`https://api.openf1.org/v1/sessions?session_key=${sk}`);
	const session = sessions[0] || null;
	if (!session) {
		return NextResponse.json(
			{ error: "Sesión no encontrada o límite temporal de OpenF1 alcanzado" },
			{ status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "3" } }
		);
	}

	await delayMs(350);
	const [drivers, laps] = await Promise.all([
		safeJson(`https://api.openf1.org/v1/drivers?session_key=${sk}`),
		safeJson(`https://api.openf1.org/v1/laps?session_key=${sk}`),
	]);

	await delayMs(350);
	const [stints, pits] = await Promise.all([
		safeJson(`https://api.openf1.org/v1/stints?session_key=${sk}`),
		safeJson(`https://api.openf1.org/v1/pit?session_key=${sk}`),
	]);

	await delayMs(350);
	const [raceControl, teamRadio, weather] = await Promise.all([
		safeJson(`https://api.openf1.org/v1/race_control?session_key=${sk}`),
		safeJson(`https://api.openf1.org/v1/team_radio?session_key=${sk}`),
		safeJson(`https://api.openf1.org/v1/weather?session_key=${sk}`),
	]);

	// Compactar payloads para transferencia rápida y mínimo consumo de RAM
	const compactDrivers = drivers.map((d: any) => ({
		n: String(d.driver_number),
		tla: d.name_acronym || String(d.driver_number),
		full: d.full_name || d.broadcast_name || `Driver ${d.driver_number}`,
		bcast: d.broadcast_name || d.name_acronym || String(d.driver_number),
		first: d.first_name || "",
		last: d.last_name || "",
		team: d.team_name || "F1 Team",
		color: d.team_colour || "ffffff",
	}));

	const compactLaps = laps
		.filter((l: any) => l.date_start && l.lap_number != null)
		.map((l: any) => ({
			n: String(l.driver_number),
			lap: Number(l.lap_number),
			t: Date.parse(l.date_start),
			dur: typeof l.lap_duration === "number" ? l.lap_duration : null,
			s1: typeof l.duration_sector_1 === "number" ? l.duration_sector_1 : null,
			s2: typeof l.duration_sector_2 === "number" ? l.duration_sector_2 : null,
			s3: typeof l.duration_sector_3 === "number" ? l.duration_sector_3 : null,
			st: typeof l.st_speed === "number" ? l.st_speed : null,
			pitOut: Boolean(l.is_pit_out_lap),
		}))
		.sort((a: any, b: any) => a.t - b.t);

	const compactStints = stints.map((s: any) => ({
		n: String(s.driver_number),
		stint: Number(s.stint_number || 1),
		start: Number(s.lap_start || 1),
		end: Number(s.lap_end || 99),
		comp: String(s.compound || "MEDIUM").toUpperCase(),
		age: Number(s.tyre_age_at_start || 0),
	}));

	const compactPits = pits
		.filter((p: any) => p.date)
		.map((p: any) => ({
			n: String(p.driver_number),
			t: Date.parse(p.date),
			lap: Number(p.lap_number || 0),
			dur: typeof p.pit_duration === "number" ? p.pit_duration : 22,
		}));

	const compactRc = raceControl
		.filter((r: any) => r.date)
		.map((r: any) => ({
			t: Date.parse(r.date),
			utc: r.date,
			msg: r.message || "",
			cat: r.category || "Other",
			flag: r.flag || "",
			scope: r.scope || "",
			sector: r.sector ?? undefined,
			lap: r.lap_number ?? undefined,
		}))
		.sort((a: any, b: any) => a.t - b.t);

	const compactRadio = teamRadio
		.filter((r: any) => r.date && r.recording_url)
		.map((r: any) => ({
			t: Date.parse(r.date),
			utc: r.date,
			n: String(r.driver_number),
			url: r.recording_url,
		}))
		.sort((a: any, b: any) => a.t - b.t);

	// Submuestrear clima a máximo 40 puntos
	const weatherStep = Math.max(1, Math.floor(weather.length / 40));
	const compactWeather = weather
		.filter((_: any, i: number) => i % weatherStep === 0)
		.map((w: any) => ({
			t: Date.parse(w.date),
			air: String(w.air_temperature ?? "24"),
			track: String(w.track_temperature ?? "34"),
			hum: String(w.humidity ?? "45"),
			rain: String(w.rainfall ?? "0"),
			wind: String(w.wind_speed ?? "2.0"),
			windDir: String(w.wind_direction ?? "180"),
			pres: String(w.pressure ?? "1013"),
		}));

	const bundlePayload = {
		format: "blackbox-replay-v1" as const,
		label: `${session.country_name} ${session.year} · ${session.session_name}`,
		session: {
			session_key: session.session_key,
			meeting_key: session.meeting_key,
			circuit_key: session.circuit_key,
			session_name: session.session_name,
			session_type: session.session_type,
			country_name: session.country_name,
			country_code: session.country_code,
			location: session.location,
			circuit_short_name: session.circuit_short_name,
			gmt_offset: session.gmt_offset || "00:00:00",
			date_start: session.date_start,
			date_end: session.date_end,
			year: session.year,
		},
		drivers: compactDrivers,
		laps: compactLaps,
		stints: compactStints,
		pits: compactPits,
		raceControl: compactRc,
		teamRadio: compactRadio,
		weather: compactWeather,
	};

	if (downloadMode) {
		const slug = `${session.year}_${session.country_name}_${session.location}_${session.session_name}`
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "_")
			.replace(/^_|_$/g, "");
		return new NextResponse(JSON.stringify(bundlePayload), {
			headers: {
				"Content-Type": "application/json; charset=utf-8",
				"Content-Disposition": `attachment; filename="${slug}.blackbox.json"`,
				"Cache-Control": "no-store",
			},
		});
	}

	return NextResponse.json(bundlePayload, { headers: CACHE_HEADERS });
}
