"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { 
	Gauge, 
	Tv2, 
	Trophy, 
	ChevronDown, 
	Activity,
	Radio,
	Sparkles,
	Eye,
	Zap,
	Coffee
} from "lucide-react";

import Button from "@/components/ui/Button";
import ScrollHint from "@/components/ScrollHint";
import { useSupportModalStore } from "@/stores/useSupportModalStore";
import { useTranslation } from "@/hooks/useTranslation";
import { STANDINGS_2026_TOP3 } from "@/data/standings2026";

import icon from "public/logoprincipal.webp";
import mosaicoEquipos from "public/equiposf1.webp";

// PREGUNTAS FRECUENTES DEL SISTEMA
// FAQs dinámicas según idioma oficial
function getFaqs(t: (k: string, fb?: string) => string) {
	return [
		{ q: t("home.faq_q1", "¿Tengo que pagar o registrarme para usar la plataforma?"), a: t("home.faq_a1", "No, para nada. Blackbox-F1 es un cockpit de telemetría 100% libre y gratuito, optimizado para la comunidad de fanáticos del automovilismo.") },
		{ q: t("home.faq_q2", "¿Cómo sincronizo los datos con mi televisor o streaming?"), a: t("home.faq_a2", "Las transmisiones por TV o Star+/F1TV suelen tener entre 10 y 45 segundos de retraso. Desde los Ajustes podés configurar el offset de delay para pausar la telemetría y hacer que coincida exactamente con tu pantalla.") },
		{ q: t("home.faq_q3", "¿La pantalla de mi tablet o celular se apaga durante la carrera?"), a: t("home.faq_a3", "¡No! Integramos la tecnología Wake Lock automática en segundo plano: mientras tengas la pestaña de Blackbox-F1 abierta, tu dispositivo mantendrá la pantalla encendida sin bloquearse jamás.") },
		{ q: t("home.faq_q4", "¿Puedo personalizar los colores y temas de la plataforma?"), a: t("home.faq_a4", "Sí. En el menú de Ajustes podés elegir entre cuatro acabados: Oro 24K Clásico, Oro Neón Ultra-Glow, Oro Rosa Champagne y Modo OLED de contraste puro para ahorrar batería.") }
	];
}

