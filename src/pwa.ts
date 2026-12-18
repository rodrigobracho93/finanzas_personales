import { useCallback, useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type InstallOutcome = "accepted" | "dismissed" | "unavailable";
export type DeviceKind = "ios" | "android" | "desktop";

export interface PwaState {
  /** true si la app se está mostrando como app instalada (standalone). */
  installed: boolean;
  /** true si el navegador ofreció su diálogo nativo de instalación. */
  canPrompt: boolean;
  device: DeviceKind;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function detectDevice(): DeviceKind {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent;
  const iPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  if (/iPad|iPhone|iPod/.test(ua) || iPadOS) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return window.matchMedia("(display-mode: standalone)").matches || iosStandalone;
}

function snapshot(): PwaState {
  return { installed: isStandalone(), canPrompt: deferredPrompt !== null, device: detectDevice() };
}

/**
 * Se llama una vez al arrancar la app: registra el service worker y escucha
 * los eventos de instalación del navegador (Chrome/Edge/Android).
 */
export function initPwa(): void {
  if (typeof window === "undefined") return;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notify();
  });
  if ("serviceWorker" in navigator) {
    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* sin service worker: la app sigue funcionando en línea */
      });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }
}

export function usePwaInstall() {
  const [state, setState] = useState<PwaState>(snapshot);

  useEffect(() => {
    const update = () => setState(snapshot());
    listeners.add(update);
    update();
    const mq = window.matchMedia("(display-mode: standalone)");
    mq.addEventListener("change", update);
    return () => {
      listeners.delete(update);
      mq.removeEventListener("change", update);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<InstallOutcome> => {
    const event = deferredPrompt;
    if (!event) return "unavailable";
    deferredPrompt = null;
    notify();
    try {
      await event.prompt();
      const choice = await event.userChoice;
      return choice.outcome;
    } catch {
      return "dismissed";
    }
  }, []);

  return { ...state, promptInstall };
}
