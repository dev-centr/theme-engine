import { type ThemeMode } from "./tokens.js";
/**
 * Apply saved theme custom properties before framework mount (mirrors `public/theme-boot.js`).
 */
export declare function applyBootThemeFromStorage(storageKey: string, legacyKey?: string, options?: {
    storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
    isDark?: boolean;
    root?: HTMLElement | null;
}): ThemeMode;
