import { type ThemeMode, type ThemeTokens } from "./tokens.js";
export type SoloPattern = "neutral" | "tinted" | "monochrome" | "analogous" | "complementary" | "split" | "triadic";
export type DuoPattern = "ground-accent" | "split-roles" | "trade" | "duotone";
/** Patterns that repaint a hand-tuned theme from its own tokens, rather than building a new palette. */
export type DerivedPattern = "tint" | "accent" | "pastel-trio";
export type ThemePattern = SoloPattern | DuoPattern | DerivedPattern;
export interface PatternOption<T extends string> {
    id: T;
    name: string;
    blurb: string;
}
export declare const SOLO_PATTERNS: PatternOption<SoloPattern>[];
export declare const DUO_PATTERNS: PatternOption<DuoPattern>[];
export interface GeneratedModes {
    light: ThemeTokens;
    dark: ThemeTokens;
}
export declare function generateSolo(pattern: SoloPattern, hex: string): GeneratedModes | null;
export declare function generateDuo(pattern: DuoPattern, groundHex: string, accentHex: string): GeneratedModes | null;
/** Paint one scheme from a pattern and its input colors. Solo patterns use the first color. Duo patterns use two. */
export declare function paintScheme(scheme: ThemeMode, pattern: SoloPattern | DuoPattern, colors: string[]): ThemeTokens | null;
export declare function patternInputCount(pattern: SoloPattern | DuoPattern): 1 | 2;
/** How many input colors a pattern reads. */
export declare function patternSlots(pattern: string): number;
/**
 * Move the hue of the named tokens by the difference between two colors.
 * Saturation and lightness stay, so a tint does not blow out the contrast.
 * Gray tokens (no saturation) are left alone.
 */
export declare function shiftHues(tokens: ThemeTokens, fromHex: string | undefined, toHex: string, keys: readonly (keyof ThemeTokens)[]): ThemeTokens | null;
/** Dusk and Day: one tint. Status hues stay so a failure still reads as one. */
export declare function applyTint(tokens: ThemeTokens, fromHex: string | undefined, toHex: string): ThemeTokens | null;
/**
 * Pastels: lilac (the ground and the accent), mint, and blush.
 * Each input shifts only its own family.
 */
export declare function applyPastelTrio(tokens: ThemeTokens, from: readonly string[], to: readonly string[]): ThemeTokens | null;
/** Recolor the accent of an existing theme. Surfaces stay. Lightness moves until the button text clears 4.5:1. */
export declare function recolorPrimary(tokens: ThemeTokens, hex: string, mode: ThemeMode): ThemeTokens;
