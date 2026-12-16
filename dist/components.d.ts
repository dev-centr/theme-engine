import type { ThemeTokens } from "./tokens.js";
/**
 * A component specification. It names the parts of a control and which theme
 * token paints each part. It does not name a framework, a stylesheet, or a
 * component kit. solid-ui, dui, and a React kit each bind their own names to
 * these parts.
 */
export interface ComponentPart {
    id: string;
    token: keyof ThemeTokens;
    purpose: string;
}
export interface ComponentSpec {
    id: string;
    purpose: string;
    parts: ComponentPart[];
}
export declare const COMPONENT_SPECS: ComponentSpec[];
export declare function componentById(id: string): ComponentSpec | undefined;
export declare function partToken(componentId: string, partId: string): keyof ThemeTokens;
/** The component specification, in the theme-engine file format. Kits read this. They do not replace it. */
export declare function serializeComponentSpecs(): string;
