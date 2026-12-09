import { create } from "zustand";

export interface ReplayMarker {
	timeMs: number;
	type: "SC" | "VSC" | "RED" | "CHEQUERED" | "START";
	label: string;
	lap?: number;
}

export type ReplaySpeed = 1 | 2 | 4 | 10;

interface ReplayStoreState {
	active: boolean;
	loading: boolean;
	error: string | null;
	sessionKey: number | null;
	sessionLabel: string;
	circuitKey: number | null;
	year: number | null;
	playing: boolean;
	speed: ReplaySpeed;
	currentTimeMs: number;
	startTimeMs: number;
	endTimeMs: number;
	currentLap: number;
	totalLaps: number;
	lapStartTimes: Record<number, number>;
	markers: ReplayMarker[];
	pendingSeekMs: number | null;

	startLoading: (sessionKey: number, label: string) => void;
	setLoaded: (payload: {
		sessionKey: number;
		sessionLabel: string;
		circuitKey: number | null;
		year: number | null;
		startTimeMs: number;
		endTimeMs: number;
		totalLaps: number;
		lapStartTimes: Record<number, number>;
		markers: ReplayMarker[];
	}) => void;
	setError: (err: string) => void;
	setPlaying: (playing: boolean) => void;
	togglePlaying: () => void;
	setSpeed: (speed: ReplaySpeed) => void;
	setProgress: (currentTimeMs: number, currentLap: number) => void;
	seekToMs: (ms: number) => void;
	seekToLap: (lap: number) => void;
	consumePendingSeek: () => number | null;
	stop: () => void;
}

export const useReplayStore = create<ReplayStoreState>((set, get) => ({
	active: false,
	loading: false,
	error: null,
	sessionKey: null,
	sessionLabel: "",
	circuitKey: null,
	year: null,
	playing: false,
	speed: 2,
	currentTimeMs: 0,
	startTimeMs: 0,
	endTimeMs: 0,
	currentLap: 1,
	totalLaps: 0,
	lapStartTimes: {},
	markers: [],
	pendingSeekMs: null,

	startLoading: (sessionKey, label) =>
		set({
			active: true,
			loading: true,
			error: null,
			sessionKey,
			sessionLabel: label,
			playing: false,
		}),

	setLoaded: (p) =>
		set({
			active: true,
			loading: false,
			error: null,
			sessionKey: p.sessionKey,
			sessionLabel: p.sessionLabel,
			circuitKey: p.circuitKey,
			year: p.year,
			playing: true,
			startTimeMs: p.startTimeMs,
			endTimeMs: p.endTimeMs,
			currentTimeMs: p.startTimeMs,
			currentLap: 1,
			totalLaps: p.totalLaps,
			lapStartTimes: p.lapStartTimes,
			markers: p.markers,
			pendingSeekMs: null,
		}),

	setError: (error) => set({ loading: false, error, playing: false }),

	setPlaying: (playing) => set({ playing }),

	togglePlaying: () => set((s) => ({ playing: !s.playing })),

	setSpeed: (speed) => set({ speed }),

	setProgress: (currentTimeMs, currentLap) => set({ currentTimeMs, currentLap }),

	seekToMs: (ms) => {
		const { startTimeMs, endTimeMs } = get();
		const clamped = Math.max(startTimeMs, Math.min(endTimeMs, ms));
		set({ currentTimeMs: clamped, pendingSeekMs: clamped });
	},

	seekToLap: (lap) => {
		const { lapStartTimes, startTimeMs, endTimeMs } = get();
		const target = lapStartTimes[lap];
		if (typeof target === "number") {
			const clamped = Math.max(startTimeMs, Math.min(endTimeMs, target));
			set({ currentTimeMs: clamped, currentLap: lap, pendingSeekMs: clamped });
		}
	},

	consumePendingSeek: () => {
		const v = get().pendingSeekMs;
		if (v !== null) set({ pendingSeekMs: null });
		return v;
	},

	stop: () =>
		set({
			active: false,
			loading: false,
			error: null,
			sessionKey: null,
			sessionLabel: "",
			circuitKey: null,
			year: null,
			playing: false,
			currentTimeMs: 0,
			startTimeMs: 0,
			endTimeMs: 0,
			currentLap: 1,
			totalLaps: 0,
			lapStartTimes: {},
			markers: [],
			pendingSeekMs: null,
		}),
}));
