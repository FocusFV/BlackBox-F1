import { NextResponse } from "next/server";

// Caché acotada en memoria para evitar llamadas redundantes y fugas de memoria
const MAX_CACHE_ENTRIES = 200;
const transcriptionCache = new Map<string, { original: string; translated: string }>();

// Rate limit simple en memoria por IP (máx. 10 requests por minuto)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 10;
const ipRateLimits = new Map<string, { count: number; resetAt: number }>();

const ALLOWED_AUDIO_HOSTS = new Set(["livetiming.formula1.com"]);
const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB

function getClientIp(req: Request): string {
	return (
		req.headers.get("cf-connecting-ip") ||
		req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
		"unknown"
	);
}

function isRateLimited(ip: string): boolean {
	const now = Date.now();
	if (ipRateLimits.size > 1000) {
		for (const [k, v] of ipRateLimits.entries()) {
			if (now >= v.resetAt) ipRateLimits.delete(k);
		}
	}
	const entry = ipRateLimits.get(ip);
	if (!entry || now >= entry.resetAt) {
		ipRateLimits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
		return false;
	}
	entry.count += 1;
	return entry.count > RATE_LIMIT_MAX_REQUESTS;
}

function validateAudioUrl(rawUrl: string): string | null {
	try {
		const parsed = new URL(rawUrl);
		if (parsed.protocol !== "https:") return null;
		if (parsed.username || parsed.password) return null;
		if (parsed.port && parsed.port !== "443") return null;
		if (!ALLOWED_AUDIO_HOSTS.has(parsed.hostname.toLowerCase())) return null;
		if (!parsed.pathname.toLowerCase().endsWith(".mp3")) return null;
		return parsed.toString();
	} catch {
		return null;
	}
}

function setBoundedCache(key: string, value: { original: string; translated: string }) {
	if (transcriptionCache.size >= MAX_CACHE_ENTRIES) {
		const oldestKey = transcriptionCache.keys().next().value;
		if (oldestKey) transcriptionCache.delete(oldestKey);
	}
	transcriptionCache.set(key, value);
}

export async function GET(req: Request) {
	const { searchParams } = new URL(req.url);
	const rawAudioUrl = searchParams.get("url");

	if (!rawAudioUrl) {
		return NextResponse.json({ error: "Falta el parámetro url" }, { status: 400 });
	}

	const audioUrl = validateAudioUrl(rawAudioUrl);
	if (!audioUrl) {
		return NextResponse.json({ error: "URL de audio no permitida" }, { status: 400 });
	}

	// 1. Verificar si ya fue transcripto previamente (no consume rate limit)
	if (transcriptionCache.has(audioUrl)) {
		return NextResponse.json({
			success: true,
			cached: true,
			data: transcriptionCache.get(audioUrl),
		});
	}

	if (isRateLimited(getClientIp(req))) {
		return NextResponse.json(
			{ error: "Demasiadas solicitudes. Intentá nuevamente en un minuto." },
			{ status: 429 }
		);
	}

	const apiKey = process.env.GEMINI_API_KEY;

	// Si no hay API key configurada en las variables de entorno
	if (!apiKey) {
		return NextResponse.json({
			success: false,
			message: "Subtítulos automáticos no disponibles temporalmente.",
		});
	}

	const controller = new AbortController();
	const timeoutId = setTimeout(() => controller.abort(), 12_000);

	try {
		// 2. Descargar el archivo .mp3 únicamente desde origen FOM verificado (sin redirecciones abiertas)
		const audioRes = await fetch(audioUrl, {
			redirect: "error",
			signal: controller.signal,
		});
		if (!audioRes.ok) {
			return NextResponse.json(
				{ error: "No se pudo descargar el audio de la radio" },
				{ status: 502 }
			);
		}

		const contentLength = Number(audioRes.headers.get("content-length") || "0");
		if (contentLength > MAX_AUDIO_BYTES) {
			return NextResponse.json({ error: "Archivo de audio demasiado grande" }, { status: 413 });
		}

		const arrayBuffer = await audioRes.arrayBuffer();
		if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_AUDIO_BYTES) {
			return NextResponse.json({ error: "Tamaño de audio inválido" }, { status: 413 });
		}

		const base64Audio = Buffer.from(arrayBuffer).toString("base64");

		// 3. Procesar transcripción y traducción con Gemini Flash
		const geminiRes = await fetch(
			`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
			{
				method: "POST",
				headers: { "Content-Type": "application/json" },
				signal: controller.signal,
				body: JSON.stringify({
					contents: [
						{
							parts: [
								{
									text: "Escucha este audio de radio de equipo de Fórmula 1. Transcribe lo que dice el piloto o ingeniero en inglés original y tradúcelo al español neutro. Responde ÚNICAMENTE un JSON con esta estructura exacta: {\"original\": \"texto en ingles\", \"translated\": \"texto en español\"}",
								},
								{
									inlineData: {
										mimeType: "audio/mp3",
										data: base64Audio,
									},
								},
							],
						},
					],
					generationConfig: {
						responseMimeType: "application/json",
					},
				}),
			}
		);

		if (!geminiRes.ok) {
			const err = await geminiRes.text();
			console.error("[radio-transcribe] Gemini API error:", geminiRes.status, err);
			return NextResponse.json({ error: "Error en el servicio de transcripción" }, { status: 502 });
		}

		const result = await geminiRes.json();
		const rawText = result.candidates?.[0]?.content?.parts?.[0]?.text;

		if (!rawText) {
			return NextResponse.json({ error: "No se obtuvo respuesta de transcripción" }, { status: 500 });
		}

		const parsed = JSON.parse(rawText);
		if (typeof parsed?.original !== "string" || typeof parsed?.translated !== "string") {
			return NextResponse.json({ error: "Formato de transcripción inválido" }, { status: 502 });
		}

		const cleanData = {
			original: parsed.original.slice(0, 1000),
			translated: parsed.translated.slice(0, 1000),
		};
		setBoundedCache(audioUrl, cleanData);

		return NextResponse.json({
			success: true,
			cached: false,
			data: cleanData,
		});
	} catch (err: any) {
		console.error("[radio-transcribe] Error:", err);
		return NextResponse.json(
			{ error: "Error procesando transcripción" },
			{ status: 500 }
		);
	} finally {
		clearTimeout(timeoutId);
	}
}
