'use client';

import { useState, useEffect, type ReactNode } from 'react';

import { useDataEngine } from '@/hooks/useDataEngine';
import { useWakeLock } from '@/hooks/useWakeLock';
import { usePitWallNotifications } from '@/hooks/usePitWallNotifications';
import { useStores } from '@/hooks/useStores';
import { useSocket } from '@/hooks/useSocket';

import { useSettingsStore } from '@/stores/useSettingsStore';
import { useSidebarStore } from '@/stores/useSidebarStore';
import { useDataStore } from '@/stores/useDataStore';

import Sidebar from '@/components/Sidebar';
import SidenavButton from '@/components/SidenavButton';
import SessionInfo from '@/components/SessionInfo';
import WeatherInfo from '@/components/WeatherInfo';
import TrackInfo from '@/components/TrackInfo';
import DelayInput from '@/components/DelayInput';
import DelayTimer from '@/components/DelayTimer';
import ConnectionStatus from '@/components/ConnectionStatus';
import SupportModal from '@/components/SupportModal';
import { useTranslation } from '@/hooks/useTranslation';
import AdSlot from '@/components/ads/AdSlot';
import { env } from '@/env';
import { Radio } from 'lucide-react';
import { isSyncModalDismissed, setSyncModalDismissed } from '@/lib/bufferStorage';

type Props = {
	children: ReactNode;
};

export default function DashboardLayout({ children }: Props) {
	const { t, language } = useTranslation();
	const stores = useStores();
	const { handleInitial, handleUpdate, maxDelay } = useDataEngine(stores);
	const { connected } = useSocket({ handleInitial, handleUpdate });

	const delay = useSettingsStore((state) => state.delay);
	const setDelay = useSettingsStore((state) => state.setDelay);

	const [isDismissed, setIsDismissed] = useState<boolean>(false);

	useEffect(() => {
		setIsDismissed(isSyncModalDismissed());
	}, []);

	// Sincronizando con TV: solo bloquea si el búfer aún no alcanzó el retraso Y el usuario no pidió explícitamente continuar
	const isBufferSyncing = delay > maxDelay;
	const syncing = isBufferSyncing && !isDismissed;

	useWakeLock();
	usePitWallNotifications();

	const ended = useDataStore(({ state }) => state?.SessionStatus?.Status === 'Ends');

	return (
		<div className="flex h-[calc(100dvh-4rem)] w-full md:pt-2 md:pr-2 md:pb-2">
			<Sidebar key="sidebar" connected={connected} />

			<div className="flex h-full min-h-0 min-w-0 w-full flex-1 flex-col md:gap-2">
				<DesktopStaticBar show={!syncing || ended} />
				<MobileStaticBar show={!syncing || ended} connected={connected} />

				<div
					className={
						!syncing || ended ? 'no-scrollbar w-full flex-1 min-h-0 overflow-auto md:rounded-lg pb-4 md:pb-0' : 'hidden'
					}
				>
					<MobileDynamicBar />
					{children}
				</div>

				<div
					className={
						syncing && !ended
							? 'flex h-full min-h-0 flex-1 flex-col items-center justify-center p-4 border-zinc-800 md:rounded-lg md:border'
							: 'hidden'
					}
				>
					<div className="max-w-md w-full border border-zinc-800/80 bg-[#0c0a05]/70 backdrop-blur-md p-8 rounded-3xl text-center flex flex-col items-center shadow-[0_20px_50px_rgba(0,0,0,0.8)] animate-fade-in font-mono">
						<div className="w-16 h-16 rounded-2xl bg-gradient-to-b from-zinc-900 to-zinc-950 border border-amber-500/30 flex items-center justify-center mb-5 text-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.2)]">
							<Radio className="w-8 h-8 animate-pulse text-amber-400" />
						</div>

						<span className="text-[10px] font-black text-amber-500 uppercase tracking-widest mb-1.5">
							{t("telemetry.telemetry_title", "TELEMETRÍA")} · {t("common.buffer", "BÚFER")}
						</span>
						<h2 className="text-xl font-black uppercase tracking-tight text-zinc-100">
							{t("telemetry.syncing_tv", "Sincronizando con la TV")}
						</h2>

						<p className="text-zinc-400 text-xs font-sans mt-2 mb-5 leading-relaxed">
							{t("telemetry.syncing_desc", "Calibrando el flujo de datos para sincronizar con tu transmisión en vivo.")}
						</p>

						<div className="w-full px-5 py-4 rounded-2xl bg-zinc-950/90 border border-zinc-800/80 flex flex-col items-center mb-5">
							<span className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">
								{t("telemetry.time_remaining", "Tiempo de espera restante")}
							</span>
							<span className="text-4xl font-black font-mono mt-1 tracking-widest text-emerald-400">
								{Math.max(delay - maxDelay, 0)}s
							</span>
							<span className="text-[10px] text-zinc-500 mt-1">
								{t("tv_sync.target_delay", "Retraso deseado:")} <span className="text-zinc-300 font-semibold">{delay}s</span> • {t("tv_sync.buffer_loaded", "Búfer cargado:")} <span className="text-zinc-300 font-semibold">{maxDelay}s</span>
							</span>
						</div>

						<div className="flex flex-col w-full gap-2.5">
							{/* 🚀 BOTÓN PRINCIPAL: Continuar al dashboard de inmediato SIN BORRAR el delay calibrado */}
							<button
								type="button"
								onClick={() => {
									setIsDismissed(true);
									setSyncModalDismissed(true);
								}}
								className="w-full py-2.5 px-4 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 hover:border-amber-500/80 rounded-xl text-amber-300 text-xs font-black uppercase tracking-wider transition-all duration-200 active:scale-95 cursor-pointer flex items-center justify-center gap-2 shadow-lg"
							>
								<span>{t("telemetry.continue_to_dashboard", "Continuar al Panel (Sincronizar de fondo)")}</span>
								<span className="text-amber-400 font-bold">➔</span>
							</button>

							<button
								onClick={() => {
									setDelay(0);
									setIsDismissed(false);
									setSyncModalDismissed(false);
								}}
								className="w-full py-2 px-4 bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 rounded-xl text-zinc-400 hover:text-zinc-200 text-xs font-bold uppercase tracking-wider transition-all duration-200 active:scale-95 cursor-pointer flex items-center justify-center gap-2"
							>
								{t("telemetry.live_direct", "Ver en vivo directo (0s de espera)")}
							</button>

							{maxDelay > 0 && (
								<button
									onClick={() => {
										setDelay(maxDelay);
										setIsDismissed(false);
										setSyncModalDismissed(false);
									}}
									className="text-zinc-500 hover:text-zinc-300 text-[11px] font-sans underline transition-colors cursor-pointer py-1"
								>
									{t("tv_sync.use_available_buffer", "Usar retraso disponible de {maxDelay}s sin esperar").replace("{maxDelay}", String(maxDelay))}
								</button>
							)}
						</div>
					</div>
				</div>

				{/* 📢 Mobile Bottom Sponsor Bar (320x50) - Reservado fuera del contenedor desplazable para no tapar nunca el contenido */}
				<div className="shrink-0 flex justify-center items-center md:hidden bg-zinc-950/95 border-t border-zinc-900/80 empty:hidden">
					<AdSlot
						key="mobile-sticky-ad"
						slotId={env.NEXT_PUBLIC_AD_SLOT_MOBILE_STICKY}
						format="mobile-banner"
						dismissible={true}
						persistSessionKey="bb_ad_mobile_sticky_dismissed"
						className="my-1 shadow-2xl"
					/>
				</div>
			</div>

			{/* Contenedor principal */}
		</div>
	);
}

