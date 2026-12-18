import { useEffect, useState } from "react";

export type ThemePref = "auto" | "light" | "dark";

const KEY = "pf-theme";
const EVT = "pf-theme-change";

export function readThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "light" || v === "dark" || v === "auto") return v;
  } catch {
    /* sin almacenamiento */
  }
  return "auto";
}

export function resolveTheme(pref: ThemePref): "light" | "dark" {
  if (pref === "light" || pref === "dark") return pref;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Aplica el color de acento (variable CSS --fy-a) y lo cachea para el próximo arranque. */
export function applyAccent(hex: string) {
  document.documentElement.style.setProperty("--fy-a", hex);
  try {
    localStorage.setItem("pf-accent", hex);
  } catch {
    /* sin almacenamiento */
  }
}

export function applyThemePref(pref: ThemePref) {
  document.documentElement.dataset.theme = resolveTheme(pref);
  try {
    localStorage.setItem(KEY, pref);
  } catch {
    /* sin almacenamiento */
  }
  window.dispatchEvent(new CustomEvent<ThemePref>(EVT, { detail: pref }));
}

/** Preferencia de tema sincronizada entre barra superior, Perfil y cambios del sistema operativo. */
export function useThemePref(): [ThemePref, (next: ThemePref) => void] {
  const [pref, setPref] = useState<ThemePref>(readThemePref);

  useEffect(() => {
    const onCustom = (e: Event) => setPref((e as CustomEvent<ThemePref>).detail);
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystem = () => {
      if (readThemePref() === "auto") document.documentElement.dataset.theme = mq.matches ? "dark" : "light";
    };
    window.addEventListener(EVT, onCustom);
    mq.addEventListener("change", onSystem);
    return () => {
      window.removeEventListener(EVT, onCustom);
      mq.removeEventListener("change", onSystem);
    };
  }, []);

  return [pref, applyThemePref];
}
