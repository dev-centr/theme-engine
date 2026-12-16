import type { ThemeDocument } from "./document.js";
export type ConvertTarget = "css" | "scss" | "solid-ui" | "xaml" | "dui" | "android" | "swift" | "dtcg";
export declare const CONVERT_TARGETS: {
    id: ConvertTarget;
    label: string;
}[];
/** Engine token names for one scheme. Light paints `:root`. Dark paints `.dark`. This is not a component kit. */
export declare function toCss(doc: ThemeDocument, colors?: string[]): string;
/** The solid-ui kit's variable names, filled from the component specification. */
export declare function toSolidUi(doc: ThemeDocument, colors?: string[]): string;
export declare function toScss(doc: ThemeDocument, colors?: string[]): string;
export declare function toXaml(doc: ThemeDocument, colors?: string[]): string;
/** dui `ThemeColors`. Each field is a component part. dew has no theme file of its own. */
export declare function toDui(doc: ThemeDocument, colors?: string[]): string;
export declare function toAndroid(doc: ThemeDocument, colors?: string[]): string;
export declare function toSwift(doc: ThemeDocument, colors?: string[]): string;
/** W3C Design Tokens, color type, sRGB hex. */
export declare function toDtcg(doc: ThemeDocument, colors?: string[]): string;
export declare function convertTheme(doc: ThemeDocument, target: ConvertTarget, colors?: string[]): string;
