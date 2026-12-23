"use client";
import { useEffect } from "react";

/** 事情没做完时，关网页或者刷新先问一声 */
export function useBusy(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", ask);
    return () => removeEventListener("beforeunload", ask);
  }, [on]);
}
