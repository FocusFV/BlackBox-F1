import pako from "pako";
import { useDataStore } from "@/stores/useDataStore";
import { useReplayStore, type ReplayMarker } from "@/stores/useReplayStore";
import { merge } from "@/lib/merge";
import { inflate } from "@/lib/inflate";
import type { CarData, Position, State } from "@/types/state.type";

interface CompactLap {
	n: string;
	lap: number;
	t: number;
	dur: number | null;
	s1: number | null;
	s2: number | null;
	s3: number | null;
	st: number | null;
	pitOut: boolean;
}

export interface ReplayBundle {
	format?: "blackbox-replay-v1";
	label?: string;
	session: {
		session_key: number;
		meeting_key: number;
		circuit_key: number;
		session_name: string;
		session_type: string;
		country_name: string;
		country_code: string;
		location: string;
		circuit_short_name: string;
		gmt_offset: string;
		date_start: string;
		date_end: string;
		year: number;
	};
	drivers: {
		n: string;
		tla: string;
		full: string;
		bcast: string;
		first: string;
		last: string;
		team: string;
		color: string;
	}[];
	laps: CompactLap[];
	stints: { n: string; stint: number; start: number; end: number; comp: string; age: number }[];
	pits: { n: string; t: number; lap: number; dur: number }[];
	raceControl: { t: number; utc: string; msg: string; cat: string; flag: string; scope: string; sector?: number; lap?: number }[];
	teamRadio: { t: number; utc: string; n: string; url: string }[];
	weather: { t: number; air: string; track: string; hum: string; rain: string; wind: string; windDir: string; pres: string }[];
}

interface JsonlEvent {
	kind: "initial" | "update";
	ts: number;
	topic?: string;
	data: any;
}

function fmtLapSec(sec: number | null): string {
	if (sec === null || !Number.isFinite(sec) || sec <= 0) return "";
	const mins = Math.floor(sec / 60);
	const rem = sec % 60;
	if (mins > 0) {
		return `${mins}:${rem.toFixed(3).padStart(6, "0")}`;
	}
	return rem.toFixed(3);
}

function decodeGzipBytesIfNeeded(bytes: Uint8Array, filenameHint: string = ""): string {
	const isGzipMagic = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
	if (isGzipMagic || filenameHint.toLowerCase().endsWith(".gz")) {
		try {
			return pako.ungzip(bytes, { to: "string" });
		} catch {
			return new TextDecoder().decode(bytes);
		}
	}
	return new TextDecoder().decode(bytes);
}

class ReplayEngineController {
	private mode: "bundle" | "jsonl" | null = null;
	private bundle: ReplayBundle | null = null;
	private jsonlEvents: JsonlEvent[] = [];
	private jsonlCursor = 0;
	private jsonlState: Record<string, any> = {};
	private jsonlBaseInitial: Record<string, any> | null = null;
	private jsonlLastCarData: any = null;
	private jsonlLastPositions: any = null;

	private lapsByDriver: Map<string, CompactLap[]> = new Map();
	private stintsByDriver: Map<string, ReplayBundle["stints"]> = new Map();
	private pitsByDriver: Map<string, ReplayBundle["pits"]> = new Map();
	private driverList: Record<string, any> = {};
	private timer: ReturnType<typeof setInterval> | null = null;
	private lastTickWallMs = 0;

	public async loadAndStart(sessionKey: number, label: string) {
		this.stop(false);
		useReplayStore.getState().startLoading(sessionKey, label);

		try {
			const res = await fetch(`/api/replay?session_key=${sessionKey}`);
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const bundle: ReplayBundle = await res.json();
			this.initFromBundle(bundle, label);
		} catch (err: any) {
			useReplayStore.getState().setError(err?.message || "No se pudo cargar el replay de la sesión.");
		}
	}

	public async loadCassetteFile(file: File) {
		this.stop(false);
		const label = file.name.replace(/\.(jsonl\.gz|json\.gz|jsonl|json|blackbox)$/gi, "");
		useReplayStore.getState().startLoading(0, `Cassette · ${label}`);

		try {
			const buf = new Uint8Array(await file.arrayBuffer());
			const text = decodeGzipBytesIfNeeded(buf, file.name);
			this.parseAndStartText(text, label);
		} catch (err: any) {
			useReplayStore.getState().setError(err?.message || "Formato de cassette no reconocido.");
		}
	}

