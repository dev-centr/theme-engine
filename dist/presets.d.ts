import type { ThemeDocument } from "./document.js";
export interface PresetTheme extends ThemeDocument {
    id: string;
}
export declare const PRESETS: PresetTheme[];
export declare function presetById(id: string): PresetTheme | undefined;
export declare const DEFAULT_LIGHT_ID = "leather-light";
export declare const DEFAULT_DARK_ID = "leather-dark";
