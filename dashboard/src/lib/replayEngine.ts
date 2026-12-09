import { useDataStore } from "@/stores/useDataStore";
import { useReplayStore, type ReplayMarker } from "@/stores/useReplayStore";
import type { State } from "@/types/state.type";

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

interface ReplayBundle {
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

function fmtLapSec(sec: number | null): string {
	if (sec === null || !Number.isFinite(sec) || sec <= 0) return "";
	const mins = Math.floor(sec / 60);
	const rem = sec % 60;
	if (mins > 0) {
		return `${mins}:${rem.toFixed(3).padStart(6, "0")}`;
	}
	return rem.toFixed(3);
}

class ReplayEngineController {
	private bundle: ReplayBundle | null = null;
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
			if (!res.ok) {
				throw new Error(`HTTP ${res.status}`);
			}
			const bundle: ReplayBundle = await res.json();
			if (!bundle?.session || !Array.isArray(bundle.drivers) || bundle.drivers.length === 0) {
				throw new Error("Datos de sesión insuficientes en OpenF1");
			}

			this.bundle = bundle;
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

			// Extraer marcadores clave para la línea de tiempo (SC, VSC, Bandera Roja, Cuadros)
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
				sessionKey,
				sessionLabel: label,
				circuitKey: bundle.session.circuit_key,
				year: bundle.session.year,
				startTimeMs,
				endTimeMs,
				totalLaps: maxLapNum,
				lapStartTimes,
				markers,
			});

			this.emitFrame(startTimeMs);
			this.startLoop();
		} catch (err: any) {
			useReplayStore.getState().setError(err?.message || "No se pudo cargar el replay de la sesión.");
		}
	}

	private startLoop() {
		if (this.timer) clearInterval(this.timer);
		this.lastTickWallMs = Date.now();

		this.timer = setInterval(() => {
			const store = useReplayStore.getState();
			if (!store.active || !this.bundle) {
				this.stop(false);
				return;
			}

			const nowWall = Date.now();
			const wallDelta = Math.min(1000, nowWall - this.lastTickWallMs);
			this.lastTickWallMs = nowWall;

			const pendingSeek = store.consumePendingSeek();
			if (pendingSeek !== null) {
				this.emitFrame(pendingSeek);
				return;
			}

			if (!store.playing) return;

			const nextMs = store.currentTimeMs + wallDelta * store.speed;
			if (nextMs >= store.endTimeMs) {
				this.emitFrame(store.endTimeMs);
				store.setPlaying(false);
				return;
			}

			this.emitFrame(nextMs);
		}, 250);
	}

	private emitFrame(nowMs: number) {
		if (!this.bundle) return;
		const { session, raceControl, teamRadio, weather } = this.bundle;
		const isRace = /race|sprint/i.test(session.session_name);

		// 1. Mensajes FIA hasta nowMs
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

		// 2. Calcular estado de cada piloto en nowMs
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
			currentLapStart: number;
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

			// Si pasó más de 3.5 min sin iniciar una nueva vuelta en carrera, marcar retirado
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
				currentLapStart: activeLap?.t ?? nowMs,
			});
		}

		// Ordenar por distancia total en carrera, o por mejor vuelta en Qualy/Tests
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

			// Construir 24 mini-sectores (8 por sector) proporcionales al lapProgress para que el mapa mueva los 22 autos fluidamente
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

			// Stints activos hasta la vuelta actual del piloto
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

		// Clima más cercano a nowMs
		let curWeather = weather[0];
		for (const w of weather) {
			if (w.t <= nowMs) curWeather = w;
			else break;
		}

		// Radios hasta nowMs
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
					Lap: r.lap,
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

	public stop(resetDataStore: boolean = true) {
		if (this.timer) {
			clearInterval(this.timer);
			this.timer = null;
		}
		this.bundle = null;
		useReplayStore.getState().stop();
		if (resetDataStore) {
			useDataStore.getState().resetSession();
		}
	}
}

export const replayEngine = new ReplayEngineController();