	public async loadCassetteFromUrl(rawUrl: string, customLabel?: string) {
		this.stop(false);
		const label = customLabel || rawUrl.split("/").pop() || "Cassette Remoto";
		useReplayStore.getState().startLoading(0, `Cassette · ${label}`);

		try {
			const res = await fetch(`/api/replay?cassette_url=${encodeURIComponent(rawUrl)}`);
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const buf = new Uint8Array(await res.arrayBuffer());
			const text = decodeGzipBytesIfNeeded(buf, rawUrl);
			this.parseAndStartText(text, label);
		} catch (err: any) {
			useReplayStore.getState().setError(err?.message || "No se pudo descargar el cassette.");
		}
	}

	private parseAndStartText(rawText: string, label: string) {
		const trimmed = rawText.trim();
		if (!trimmed) throw new Error("El cassette está vacío.");

		// 1. Detectar JSON completo (ReplayBundle exportado / simulador)
		if (trimmed.startsWith("{")) {
			try {
				const parsed = JSON.parse(trimmed);
				if (parsed && parsed.session && Array.isArray(parsed.drivers) && Array.isArray(parsed.laps)) {
					this.initFromBundle(parsed as ReplayBundle, parsed.label || label);
					return;
				}
			} catch {
				// Puede ser JSONL (múltiples líneas JSON); seguimos abajo
			}
		}

		// 2. Parsear JSONL línea por línea (grabador recorder.rs o SignalR dump)
		const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
		const events: JsonlEvent[] = [];
		let syntheticTs = Date.now();

		for (let i = 0; i < lines.length; i++) {
			try {
				const obj = JSON.parse(lines[i]);
				if (obj && (obj.kind === "initial" || obj.kind === "update")) {
					const ts = typeof obj.ts === "number" ? obj.ts : (syntheticTs += 250);
					events.push({ kind: obj.kind, ts, topic: obj.topic, data: obj.data });
				} else if (i === 0 && obj && (obj.TimingData || obj.DriverList || obj.SessionInfo)) {
					events.push({ kind: "initial", ts: syntheticTs, data: obj });
				} else if (obj && typeof obj === "object") {
					// Línea con claves de tópico directo { TimingData: ... }
					syntheticTs += 250;
					for (const [topic, payload] of Object.entries(obj)) {
						events.push({ kind: "update", ts: syntheticTs, topic, data: payload });
					}
				}
			} catch {
				// Ignorar línea corrupta puntual sin abortar el cassette
			}
		}

		if (events.length === 0) {
			throw new Error("El archivo no contiene frames válidos de telemetría Blackbox.");
		}

		this.initFromJsonl(events, label);
	}

	private initFromJsonl(events: JsonlEvent[], label: string) {
		events.sort((a, b) => a.ts - b.ts);
		this.mode = "jsonl";
		this.bundle = null;
		this.jsonlEvents = events;
		this.jsonlCursor = 0;
		this.jsonlState = {};
		this.jsonlLastCarData = null;
		this.jsonlLastPositions = null;

		const firstInitial = events.find((e) => e.kind === "initial");
		this.jsonlBaseInitial = firstInitial ? firstInitial.data : null;

		const startTimeMs = events[0].ts;
		const endTimeMs = Math.max(startTimeMs + 1000, events[events.length - 1].ts);

		let totalLaps = 1;
		const lapStartTimes: Record<number, number> = { 1: startTimeMs };
		const markers: ReplayMarker[] = [];

		for (const ev of events) {
			if (ev.topic === "LapCount" && typeof ev.data?.CurrentLap === "number") {
				const lap = ev.data.CurrentLap;
				if (lap > totalLaps) totalLaps = lap;
				if (!lapStartTimes[lap]) lapStartTimes[lap] = ev.ts;
			}
			if (ev.topic === "LapCount" && typeof ev.data?.TotalLaps === "number" && ev.data.TotalLaps > totalLaps) {
				totalLaps = ev.data.TotalLaps;
			}
			if (ev.topic === "TrackStatus") {
				const st = String(ev.data?.Status || "");
				if (st === "4") markers.push({ timeMs: ev.ts, type: "SC", label: "Safety Car" });
				else if (st === "5") markers.push({ timeMs: ev.ts, type: "RED", label: "Bandera Roja" });
				else if (st === "6") markers.push({ timeMs: ev.ts, type: "VSC", label: "VSC" });
			}
		}

		const sInfo = this.jsonlBaseInitial?.SessionInfo;
		useReplayStore.getState().setLoaded({
			sessionKey: sInfo?.Key || 0,
			sessionLabel: label,
			circuitKey: sInfo?.Meeting?.Circuit?.Key || null,
			year: new Date(startTimeMs).getUTCFullYear(),
			startTimeMs,
			endTimeMs,
			totalLaps,
			lapStartTimes,
			markers,
		});

		this.seekJsonlTo(startTimeMs);
		this.startLoop();
	}

