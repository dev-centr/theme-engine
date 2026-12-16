import type { ThemeTokens } from "../tokens.js";
/**
 * dui paints with `ThemeColors`. dew is the display list under it and has no
 * theme file. Each field is one component part from the specification.
 */
export interface DuiField {
    field: string;
    component: string;
    part: string;
}
export declare const DUI_FIELDS: DuiField[];
export declare function duiToken(field: DuiField): keyof ThemeTokens;
