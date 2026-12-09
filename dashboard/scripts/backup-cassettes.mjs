/**
 * Script privado para el dueño de Blackbox F1:
 * Descarga TODAS las sesiones completadas de una temporada (Tests, FP1, FP2, FP3,
 * Sprint Shootout, Sprint, Qualy y Carrera) directamente desde OpenF1 respetando su
 * rate limit (3 req/s), las compacta al formato Blackbox DVR y las guarda comprimidas
 * (.blackbox.json.gz) organizadas en subcarpetas por Gran Premio.
 *
 * Uso (desde la carpeta del repo):
 *   node dashboard/scripts/backup-cassettes.mjs 2026 "C:\Users\fvill\Desktop\BlackboxF1_2026"
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const year = process.argv[2] || "2026";
const outDir = path.resolve(process.argv[3] || `./cassettes_${year}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

fs.mkdirSync(outDir, { recursive: true });

function slugify(str) {
	return String(str || "")
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9]+/g, "_")
		.replace(/^_|_$/g, "");
}

async function fetchOpenF1Json(url, retries = 4) {
	for (let attempt = 0; attempt <= retries; attempt++) {
		try {
			const res = await fetch(url, {
				headers: {
					"User-Agent": "BlackboxF1-Backup/4.1",
					Accept: "application/json",
				},
			});
			if (res.ok) {
				const data = await res.json();
				return Array.isArray(data) ? data : [];
			}
			if (res.status === 429 || res.status >= 500) {
				const wait = 2500 * (attempt + 1);
				console.warn(`  -> OpenF1 HTTP ${res.status}, esperando ${(wait / 1000).toFixed(1)}s...`);
				await sleep(wait);
				continue;
			}
			return [];
		} catch (err) {
			if (attempt < retries) {
				await sleep(2500 * (attempt + 1));
				continue;
			}
			throw err;
		}
	}
	return [];
}

async function buildSessionBundleDirect(session) {
	const sk = session.session_key;
	// 2 llamadas por tanda con 450ms de pausa = ~2.2 req/s (siempre debajo del límite de 3 req/s de OpenF1)
	const [drivers, laps] = await Promise.all([
		fetchOpenF1Json(`https://api.openf1.org/v1/drivers?session_key=${sk}`),
		fetchOpenF1Json(`https://api.openf1.org/v1/laps?session_key=${sk}`),
	]);
	await sleep(450);

	const [stints, pits] = await Promise.all([
		fetchOpenF1Json(`https://api.openf1.org/v1/stints?session_key=${sk}`),
		fetchOpenF1Json(`https://api.openf1.org/v1/pit?session_key=${sk}`),
	]);
	await sleep(450);

	const [raceControl, teamRadio, weather] = await Promise.all([
		fetchOpenF1Json(`https://api.openf1.org/v1/race_control?session_key=${sk}`),
		fetchOpenF1Json(`https://api.openf1.org/v1/team_radio?session_key=${sk}`),
		fetchOpenF1Json(`https://api.openf1.org/v1/weather?session_key=${sk}`),
	]);

	const compactDrivers = drivers.map((d) => ({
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
		.filter((l) => l.date_start && l.lap_number != null)
		.map((l) => ({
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
		.sort((a, b) => a.t - b.t);

	const compactStints = stints.map((s) => ({
		n: String(s.driver_number),
		stint: Number(s.stint_number || 1),
		start: Number(s.lap_start || 1),
		end: Number(s.lap_end || 99),
		comp: String(s.compound || "MEDIUM").toUpperCase(),
		age: Number(s.tyre_age_at_start || 0),
	}));

	const compactPits = pits
		.filter((p) => p.date)
		.map((p) => ({
			n: String(p.driver_number),
			t: Date.parse(p.date),
			lap: Number(p.lap_number || 0),
			dur: typeof p.pit_duration === "number" ? p.pit_duration : 22,
		}));

	const compactRc = raceControl
		.filter((r) => r.date)
		.map((r) => ({
			t: Date.parse(r.date),
			utc: r.date,
			msg: r.message || "",
			cat: r.category || "Other",
			flag: r.flag || "",
			scope: r.scope || "",
			sector: r.sector ?? undefined,
			lap: r.lap_number ?? undefined,
		}))
		.sort((a, b) => a.t - b.t);

	const compactRadio = teamRadio
		.filter((r) => r.date && r.recording_url)
		.map((r) => ({
			t: Date.parse(r.date),
			utc: r.date,
			n: String(r.driver_number),
			url: r.recording_url,
		}))
		.sort((a, b) => a.t - b.t);

	const weatherStep = Math.max(1, Math.floor(weather.length / 40));
	const compactWeather = weather
		.filter((_, i) => i % weatherStep === 0)
		.map((w) => ({
			t: Date.parse(w.date),
			air: String(w.air_temperature ?? "24"),
			track: String(w.track_temperature ?? "34"),
			hum: String(w.humidity ?? "45"),
			rain: String(w.rainfall ?? "0"),
			wind: String(w.wind_speed ?? "2.0"),
			windDir: String(w.wind_direction ?? "180"),
			pres: String(w.pressure ?? "1013"),
		}));

	return {
		format: "blackbox-replay-v1",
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
}

console.log(`Consultando TODAS las sesiones de ${year} en OpenF1...`);
const rawSessions = await fetchOpenF1Json(`https://api.openf1.org/v1/sessions?year=${year}`);
const now = Date.now();
const allSessions = rawSessions
	.filter((s) => {
		const endMs = Date.parse(s.date_end || s.date_start || "");
		return Number.isFinite(endMs) && endMs < now && !s.is_cancelled;
	})
	.sort((a, b) => Date.parse(a.date_start) - Date.parse(b.date_start));

const meetingOrder = new Map();
let gpCounter = 0;
for (const s of allSessions) {
	if (!meetingOrder.has(s.meeting_key)) {
		gpCounter++;
		const countryHint =
			String(s.location || "").toLowerCase().includes("kuala lumpur")
				? "malaysia"
				: s.country_name || s.location;
		const folder = `${String(gpCounter).padStart(2, "0")}_${slugify(countryHint)}_${slugify(s.location)}`;
		meetingOrder.set(s.meeting_key, { folder, count: 0 });
	}
}

console.log(`Encontradas ${allSessions.length} sesiones totales en ${gpCounter} eventos de ${year}.`);
console.log(`Destino: ${outDir}\n`);

let savedCount = 0;
let skippedCount = 0;
let failedCount = 0;

for (let i = 0; i < allSessions.length; i++) {
	const s = allSessions[i];
	const mMeta = meetingOrder.get(s.meeting_key);
	mMeta.count++;

	const gpDir = path.join(outDir, mMeta.folder);
	fs.mkdirSync(gpDir, { recursive: true });

	const fileName = `${String(mMeta.count).padStart(2, "0")}_${slugify(s.session_name)}.blackbox.json.gz`;
	const dest = path.join(gpDir, fileName);

	if (fs.existsSync(dest)) {
		skippedCount++;
		console.log(`[${i + 1}/${allSessions.length}] Ya existe: ${mMeta.folder}/${fileName}`);
		continue;
	}

	try {
		const bundle = await buildSessionBundleDirect(s);
		if (!bundle.drivers || bundle.drivers.length === 0) {
			failedCount++;
			console.warn(`[${i + 1}/${allSessions.length}] Sin datos de pilotos en OpenF1 para ${mMeta.folder}/${fileName} (sk=${s.session_key})`);
		} else {
			const gz = zlib.gzipSync(JSON.stringify(bundle));
			fs.writeFileSync(dest, gz);
			savedCount++;
			console.log(`[${i + 1}/${allSessions.length}] Guardado ${(gz.length / 1024).toFixed(1)} KB -> ${mMeta.folder}/${fileName}`);
		}
	} catch (err) {
		failedCount++;
		console.warn(`[${i + 1}/${allSessions.length}] Falló ${mMeta.folder}/${fileName}:`, err.message);
	}

	await sleep(600);
}

console.log(`\nBackup completo: ${savedCount} guardadas, ${skippedCount} ya existían, ${failedCount} errores.`);