function MobileDynamicBar() {
	return (
		<div className="relative z-20 px-3 pt-2 pb-1 md:hidden">
			<div 
				className="flex flex-col rounded-xl border border-zinc-800/90 p-2.5 shadow-xl"
				style={{ backgroundColor: "#09090b" }}
			>
				<SessionInfo />
			</div>
		</div>
	);
}

function MobileStaticBar({ show, connected }: { show: boolean; connected: boolean }) {
	const { t } = useTranslation();
	const toggle = useSidebarStore((state) => state.toggle);

	return (
		<div 
			className="relative z-20 shrink-0 flex w-full items-center justify-between overflow-hidden border-b border-zinc-800/90 p-2 md:hidden shadow-md"
			style={{ backgroundColor: "#09090b" }}
		>
			<div className="flex items-center gap-2">
				<SidenavButton key="mobile" onClick={() => toggle()} title={t("sidebar.side_menu", "Menú lateral")} />

				<DelayInput saveDelay={500} />
				<DelayTimer />

				<ConnectionStatus connected={connected} />
			</div>

			{show && <TrackInfo />}
		</div>
	);
}

function DesktopStaticBar({ show }: { show: boolean }) {
	const { t } = useTranslation();
	const pinned = useSidebarStore((state) => state.pinned);
	const togglePin = useSidebarStore((state) => state.togglePin);

	return (
		<div 
			className="relative z-20 shrink-0 hidden w-full flex-row justify-between overflow-hidden rounded-xl border border-zinc-800/90 p-2.5 shadow-xl md:flex"
			style={{ backgroundColor: "#09090b" }}
		>
			<div className="flex items-center gap-2">
				<SidenavButton 
					key="desktop" 
					className="shrink-0" 
					onClick={() => togglePin()} 
					title={pinned ? t("sidebar.hide_sidebar", "Ocultar menú lateral") : t("sidebar.pin_sidebar", "Fijar menú lateral")}
				/>

				<div key="session-info">
					<SessionInfo />
				</div>
			</div>

			<div className="flex justify-end">{show && <TrackInfo />}</div>
		</div>
	);
}