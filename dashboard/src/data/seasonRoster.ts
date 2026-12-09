// 🏎️ Fuente única de verdad para la grilla oficial de la Temporada 2027 (22 pilotos · 11 escuderías)
// Cuando hay telemetría en vivo (FOM DriverList / OpenF1), los datos en tiempo real siempre tienen prioridad.

export interface RosterDriver {
	number: string;
	code: string;
	driverId: string;
	givenName: string;
	familyName: string;
	fullName: string;
	broadcastName: string;
	nationality: string;
	countryCode: string;
	teamId: string;
	teamName: string;
	teamColor: string; // Hex sin '#'
	avatar: string;
}

export interface RosterTeam {
	constructorId: string;
	name: string;
	color: string; // Hex con '#'
}

export const TEAMS_2027: RosterTeam[] = [
	{ constructorId: "mercedes", name: "Mercedes", color: "#00D2BE" },
	{ constructorId: "ferrari", name: "Ferrari", color: "#E10600" },
	{ constructorId: "red_bull", name: "Red Bull", color: "#3671C6" },
	{ constructorId: "mclaren", name: "McLaren", color: "#FF8700" },
	{ constructorId: "rb", name: "RB F1 Team", color: "#4B77FF" },
	{ constructorId: "alpine", name: "Alpine F1 Team", color: "#FF00FF" },
	{ constructorId: "haas", name: "Haas F1 Team", color: "#B6BABD" },
	{ constructorId: "audi", name: "Audi", color: "#C0C0C0" },
	{ constructorId: "williams", name: "Williams", color: "#005AFF" },
	{ constructorId: "aston_martin", name: "Aston Martin", color: "#006F62" },
	{ constructorId: "cadillac", name: "Cadillac F1 Team", color: "#94A3B8" },
];

