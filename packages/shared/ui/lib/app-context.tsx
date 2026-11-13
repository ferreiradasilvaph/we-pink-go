"use client";

import { createContext, useContext, type ReactNode } from "react";

export type AppName = "vitrine" | "loja";
const AppContext = createContext<AppName | null>(null);

/** Diz aos componentes compartilhados em qual app eles estão (decide link SPA vs. <a> cruzado). */
export function AppProvider({ app, children }: { app: AppName; children: ReactNode }) {
  return <AppContext.Provider value={app}>{children}</AppContext.Provider>;
}

export function useApp(): AppName | null {
  return useContext(AppContext);
}
