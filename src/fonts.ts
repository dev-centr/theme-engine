/**
 * Type roles the apps already paint with CSS classes. A theme stores one
 * font-family stack per class, so body, display, and mono can differ.
 */
export const FONT_CLASSES = [
  { className: "font-sans", label: "Body", cssVar: "--font-sans", role: "sans" },
  { className: "font-display", label: "Display", cssVar: "--font-display", role: "display" },
  { className: "font-mono", label: "Mono", cssVar: "--font-mono", role: "mono" },
] as const;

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

export const FONT_CSS_VARS = FONT_CLASSES.map((item) => item.cssVar);

export const DEFAULT_FONTS: Required<ThemeFontMap> = {
  "font-sans": 'system-ui, sans-serif',
  "font-display": 'system-ui, sans-serif',
  "font-mono": "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
};

/** Faces every app can offer, including the original Rules Manager stacks. */
export const BUILTIN_FONTS: FontFace[] = [
  { id: "system-ui", name: "System UI", family: "system-ui, sans-serif", roles: ["sans", "display"] },
  {
    id: "ui-monospace",
    name: "System mono",
    family: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    roles: ["mono"],
  },
];

export function isFontClassName(value: string): value is FontClassName {
  return FONT_CLASSES.some((item) => item.className === value);
}

export function fontClassRole(className: FontClassName): FontRole {
  return FONT_CLASSES.find((item) => item.className === className)!.role;
}

/** Keep a stack that is safe to write into a stylesheet. */
export function cleanFontFamily(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed || trimmed.length > 240) return null;
  if (/[;{}]|url\s*\(|expression\s*\(/i.test(trimmed)) return null;
  return trimmed;
}

export function sanitizeFontMap(value: unknown): ThemeFontMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: ThemeFontMap = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!isFontClassName(key)) continue;
    const family = cleanFontFamily(raw);
    if (family) out[key] = family;
  }
  return out;
}

export function mergeFonts(...maps: Array<ThemeFontMap | undefined>): Required<ThemeFontMap> {
  const out: Required<ThemeFontMap> = { ...DEFAULT_FONTS };
  for (const map of maps) {
    if (!map) continue;
    for (const item of FONT_CLASSES) {
      const family = cleanFontFamily(map[item.className]);
      if (family) out[item.className] = family;
    }
  }
  return out;
}

export function fontCssVars(fonts: ThemeFontMap): Record<string, string> {
  const resolved = mergeFonts(fonts);
  const out: Record<string, string> = {};
  for (const item of FONT_CLASSES) out[item.cssVar] = resolved[item.className];
  return out;
}

export function faceFitsClass(face: FontFace, className: FontClassName): boolean {
  if (!face.roles || face.roles.length === 0) return true;
  return face.roles.includes(fontClassRole(className));
}

export function registerFontFace(list: FontFace[], face: FontFace): FontFace[] {
  const family = cleanFontFamily(face.family);
  const id = face.id.trim();
  const name = face.name.trim();
  if (!family || !id || !name) return list;
  const next: FontFace = {
    id,
    name,
    family,
    roles: face.roles?.filter((role): role is FontRole => role === "sans" || role === "display" || role === "mono"),
  };
  const index = list.findIndex((item) => item.id === id || item.family === family);
  if (index < 0) return [...list, next];
  const copy = list.slice();
  copy[index] = { ...copy[index], ...next, roles: next.roles?.length ? next.roles : copy[index].roles };
  return copy;
}

/** Collect faces from the built-in list, the app, and every theme's class map. */
export function collectFontFaces(extra: FontFace[] | undefined, maps: Array<ThemeFontMap | undefined>): FontFace[] {
  let faces = BUILTIN_FONTS.slice();
  for (const face of extra ?? []) faces = registerFontFace(faces, face);
  for (const map of maps) {
    if (!map) continue;
    for (const item of FONT_CLASSES) {
      const family = cleanFontFamily(map[item.className]);
      if (!family) continue;
      if (faces.some((face) => face.family === family)) continue;
      const id = family.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "font";
      faces = registerFontFace(faces, {
        id: faces.some((face) => face.id === id) ? `${id}-${item.role}` : id,
        name: family.split(",")[0]?.replace(/["']/g, "").trim() || family,
        family,
        roles: [item.role],
      });
    }
  }
  return faces;
}
