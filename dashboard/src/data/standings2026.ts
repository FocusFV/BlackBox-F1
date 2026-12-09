// Fuente única de verdad para el Campeonato Mundial FIA de Fórmula 1 2026 (23 rondas completas)
// Consumida por Portada, Campeonatos FIA, Ficha de Piloto y Ficha de Escudería.

export interface DriverStanding2026 {
	position: string;
	points: string;
	Driver: {
		driverId: string;
		code: string;
		givenName: string;
		familyName: string;
		nationality: string;
	};
	Constructors: { name: string }[];
	countryCode: string;
}

export interface ConstructorStanding2026 {
	position: string;
	points: string;
	Constructor: {
		constructorId: string;
		name: string;
	};
}

export interface TeamDriverContribution2026 {
	name: string;
	fullName: string;
	code: string;
	driverId: string;
	points: number;
	wins: number;
	podiums: number;
	races: number;
}

export const STANDINGS_2026_DRIVERS: DriverStanding2026[] = [
	{ position: "1", points: "442", Driver: { driverId: "antonelli", code: "ANT", givenName: "Andrea Kimi", familyName: "Antonelli", nationality: "Italian" }, Constructors: [{ name: "Mercedes" }], countryCode: "ita" },
	{ position: "2", points: "341", Driver: { driverId: "max_verstappen", code: "VER", givenName: "Max", familyName: "Verstappen", nationality: "Dutch" }, Constructors: [{ name: "Red Bull" }], countryCode: "ned" },
	{ position: "3", points: "294", Driver: { driverId: "russell", code: "RUS", givenName: "George", familyName: "Russell", nationality: "British" }, Constructors: [{ name: "Mercedes" }], countryCode: "gbr" },
	{ position: "4", points: "284", Driver: { driverId: "norris", code: "NOR", givenName: "Lando", familyName: "Norris", nationality: "British" }, Constructors: [{ name: "McLaren" }], countryCode: "gbr" },
	{ position: "5", points: "283", Driver: { driverId: "hamilton", code: "HAM", givenName: "Lewis", familyName: "Hamilton", nationality: "British" }, Constructors: [{ name: "Ferrari" }], countryCode: "gbr" },
	{ position: "6", points: "262", Driver: { driverId: "leclerc", code: "LEC", givenName: "Charles", familyName: "Leclerc", nationality: "Monegasque" }, Constructors: [{ name: "Ferrari" }], countryCode: "mon" },
	{ position: "7", points: "200", Driver: { driverId: "piastri", code: "PIA", givenName: "Oscar", familyName: "Piastri", nationality: "Australian" }, Constructors: [{ name: "McLaren" }], countryCode: "aus" },
	{ position: "8", points: "130", Driver: { driverId: "hadjar", code: "HAD", givenName: "Isack", familyName: "Hadjar", nationality: "French" }, Constructors: [{ name: "Red Bull" }], countryCode: "fra" },
	{ position: "9", points: "91", Driver: { driverId: "lawson", code: "LAW", givenName: "Liam", familyName: "Lawson", nationality: "New Zealander" }, Constructors: [{ name: "RB F1 Team" }], countryCode: "nzl" },
	{ position: "10", points: "54", Driver: { driverId: "gasly", code: "GAS", givenName: "Pierre", familyName: "Gasly", nationality: "French" }, Constructors: [{ name: "Alpine F1 Team" }], countryCode: "fra" },
	{ position: "11", points: "38", Driver: { driverId: "arvid_lindblad", code: "LIN", givenName: "Arvid", familyName: "Lindblad", nationality: "British" }, Constructors: [{ name: "RB F1 Team" }], countryCode: "gbr" },
	{ position: "12", points: "35", Driver: { driverId: "colapinto", code: "COL", givenName: "Franco", familyName: "Colapinto", nationality: "Argentine" }, Constructors: [{ name: "Alpine F1 Team" }], countryCode: "arg" },
	{ position: "13", points: "24", Driver: { driverId: "bearman", code: "BEA", givenName: "Oliver", familyName: "Bearman", nationality: "British" }, Constructors: [{ name: "Haas F1 Team" }], countryCode: "gbr" },
	{ position: "14", points: "15", Driver: { driverId: "bortoleto", code: "BOR", givenName: "Gabriel", familyName: "Bortoleto", nationality: "Brazilian" }, Constructors: [{ name: "Audi" }], countryCode: "bra" },
	{ position: "15", points: "14", Driver: { driverId: "hulkenberg", code: "HUL", givenName: "Nico", familyName: "Hülkenberg", nationality: "German" }, Constructors: [{ name: "Audi" }], countryCode: "ger" },
	{ position: "16", points: "11", Driver: { driverId: "sainz", code: "SAI", givenName: "Carlos", familyName: "Sainz", nationality: "Spanish" }, Constructors: [{ name: "Williams" }], countryCode: "esp" },
	{ position: "17", points: "7", Driver: { driverId: "ocon", code: "OCO", givenName: "Esteban", familyName: "Ocon", nationality: "French" }, Constructors: [{ name: "Haas F1 Team" }], countryCode: "fra" },
	{ position: "18", points: "7", Driver: { driverId: "alonso", code: "ALO", givenName: "Fernando", familyName: "Alonso", nationality: "Spanish" }, Constructors: [{ name: "Aston Martin" }], countryCode: "esp" },
	{ position: "19", points: "5", Driver: { driverId: "albon", code: "ALB", givenName: "Alexander", familyName: "Albon", nationality: "Thai" }, Constructors: [{ name: "Williams" }], countryCode: "tha" },
	{ position: "20", points: "1", Driver: { driverId: "tsunoda", code: "TSU", givenName: "Yuki", familyName: "Tsunoda", nationality: "Japanese" }, Constructors: [{ name: "RB F1 Team" }], countryCode: "jpn" },
	{ position: "21", points: "1", Driver: { driverId: "ryo_hirakawa", code: "HIR", givenName: "Ryo", familyName: "Hirakawa", nationality: "Japanese" }, Constructors: [{ name: "Haas F1 Team" }], countryCode: "jpn" },
	{ position: "22", points: "0", Driver: { driverId: "stroll", code: "STR", givenName: "Lance", familyName: "Stroll", nationality: "Canadian" }, Constructors: [{ name: "Aston Martin" }], countryCode: "can" },
	{ position: "23", points: "0", Driver: { driverId: "bottas", code: "BOT", givenName: "Valtteri", familyName: "Bottas", nationality: "Finnish" }, Constructors: [{ name: "Cadillac F1 Team" }], countryCode: "fin" },
	{ position: "24", points: "0", Driver: { driverId: "perez", code: "PER", givenName: "Sergio", familyName: "Pérez", nationality: "Mexican" }, Constructors: [{ name: "Cadillac F1 Team" }], countryCode: "mex" },
	{ position: "25", points: "0", Driver: { driverId: "rafael_camara", code: "CAM", givenName: "Rafael", familyName: "Camara", nationality: "Brazilian" }, Constructors: [{ name: "Haas F1 Team" }], countryCode: "bra" },
];

