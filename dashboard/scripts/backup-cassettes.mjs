/**
 * Script privado para el dueño de Blackbox F1:
 * Descarga todas las carreras completadas de una temporada y las guarda comprimidas (.json.gz)
 * directamente en la carpeta local que elijas (ej: tu carpeta sincronizada de Google Drive).
 *
 * Uso:
 *   node dashboard/scripts/backup-cassettes.mjs 2026 "C:/Users/tu_usuario/Google Drive/BlackboxF1/2026"
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const year = process.argv[2] || "2026";
const outDir = path.resolve(process.argv[3] || `./cassettes_${year}`);
const baseApi = process.env.BLACKBOX_API_URL || "https://blackboxf1.com";

fs.mkdirSync(outDir, { recursive: true });

console.log(`Consultando sesiones ${year} desde ${baseApi}...`);
const listRes = await fetch(`${baseApi}/api/replay?list=1&year=${year}`);
if (!listRes.ok) {
	console.error(`Error listando sesiones: HTTP ${listRes.status}`);
	process.exit(1);
}

const { sessions } = await listRes.json();
const races = (sessions || []).filter((s) => String(s.session_name || "").toLowerCase() === "race");
console.log(`Encontradas ${races.length} carreras completas en ${year}. Guardando en: ${outDir}\n`);

for (let i = 0; i < races.length; i++) {
	const r = races[i];
	const slug = `${r.year}_${String(i + 1).padStart(2, "0")}_${r.country_name}_${r.location}_${r.session_name}`
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "_")
		.replace(/^_|_$/g, "");
	const dest = path.join(outDir, `${slug}.blackbox.json.gz`);

	if (fs.existsSync(dest)) {
		console.log(`[${i + 1}/${races.length}] Ya existe: ${slug}.blackbox.json.gz`);
		continue;
	}

	const res = await fetch(`${baseApi}/api/replay?session_key=${r.session_key}`);
	if (!res.ok) {
		console.warn(`[${i + 1}/${races.length}] Error HTTP ${res.status} en session_key=${r.session_key}`);
		continue;
	}
	const bundle = await res.json();
	const payload = JSON.stringify({
		...bundle,
		format: "blackbox-replay-v1",
		label: `${r.country_name} ${r.year} · ${r.session_name}`,
	});
	const gz = zlib.gzipSync(payload);
	fs.writeFileSync(dest, gz);
	console.log(`[${i + 1}/${races.length}] Guardado ${(gz.length / 1024).toFixed(1)} KB -> ${slug}.blackbox.json.gz`);

	// Pausa breve para no disparar rate limits de OpenF1
	await new Promise((resolve) => setTimeout(resolve, 1200));
}

console.log("\nBackup completo.");
