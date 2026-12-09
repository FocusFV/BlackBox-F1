"use client";

import { useEffect, useRef, useState } from "react";

import type { CarData, CarsData, Position, Positions, State } from "@/types/state.type";

import { inflate } from "@/lib/inflate";
import { utcToLocalMs } from "@/lib/utcToLocalMs";

import { useSettingsStore } from "@/stores/useSettingsStore";
import { useDataStore } from "@/stores/useDataStore";
import { useReplayStore } from "@/stores/useReplayStore";

import { useBuffer } from "@/hooks/useBuffer";
import { useStatefulBuffer } from "@/hooks/useStatefulBuffer";
import { saveBuffersToStorage, restoreBuffersFromStorage, clearBufferStorage } from "@/lib/bufferStorage";

const UPDATE_MS = 250;

type Props = {
	updateState: (state: State) => void;
	updatePosition: (pos: Positions) => void;
	updateCarData: (car: CarsData) => void;
};

export const useDataEngine = ({ updateState, updatePosition, updateCarData }: Props) => {
	const buffers = {
		ExtrapolatedClock: useStatefulBuffer(),
		TopThree: useStatefulBuffer(),
		TimingStats: useStatefulBuffer(),
		TimingAppData: useStatefulBuffer(),
		WeatherData: useStatefulBuffer(),
		TrackStatus: useStatefulBuffer(),
		SessionStatus: useStatefulBuffer(),
		DriverList: useStatefulBuffer(),
		RaceControlMessages: useStatefulBuffer(),
		SessionInfo: useStatefulBuffer(),
		SessionData: useStatefulBuffer(),
		LapCount: useStatefulBuffer(),
		TimingData: useStatefulBuffer(),
		TeamRadio: useStatefulBuffer(),
		ChampionshipPrediction: useStatefulBuffer(),
	};

	const carBuffer = useBuffer<CarsData>();
	const posBuffer = useBuffer<Positions>();

	const [maxDelay, setMaxDelay] = useState<number>(0);

	const delayRef = useRef<number>(0);

	useEffect(() => {
		const unsubscribe = useSettingsStore.subscribe(
			(state) => state.delay,
			(delay) => {
				delayRef.current = delay;
			},
			{ fireImmediately: true },
		);
		return () => unsubscribe();
	}, []);

	const intervalRef = useRef<NodeJS.Timeout | null>(null);
	const sessionKeyRef = useRef<string | number | null>(null);
	const lastSentStateRefs = useRef<Record<string, unknown>>({});
	const lastSentCarRef = useRef<CarsData | null>(null);
	const lastSentPosRef = useRef<Positions | null>(null);
	const lastMaxDelayRef = useRef<number>(0);

	// 🛰️ Intentar restaurar búfer persistido al montar (para que F5 no empiece en 0s)
	useEffect(() => {
		const restored = restoreBuffersFromStorage(buffers, carBuffer, posBuffer, sessionKeyRef.current);
		if (restored) {
			const delays = Object.values(buffers).map((b) => b.maxDelay()).filter((d) => d > 0);
			const initialMax = delays.length > 0 ? Math.min(...delays) : 0;
			if (initialMax > 0) {
				lastMaxDelayRef.current = initialMax;
				setMaxDelay(initialMax);
				useDataStore.getState().setMaxDelay(initialMax);
			}
		}

		const handleSave = () => {
			saveBuffersToStorage(buffers, carBuffer, posBuffer, sessionKeyRef.current);
		};

		window.addEventListener("pagehide", handleSave);
		window.addEventListener("beforeunload", handleSave);

		// Guardado periódico ligero cada 20s (solo último frame por buffer) para no bloquear el hilo de ejecución
		const saveTimer = setInterval(handleSave, 20000);

		return () => {
			window.removeEventListener("pagehide", handleSave);
			window.removeEventListener("beforeunload", handleSave);
			clearInterval(saveTimer);
		};
	}, []);

	const handleInitial = (payload: any) => {
		// 🛠️ Mapeo inteligente para capturar CarData.z o CarDataZ indistintamente
		const carZ = payload["CarData.z"] || payload["CarDataZ"];
		const posZ = payload["Position.z"] || payload["PositionZ"];
		const initial = { ...payload };

		updateState(initial);

		Object.keys(buffers).forEach((key) => {
			const data = initial[key as keyof typeof initial];
			const buffer = buffers[key as keyof typeof buffers];
			if (data) {
				buffer.push(data);
				lastSentStateRefs.current[key] = buffer.latest();
			}
		});

		if (carZ) {
			try {
				const carData = inflate<CarData>(carZ);
				if (carData?.Entries?.[0]?.Cars) {
					lastSentCarRef.current = carData.Entries[0].Cars;
					updateCarData(carData.Entries[0].Cars);

					for (const entry of carData.Entries) {
						carBuffer.pushTimed(entry.Cars, utcToLocalMs(entry.Utc));
					}
				}
			} catch (err) {
				console.error("[DataEngine] Error descomprimiendo CarData:", err);
			}
		}

		if (posZ) {
			try {
				const position = inflate<Position>(posZ);
				if (position?.Position?.[0]?.Entries) {
					lastSentPosRef.current = position.Position[0].Entries;
					updatePosition(position.Position[0].Entries);

					for (const entry of position.Position) {
						posBuffer.pushTimed(entry.Entries, utcToLocalMs(entry.Timestamp));
					}
				}
			} catch (err) {
				console.error("[DataEngine] Error descomprimiendo Position:", err);
			}
		}
	};

	const handleUpdate = (payload: any) => {
		// 🛡️ Detección en caliente de cambio de sesión (ej. de FP1 a FP2 o Qualy)
		if (payload.SessionInfo) {
			const newKey =
				payload.SessionInfo.Key || payload.SessionInfo.Path || payload.SessionInfo.Name;
			if (newKey && sessionKeyRef.current && newKey !== sessionKeyRef.current) {
				console.log(
					`[DataEngine] 🔄 Cambio de sesión detectado (${sessionKeyRef.current} -> ${newKey}). Purgando sesión anterior...`
				);
				sessionKeyRef.current = newKey;
				clearBufferStorage();
				Object.values(buffers).forEach((b) => b.reset());
				lastSentStateRefs.current = {};
				lastSentCarRef.current = null;
				lastSentPosRef.current = null;
				useDataStore.getState().resetSession();
			} else if (newKey && !sessionKeyRef.current) {
				sessionKeyRef.current = newKey;
			}
		}

		const carZ = payload["CarData.z"] || payload["CarDataZ"];
		const posZ = payload["Position.z"] || payload["PositionZ"];
		const update = { ...payload };

		Object.keys(buffers).forEach((key) => {
			const data = update[key as keyof typeof update];
			const buffer = buffers[key as keyof typeof buffers];
			if (data) buffer.push(data);
		});

		if (carZ) {
			try {
				const carData = inflate<CarData>(carZ);
				if (carData?.Entries) {
					for (const entry of carData.Entries) {
						carBuffer.pushTimed(entry.Cars, utcToLocalMs(entry.Utc));
					}
				}
			} catch (err) {
				console.error("[DataEngine] Error descomprimiendo CarData update:", err);
			}
		}

		if (posZ) {
			try {
				const position = inflate<Position>(posZ);
				if (position?.Position) {
					for (const entry of position.Position) {
						posBuffer.pushTimed(entry.Entries, utcToLocalMs(entry.Timestamp));
					}
				}
			} catch (err) {
				console.error("[DataEngine] Error descomprimiendo Position update:", err);
			}
		}
	};

	const handleCurrentState = () => {
		if (useReplayStore.getState().active) return;
		const delay = delayRef.current;

		if (delay === 0) {
			const changedStateFrame: Record<string, State[keyof State]> = {};
			let hasStateChange = false;

			Object.keys(buffers).forEach((key) => {
				const buffer = buffers[key as keyof typeof buffers];
				const latest = buffer.latest() as State[keyof State];
				if (latest && latest !== lastSentStateRefs.current[key]) {
					lastSentStateRefs.current[key] = latest;
					changedStateFrame[key] = latest;
					hasStateChange = true;
				}
			});

			// 🛡️ Solo actualizamos Zustand si realmente cambió algún dato desde el último frame
			if (hasStateChange) {
				updateState(changedStateFrame as State);
			}

			const carFrame = carBuffer.latest();
			if (carFrame && carFrame !== lastSentCarRef.current) {
				lastSentCarRef.current = carFrame;
				updateCarData(carFrame);
			}

			const posFrame = posBuffer.latest();
			if (posFrame && posFrame !== lastSentPosRef.current) {
				lastSentPosRef.current = posFrame;
				updatePosition(posFrame);
			}

			// 🛡️ En vivo (delay === 0): limpiar frames con más de 15s para mantener el consumo de RAM al mínimo
			const liveThreshold = Date.now() - 15_000;
			Object.values(buffers).forEach((b) => b.cleanup(liveThreshold));
			carBuffer.cleanup(liveThreshold);
			posBuffer.cleanup(liveThreshold);
		} else {
			const delayedTimestamp = Date.now() - delay * 1000;
			const changedStateFrame: Record<string, State[keyof State]> = {};
			let hasStateChange = false;

			Object.keys(buffers).forEach((key) => {
				const buffer = buffers[key as keyof typeof buffers];
				const delayed = (buffer.delayed(delayedTimestamp) ?? buffer.latest()) as State[keyof State];

				if (delayed && delayed !== lastSentStateRefs.current[key]) {
					lastSentStateRefs.current[key] = delayed;
					changedStateFrame[key] = delayed;
					hasStateChange = true;
				}

				buffer.cleanup(delayedTimestamp);
			});

			if (hasStateChange) {
				updateState(changedStateFrame as State);
			}

			const carFrame = carBuffer.delayed(delayedTimestamp) ?? carBuffer.latest();
			if (carFrame && carFrame !== lastSentCarRef.current) {
				lastSentCarRef.current = carFrame;
				updateCarData(carFrame);
			}
			carBuffer.cleanup(delayedTimestamp);

			const posFrame = posBuffer.delayed(delayedTimestamp) ?? posBuffer.latest();
			if (posFrame && posFrame !== lastSentPosRef.current) {
				lastSentPosRef.current = posFrame;
				updatePosition(posFrame);
			}
			posBuffer.cleanup(delayedTimestamp);
		}

		const delays = Object.values(buffers)
			.map((buffer) => buffer.maxDelay())
			.filter((d) => d > 0);
		const calculatedMax = delays.length > 0 ? Math.min(...delays) : 0;

		if (calculatedMax !== lastMaxDelayRef.current) {
			const prevMax = lastMaxDelayRef.current;
			lastMaxDelayRef.current = calculatedMax;
			// Solo re-renderizar DashboardLayout con setMaxDelay si todavía está sincronizando el delay inicial
			if (delay > 0 && (calculatedMax <= delay + 1 || prevMax < delay)) {
				setMaxDelay(calculatedMax);
			}
			// Actualizar maxDelay en Zustand como máximo cada 2 segundos para evitar churn innecesario
			if (Math.abs(calculatedMax - prevMax) >= 2 || calculatedMax <= delay) {
				useDataStore.getState().setMaxDelay(calculatedMax);
			}
		}
	};

	useEffect(() => {
		intervalRef.current = setInterval(handleCurrentState, UPDATE_MS);
		return () => (intervalRef.current ? clearInterval(intervalRef.current) : void 0);
	}, []);

	return {
		handleUpdate,
		handleInitial,
		maxDelay,
	};
};