	private applyJsonlEvent(ev: JsonlEvent) {
		if (ev.kind === "initial" && ev.data) {
			this.jsonlState = { ...ev.data };
			this.processCompressedTopics(ev.data);
			return;
		}
		if (ev.kind === "update" && ev.topic) {
			if (ev.topic === "CarData.z" || ev.topic === "CarDataZ") {
				try {
					const parsed = inflate<CarData>(ev.data);
					const lastEntry = parsed?.Entries?.[parsed.Entries.length - 1];
					if (lastEntry?.Cars) this.jsonlLastCarData = lastEntry.Cars;
				} catch {}
			} else if (ev.topic === "Position.z" || ev.topic === "PositionZ") {
				try {
					const parsed = inflate<Position>(ev.data);
					const lastEntry = parsed?.Position?.[parsed.Position.length - 1];
					if (lastEntry?.Entries) this.jsonlLastPositions = lastEntry.Entries;
				} catch {}
			} else {
				this.jsonlState[ev.topic] = merge(this.jsonlState[ev.topic] ?? {}, ev.data);
			}
		}
	}

	private processCompressedTopics(obj: any) {
		const carZ = obj["CarData.z"] || obj["CarDataZ"];
		const posZ = obj["Position.z"] || obj["PositionZ"];
		if (carZ) {
			try {
				const c = inflate<CarData>(carZ);
				if (c?.Entries?.[0]?.Cars) this.jsonlLastCarData = c.Entries[0].Cars;
			} catch {}
		}
		if (posZ) {
			try {
				const p = inflate<Position>(posZ);
				if (p?.Position?.[0]?.Entries) this.jsonlLastPositions = p.Position[0].Entries;
			} catch {}
		}
	}

	private seekJsonlTo(targetMs: number) {
		// Si retrocedemos en el tiempo, reconstruimos limpio desde el índice 0
		if (this.jsonlCursor > 0 && (this.jsonlCursor >= this.jsonlEvents.length || this.jsonlEvents[this.jsonlCursor - 1].ts > targetMs)) {
			this.jsonlCursor = 0;
			this.jsonlState = this.jsonlBaseInitial ? { ...this.jsonlBaseInitial } : {};
			this.jsonlLastCarData = null;
			this.jsonlLastPositions = null;
		}

		let applied = 0;
		while (this.jsonlCursor < this.jsonlEvents.length && this.jsonlEvents[this.jsonlCursor].ts <= targetMs) {
			this.applyJsonlEvent(this.jsonlEvents[this.jsonlCursor]);
			this.jsonlCursor++;
			applied++;
		}

		if (applied > 0 || targetMs === this.jsonlEvents[0]?.ts) {
			const ds = useDataStore.getState();
			ds.setState({ ...this.jsonlState, Heartbeat: { Utc: new Date().toISOString() } } as State);
			if (this.jsonlLastCarData) ds.setCarsData(this.jsonlLastCarData);
			if (this.jsonlLastPositions) ds.setPositions(this.jsonlLastPositions);
		}

		const curLap = Number(this.jsonlState?.LapCount?.CurrentLap || 1);
		useReplayStore.getState().setProgress(targetMs, curLap);
	}

