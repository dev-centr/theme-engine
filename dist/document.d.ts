import { type DuoPattern, type SoloPattern, type ThemePattern } from "./recipe.js";
import { type ThemeFontMap } from "./fonts.js";
import { type ThemeMode, type ThemeTokens } from "./tokens.js";
/** A theme file is one scheme. Light and dark are chosen separately. */
export interface ThemeDocument {
    themeEngine: 1;
    name: string;
    scheme: ThemeMode;
    blurb?: string;
    /**
     * How the paint is derived from input colors. The number of colors depends on
     * the pattern: one tint, one accent, two for a ground and an accent, three
     * for pastels. Absent only when a theme has no inputs at all.
     */
    recipe?: {
        pattern: ThemePattern;
        colors: string[];
        labels?: string[];
    };
    /**
     * The recipe colors the hand-tuned `tokens` were painted for.
     * When the live colors still match these, the hand-tuned tokens are used.
     * When they differ, the recipe is applied.
     */
    authoredColors?: string[];
    tokens: ThemeTokens;
    /**
     * Class-to-font map for this theme. Keys are the CSS classes the apps
     * already use (`font-sans`, `font-display`, `font-mono`). Values are
     * `font-family` stacks. Light and dark themes keep separate maps.
     */
    fonts?: ThemeFontMap;
}
export declare function isSoloPattern(pattern: string): pattern is SoloPattern;
export declare function isDuoPattern(pattern: string): pattern is DuoPattern;
export declare function inputCount(doc: ThemeDocument): number;
export declare function inputLabels(doc: ThemeDocument): string[];
/**
 * Tokens to paint. A fixed theme returns its tokens. A derived theme returns
 * its hand-tuned tokens while the colors match what it was authored with, and
 * a freshly derived palette when they do not.
 */
export declare function resolveTheme(doc: ThemeDocument, colors?: string[]): ThemeTokens;
/** A document whose stored tokens match the colors, so a file stands alone. */
export declare function withColors(doc: ThemeDocument, colors: string[]): ThemeDocument;
/** Accept a theme-engine file. A pair file (`rundockTheme` with `modes`) becomes two documents. */
export declare function parseThemeDocuments(text: string): ThemeDocument[];
export declare function parseThemeDocument(text: string): ThemeDocument | null;
export declare function serializeTheme(doc: ThemeDocument): string;
export declare function uniqueThemeId(name: string, scheme: ThemeMode, taken: readonly string[]): string;
