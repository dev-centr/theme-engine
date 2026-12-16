/** HSL triplets stored the way the stylesheet uses them: "H S% L%". */
export interface Hsl {
    h: number;
    s: number;
    l: number;
}
export declare function clamp(n: number, min: number, max: number): number;
export declare function wrapHue(h: number): number;
export declare function fmt(c: Hsl): string;
export declare function parseHsl(value: string): Hsl;
export declare function isHslTriplet(value: string): boolean;
/** `#rgb`, `#rrggbb`, or `#rrggbbaa`. Returns null when the text is not a color. */
export declare function parseHex(input: string): Hsl | null;
export declare function hslToRgb(c: Hsl): [number, number, number];
export declare function hslToHex(c: Hsl): string;
export declare function luminance(c: Hsl): number;
/** WCAG contrast ratio. 1 is identical, 21 is black on white. */
export declare function contrastRatio(a: Hsl, b: Hsl): number;
/** Walk lightness until every background clears `min`, staying as close to `start` as that allows. */
export declare function firstPassing(start: Hsl, backgrounds: Hsl[], min: number, toward: "darker" | "lighter"): Hsl;
/** Near-white or near-black ink, whichever reads on `bg`, nudged until it clears 4.5:1. */
export declare function inkFor(bg: Hsl): Hsl;
