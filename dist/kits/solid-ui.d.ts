import { type ThemeTokens } from "../tokens.js";
/**
 * solid-ui is a component kit: Kobalte controls styled like shadcn, reading
 * `--background`, `--primary`, and the rest. Solid itself has no theme file.
 * A Solid app that does not use solid-ui takes the engine's own CSS tokens
 * instead of this map.
 */
export interface SolidUiAlias {
    variable: string;
    component: string;
    part: string;
}
export declare const SOLID_UI_ALIASES: SolidUiAlias[];
/**
 * Triplets for a nested preview that uses solid-ui classes (`bg-primary`, `text-foreground`).
 * Engine token names are included too, because the preview also uses those classes.
 * Aliases are triplets, not var() references, so they resolve inside the preview.
 */
export declare function solidUiPreviewVars(tokens: ThemeTokens): Record<string, string>;
