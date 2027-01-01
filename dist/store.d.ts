import { type ThemeDocument } from "./document.js";
import { type FontFace, type ThemeFontMap } from "./fonts.js";
import { type ThemeMode, type ThemeTokens } from "./tokens.js";
export declare const SOURCE_CSS_VARS: string[];
export interface StoredTheme extends ThemeDocument {
    id: string;
}
export interface ModeChoice {
    theme: ThemeMode;
    system: ThemeMode;
}
export interface ThemeSettingsState {
    v: 2;
    lightId: string;
    darkId: string;
    mode: ModeChoice | null;
    custom: StoredTheme[];
    /** Replacement input colors for a theme that has a recipe. */
    inputs: Record<string, string[]>;
    /** Hand edits of individual tokens, layered on the derived paint. */
    tokenEdits: Record<string, Partial<ThemeTokens>>;
    /** Per-theme class-to-font overrides. Light and dark themes keep separate maps. */
    fontEdits: Record<string, ThemeFontMap>;
    /** Resolved source custom properties for boot scripts. */
    applied: {
        light: Record<string, string>;
        dark: Record<string, string>;
    };
}
export interface ThemeEntry {
    id: string;
    name: string;
    scheme: ThemeMode;
    blurb: string;
    builtin: boolean;
    inputs: number;
    labels: string[];
}
export interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
export interface MediaQueryLike {
    readonly matches: boolean;
    addEventListener?(type: "change", listener: () => void): void;
    removeEventListener?(type: "change", listener: () => void): void;
}
export interface ThemeStoreOptions {
    storageKey: string;
    legacyKey?: string;
    /** Default light preset id used when no theme is saved or a custom theme is deleted. */
    defaultLightId?: string;
    /** Default dark preset id used when no theme is saved or a custom theme is deleted. */
    defaultDarkId?: string;
    /** Default true when `legacyKey` is provided or `v: 1` settings are encountered. */
    enableV1Migration?: boolean;
    storage?: StorageLike | null;
    matchMedia?: (query: string) => MediaQueryLike;
    documentRoot?: () => HTMLElement | null;
    onApply?: (mode: ThemeMode, tokens: ThemeTokens) => void;
    /** App stacks used when a theme does not name a class font. */
    defaultFonts?: ThemeFontMap;
    /** Extra faces the app ships, such as a bundled Inter or JetBrains Mono. */
    fonts?: FontFace[];
}
export interface ThemeStore {
    getSettings(): ThemeSettingsState;
    getSystemMode(): ThemeMode;
    subscribe(listener: (settings: ThemeSettingsState, system: ThemeMode) => void): () => void;
    init(): void;
    dispose(): void;
    theme(): ThemeMode;
    isOverridden(): boolean;
    themeEntries(): ThemeEntry[];
    lightThemeId(): string;
    darkThemeId(): string;
    themeTokens(id: string): ThemeTokens | null;
    themeInputColors(id: string): string[];
    hasInputOverride(id: string): boolean;
    hasTokenEdits(id: string): boolean;
    themeFonts(id: string): Required<ThemeFontMap> | null;
    registeredFonts(): FontFace[];
    hasFontEdits(id: string): boolean;
    setThemeFont(id: string, className: string, family: string): boolean;
    toggleTheme(): void;
    selectTheme(id: string): boolean;
    setThemeColors(id: string, colors: string[]): boolean;
    setTokenValue(id: string, key: keyof ThemeTokens, value: string): boolean;
    resetTheme(id: string): void;
    clearThemeColors(id: string): void;
    saveCustomTheme(doc: ThemeDocument): string;
    deleteCustomTheme(id: string): void;
    importThemeText(text: string): string[];
    documentFor(id: string): ThemeDocument;
}
export declare function applyThemeAppearance(root: HTMLElement | null, mode: ThemeMode, tokens: ThemeTokens, fonts?: ThemeFontMap): void;
export declare function formatThemeDiscussionBody(appName: string, doc: ThemeDocument): string;
export declare function createThemeStore(options: ThemeStoreOptions): ThemeStore;
