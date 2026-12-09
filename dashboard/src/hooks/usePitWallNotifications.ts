"use client";

import { useEffect, useRef } from "react";
import { useDataStore } from "@/stores/useDataStore";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { useReplayStore } from "@/stores/useReplayStore";
import { isFavoriteDriver } from "@/lib/favoriteDriver";

function sendBrowserNotification(title: string, body: string) {
	if (typeof window === "undefined" || !("Notification" in window)) return;
	if (Notification.permission !== "granted") return;
	try {
		new Notification(title, {
			body,
			icon: "/favicon.png",
			badge: "/favicon.png",
			tag: `blackbox-${title}`,
		});
	} catch {
		// Silenciar en navegadores que restringen Notification sin SW push
	}
}

export function usePitWallNotifications() {
	const enabled = useSettingsStore((s) => s.pitWallNotifications);
	const favoriteDrivers = useSettingsStore((s) => s.favoriteDrivers);
	const isReplay = useReplayStore((s) => s.active);

	const trackStatus = useDataStore((s) => s.state?.TrackStatus?.Status);
	const drivers = useDataStore((s) => s.state?.DriverList);
	const timingLines = useDataStore((s) => s.state?.TimingData?.Lines);

	const prevTrackStatusRef = useRef<string | null>(null);
	const prevPitMapRef = useRef<Record<string, boolean>>({});

	// 1. Alertas de Safety Car / VSC / Bandera Roja
	useEffect(() => {
		if (!enabled || isReplay || !trackStatus) {
			prevTrackStatusRef.current = trackStatus || null;
			return;
		}
		if (prevTrackStatusRef.current && prevTrackStatusRef.current !== trackStatus) {
			if (trackStatus === "4") {
				sendBrowserNotification("Safety Car en Pista", "Se desplegó el Safety Car. Ventana ideal para parada en boxes.");
			} else if (trackStatus === "6") {
				sendBrowserNotification("Virtual Safety Car (VSC)", "Neutralización VSC activa en el circuito.");
			} else if (trackStatus === "5") {
				sendBrowserNotification("BANDERA ROJA", "Sesión suspendida por Dirección de Carrera.");
			}
		}
		prevTrackStatusRef.current = trackStatus;
	}, [enabled, isReplay, trackStatus]);

	// 2. Alerta cuando un piloto favorito entra a Boxes
	useEffect(() => {
		if (!enabled || isReplay || !drivers || !timingLines || favoriteDrivers.length === 0) return;

		for (const [num, line] of Object.entries(timingLines)) {
			if (!isFavoriteDriver(num, favoriteDrivers)) continue;
			const inPit = Boolean((line as any)?.InPit);
			const prev = prevPitMapRef.current[num];
			if (prev === false && inPit === true) {
				const drv = drivers[num];
				const name = drv?.FullName || drv?.Tla || `#${num}`;
				sendBrowserNotification(`PIT STOP · ${drv?.Tla || num}`, `${name} acaba de ingresar al Pit Lane.`);
			}
			prevPitMapRef.current[num] = inPit;
		}
	}, [enabled, isReplay, drivers, timingLines, favoriteDrivers]);
}