export const STANDINGS_2026_TEAMS: ConstructorStanding2026[] = [
	{ position: "1", points: "736", Constructor: { constructorId: "mercedes", name: "Mercedes" } },
	{ position: "2", points: "545", Constructor: { constructorId: "ferrari", name: "Ferrari" } },
	{ position: "3", points: "485", Constructor: { constructorId: "red_bull", name: "Red Bull" } },
	{ position: "4", points: "484", Constructor: { constructorId: "mclaren", name: "McLaren" } },
	{ position: "5", points: "116", Constructor: { constructorId: "rb", name: "RB F1 Team" } },
	{ position: "6", points: "89", Constructor: { constructorId: "alpine", name: "Alpine F1 Team" } },
	{ position: "7", points: "32", Constructor: { constructorId: "haas", name: "Haas F1 Team" } },
	{ position: "8", points: "29", Constructor: { constructorId: "audi", name: "Audi" } },
	{ position: "9", points: "16", Constructor: { constructorId: "williams", name: "Williams" } },
	{ position: "10", points: "7", Constructor: { constructorId: "aston_martin", name: "Aston Martin" } },
	{ position: "11", points: "0", Constructor: { constructorId: "cadillac", name: "Cadillac F1 Team" } },
];

export const STANDINGS_2026_TOP3 = STANDINGS_2026_DRIVERS.slice(0, 3).map((d) => ({
	position: d.position,
	shortName: `${d.Driver.givenName.charAt(0)}. ${d.Driver.familyName}`.toUpperCase(),
	team: (d.Constructors[0]?.name || "").toUpperCase(),
	points: Number(d.points),
}));

export const STANDINGS_2026_DRIVER_MAP: Record<
	string,
	{ pos: string; points: string; countryCode: string; team: string; name: string; driverId: string }
> = Object.fromEntries(
	STANDINGS_2026_DRIVERS.map((d) => [
		d.Driver.code,
		{
			pos: d.position,
			points: d.points,
			countryCode: d.countryCode,
			team: d.Constructors[0]?.name || "F1 Team",
			name: `${d.Driver.givenName} ${d.Driver.familyName}`,
			driverId: d.Driver.driverId,
		},
	])
);

