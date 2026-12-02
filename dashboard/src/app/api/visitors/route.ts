import { NextResponse } from "next/server";

export const revalidate = 60; // Cache de 1 minuto

const BASE_VISITORS = 6123;
let cachedTotal = BASE_VISITORS;
let lastUpdate = 0;

export async function GET(request: Request) {
	const { searchParams } = new URL(request.url);
	const shouldHit = searchParams.get("hit") === "1";
	const now = Date.now();

	// Enfriamiento mínimo de 3s en ?hit=1 para evitar ráfagas hacia visitorbadge.io
	const canHit = shouldHit && now - lastUpdate > 3000;
	if (canHit || now - lastUpdate > 60000) {
		const controller = new AbortController();
		const timeoutId = setTimeout(() => controller.abort(), 5000);
		try {
			const res = await fetch("https://api.visitorbadge.io/api/visitors?path=FocusFV.Blackbox-F1", {
				cache: "no-store",
				signal: controller.signal,
			});

			if (res.ok) {
				const svg = await res.text();
				const matches = [...svg.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map((m) => m[1]);
				if (matches && matches[1]) {
					const count = parseInt(matches[1].replace(/,/g, ""), 10);
					if (!isNaN(count) && count >= 0) {
						cachedTotal = BASE_VISITORS + count;
						lastUpdate = now;
					}
				}
			}
		} catch (error) {
			console.error("Error obteniendo contador de espectadores:", error);
		} finally {
			clearTimeout(timeoutId);
		}
	}

	return NextResponse.json({
		count: cachedTotal,
		formatted: cachedTotal.toLocaleString("es-AR"),
	});
}