export const ROSTER_2027: RosterDriver[] = [
	// Mercedes
	{ number: "12", code: "ANT", driverId: "antonelli", givenName: "Andrea Kimi", familyName: "Antonelli", fullName: "Andrea Kimi Antonelli", broadcastName: "K. ANTONELLI", nationality: "Italian", countryCode: "it", teamId: "mercedes", teamName: "Mercedes", teamColor: "00d2be", avatar: "/drivers/grid/antonelli.jpg" },
	{ number: "63", code: "RUS", driverId: "russell", givenName: "George", familyName: "Russell", fullName: "George Russell", broadcastName: "G. RUSSELL", nationality: "British", countryCode: "gb", teamId: "mercedes", teamName: "Mercedes", teamColor: "00d2be", avatar: "/drivers/grid/russell.jpg" },
	// Ferrari
	{ number: "16", code: "LEC", driverId: "leclerc", givenName: "Charles", familyName: "Leclerc", fullName: "Charles Leclerc", broadcastName: "C. LECLERC", nationality: "Monegasque", countryCode: "mc", teamId: "ferrari", teamName: "Ferrari", teamColor: "e10600", avatar: "/drivers/grid/leclerc.jpg" },
	{ number: "44", code: "HAM", driverId: "hamilton", givenName: "Lewis", familyName: "Hamilton", fullName: "Lewis Hamilton", broadcastName: "L. HAMILTON", nationality: "British", countryCode: "gb", teamId: "ferrari", teamName: "Ferrari", teamColor: "e10600", avatar: "/drivers/grid/hamilton.jpg" },
	// Red Bull Racing
	{ number: "3", code: "VER", driverId: "max_verstappen", givenName: "Max", familyName: "Verstappen", fullName: "Max Verstappen", broadcastName: "M. VERSTAPPEN", nationality: "Dutch", countryCode: "nl", teamId: "red_bull", teamName: "Red Bull Racing", teamColor: "3671c6", avatar: "/drivers/grid/verstappen.jpg" },
	{ number: "6", code: "HAD", driverId: "hadjar", givenName: "Isack", familyName: "Hadjar", fullName: "Isack Hadjar", broadcastName: "I. HADJAR", nationality: "French", countryCode: "fr", teamId: "red_bull", teamName: "Red Bull Racing", teamColor: "3671c6", avatar: "/drivers/grid/hadjar.jpg" },
	// McLaren
	{ number: "4", code: "NOR", driverId: "norris", givenName: "Lando", familyName: "Norris", fullName: "Lando Norris", broadcastName: "L. NORRIS", nationality: "British", countryCode: "gb", teamId: "mclaren", teamName: "McLaren", teamColor: "ff8700", avatar: "/drivers/grid/norris.jpg" },
	{ number: "81", code: "PIA", driverId: "piastri", givenName: "Oscar", familyName: "Piastri", fullName: "Oscar Piastri", broadcastName: "O. PIASTRI", nationality: "Australian", countryCode: "au", teamId: "mclaren", teamName: "McLaren", teamColor: "ff8700", avatar: "/drivers/grid/piastri.jpg" },
	// Racing Bulls (RB)
	{ number: "30", code: "LAW", driverId: "lawson", givenName: "Liam", familyName: "Lawson", fullName: "Liam Lawson", broadcastName: "L. LAWSON", nationality: "New Zealander", countryCode: "nz", teamId: "rb", teamName: "RB F1 Team", teamColor: "4b77ff", avatar: "/drivers/grid/lawson.jpg" },
	{ number: "41", code: "LIN", driverId: "arvid_lindblad", givenName: "Arvid", familyName: "Lindblad", fullName: "Arvid Lindblad", broadcastName: "A. LINDBLAD", nationality: "British", countryCode: "gb", teamId: "rb", teamName: "RB F1 Team", teamColor: "4b77ff", avatar: "/drivers/grid/lindblad.jpg" },
	// Alpine
	{ number: "10", code: "GAS", driverId: "gasly", givenName: "Pierre", familyName: "Gasly", fullName: "Pierre Gasly", broadcastName: "P. GASLY", nationality: "French", countryCode: "fr", teamId: "alpine", teamName: "Alpine F1 Team", teamColor: "ff00ff", avatar: "/drivers/grid/gasly.jpg" },
	{ number: "43", code: "COL", driverId: "colapinto", givenName: "Franco", familyName: "Colapinto", fullName: "Franco Colapinto", broadcastName: "F. COLAPINTO", nationality: "Argentine", countryCode: "ar", teamId: "alpine", teamName: "Alpine F1 Team", teamColor: "ff00ff", avatar: "/drivers/grid/colapinto.jpg" },
	// Haas
	{ number: "87", code: "BEA", driverId: "bearman", givenName: "Oliver", familyName: "Bearman", fullName: "Oliver Bearman", broadcastName: "O. BEARMAN", nationality: "British", countryCode: "gb", teamId: "haas", teamName: "Haas F1 Team", teamColor: "b6babd", avatar: "/drivers/grid/bearman.jpg" },
	{ number: "51", code: "CAM", driverId: "rafael_camara", givenName: "Rafael", familyName: "Câmara", fullName: "Rafael Câmara", broadcastName: "R. CÂMARA", nationality: "Brazilian", countryCode: "br", teamId: "haas", teamName: "Haas F1 Team", teamColor: "b6babd", avatar: "/drivers/grid/camara.jpg" },
	// Audi
	{ number: "27", code: "HUL", driverId: "hulkenberg", givenName: "Nico", familyName: "Hülkenberg", fullName: "Nico Hülkenberg", broadcastName: "N. HÜLKENBERG", nationality: "German", countryCode: "de", teamId: "audi", teamName: "Audi", teamColor: "c0c0c0", avatar: "/drivers/grid/hulkenberg.jpg" },
	{ number: "5", code: "BOR", driverId: "bortoleto", givenName: "Gabriel", familyName: "Bortoleto", fullName: "Gabriel Bortoleto", broadcastName: "G. BORTOLETO", nationality: "Brazilian", countryCode: "br", teamId: "audi", teamName: "Audi", teamColor: "c0c0c0", avatar: "/drivers/grid/bortoleto.jpg" },
	// Williams
	{ number: "23", code: "ALB", driverId: "albon", givenName: "Alexander", familyName: "Albon", fullName: "Alexander Albon", broadcastName: "A. ALBON", nationality: "Thai", countryCode: "th", teamId: "williams", teamName: "Williams", teamColor: "005aff", avatar: "/drivers/grid/albon.jpg" },
	{ number: "55", code: "SAI", driverId: "sainz", givenName: "Carlos", familyName: "Sainz", fullName: "Carlos Sainz", broadcastName: "C. SAINZ", nationality: "Spanish", countryCode: "es", teamId: "williams", teamName: "Williams", teamColor: "005aff", avatar: "/drivers/grid/sainz.jpg" },
	// Aston Martin
	{ number: "14", code: "ALO", driverId: "alonso", givenName: "Fernando", familyName: "Alonso", fullName: "Fernando Alonso", broadcastName: "F. ALONSO", nationality: "Spanish", countryCode: "es", teamId: "aston_martin", teamName: "Aston Martin", teamColor: "006f62", avatar: "/drivers/grid/alonso.jpg" },
	{ number: "18", code: "STR", driverId: "stroll", givenName: "Lance", familyName: "Stroll", fullName: "Lance Stroll", broadcastName: "L. STROLL", nationality: "Canadian", countryCode: "ca", teamId: "aston_martin", teamName: "Aston Martin", teamColor: "006f62", avatar: "/drivers/grid/stroll.jpg" },
	// Cadillac F1 Team
	{ number: "77", code: "BOT", driverId: "bottas", givenName: "Valtteri", familyName: "Bottas", fullName: "Valtteri Bottas", broadcastName: "V. BOTTAS", nationality: "Finnish", countryCode: "fi", teamId: "cadillac", teamName: "Cadillac F1 Team", teamColor: "94a3b8", avatar: "/drivers/grid/bottas.jpg" },
	{ number: "11", code: "PER", driverId: "perez", givenName: "Sergio", familyName: "Pérez", fullName: "Sergio Pérez", broadcastName: "S. PÉREZ", nationality: "Mexican", countryCode: "mx", teamId: "cadillac", teamName: "Cadillac F1 Team", teamColor: "94a3b8", avatar: "/drivers/grid/perez.jpg" },
];

