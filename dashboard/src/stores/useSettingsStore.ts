import { persist, createJSONStorage, subscribeWithSelector } from "zustand/middleware";
import { create } from "zustand";
import { detectBrowserLanguage } from "@/i18n";

type SpeedUnit = "metric" | "imperial";
export type GoldTheme = "classic" | "neon" | "rose" | "oled";
export type Language = "es" | "en" | "pt";

type SettingsStore = {
	language: Language;
	hasCustomLanguage: boolean;
	setLanguage: (language: Language, isCustom?: boolean) => void;

	delay: number;
	setDelay: (delay: number) => void;

	goldTheme: GoldTheme;
	setGoldTheme: (goldTheme: GoldTheme) => void;

	hapticFeedback: boolean;
	setHapticFeedback: (hapticFeedback: boolean) => void;

	gridDensity: "compact" | "comfort";
	setGridDensity: (gridDensity: "compact" | "comfort") => void;

	timeFormat: "interval" | "leader";
	setTimeFormat: (timeFormat: "interval" | "leader") => void;

	speedUnit: SpeedUnit;
	setSpeedUnit: (speedUnit: SpeedUnit) => void;

	showCornerNumbers: boolean;
	setShowCornerNumbers: (showCornerNumbers: boolean) => void;

	carMetrics: boolean;
	setCarMetrics: (carMetrics: boolean) => void;

	tableHeaders: boolean;
	setTableHeaders: (tableHeaders: boolean) => void;

	showBestSectors: boolean;
	setShowBestSectors: (showBestSectors: boolean) => void;

	showMiniSectors: boolean;
	setShowMiniSectors: (showMiniSectors: boolean) => void;

	oledMode: boolean;
	setOledMode: (oledMode: boolean) => void;

	useSafetyCarColors: boolean;
	setUseSafetyCarColors: (useSafetyCarColors: boolean) => void;

	favoriteDrivers: string[];
	setFavoriteDrivers: (favoriteDrivers: string[]) => void;
	removeFavoriteDriver: (driver: string) => void;

	raceControlChime: boolean;
	setRaceControlChime: (raceControlChime: boolean) => void;

	raceControlChimeVolume: number;
	setRaceControlChimeVolume: (raceControlChimeVolume: number) => void;

	autoPlayFavoriteRadios: boolean;
	setAutoPlayFavoriteRadios: (autoPlayFavoriteRadios: boolean) => void;

	pitWallNotifications: boolean;
	setPitWallNotifications: (pitWallNotifications: boolean) => void;

	delayIsPaused: boolean;
	setDelayIsPaused: (delayIsPaused: boolean) => void;
};

export const useSettingsStore = create<SettingsStore>()(
	subscribeWithSelector(
		persist(
			(set) => ({
				language: "es",
				hasCustomLanguage: false,
				setLanguage: (language: Language, isCustom: boolean = true) =>
					set({ language, ...(isCustom ? { hasCustomLanguage: true } : {}) }),

				delay: 0,
				setDelay: (delay: number) => set({ delay }),

				goldTheme: "classic",
				setGoldTheme: (goldTheme: GoldTheme) =>
					set({
						goldTheme,
						oledMode: goldTheme === "oled",
					}),

				hapticFeedback: true,
				setHapticFeedback: (hapticFeedback: boolean) => set({ hapticFeedback }),

				gridDensity: "comfort",
				setGridDensity: (gridDensity: "compact" | "comfort") => set({ gridDensity }),

				timeFormat: "leader",
				setTimeFormat: (timeFormat: "interval" | "leader") => set({ timeFormat }),

				speedUnit: "metric",
				setSpeedUnit: (speedUnit: SpeedUnit) => set({ speedUnit }),

				showCornerNumbers: true,
				setShowCornerNumbers: (showCornerNumbers: boolean) => set({ showCornerNumbers }),

				carMetrics: false,
				setCarMetrics: (carMetrics: boolean) => set({ carMetrics }),

				tableHeaders: false,
				setTableHeaders: (tableHeaders: boolean) => set({ tableHeaders }),

				showBestSectors: true,
				setShowBestSectors: (showBestSectors: boolean) => set({ showBestSectors }),

				showMiniSectors: true,
				setShowMiniSectors: (showMiniSectors: boolean) => set({ showMiniSectors }),

				oledMode: false,
				setOledMode: (oledMode: boolean) => set({ oledMode }),

				useSafetyCarColors: true,
				setUseSafetyCarColors: (useSafetyCarColors: boolean) => set({ useSafetyCarColors }),

				favoriteDrivers: [],
				setFavoriteDrivers: (favoriteDrivers: string[]) => set({ favoriteDrivers }),
				removeFavoriteDriver: (driver: string) =>
					set((state) => ({ favoriteDrivers: state.favoriteDrivers.filter((d) => d !== driver) })),

				raceControlChime: false,
				setRaceControlChime: (raceControlChime: boolean) => set({ raceControlChime }),

				raceControlChimeVolume: 50,
				setRaceControlChimeVolume: (raceControlChimeVolume: number) => set({ raceControlChimeVolume }),

				autoPlayFavoriteRadios: true,
				setAutoPlayFavoriteRadios: (autoPlayFavoriteRadios: boolean) => set({ autoPlayFavoriteRadios }),

				pitWallNotifications: false,
				setPitWallNotifications: (pitWallNotifications: boolean) => set({ pitWallNotifications }),

				delayIsPaused: true,
				setDelayIsPaused: (delayIsPaused: boolean) => set({ delayIsPaused }),
			}),
			{
				name: "settings-storage",
				storage: createJSONStorage(() => (typeof window !== "undefined" ? localStorage : ({} as Storage))),
				onRehydrateStorage: () => {
					return (state) => {
						if (state) {
							state.setDelayIsPaused(false);
							// 🌐 Detección inteligente por idioma de dispositivo/navegador en primera visita
							if (!state.hasCustomLanguage) {
								const detected = detectBrowserLanguage();
								if (detected !== state.language) {
									state.setLanguage(detected, false);
								}
							}
						}
					};
				},
			},
		),
	),
);
