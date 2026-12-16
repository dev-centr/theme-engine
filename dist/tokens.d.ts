/**
 * Semantic color tokens. Values are HSL triplets (`H S% L%`) so a stylesheet
 * can write `hsl(var(--surface-0) / <alpha>)`.
 *
 * The names are the engine's vocabulary. A converter maps them onto CSS
 * custom properties, XAML resources, dui ThemeColors, and the other targets.
 */
export type ThemeMode = "light" | "dark";
export interface ThemeTokens {
    surface0: string;
    surface1: string;
    surface2: string;
    surface3: string;
    borderSubtle: string;
    borderStrong: string;
    toolbar1: string;
    toolbar1Border: string;
    toolbar2: string;
    toolbar2Border: string;
    toolbar2Accent: string;
    toolbar3: string;
    toolbar3Border: string;
    toolbar3Accent: string;
    textPrimary: string;
    textMuted: string;
    copper: string;
    copperInk: string;
    link: string;
    linkHover: string;
    shadowColor: string;
    statusRunning: string;
    statusPaused: string;
    statusStopped: string;
    statusPush: string;
    statusError: string;
    kindServer: string;
    kindFolder: string;
    kindGui: string;
    kindRun: string;
    terminal: string;
    terminalForeground: string;
    terminalMuted: string;
    destructiveForeground: string;
}
export declare const TOKEN_KEYS: readonly ["surface0", "surface1", "surface2", "surface3", "borderSubtle", "borderStrong", "toolbar1", "toolbar1Border", "toolbar2", "toolbar2Border", "toolbar2Accent", "toolbar3", "toolbar3Border", "toolbar3Accent", "textPrimary", "textMuted", "copper", "copperInk", "link", "linkHover", "shadowColor", "statusRunning", "statusPaused", "statusStopped", "statusPush", "statusError", "kindServer", "kindFolder", "kindGui", "kindRun", "terminal", "terminalForeground", "terminalMuted", "destructiveForeground"];
/** CSS custom property for each token. These are the engine's own names, not a component kit's. */
export declare const TOKEN_CSS: Record<keyof ThemeTokens, string>;
/** Every token, grouped for an editor. A theme uses all of these, not a four-color swatch. */
export declare const TOKEN_GROUPS: {
    label: string;
    items: {
        key: keyof ThemeTokens;
        label: string;
    }[];
}[];
export declare function cssSourceVars(tokens: ThemeTokens): Record<string, string>;
export interface ContrastIssue {
    pair: string;
    ratio: number;
    minimum: number;
}
/** Text at 4.5:1, control edges at 3:1. Status hues stay semantic, so they are checked too. */
export declare function contrastIssues(tokens: ThemeTokens): ContrastIssue[];
