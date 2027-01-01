import { FONT_CSS_VARS } from "./fonts.js";
import { TOKEN_CSS, type ThemeMode } from "./tokens.js";

/**
 * Apply saved theme custom properties before framework mount (mirrors `public/theme-boot.js`).
 */
export function applyBootThemeFromStorage(
  storageKey: string,
  legacyKey?: string,
  options?: {
    storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
    isDark?: boolean;
    root?: HTMLElement | null;
  },
): ThemeMode {
  const storage =
    options?.storage !== undefined
      ? options.storage
      : typeof globalThis.localStorage !== "undefined"
        ? globalThis.localStorage
        : null;
  const dark =
    options?.isDark !== undefined
      ? options.isDark
      : typeof globalThis.window !== "undefined" &&
        typeof globalThis.window.matchMedia === "function" &&
        globalThis.window.matchMedia("(prefers-color-scheme: dark)").matches;
  const system: ThemeMode = dark ? "dark" : "light";
  let mode: ThemeMode = system;
  let applied: Record<string, string> | null = null;

  if (storage) {
    try {
      const saved = JSON.parse(storage.getItem(storageKey) || "null") as {
        v?: number;
        mode?: { theme?: unknown; system?: unknown } | null;
        applied?: Partial<Record<ThemeMode, Record<string, string>>>;
      } | null;
      if (saved && (saved.v === 1 || saved.v === 2)) {
        const choice = saved.mode;
        if (choice && choice.system === system && (choice.theme === "light" || choice.theme === "dark")) {
          mode = choice.theme;
        } else if (choice) {
          saved.mode = null;
          storage.setItem(storageKey, JSON.stringify(saved));
        }
        if (saved.applied && saved.applied[mode]) applied = saved.applied[mode] ?? null;
      } else if (legacyKey) {
        const legacy = JSON.parse(storage.getItem(legacyKey) || "null") as {
          theme?: unknown;
          system?: unknown;
        } | null;
        if (legacy && legacy.system === system && (legacy.theme === "light" || legacy.theme === "dark")) {
          mode = legacy.theme;
        } else {
          storage.removeItem(legacyKey);
        }
      }
    } catch {
      /* ignore corrupt saved state */
    }
  }

  const root = options?.root ?? (typeof globalThis.document !== "undefined" ? globalThis.document.documentElement : null);
  if (root) {
    root.classList.toggle("dark", mode === "dark");
    root.style.colorScheme = mode;
    if (applied) {
      for (const cssVar of [...Object.values(TOKEN_CSS), ...FONT_CSS_VARS]) {
        const value = applied[cssVar];
        if (typeof value === "string") root.style.setProperty(cssVar, value);
      }
    }
  }
  return mode;
}
