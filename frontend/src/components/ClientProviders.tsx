"use client";

import type { ReactNode } from "react";
import { SessionProvider } from "./SessionProvider";

export function ClientProviders({ children }: { children: ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}