// Desglose oficial 2026 por escudería (incluye puntos de Sprint y transferencia de Liam Lawson: 14 en Red Bull / 77 en RB)
export const STANDINGS_2026_TEAM_BREAKDOWN: Record<string, TeamDriverContribution2026[]> = {
	mercedes: [
		{ name: "A. Antonelli", fullName: "Andrea Kimi Antonelli", code: "ANT", driverId: "antonelli", points: 442, wins: 10, podiums: 20, races: 23 },
		{ name: "G. Russell", fullName: "George Russell", code: "RUS", driverId: "russell", points: 294, wins: 3, podiums: 9, races: 23 },
	],
	ferrari: [
		{ name: "L. Hamilton", fullName: "Lewis Hamilton", code: "HAM", driverId: "hamilton", points: 283, wins: 2, podiums: 10, races: 23 },
		{ name: "C. Leclerc", fullName: "Charles Leclerc", code: "LEC", driverId: "leclerc", points: 262, wins: 2, podiums: 9, races: 23 },
	],
	red_bull: [
		{ name: "M. Verstappen", fullName: "Max Verstappen", code: "VER", driverId: "max_verstappen", points: 341, wins: 5, podiums: 13, races: 23 },
		{ name: "I. Hadjar", fullName: "Isack Hadjar", code: "HAD", driverId: "hadjar", points: 130, wins: 1, podiums: 3, races: 23 },
		{ name: "L. Lawson", fullName: "Liam Lawson", code: "LAW", driverId: "lawson", points: 14, wins: 0, podiums: 0, races: 2 },
	],
	mclaren: [
		{ name: "L. Norris", fullName: "Lando Norris", code: "NOR", driverId: "norris", points: 284, wins: 3, podiums: 11, races: 23 },
		{ name: "O. Piastri", fullName: "Oscar Piastri", code: "PIA", driverId: "piastri", points: 200, wins: 1, podiums: 7, races: 23 },
	],
	rb: [
		{ name: "L. Lawson", fullName: "Liam Lawson", code: "LAW", driverId: "lawson", points: 77, wins: 0, podiums: 1, races: 21 },
		{ name: "A. Lindblad", fullName: "Arvid Lindblad", code: "LIN", driverId: "arvid_lindblad", points: 38, wins: 0, podiums: 0, races: 23 },
		{ name: "Y. Tsunoda", fullName: "Yuki Tsunoda", code: "TSU", driverId: "tsunoda", points: 1, wins: 0, podiums: 0, races: 2 },
	],
	alpine: [
		{ name: "P. Gasly", fullName: "Pierre Gasly", code: "GAS", driverId: "gasly", points: 54, wins: 0, podiums: 0, races: 23 },
		{ name: "F. Colapinto", fullName: "Franco Colapinto", code: "COL", driverId: "colapinto", points: 35, wins: 0, podiums: 0, races: 23 },
	],
	haas: [
		{ name: "O. Bearman", fullName: "Oliver Bearman", code: "BEA", driverId: "bearman", points: 24, wins: 0, podiums: 0, races: 23 },
		{ name: "E. Ocon", fullName: "Esteban Ocon", code: "OCO", driverId: "ocon", points: 7, wins: 0, podiums: 0, races: 21 },
		{ name: "R. Hirakawa", fullName: "Ryo Hirakawa", code: "HIR", driverId: "ryo_hirakawa", points: 1, wins: 0, podiums: 0, races: 1 },
		{ name: "R. Camara", fullName: "Rafael Camara", code: "CAM", driverId: "rafael_camara", points: 0, wins: 0, podiums: 0, races: 1 },
	],
	audi: [
		{ name: "G. Bortoleto", fullName: "Gabriel Bortoleto", code: "BOR", driverId: "bortoleto", points: 15, wins: 0, podiums: 0, races: 23 },
		{ name: "N. Hülkenberg", fullName: "Nico Hülkenberg", code: "HUL", driverId: "hulkenberg", points: 14, wins: 0, podiums: 0, races: 23 },
	],
	williams: [
		{ name: "C. Sainz", fullName: "Carlos Sainz", code: "SAI", driverId: "sainz", points: 11, wins: 0, podiums: 0, races: 23 },
		{ name: "A. Albon", fullName: "Alexander Albon", code: "ALB", driverId: "albon", points: 5, wins: 0, podiums: 0, races: 23 },
	],
	aston_martin: [
		{ name: "F. Alonso", fullName: "Fernando Alonso", code: "ALO", driverId: "alonso", points: 7, wins: 0, podiums: 0, races: 23 },
		{ name: "L. Stroll", fullName: "Lance Stroll", code: "STR", driverId: "stroll", points: 0, wins: 0, podiums: 0, races: 23 },
	],
	cadillac: [
		{ name: "V. Bottas", fullName: "Valtteri Bottas", code: "BOT", driverId: "bottas", points: 0, wins: 0, podiums: 0, races: 23 },
		{ name: "S. Pérez", fullName: "Sergio Pérez", code: "PER", driverId: "perez", points: 0, wins: 0, podiums: 0, races: 23 },
	],
};

export function get2026TeamKey(constructorNameOrId: string): string | null {
	const c = (constructorNameOrId || "").toLowerCase();
	if (c.includes("mercedes")) return "mercedes";
	if (c.includes("ferrari")) return "ferrari";
	if (c.includes("red bull") || c === "red_bull") return "red_bull";
	if (c.includes("mclaren")) return "mclaren";
	if (c.includes("racing bulls") || c === "rb" || c.includes("rb f1")) return "rb";
	if (c.includes("alpine")) return "alpine";
	if (c.includes("haas")) return "haas";
	if (c.includes("audi")) return "audi";
	if (c.includes("williams")) return "williams";
	if (c.includes("aston")) return "aston_martin";
	if (c.includes("cadillac")) return "cadillac";
	return null;
}
