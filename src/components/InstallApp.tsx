import { useEffect, useState } from "react";
import { Check, Download, X } from "lucide-react";
import { Card, CardHead } from "../ui/primitives";
import { usePwaInstall, type DeviceKind } from "../pwa";

function instructions(device: DeviceKind): { title: string; steps: string[]; note?: string } {
  if (device === "ios") {
    return {
      title: "iPhone o iPad",
      steps: [
        "Abre esta página en Safari.",
        "Toca el botón Compartir (el cuadro con la flecha hacia arriba).",
        "Desliza hacia abajo y elige «Añadir a pantalla de inicio».",
        "Toca «Añadir». La app aparecerá en tu pantalla de inicio.",
      ],
      note: "En otros navegadores de iPhone/iPad busca la opción «Añadir a pantalla de inicio» o «Instalar app» en el menú.",
    };
  }
  if (device === "android") {
    return {
      title: "Android",
      steps: [
        "Toca el botón «Instalar app»; si aparece el aviso del navegador, elige «Instalar».",
        "Si no aparece, abre el menú del navegador (⋮) y elige «Instalar app» o «Añadir a pantalla de inicio».",
        "Confirma «Instalar». La app quedará en tu pantalla de inicio o en el cajón de apps.",
      ],
    };
  }
  return {
    title: "Computadora (Windows, macOS, Linux o ChromeOS)",
    steps: [
      "En Chrome o Edge, pulsa el icono de instalar que aparece a la derecha de la barra de direcciones, o abre el menú y elige «Instalar Finanzas».",
      "Confirma «Instalar». La app se abrirá en su propia ventana, como un programa.",
      "En macOS con Safari 17 o superior: menú Archivo → «Añadir a la barra de apps».",
    ],
    note: "Si tu navegador no muestra la opción de instalar, usa Chrome o Edge para instalarla como app.",
  };
}

export function InstallHelpDialog({ open, onClose, device }: { open: boolean; onClose: () => void; device: DeviceKind }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  const info = instructions(device);
  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-[rgb(8_14_22/0.45)] p-4 backdrop-blur-[2px]"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="fy-install-title"
        className="w-full max-w-md rounded-[24px] bg-card p-5 shadow-[var(--fy-pop)] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="fy-install-title" className="text-xl font-semibold tracking-[-0.02em]">
              Instalar Finanzas como app
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Cómo instalarla en {info.title}.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="fy-focus grid h-9 w-9 flex-none place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <ol className="mt-4 space-y-2.5">
          {info.steps.map((s, i) => (
            <li key={i} className="flex gap-2.5 text-sm leading-relaxed">
              <span className="num mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full bg-[var(--fy-soft)] text-xs font-semibold text-[var(--fy-text)]">
                {i + 1}
              </span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        {info.note ? <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">{info.note}</p> : null}
        <button
          type="button"
          onClick={onClose}
          className="fy-primary fy-focus mt-5 inline-flex h-11 w-full items-center justify-center rounded-full text-sm font-medium"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}

/** Botón de instalar: usa el diálogo nativo si el navegador lo permite; si no, muestra los pasos. */
export function InstallAppButton({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  const { installed, canPrompt, device, promptInstall } = usePwaInstall();
  const [helpOpen, setHelpOpen] = useState(false);
  if (installed) return null;

  const click = async () => {
    if (canPrompt) {
      const outcome = await promptInstall();
      if (outcome === "unavailable") setHelpOpen(true);
      return;
    }
    setHelpOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void click()}
        title="Instalar app"
        aria-label="Instalar app"
        className={
          compact
            ? `fy-focus inline-flex h-11 items-center gap-2 rounded-full bg-card px-3.5 text-sm font-medium text-[var(--fy-text)] shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-[var(--fy-soft)] sm:h-12 ${className}`
            : `fy-primary fy-focus inline-flex h-12 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium ${className}`
        }
      >
        <Download className="h-4 w-4" aria-hidden />
        {compact ? <span className="hidden md:inline">Instalar app</span> : "Instalar app"}
      </button>
      <InstallHelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} device={device} />
    </>
  );
}

/** Tarjeta de instalación para Perfil. */
export function InstallAppCard() {
  const { installed, canPrompt, device } = usePwaInstall();
  const info = instructions(device);
  return (
    <Card>
      <CardHead title="Instalar app" hint="Úsala como una app en tu celular o computadora, sin abrir el navegador." />
      {installed ? (
        <p className="flex items-center gap-2 rounded-xl bg-[var(--fy-soft)] px-3 py-2.5 text-sm font-medium text-[var(--fy-text)]">
          <Check className="h-4 w-4" aria-hidden /> La app ya está instalada en este dispositivo.
        </p>
      ) : (
        <>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {canPrompt
              ? "Pulsa el botón para instalarla ahora. Se agregará un acceso directo y se abrirá en su propia ventana."
              : `Te mostramos los pasos para instalarla en ${info.title}.`}
          </p>
          <div className="mt-3">
            <InstallAppButton />
          </div>
          {!canPrompt && (
            <ol className="mt-3 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
              {info.steps.slice(0, 2).map((s, i) => (
                <li key={i}>
                  {i + 1}. {s}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </Card>
  );
}
