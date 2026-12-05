import { useMemo } from "react";
import type { CarsData, Positions, State } from "@/types/state.type";

import { useDataStore } from "@/stores/useDataStore";

type Fns = {
	updateState: (state: State) => void;
	updatePosition: (pos: Positions) => void;
	updateCarData: (car: CarsData) => void;
};

export const useStores = (): Fns => {
	return useMemo(
		() => ({
			updateState: (v) => useDataStore.getState().setState(v),
			updatePosition: (v) => useDataStore.getState().setPositions(v),
			updateCarData: (v) => useDataStore.getState().setCarsData(v),
		}),
		[]
	);
};
