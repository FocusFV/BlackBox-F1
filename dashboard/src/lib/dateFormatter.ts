import type { F1Lang } from "./f1Translations";

// 📅 DICCIONARIO TRILINGÜE DE MESES OFICIALES (ES / EN / PT)
const MONTHS_BY_LANG: Record<F1Lang, { full: string[]; short: string[] }> = {
	es: {
		full: ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"],
		short: ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"],
	},
	en: {
		full: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
		short: ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"],
	},
	pt: {
		full: ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"],
		short: ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"],
	},
};

function toDate(input: string | Date | number): Date {
	if (input instanceof Date) return input;
	if (typeof input === "number") return new Date(input);
	const clean = String(input || "").trim();
	if (!clean) return new Date(NaN);
	const iso = !clean.endsWith("Z") && !/[+-]\d{2}:?\d{2}$/.test(clean) && clean.includes("T")
		? `${clean}Z`
		: clean;
	return new Date(iso);
}

export const formatMonth = (start: string, end: string, lang: F1Lang = "es"): string => {
	const startD = toDate(start);
	const endD = toDate(end);
	const dict = MONTHS_BY_LANG[lang] || MONTHS_BY_LANG.es;

	const startMonthIdx = startD.getMonth();
	const endMonthIdx = endD.getMonth();

	if (startMonthIdx === endMonthIdx) {
		return dict.full[startMonthIdx] || "";
	}
	return `${dict.short[startMonthIdx] || ""} - ${dict.short[endMonthIdx] || ""}`;
};

export const formatDayRange = (start: string, end: string, lang: F1Lang = "es"): string => {
	const startD = toDate(start);
	const endD = toDate(end);
	const dict = MONTHS_BY_LANG[lang] || MONTHS_BY_LANG.es;

	if (startD.getMonth() !== endD.getMonth()) {
		return `${startD.getDate()} ${dict.short[startD.getMonth()] || ""} - ${endD.getDate()} ${dict.short[endD.getMonth()] || ""}`;
	}
	return `${startD.getDate()}-${endD.getDate()}`;
};

export const formatDayMonthShort = (input: Date | string | number, lang: F1Lang = "es"): string => {
	const d = toDate(input);
	if (Number.isNaN(d.getTime())) return "-- · ---";
	const dict = MONTHS_BY_LANG[lang] || MONTHS_BY_LANG.es;
	const day = String(d.getDate()).padStart(2, "0");
	const month = dict.short[d.getMonth()] || "";
	return `${day} · ${month}`;
};

export const formatShortUtcDate = (rawDate: string): string => {
	const d = toDate(rawDate);
	if (Number.isNaN(d.getTime())) return rawDate;
	const day = String(d.getUTCDate()).padStart(2, "0");
	const month = MONTHS_BY_LANG.en.short[d.getUTCMonth()] || "";
	return `${day} · ${month}`;
};