export default function Home() {
	const [activeFaq, setActiveFaq] = useState<number | null>(null);
	const openSupportModal = useSupportModalStore((s) => s.open);
	const { t } = useTranslation();
	const faqs = getFaqs(t);

	const toggleFaq = (idx: number) => {
		setActiveFaq(activeFaq === idx ? null : idx);
	};

	return (
		<div 
			className="min-h-screen w-full text-neutral-100 relative overflow-x-hidden font-sans selection:bg-amber-500 selection:text-black"
			style={{
				backgroundImage: `
					radial-gradient(circle at 50% 30%, rgba(245, 158, 11, 0.05) 0%, transparent 60%),
					linear-gradient(45deg, #111 25%, transparent 25%), 
					linear-gradient(-45deg, #111 25%, transparent 25%), 
					linear-gradient(45deg, transparent 75%, #111 75%), 
					linear-gradient(-45deg, transparent 75%, #111 75%)
				`,
				backgroundSize: "100% 100%, 8px 8px, 8px 8px, 8px 8px, 8px 8px",
				backgroundColor: "#050505"
			}}
		>
			{/* MOSAICO DE FONDO */}
			<div className="absolute inset-0 z-0 opacity-10 overflow-hidden flex items-center justify-center pointer-events-none">
				<div 
					className="absolute"
					style={{
						top: "50%",
						left: "50%",
						width: "300vw",
						height: "300vh",
						backgroundImage: `url(${mosaicoEquipos.src})`,
						backgroundRepeat: "repeat",
						backgroundSize: "1500px auto", 
						transform: "translate(-75%, -50%) rotate(10deg)",
					}}
				/>
				<div className="absolute inset-0 bg-radial from-transparent via-black/60 to-black pointer-events-none" />
			</div>

			{/* DESTELLO DORADO PRINCIPAL */}
			<div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[850px] h-[850px] bg-amber-500/[0.07] blur-[170px] rounded-full pointer-events-none z-0" />

			{/* HERO PRINCIPAL OPTIMIZADO ABOVE-THE-FOLD */}
			<section className="relative z-10 flex min-h-[100dvh] w-full flex-col items-center justify-center max-w-7xl mx-auto px-4 sm:px-6 md:px-12 pt-4 pb-8 sm:pt-6 sm:pb-10 text-center">

				{/* LOGO GIGANTE DESTACADO (OPTIMIZADO LCP: FORMATO WEBP CON SIZES PRECISOS) */}
				<div 
					className="w-full max-w-[360px] sm:max-w-[480px] md:max-w-[560px] drop-shadow-[0_0_55px_rgba(245,158,11,0.35)] hover:scale-105 hover:drop-shadow-[0_0_75px_rgba(245,158,11,0.5)] transition-transform duration-300 flex justify-center select-none -mt-4 sm:-mt-8 md:-mt-10 -mb-10 sm:-mb-16 md:-mb-20 cursor-pointer"
				>
					<Image 
						src={icon} 
						alt="Blackbox-F1 Logo" 
						className="w-full h-auto object-contain" 
						priority 
						sizes="(max-width: 640px) 360px, (max-width: 768px) 480px, 560px"
					/>
				</div>

				{/* TÍTULO PRINCIPAL (COMPACTO Y PEGADO AL LOGO) */}
				<motion.h1 
					initial={{ opacity: 0, y: 20 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.8, delay: 0.2 }}
					className="text-center text-2xl sm:text-4xl md:text-5xl font-black uppercase tracking-tight text-zinc-100 leading-[1.08] mb-2 sm:mb-2.5"
				>
					{t("home.hero_title_1", "Cockpit de Telemetría")} <br />
					<span className="bg-gradient-to-r from-amber-400 via-amber-200 to-amber-500 bg-clip-text text-transparent drop-shadow-[0_2px_15px_rgba(245,158,11,0.35)]">
						{t("home.hero_title_2", "En Tiempo Real")}
					</span>
				</motion.h1>
				
				{/* SUBTÍTULO */}
				<motion.p 
					initial={{ opacity: 0, y: 20 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.8, delay: 0.3 }}
					className="text-center text-zinc-400 text-xs sm:text-sm max-w-xl font-medium leading-relaxed mb-5 sm:mb-6"
				>
					{t("home.hero_subtitle", "Tiempos sector a sector en milésimas, diferencias en pista, compuestos de neumáticos, control de retraso sin spoilers y Wake Lock permanente.")}
				</motion.p>
					
				{/* BOTONES PRINCIPALES DE ACCESO DIRECTO (100% VISIBLES SIN SCROLL) */}
				<motion.div 
					initial={{ opacity: 0, y: 20 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.8, delay: 0.4 }}
					className="flex flex-wrap justify-center gap-3 sm:gap-4 z-20 mb-4 sm:mb-6"
				>
					<Link href="/dashboard" prefetch={true}>
						<Button className="rounded-2xl border border-amber-300/60 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-neutral-950 px-8 sm:px-9 py-3.5 sm:py-4 font-black uppercase tracking-widest text-xs shadow-[0_0_35px_rgba(245,158,11,0.45)] transition-transform duration-200 hover:scale-105 active:scale-95 flex items-center gap-3 cursor-pointer will-change-transform">
							<Gauge className="w-5 h-5 text-black" /> {t("home.enter_telemetry", "Ingresar a la Telemetría")}
						</Button>
					</Link>

					<Button 
						onClick={openSupportModal}
						className="rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400 px-5 sm:px-6 py-3.5 sm:py-4 font-mono font-bold uppercase tracking-wider text-xs backdrop-blur-xl transition duration-300 hover:bg-amber-500/20 hover:border-amber-400 hover:scale-105 flex items-center gap-2 cursor-pointer"
					>
						<Coffee className="w-4 h-4 text-amber-400" /> {t("home.donate_coffee", "Donar un Cafecito")}
					</Button>
				</motion.div>

				<ScrollHint />
			</section>

			{/* FICHA TÉCNICA HORIZONTAL DEL COCKPIT (PLATFORM SPECS & METRICS) */}
			<section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 md:px-12 mt-6 sm:mt-10 mb-16">
				<div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-zinc-950/90 border border-zinc-800/80 backdrop-blur-2xl shadow-[0_10px_35px_rgba(0,0,0,0.6)]">
					<div className="flex items-center gap-3 p-3 rounded-xl bg-zinc-900/50 border border-zinc-800/50">
						<div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
							<Zap className="w-5 h-5" />
						</div>
						<div className="text-left font-mono">
							<p className="text-[10px] text-zinc-500 uppercase tracking-widest">{t("home.specs_season_label", "TEMPORADA 2027")}</p>
							<p className="text-xs font-black text-zinc-200">{t("home.specs_season_val", "24 Grandes Premios")}</p>
						</div>
					</div>

					<div className="flex items-center gap-3 p-3 rounded-xl bg-zinc-900/50 border border-zinc-800/50">
						<div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
							<Activity className="w-5 h-5" />
						</div>
						<div className="text-left font-mono">
							<p className="text-[10px] text-zinc-500 uppercase tracking-widest">{t("home.specs_precision_label", "PRECISIÓN")}</p>
							<p className="text-xs font-black text-zinc-200">{t("home.specs_precision_val", "0.001s Milésimas")}</p>
						</div>
					</div>

					<div className="flex items-center gap-3 p-3 rounded-xl bg-zinc-900/50 border border-zinc-800/50">
						<div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
							<Eye className="w-5 h-5" />
						</div>
						<div className="text-left font-mono">
							<p className="text-[10px] text-zinc-500 uppercase tracking-widest">{t("home.specs_wakelock_label", "WAKE LOCK")}</p>
							<p className="text-xs font-black text-amber-300">{t("home.specs_wakelock_val", "Siempre Activo")}</p>
						</div>
					</div>

					<div className="flex items-center gap-3 p-3 rounded-xl bg-zinc-900/50 border border-zinc-800/50">
						<div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
							<Sparkles className="w-5 h-5" />
						</div>
						<div className="text-left font-mono">
							<p className="text-[10px] text-zinc-500 uppercase tracking-widest">{t("home.specs_themes_label", "TEMAS ORO")}</p>
							<p className="text-xs font-black text-zinc-200">{t("home.specs_themes_val", "24K / OLED / Neón")}</p>
						</div>
					</div>
				</div>
			</section>

			{/* COMMAND DECK: 3 PANELES DE CRISTAL AHUMADO Y ORO */}
			<section className="relative z-10 py-12 max-w-7xl mx-auto px-4 sm:px-6 md:px-12">
				<div className="text-center mb-14 space-y-3">
					<div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[10px] font-mono font-bold tracking-widest uppercase">
						<Radio className="w-3.5 h-3.5 animate-pulse" />
						{t("home.deck_badge", "Centro de Control Pit-Wall")}
					</div>
					<h2 className="text-3xl sm:text-5xl font-black uppercase text-white tracking-tight">
						{t("home.deck_title", "Tres Módulos de Comando")}
					</h2>
					<p className="text-zinc-400 text-sm sm:text-base max-w-xl mx-auto">
						{t("home.deck_subtitle", "Toda la tecnología de la pared de ingenieros de boxes disponible en tu segunda pantalla.")}
					</p>
				</div>

				<div className="grid grid-cols-1 md:grid-cols-3 gap-6">

					{/* MÓDULO 1: TELEMETRÍA EN VIVO */}
					<motion.div 
						whileHover={{ y: -6 }}
						className="bg-gradient-to-br from-zinc-950/95 via-zinc-900/60 to-black p-7 rounded-3xl border border-zinc-800/90 backdrop-blur-2xl shadow-[0_10px_30px_rgba(0,0,0,0.5)] flex flex-col justify-between group hover:border-amber-500/50 transition-all duration-300 relative overflow-hidden"
					>
						<div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/[0.04] rounded-full blur-2xl pointer-events-none" />
						<div>
							<div className="flex items-center justify-between mb-6">
								<div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-400 group-hover:scale-110 transition-transform">
									<Gauge className="w-7 h-7" />
								</div>
								<span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400">
									{t("home.module_1_badge", "MÓDULO 01")}
								</span>
							</div>

							<h3 className="text-xl font-black uppercase tracking-wide text-white mb-2 group-hover:text-amber-200 transition-colors">
								{t("home.deck_m1_title", "Telemetría y Tiempos")}
							</h3>
							<p className="text-sm text-zinc-400 leading-relaxed font-medium mb-6">
								{t("home.deck_m1_desc", "Monitoreo en vivo sector a sector, mejores marcas de vuelta personales y absolutas, velocidad punta y diferencias directas entre autos.")}
							</p>
						</div>

						{/* Mini Preview de Telemetría */}
						<div className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800/80 font-mono text-[11px] space-y-1.5">
							<div className="flex justify-between items-center text-zinc-400">
								<span>SPEED TRAP</span>
								<span className="text-amber-400 font-bold">347.8 KM/H</span>
							</div>
							<div className="flex gap-1.5">
								<span className="flex-1 text-center py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold">S1 28.140</span>
								<span className="flex-1 text-center py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">S2 29.890</span>
								<span className="flex-1 text-center py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">S3 23.012</span>
							</div>
						</div>
					</motion.div>

					{/* MÓDULO 2: CAMPEONATOS FIA */}
					<motion.div 
						whileHover={{ y: -6 }}
						className="bg-gradient-to-br from-zinc-950/95 via-zinc-900/60 to-black p-7 rounded-3xl border border-zinc-800/90 backdrop-blur-2xl shadow-[0_10px_30px_rgba(0,0,0,0.5)] flex flex-col justify-between group hover:border-amber-500/50 transition-all duration-300 relative overflow-hidden"
					>
						<div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/[0.04] rounded-full blur-2xl pointer-events-none" />
						<div>
							<div className="flex items-center justify-between mb-6">
								<div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-400 group-hover:scale-110 transition-transform">
									<Trophy className="w-7 h-7" />
								</div>
								<span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400">
									{t("home.module_2_badge", "MÓDULO 02")}
								</span>
							</div>

							<h3 className="text-xl font-black uppercase tracking-wide text-white mb-2 group-hover:text-amber-200 transition-colors">
								{t("home.deck_m2_title", "Campeonato Mundial")}
							</h3>
							<p className="text-sm text-zinc-400 leading-relaxed font-medium mb-6">
								{t("home.deck_m2_desc", "Tablas oficiales de puntos de Pilotos y Constructores. Modales inmersivos con colores oficiales de escudería, biografías, victorias y podios.")}
							</p>
						</div>

						{/* Mini Preview de Podio */}
						<div className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800/80 font-mono text-[11px] space-y-1.5">
							{STANDINGS_2026_TOP3.map((driver, idx) => (
								<div key={driver.position} className={`flex justify-between items-center ${idx === 0 ? "text-zinc-300" : "text-zinc-400"}`}>
									<span className={idx === 0 ? "text-amber-400 font-black" : "text-zinc-200 font-bold"}>
										{driver.position}. {driver.shortName}
									</span>
									<span className={idx === 0 ? "font-bold" : ""}>
										{driver.team} · {driver.points} PTS
									</span>
								</div>
							))}
						</div>
					</motion.div>

					{/* MÓDULO 3: AVISOS DE DIRECCIÓN DE CARRERA */}
					<motion.div 
						whileHover={{ y: -6 }}
						className="bg-gradient-to-br from-zinc-950/95 via-zinc-900/60 to-black p-7 rounded-3xl border border-zinc-800/90 backdrop-blur-2xl shadow-[0_10px_30px_rgba(0,0,0,0.5)] flex flex-col justify-between group hover:border-amber-500/50 transition-all duration-300 relative overflow-hidden"
					>
						<div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/[0.04] rounded-full blur-2xl pointer-events-none" />
						<div>
							<div className="flex items-center justify-between mb-6">
								<div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-400 group-hover:scale-110 transition-transform">
									<Tv2 className="w-7 h-7" />
								</div>
								<span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400">
									{t("home.module_3_badge", "MÓDULO 03")}
								</span>
							</div>

							<h3 className="text-xl font-black uppercase tracking-wide text-white mb-2 group-hover:text-amber-200 transition-colors">
								{t("home.deck_m3_title", "Avisos de Dirección de Carrera")}
							</h3>
							<p className="text-sm text-zinc-400 leading-relaxed font-medium mb-6">
								{t("home.deck_m3_desc", "Ajustá el retraso en segundos para sincronizar el panel con la transmisión de tu tele o streaming y vivir la carrera en sincronía perfecta.")}
							</p>
						</div>

						{/* Mini Preview de Sincronización */}
						<div className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800/80 font-mono text-[11px] space-y-1.5">
							<div className="flex justify-between items-center text-zinc-400">
								<span>{t("home.offset_delay", "OFFSET DE RETRASO")}</span>
								<span className="text-amber-400 font-bold">+18.0s</span>
							</div>
							<div className="w-full bg-zinc-800 h-2 rounded-full overflow-hidden">
								<div className="bg-gradient-to-r from-amber-500 to-amber-300 h-full w-2/3 rounded-full" />
							</div>
						</div>
					</motion.div>

				</div>
			</section>

			{/* SECCIÓN PREGUNTAS FRECUENTES DEL SISTEMA */}
			<section className="relative z-10 py-16 max-w-4xl mx-auto px-4 sm:px-6 md:px-12">
				<div className="text-center mb-10 space-y-2">
					<span className="text-[10px] font-mono font-extrabold text-amber-500 uppercase tracking-[0.3em]">
						{t("home.faq_tag", "PREGUNTAS DEL SISTEMA")}
					</span>
					<h2 className="text-2xl sm:text-4xl font-black uppercase text-white">
						{t("home.faq_subtitle", "Todo lo que Necesitás Saber")}
					</h2>
				</div>

				<div className="space-y-3.5">
					{faqs.map((faq, idx) => (
						<div 
							key={idx} 
							className="rounded-2xl border border-zinc-800/80 bg-zinc-950/70 backdrop-blur-xl overflow-hidden transition-all duration-300 hover:border-zinc-700/80"
						>
							<button 
								onClick={() => toggleFaq(idx)}
								className="w-full p-5 sm:p-6 text-left font-bold text-white flex justify-between items-center gap-4 hover:text-amber-300 transition-colors cursor-pointer select-none"
							>
								<span className="text-sm sm:text-base">{faq.q}</span>
								<ChevronDown className={`w-5 h-5 text-amber-500 shrink-0 transition-transform duration-300 ${activeFaq === idx ? "rotate-180" : ""}`} />
							</button>

							<AnimatePresence>
								{activeFaq === idx && (
									<motion.div 
										initial={{ height: 0, opacity: 0 }}
										animate={{ height: "auto", opacity: 1 }}
										exit={{ height: 0, opacity: 0 }}
										transition={{ duration: 0.3 }}
										className="px-5 sm:px-6 pb-6 text-xs sm:text-sm text-zinc-400 font-medium leading-relaxed border-t border-zinc-800/60 pt-4"
									>
										{faq.a}
									</motion.div>
								)}
							</AnimatePresence>
						</div>
					))}
				</div>
			</section>

			{/* BANNER FINAL RECARGADO */}
			<section className="relative z-10 py-16 max-w-5xl mx-auto px-4 sm:px-6 md:px-12">
				<div className="relative overflow-hidden rounded-3xl border border-amber-500/40 bg-gradient-to-b from-zinc-950/95 via-zinc-900/90 to-black p-8 sm:p-14 text-center shadow-[0_10px_45px_rgba(245,158,11,0.15)] backdrop-blur-2xl">
					
					{/* Luces de fondo */}
					<div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-32 bg-amber-500/10 blur-3xl pointer-events-none" />
					<div className="absolute -bottom-10 left-1/2 -translate-x-1/2 w-80 h-28 bg-amber-500/5 blur-2xl pointer-events-none" />

					<div className="relative z-10 max-w-2xl mx-auto space-y-6">
						
						{/* Ícono destacado */}
						<div className="inline-flex items-center justify-center p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.25)]">
							<Activity className="w-8 h-8 text-amber-400 animate-pulse" />
						</div>

						{/* Título Principal */}
						<h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight text-white leading-tight">
							{t("home.cta_title_1", "Encendé tus Motores")} <br />
							<span className="bg-gradient-to-r from-amber-400 via-amber-200 to-amber-500 bg-clip-text text-transparent">
								{t("home.cta_title_2", "Y Viví la F1 Como Nunca")}
							</span>
						</h2>

						<p className="text-zinc-300 text-sm sm:text-base font-medium leading-relaxed max-w-xl mx-auto">
							{t("home.cta_desc", "Conectate en vivo al Gran Premio, calibrá tu sincronización y disfrutá de una experiencia sin spoilers, con diseño de puro oro y carbono.")}
						</p>

						{/* Botón Dorado Imponente */}
						<div className="pt-2 flex justify-center">
							<Link href="/dashboard">
								<Button className="rounded-2xl border border-amber-400/80 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-black px-10 py-4.5 font-black uppercase tracking-widest text-xs shadow-[0_0_35px_rgba(245,158,11,0.45)] hover:shadow-[0_0_55px_rgba(245,158,11,0.7)] hover:scale-105 transition-all duration-300 flex items-center gap-3 cursor-pointer">
									<Gauge className="w-5 h-5 text-black" /> {t("home.cta_go_cockpit", "Ir al Cockpit En Vivo")}
								</Button>
							</Link>
						</div>

					</div>
				</div>
			</section>

			{/* FOOTER */}
			<footer className="relative z-10 border-t border-zinc-900 bg-black/90 py-8 text-center text-xs font-mono text-zinc-600 flex flex-col items-center gap-2">
				<p>{t("home.footer_platform_banner", "BLACKBOX-F1 · COCKPIT Y TELEMETRÍA OFICIAL")}</p>
				<span className="text-[11px] text-zinc-500 bg-zinc-900/40 px-2.5 py-0.5 rounded-full border border-zinc-800/70">
					v4.1.0
				</span>
			</footer>
		</div>
	);
}
