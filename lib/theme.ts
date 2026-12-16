"use client";

import { useCallback, useEffect, useState } from "react";

/** The reader's choice: always light, always dark, or follow the device. */
export type ThemeChoice = "light" | "dark" | "system";

const KEY = "epr-theme";

/**
 * Runs in <head> before the page paints, so a dark page never flashes white.
 * Kept as a string because it is inlined by app/layout.tsx.
 */
export const THEME_BOOT = `(function(){try{var c=localStorage.getItem('${KEY}');var d=c==='dark'||(c!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}})()`;

const media = () => window.matchMedia("(prefers-color-scheme: dark)");

function read(): ThemeChoice {
  const c = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
  return c === "light" || c === "dark" ? c : "system";
}

function apply(choice: ThemeChoice) {
  const dark = choice === "dark" || (choice === "system" && media().matches);
  document.documentElement.classList.toggle("dark", dark);
  window.dispatchEvent(new CustomEvent("epr-theme"));
}

/** Current choice, whether the page is dark now, and a setter that is remembered on this device. */
export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>("system");
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const sync = () => {
      setChoice(read());
      setDark(document.documentElement.classList.contains("dark"));
    };
    sync();
    const onDevice = () => {
      if (read() === "system") apply("system");
    };
    const m = media();
    m.addEventListener("change", onDevice);
    window.addEventListener("epr-theme", sync);
    window.addEventListener("storage", (e) => e.key === KEY && apply(read()));
    return () => {
      m.removeEventListener("change", onDevice);
      window.removeEventListener("epr-theme", sync);
    };
  }, []);

  const set = useCallback((c: ThemeChoice) => {
    if (c === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, c);
    apply(c);
  }, []);

  return { choice, dark, set };
}
