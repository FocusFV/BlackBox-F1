"use client";

interface StintItem {
	Compound?: string;
	TotalLaps?: number;
	StartLaps?: number;
	New?: string | boolean;
}

const COMPOUND_META: Record<string, { letter: string; bg: string; border: string; text: string; label: string }> = {
	SOFT: { letter: "S", bg: "bg-red-500/80", border: "border-red-400", text: "text-white", label: "Soft" },
	MEDIUM: { letter: "M", bg: "bg-amber-400/85", border: "border-amber-300", text: "text-black", label: "Medium" },
	HARD: { letter: "H", bg: "bg-zinc-200/90", border: "border-white", text: "text-black", label: "Hard" },
	INTERMEDIATE: { letter: "I", bg: "bg-emerald-500/85", border: "border-emerald-400", text: "text-black", label: "Inter" },
	WET: { letter: "W", bg: "bg-sky-500/85", border: "border-sky-400", text: "text-white", label: "Wet" },
};

export function StintTimeline({ stints, language = "es" }: { stints?: StintItem[]; language?: string }) {
	if (!stints || stints.length === 0) return null;

	const normalized = stints.map((s, idx) => {
		const comp = String(s.Compound || "MEDIUM").toUpperCase();
		const laps = Math.max(1, Number(s.TotalLaps || 1) - Number(s.StartLaps || 0));
		const meta = COMPOUND_META[comp] || COMPOUND_META.MEDIUM;
		const isNew = s.New === true || s.New === "true";
		return { idx, comp, laps, totalLaps: Number(s.TotalLaps || laps), meta, isNew };
	});

	const totalLaps = normalized.reduce((sum, s) => sum + s.laps, 0) || 1;
	const pitCount = Math.max(0, normalized.length - 1);

	return (
		<div className="flex flex-col gap-2 pt-2 border-t border-zinc-800/60">
			<div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-400">
				<span>
					{language === "en" ? "Tyre Strategy Timeline" : language === "pt" ? "Estratégia de Pneus" : "Estrategia de Stints"}
				</span>
				<span className="text-zinc-300 font-bold">
					{pitCount} {pitCount === 1 ? "PIT" : "PITS"} · {totalLaps} {language === "en" ? "LAPS" : "VTAS"}
				</span>
			</div>

			{/* Barra proporcional estilo F1 TV */}
			<div className="flex w-full h-6 rounded-lg overflow-hidden bg-zinc-950 border border-zinc-800 gap-0.5 p-0.5">
				{normalized.map((s) => {
					const widthPct = Math.max(10, (s.laps / totalLaps) * 100);
					return (
						<div
							key={s.idx}
							style={{ width: `${widthPct}%` }}
							title={`${s.meta.label} · ${s.laps} ${language === "en" ? "laps" : "vueltas"} (${s.isNew ? "NEW" : "USED"})`}
							className={`flex items-center justify-center gap-1 rounded ${s.meta.bg} ${s.meta.text} text-[10px] font-mono font-black leading-none px-1 overflow-hidden`}
						>
							<span>{s.meta.letter}</span>
							<span className="opacity-85 text-[9px]">{s.laps}v</span>
						</div>
					);
				})}
			</div>
		</div>
	);
}