	private initFromBundle(bundle: ReplayBundle, label: string) {
		if (!bundle?.session || !Array.isArray(bundle.drivers) || bundle.drivers.length === 0) {
			throw new Error("Datos de sesión insuficientes en el cassette.");
		}

		this.mode = "bundle";
		this.bundle = bundle;
		this.jsonlEvents = [];
		this.lapsByDriver.clear();
		this.stintsByDriver.clear();
		this.pitsByDriver.clear();
		this.driverList = {};

		bundle.drivers.forEach((d, idx) => {
			this.driverList[d.n] = {
				RacingNumber: d.n,
				BroadcastName: d.bcast,
				FullName: d.full,
				Tla: d.tla,
				Line: idx + 1,
				TeamName: d.team,
				TeamColour: d.color.replace("#", ""),
				FirstName: d.first,
				LastName: d.last,
				Reference: d.tla,
				HeadshotUrl: "",
				CountryCode: "",
			};
		});

		let minLapMs = Infinity;
		let maxLapMs = 0;
		let maxLapNum = 1;
		const lapStartTimes: Record<number, number> = {};

		for (const l of bundle.laps) {
			const arr = this.lapsByDriver.get(l.n) || [];
			arr.push(l);
			this.lapsByDriver.set(l.n, arr);

			if (l.t < minLapMs) minLapMs = l.t;
			const endEst = l.t + (l.dur ? l.dur * 1000 : 95000);
			if (endEst > maxLapMs) maxLapMs = endEst;
			if (l.lap > maxLapNum) maxLapNum = l.lap;
			if (!lapStartTimes[l.lap] || l.t < lapStartTimes[l.lap]) {
				lapStartTimes[l.lap] = l.t;
			}
		}

		for (const s of bundle.stints) {
			const arr = this.stintsByDriver.get(s.n) || [];
			arr.push(s);
			this.stintsByDriver.set(s.n, arr);
		}

		for (const p of bundle.pits) {
			const arr = this.pitsByDriver.get(p.n) || [];
			arr.push(p);
			this.pitsByDriver.set(p.n, arr);
		}

		const sessStart = Date.parse(bundle.session.date_start);
		const sessEnd = Date.parse(bundle.session.date_end);
		const startTimeMs = Number.isFinite(minLapMs) && minLapMs < Infinity ? minLapMs : sessStart;
		const endTimeMs = maxLapMs > startTimeMs ? maxLapMs : sessEnd > startTimeMs ? sessEnd : startTimeMs + 5400_000;

		const markers: ReplayMarker[] = [];
		for (const rc of bundle.raceControl) {
			if (rc.t < startTimeMs - 60_000 || rc.t > endTimeMs + 60_000) continue;
			const upper = rc.msg.toUpperCase();
			if (upper.includes("SAFETY CAR DEPLOYED") && !upper.includes("VIRTUAL")) {
				markers.push({ timeMs: rc.t, type: "SC", label: `Safety Car${rc.lap ? ` (V${rc.lap})` : ""}`, lap: rc.lap });
			} else if (upper.includes("VIRTUAL SAFETY CAR DEPLOYED")) {
				markers.push({ timeMs: rc.t, type: "VSC", label: `VSC${rc.lap ? ` (V${rc.lap})` : ""}`, lap: rc.lap });
			} else if (rc.flag === "RED" || upper.includes("RED FLAG")) {
				markers.push({ timeMs: rc.t, type: "RED", label: `Bandera Roja${rc.lap ? ` (V${rc.lap})` : ""}`, lap: rc.lap });
			} else if (rc.flag === "CHEQUERED" || upper.includes("CHEQUERED")) {
				markers.push({ timeMs: rc.t, type: "CHEQUERED", label: "Bandera a Cuadros", lap: rc.lap });
			}
		}

		useReplayStore.getState().setLoaded({
			sessionKey: bundle.session.session_key,
			sessionLabel: label,
			circuitKey: bundle.session.circuit_key,
			year: bundle.session.year,
			startTimeMs,
			endTimeMs,
			totalLaps: maxLapNum,
			lapStartTimes,
			markers,
		});

		this.emitBundleFrame(startTimeMs);
		this.startLoop();
	}

	private startLoop() {
		if (this.timer) clearInterval(this.timer);
		this.lastTickWallMs = Date.now();

		this.timer = setInterval(() => {
			const store = useReplayStore.getState();
			if (!store.active || !this.mode) {
				this.stop(false);
				return;
			}

			const nowWall = Date.now();
			const wallDelta = Math.min(1000, nowWall - this.lastTickWallMs);
			this.lastTickWallMs = nowWall;

			const pendingSeek = store.consumePendingSeek();
			if (pendingSeek !== null) {
				if (this.mode === "jsonl") this.seekJsonlTo(pendingSeek);
				else this.emitBundleFrame(pendingSeek);
				return;
			}

			if (!store.playing) return;

			const nextMs = store.currentTimeMs + wallDelta * store.speed;
			if (nextMs >= store.endTimeMs) {
				if (this.mode === "jsonl") this.seekJsonlTo(store.endTimeMs);
				else this.emitBundleFrame(store.endTimeMs);
				store.setPlaying(false);
				return;
			}

			if (this.mode === "jsonl") this.seekJsonlTo(nextMs);
			else this.emitBundleFrame(nextMs);
		}, 250);
	}

