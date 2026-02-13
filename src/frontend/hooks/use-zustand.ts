import type { AppName } from "@shared/types";
import { create } from "zustand";
import { combine, createJSONStorage, persist } from "zustand/middleware";
import { DEFAULT_ACCOUNT, Themes } from "~/constants";

export interface KeyInData {
	date: string;
	time: string;
	amount: number;
	px: number;
	description: string;
	tx_id: number | null;
}

export const useZustand = create(
	persist(
		combine(
			{
				accounts: {
					name: "Nebula",
					accounts: {
						credit: [],
					},
				} as AppName,
				selectedAccount: DEFAULT_ACCOUNT as string | null,
				panicMode: false,
				editMode: false,
				keyInData: null as KeyInData | null,
			},
			(set) => ({
				setAccounts: (accounts: AppName) => set({ accounts }),
				setSelectedAccount: (selectedAccount: string | null) =>
					set({ selectedAccount }),
				setPanicMode: (panicMode: boolean) => set({ panicMode }),
				togglePanicMode: () =>
					set((state) => ({ panicMode: !state.panicMode })),
				setEditMode: (editMode: boolean) => set({ editMode }),
				setKeyInData: (keyInData: KeyInData | null) => set({ keyInData }),
			}),
		),
		{
			name: "zustand-store",
			storage: createJSONStorage(() => sessionStorage),
		},
	),
);

export const useLocalStorageZustand = create(
	persist(
		combine(
			{
				themeName: null as Themes | null,
			},
			(set) => ({
				setThemeName: (themeName: Themes | null) => set({ themeName }),
				toggleTheme: () =>
					set((state) => ({
						themeName:
							state.themeName === Themes.LIGHT ? Themes.DARK : Themes.LIGHT,
					})),
			}),
		),
		{
			name: "zustand-store",
			storage: createJSONStorage(() => localStorage),
		},
	),
);