export const DEFAULT_2027_DRIVERS_STANDINGS = ROSTER_2027.map((d, idx) => ({
	position: String(idx + 1),
	points: "0",
	Driver: {
		driverId: d.driverId,
		code: d.code,
		givenName: d.givenName,
		familyName: d.familyName,
		nationality: d.nationality,
	},
	Constructors: [{ constructorId: d.teamId, name: d.teamName }],
}));

export const DEFAULT_2027_TEAMS_STANDINGS = TEAMS_2027.map((t, idx) => ({
	position: String(idx + 1),
	points: "0",
	Constructor: {
		constructorId: t.constructorId,
		name: t.name,
	},
}));

export const DRIVER_CODE_TO_NUM_2027: Record<string, string> = Object.fromEntries(
	ROSTER_2027.map((d) => [d.code, d.number])
);

export const DRIVER_COLORS_2027: Record<string, string> = {
	...Object.fromEntries(ROSTER_2027.map((d) => [d.code, `#${d.teamColor.toUpperCase()}`])),
	// Reservas / históricos recientes
	DOO: "#FF00FF",
	TSU: "#4B77FF",
	OCO: "#B6BABD",
	HIR: "#B6BABD",
};

export const DEFAULT_GRID_MAP_2027: Record<string, any> = Object.fromEntries(
	ROSTER_2027.map((d) => [
		d.number,
		{
			RacingNumber: d.number,
			Tla: d.code,
			FullName: d.fullName,
			BroadcastName: d.broadcastName,
			TeamName: d.teamName,
			TeamColour: d.teamColor,
		},
	])
);