	private emitBundleFrame(nowMs: number) {
		if (!this.bundle) return;
		const { session, raceControl, teamRadio, weather } = this.bundle;
		const isRace = /race|sprint/i.test(session.session_name);

		const activeRc = raceControl.filter((r) => r.t <= nowMs);
		let trackStatus = "1";
		let trackMessage = "AllClear";
		for (let i = activeRc.length - 1; i >= 0; i--) {
			const upper = activeRc[i].msg.toUpperCase();
			if (upper.includes("TRACK CLEAR") || upper.includes("GREEN LIGHT") || upper.includes("SAFETY CAR IN THIS LAP") || upper.includes("VSC ENDING")) {
				trackStatus = "1";
				trackMessage = "AllClear";
				break;
			}
			if (activeRc[i].flag === "RED" || upper.includes("RED FLAG")) {
				trackStatus = "5";
				trackMessage = "Red";
				break;
			}
			if (upper.includes("VIRTUAL SAFETY CAR DEPLOYED")) {
				trackStatus = "6";
				trackMessage = "VSCDeployed";
				break;
			}
			if (upper.includes("SAFETY CAR DEPLOYED")) {
				trackStatus = "4";
				trackMessage = "SCDeployed";
				break;
			}
			if (activeRc[i].flag === "YELLOW" || activeRc[i].flag === "DOUBLE YELLOW") {
				trackStatus = "2";
				trackMessage = "Yellow";
				break;
			}
		}

		type DriverEval = {
			n: string;
			lapNum: number;
			lapProgress: number;
			totalDistance: number;
			lastLap: number | null;
			bestLap: number | null;
			s1: number | null;
			s2: number | null;
			s3: number | null;
			speedTrap: number | null;
			inPit: boolean;
			pitCount: number;
			retired: boolean;
		};

		const evals: DriverEval[] = [];
		let overallBestLap = Infinity;
		let leaderLap = 1;

		for (const d of this.bundle.drivers) {
			const dLaps = this.lapsByDriver.get(d.n) || [];
			let activeLap: CompactLap | null = null;
			let prevLap: CompactLap | null = null;
			let bestLap: number | null = null;

			for (const l of dLaps) {
				if (l.t <= nowMs) {
					prevLap = activeLap;
					activeLap = l;
					if (l.dur && l.t + l.dur * 1000 <= nowMs) {
						if (bestLap === null || l.dur < bestLap) {
							bestLap = l.dur;
						}
					}
				} else {
					break;
				}
			}

			if (bestLap !== null && bestLap < overallBestLap) {
				overallBestLap = bestLap;
			}

			const lapNum = activeLap?.lap || 1;
			if (lapNum > leaderLap) leaderLap = lapNum;

			const estDurMs = (activeLap?.dur || prevLap?.dur || 92) * 1000;
			const elapsedInLap = activeLap ? Math.max(0, nowMs - activeLap.t) : 0;
			const lapProgress = Math.min(0.999, elapsedInLap / Math.max(40_000, estDurMs));

			const dPits = this.pitsByDriver.get(d.n) || [];
			const pitsDone = dPits.filter((p) => p.t <= nowMs);
			const inPit = pitsDone.some((p) => nowMs >= p.t && nowMs <= p.t + Math.max(18, p.dur) * 1000);
			const retired = Boolean(isRace && activeLap && elapsedInLap > 220_000);

			evals.push({
				n: d.n,
				lapNum,
				lapProgress,
				totalDistance: retired ? lapNum - 100 : lapNum + lapProgress,
				lastLap: prevLap?.dur ?? activeLap?.dur ?? null,
				bestLap,
				s1: activeLap?.s1 ?? prevLap?.s1 ?? null,
				s2: activeLap?.s2 ?? prevLap?.s2 ?? null,
				s3: prevLap?.s3 ?? activeLap?.s3 ?? null,
				speedTrap: activeLap?.st ?? prevLap?.st ?? null,
				inPit,
				pitCount: pitsDone.length,
				retired,
			});
		}

		evals.sort((a, b) => {
			if (isRace) {
				if (a.retired !== b.retired) return a.retired ? 1 : -1;
				return b.totalDistance - a.totalDistance;
			}
			const ba = a.bestLap ?? Infinity;
			const bb = b.bestLap ?? Infinity;
			return ba - bb;
		});

		const leader = evals[0];
		const timingLines: Record<string, any> = {};
		const appLines: Record<string, any> = {};

		evals.forEach((ev, idx) => {
			const pos = idx + 1;
			let gapToLeader = "";
			let intervalAhead = "";

			if (pos === 1) {
				gapToLeader = "";
			} else if (isRace && leader) {
				const lapDiff = Math.floor(leader.totalDistance - ev.totalDistance);
				if (lapDiff >= 1) {
					gapToLeader = `+${lapDiff} L`;
				} else {
					const avgLapSec = leader.lastLap || 92;
					const secBehind = Math.max(0.1, (leader.totalDistance - ev.totalDistance) * avgLapSec);
					gapToLeader = `+${secBehind.toFixed(3)}`;
				}
				const ahead = evals[idx - 1];
				if (ahead) {
					const avgLapSec = ahead.lastLap || 92;
					const secAhead = Math.max(0.05, (ahead.totalDistance - ev.totalDistance) * avgLapSec);
					intervalAhead = `+${secAhead.toFixed(3)}`;
				}
			} else if (leader?.bestLap && ev.bestLap) {
				gapToLeader = `+${Math.max(0, ev.bestLap - leader.bestLap).toFixed(3)}`;
			}

			const totalSegs = 24;
			const completedSegs = Math.floor(ev.lapProgress * totalSegs);
			const makeSegments = (sectorIdx: number) =>
				Array.from({ length: 8 }, (_, j) => {
					const globalIdx = sectorIdx * 8 + j;
					return { Status: globalIdx < completedSegs ? 2048 : 0 };
				});

			timingLines[ev.n] = {
				Line: pos,
				Position: String(pos),
				RacingNumber: ev.n,
				Retired: ev.retired,
				InPit: ev.inPit,
				PitOut: false,
				Stopped: ev.retired,
				Status: 0,
				NumberOfLaps: ev.lapNum,
				NumberOfPitStops: ev.pitCount,
				GapToLeader: gapToLeader,
				IntervalToPositionAhead: { Value: intervalAhead, Catching: false },
				LastLapTime: {
					Value: fmtLapSec(ev.lastLap),
					Status: 0,
					OverallFastest: Boolean(ev.lastLap && ev.lastLap <= overallBestLap + 0.001),
					PersonalFastest: Boolean(ev.lastLap && ev.bestLap && ev.lastLap <= ev.bestLap + 0.001),
				},
				BestLapTime: {
					Value: fmtLapSec(ev.bestLap),
					Lap: ev.lapNum,
				},
				Sectors: [
					{ Value: fmtLapSec(ev.s1), PreviousValue: fmtLapSec(ev.s1), Segments: makeSegments(0), OverallFastest: false, PersonalFastest: false, Stopped: false },
					{ Value: fmtLapSec(ev.s2), PreviousValue: fmtLapSec(ev.s2), Segments: makeSegments(1), OverallFastest: false, PersonalFastest: false, Stopped: false },
					{ Value: fmtLapSec(ev.s3), PreviousValue: fmtLapSec(ev.s3), Segments: makeSegments(2), OverallFastest: false, PersonalFastest: false, Stopped: false },
				],
				Speeds: {
					ST: { Value: ev.speedTrap ? String(Math.round(ev.speedTrap)) : "", Status: 0, OverallFastest: false, PersonalFastest: false },
					St: { Value: ev.speedTrap ? String(Math.round(ev.speedTrap)) : "", Status: 0, OverallFastest: false, PersonalFastest: false },
				},
			};

			const dStints = (this.stintsByDriver.get(ev.n) || []).filter((s) => s.start <= ev.lapNum);
			appLines[ev.n] = {
				RacingNumber: ev.n,
				Line: pos,
				Stints: dStints.map((s) => ({
					Compound: s.comp,
					New: s.age === 0 ? "true" : "false",
					StartLaps: s.age,
					TotalLaps: Math.max(1, Math.min(ev.lapNum, s.end) - s.start + 1 + s.age),
				})),
			};
		});

		let curWeather = weather[0];
		for (const w of weather) {
			if (w.t <= nowMs) curWeather = w;
			else break;
		}

		const activeRadios = teamRadio.filter((r) => r.t <= nowMs).slice(-25);

		const stateFrame: Partial<State> = {
			Heartbeat: { Utc: new Date().toISOString() },
			SessionStatus: { Status: "Started" },
			TrackStatus: { Status: trackStatus, Message: trackMessage },
			SessionInfo: {
				Meeting: {
					Key: session.meeting_key,
					Name: `${session.country_name} Grand Prix`,
					OfficialName: `REPLAY · ${session.country_name} ${session.year}`,
					Location: session.location,
					Country: { Key: 0, Code: session.country_code, Name: session.country_name },
					Circuit: { Key: session.circuit_key, ShortName: session.circuit_short_name },
				},
				ArchiveStatus: { Status: "Live" },
				Key: session.session_key,
				Type: session.session_type,
				Name: session.session_name,
				StartDate: session.date_start,
				EndDate: session.date_end,
				GmtOffset: session.gmt_offset,
				Path: "",
			},
			DriverList: this.driverList,
			LapCount: {
				CurrentLap: leaderLap,
				TotalLaps: useReplayStore.getState().totalLaps,
			},
			TimingData: {
				Lines: timingLines,
				Withheld: false,
			},
			TimingAppData: {
				Lines: appLines,
			},
			RaceControlMessages: {
				Messages: activeRc.slice(-60).map((r) => ({
					Utc: r.utc,
					Lap: r.lap ?? 0,
					Category: r.cat as any,
					Message: r.msg,
					Flag: (r.flag || undefined) as any,
					Scope: (r.scope || undefined) as any,
					Sector: r.sector,
				})),
			},
			TeamRadio: {
				Captures: activeRadios.map((r) => ({
					Utc: r.utc,
					RacingNumber: r.n,
					Path: r.url,
				})),
			},
			WeatherData: curWeather
				? {
						AirTemp: curWeather.air,
						Humidity: curWeather.hum,
						Pressure: curWeather.pres,
						Rainfall: curWeather.rain,
						TrackTemp: curWeather.track,
						WindDirection: curWeather.windDir,
						WindSpeed: curWeather.wind,
				  }
				: undefined,
		};

		useDataStore.getState().setState(stateFrame);
		useReplayStore.getState().setProgress(nowMs, leaderLap);
	}

