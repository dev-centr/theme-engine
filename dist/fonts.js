/**
 * Type roles the apps already paint with CSS classes. A theme stores one
 * font-family stack per class, so body, display, and mono can differ.
 */
export const FONT_CLASSES = [
    { className: "font-sans", label: "Body", cssVar: "--font-sans", role: "sans" },
    { className: "font-display", label: "Display", cssVar: "--font-display", role: "display" },
    { className: "font-mono", label: "Mono", cssVar: "--font-mono", role: "mono" },
];
export const FONT_CSS_VARS = FONT_CLASSES.map((item) => item.cssVar);
export const DEFAULT_FONTS = {
    "font-sans": 'system-ui, sans-serif',
    "font-display": 'system-ui, sans-serif',
    "font-mono": "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
};
/** Faces every app can offer, including the original Rules Manager stacks. */
export const BUILTIN_FONTS = [
    { id: "system-ui", name: "System UI", family: "system-ui, sans-serif", roles: ["sans", "display"] },
    {
        id: "ui-monospace",
        name: "System mono",
        family: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        roles: ["mono"],
    },
];
export function isFontClassName(value) {
    return FONT_CLASSES.some((item) => item.className === value);
}
export function fontClassRole(className) {
    return FONT_CLASSES.find((item) => item.className === className).role;
}
/** Keep a stack that is safe to write into a stylesheet. */
export function cleanFontFamily(value) {
    if (typeof value !== "string")
        return null;
    const trimmed = value.trim().replace(/\s+/g, " ");
    if (!trimmed || trimmed.length > 240)
        return null;
    if (/[;{}]|url\s*\(|expression\s*\(/i.test(trimmed))
        return null;
    return trimmed;
}
export function sanitizeFontMap(value) {
    if (!value || typeof value !== "object" || Array.isArray(value))
        return {};
    const out = {};
    for (const [key, raw] of Object.entries(value)) {
        if (!isFontClassName(key))
            continue;
        const family = cleanFontFamily(raw);
        if (family)
            out[key] = family;
    }
    return out;
}
export function mergeFonts(...maps) {
    const out = { ...DEFAULT_FONTS };
    for (const map of maps) {
        if (!map)
            continue;
        for (const item of FONT_CLASSES) {
            const family = cleanFontFamily(map[item.className]);
            if (family)
                out[item.className] = family;
        }
    }
    return out;
}
export function fontCssVars(fonts) {
    const resolved = mergeFonts(fonts);
    const out = {};
    for (const item of FONT_CLASSES)
        out[item.cssVar] = resolved[item.className];
    return out;
}
export function faceFitsClass(face, className) {
    if (!face.roles || face.roles.length === 0)
        return true;
    return face.roles.includes(fontClassRole(className));
}
export function registerFontFace(list, face) {
    const family = cleanFontFamily(face.family);
    const id = face.id.trim();
    const name = face.name.trim();
    if (!family || !id || !name)
        return list;
    const next = {
        id,
        name,
        family,
        roles: face.roles?.filter((role) => role === "sans" || role === "display" || role === "mono"),
    };
    const index = list.findIndex((item) => item.id === id || item.family === family);
    if (index < 0)
        return [...list, next];
    const copy = list.slice();
    copy[index] = { ...copy[index], ...next, roles: next.roles?.length ? next.roles : copy[index].roles };
    return copy;
}
/** Collect faces from the built-in list, the app, and every theme's class map. */
export function collectFontFaces(extra, maps) {
    let faces = BUILTIN_FONTS.slice();
    for (const face of extra ?? [])
        faces = registerFontFace(faces, face);
    for (const map of maps) {
        if (!map)
            continue;
        for (const item of FONT_CLASSES) {
            const family = cleanFontFamily(map[item.className]);
            if (!family)
                continue;
            if (faces.some((face) => face.family === family))
                continue;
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
