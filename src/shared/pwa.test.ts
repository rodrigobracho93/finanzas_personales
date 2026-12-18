import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const publicDir = fileURLToPath(new URL("../../public/", import.meta.url));
const rootDir = fileURLToPath(new URL("../../", import.meta.url));

interface ManifestIcon {
  src: string;
  sizes: string;
  type?: string;
  purpose?: string;
}

interface Manifest {
  name?: string;
  short_name?: string;
  start_url?: string;
  scope?: string;
  display?: string;
  theme_color?: string;
  background_color?: string;
  icons: ManifestIcon[];
}

describe("PWA instalable", () => {
  it("el manifiesto cumple los requisitos para instalar en cualquier dispositivo", () => {
    const manifest = JSON.parse(readFileSync(publicDir + "site.webmanifest", "utf8")) as Manifest;
    expect(manifest.name).toBeTruthy();
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifest.icons.some((i) => i.sizes === "192x192" && (i.purpose ?? "any").includes("any"))).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === "512x512" && (i.purpose ?? "any").includes("any"))).toBe(true);
    expect(manifest.icons.some((i) => (i.purpose ?? "").includes("maskable"))).toBe(true);
    for (const icon of manifest.icons) {
      expect(existsSync(publicDir + icon.src.replace(/^\//, ""))).toBe(true);
    }
    expect(existsSync(publicDir + "apple-touch-icon.png")).toBe(true);
  });

  it("incluye service worker con caché y metadatos para iOS/Android", () => {
    const sw = readFileSync(publicDir + "sw.js", "utf8");
    expect(sw).toContain('addEventListener("fetch"');
    expect(sw).toContain("caches.open");
    expect(sw).toContain("/api/");
    const html = readFileSync(rootDir + "index.html", "utf8");
    expect(html).toContain('rel="manifest"');
    expect(html).toContain("apple-mobile-web-app-capable");
    expect(html).toContain("apple-mobile-web-app-title");
    expect(html).toContain("apple-touch-icon");
    expect(html).toContain("theme-color");
    expect(html).toContain("viewport-fit=cover");
  });
});
