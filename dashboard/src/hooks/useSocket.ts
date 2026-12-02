import { useEffect, useState } from "react";

import type { MessageInitial, MessageUpdate } from "@/types/message.type";

import { env } from "@/env";

type Props = {
	handleInitial: (data: MessageInitial) => void;
	handleUpdate: (data: MessageUpdate) => void;
};

export const useSocket = ({ handleInitial, handleUpdate }: Props) => {
	const [connected, setConnected] = useState<boolean>(false);

	useEffect(() => {
		// 🛡️ El modo simulación/test está habilitado únicamente en desarrollo local
		const isDev = process.env.NODE_ENV === "development";
		const secretToken = isDev ? (process.env.NEXT_PUBLIC_SIMULATION_TOKEN || "") : "";
		const searchParams = isDev && typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
		const hasSimToken = Boolean(
			isDev &&
			secretToken &&
			secretToken.length >= 16 &&
			searchParams &&
			(searchParams.get("test_mode") === secretToken || searchParams.get("token") === secretToken)
		);
		const isSimActive =
			isDev &&
			typeof window !== "undefined" &&
			(sessionStorage.getItem("f1_pitwall_sim") === "active" || hasSimToken);

		if (isSimActive) {
			setConnected(true);
			return;
		}

		let isMounted = true;

		// 🚀 Carga inicial instantánea vía HTTP GET para hidratar la grilla en milisegundos con fallback a proxy local
		const hydrateInitial = async () => {
			const urls = [`${env.NEXT_PUBLIC_LIVE_URL}/api/current`, "/api/current"];
			for (const url of urls) {
				try {
					const res = await fetch(url);
					if (res.ok) {
						const data = await res.json();
						if (isMounted && data && Object.keys(data).length > 0) {
							handleInitial(data);
							break;
						}
					}
				} catch (e) {
					console.warn(`[useSocket] Intento de hidratación falló en ${url}:`, e);
				}
			}
		};
		hydrateInitial();

		const sse = new EventSource(`${env.NEXT_PUBLIC_LIVE_URL}/api/realtime`);

		sse.onerror = () => setConnected(false);
		sse.onopen = () => setConnected(true);

		sse.addEventListener("initial", (message) => {
			try {
				const parsed = JSON.parse(message.data);
				if (parsed && Object.keys(parsed).length > 0) {
					handleInitial(parsed);
				}
			} catch (e) {
				console.error("Error procesando evento initial SSE:", e);
			}
		});

		sse.addEventListener("update", (message) => {
			try {
				handleUpdate(JSON.parse(message.data));
			} catch (e) {
				console.error("Error procesando update SSE:", e);
			}
		});

		return () => {
			isMounted = false;
			sse.close();
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	return { connected };
};
