export type Round = {
    name: string;
    countryName: string;
    countryKey: null;
    roundNumber?: number;
    meetingKey: number; // 🔑 Clave esencial para OpenF1
    circuitKey?: number;
    season?: number;
    isPreSeasonTesting?: boolean;
    start: string;
    end: string;
    sessions: Session[];
    over: boolean;
};

export type Session = {
    kind: string;
    start: string;
    end: string;
};
