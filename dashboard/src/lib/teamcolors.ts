// src/lib/teamcolors.ts
import { DRIVER_COLORS_2027 } from "@/data/seasonRoster";

export const TEAM_COLORS: Record<string, string> = {
	mercedes: "#00D2BE",
	red_bull: "#3671C6",
	red_bull_racing: "#3671C6",
	ferrari: "#E10600",
	mclaren: "#FF8700",
	aston_martin: "#006F62",
	alpine: "#FF00FF", // 🌸 Rosa BWT Alpine
	alpine_f1_team: "#FF00FF", // 🌸 Rosa BWT Alpine
	williams: "#005AFF",
	williams_racing: "#005AFF",
	rb: "#4B77FF",
	racing_bulls: "#4B77FF",
	vcarb: "#4B77FF",
	haas: "#B6BABD",
	haas_f1_team: "#B6BABD",
	audi: "#C0C0C0",
	audi_f1_team: "#C0C0C0",
	cadillac: "#94A3B8",
	cadillac_f1_team: "#94A3B8",
	sauber: "#52E252",
	kick_sauber: "#52E252",
};

// Mapeo oficial de la temporada activa por sigla de piloto (TLA)
export const DRIVER_COLORS_ACTIVE = DRIVER_COLORS_2027;
export const DRIVER_COLORS_2026 = DRIVER_COLORS_2027;

// Normalizar por nombre de escudería
export const getTeamColor = (teamName: string): string => {
	const formattedName = (teamName || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
	return TEAM_COLORS[formattedName] || "#A1A1AA";
};

// 🌟 Resuelve el color prioritario de cada piloto (prioriza color de equipo/live si existe)
export const resolveDriverColor = (tla?: string, teamName?: string, rawTeamColour?: string): string => {
	if (tla && DRIVER_COLORS_ACTIVE[tla.toUpperCase()]) {
		return DRIVER_COLORS_ACTIVE[tla.toUpperCase()];
	}

	if (teamName) {
		const teamCol = getTeamColor(teamName);
		if (teamCol !== "#A1A1AA") return teamCol;
	}

	if (rawTeamColour) {
		return rawTeamColour.startsWith("#") ? rawTeamColour : `#${rawTeamColour}`;
	}

	return "#3f3f46";
};