	public canExportCassette(): boolean {
		return Boolean(this.bundle || this.jsonlEvents.length > 0);
	}

	public exportCassette() {
		if (typeof window === "undefined") return;
		const store = useReplayStore.getState();
		const safeName = (store.sessionLabel || "blackbox_session")
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "_")
			.replace(/^_|_$/g, "");

		let rawPayload = "";
		let ext = "json.gz";

		if (this.mode === "bundle" && this.bundle) {
			rawPayload = JSON.stringify({
				...this.bundle,
				format: "blackbox-replay-v1",
				label: store.sessionLabel,
			});
			ext = "json.gz";
		} else if (this.mode === "jsonl" && this.jsonlEvents.length > 0) {
			rawPayload = this.jsonlEvents.map((e) => JSON.stringify(e)).join("\n");
			ext = "jsonl.gz";
		} else {
			return;
		}

		const gz = pako.gzip(rawPayload);
		const blob = new Blob([gz], { type: "application/gzip" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `${safeName}.${ext}`;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
	}

	public stop(resetDataStore: boolean = true) {
		if (this.timer) {
			clearInterval(this.timer);
			this.timer = null;
		}
		this.mode = null;
		this.bundle = null;
		this.jsonlEvents = [];
		this.jsonlCursor = 0;
		this.jsonlState = {};
		this.jsonlBaseInitial = null;
		this.jsonlLastCarData = null;
		this.jsonlLastPositions = null;
		useReplayStore.getState().stop();
		if (resetDataStore) {
			useDataStore.getState().resetSession();
		}
	}
}

export const replayEngine = new ReplayEngineController();
