/**
 * Type roles the apps already paint with CSS classes. A theme stores one
 * font-family stack per class, so body, display, and mono can differ.
 */
export declare const FONT_CLASSES: readonly [{
    readonly className: "font-sans";
    readonly label: "Body";
    readonly cssVar: "--font-sans";
    readonly role: "sans";
}, {
    readonly className: "font-display";
    readonly label: "Display";
    readonly cssVar: "--font-display";
    readonly role: "display";
}, {
    readonly className: "font-mono";
    readonly label: "Mono";
    readonly cssVar: "--font-mono";
    readonly role: "mono";
}];
export type FontClassName = (typeof FONT_CLASSES)[number]["className"];
export type FontRole = (typeof FONT_CLASSES)[number]["role"];
/** Class name to CSS `font-family` stack. */
export type ThemeFontMap = Partial<Record<FontClassName, string>>;
export interface FontFace {
    id: string;
    name: string;
    family: string;
    /** Empty or omitted means the face can fill any class. */
    roles?: FontRole[];
}
export declare const FONT_CSS_VARS: ("--font-sans" | "--font-display" | "--font-mono")[];
export declare const DEFAULT_FONTS: Required<ThemeFontMap>;
/** Faces every app can offer, including the original Rules Manager stacks. */
export declare const BUILTIN_FONTS: FontFace[];
export declare function isFontClassName(value: string): value is FontClassName;
export declare function fontClassRole(className: FontClassName): FontRole;
/** Keep a stack that is safe to write into a stylesheet. */
export declare function cleanFontFamily(value: unknown): string | null;
export declare function sanitizeFontMap(value: unknown): ThemeFontMap;
export declare function mergeFonts(...maps: Array<ThemeFontMap | undefined>): Required<ThemeFontMap>;
export declare function fontCssVars(fonts: ThemeFontMap): Record<string, string>;
export declare function faceFitsClass(face: FontFace, className: FontClassName): boolean;
export declare function registerFontFace(list: FontFace[], face: FontFace): FontFace[];
/** Collect faces from the built-in list, the app, and every theme's class map. */
export declare function collectFontFaces(extra: FontFace[] | undefined, maps: Array<ThemeFontMap | undefined>): FontFace[];
