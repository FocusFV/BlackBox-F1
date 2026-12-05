export const utcToLocalMs = (utcDateString: string): number => {
	if (!utcDateString) return NaN;
	// Asegurar sufijo Z si el string ISO de F1 viene sin zona horaria
	const normalized =
		utcDateString.endsWith("Z") || /[+-]\d{2}:?\d{2}$/.test(utcDateString)
			? utcDateString
			: `${utcDateString}Z`;
	return Date.parse(normalized);
};
