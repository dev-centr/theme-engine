import { fmt, hslToHex, isHslTriplet, parseHex } from "./color.js";
import { inputCount, inputLabels, parseThemeDocuments, resolveTheme, serializeTheme, uniqueThemeId, withColors, } from "./document.js";
import { DEFAULT_DARK_ID, DEFAULT_LIGHT_ID, PRESETS, presetById } from "./presets.js";
import { recolorPrimary } from "./recipe.js";
import { FONT_CSS_VARS, cleanFontFamily, collectFontFaces, fontCssVars, isFontClassName, mergeFonts, sanitizeFontMap, } from "./fonts.js";
import { cssSourceVars, TOKEN_CSS, TOKEN_KEYS } from "./tokens.js";
export const SOURCE_CSS_VARS = [...Object.values(TOKEN_CSS), ...FONT_CSS_VARS];
const THEME_SWITCH_STYLE_ID = "theme-engine-theme-switching";
const THEME_SWITCH_CSS = ":root.theme-switching,:root.theme-switching *,:root.theme-switching *::before,:root.theme-switching *::after{transition:none!important;transition-duration:0s!important;transition-delay:0s!important}";
let themeSwitchGeneration = 0;
function asMode(value) {
    return value === "light" || value === "dark" ? value : null;
}
function hexes(value) {
    if (!Array.isArray(value))
        return [];
    return value
        .filter((item) => typeof item === "string" && parseHex(item) != null)
        .map((item) => hslToHex(parseHex(item)));
}
function stripId(theme) {
    const { id: _id, ...doc } = theme;
    return doc;
}
function byId(custom, id) {
    return presetById(id) ?? custom.find((t) => t.id === id) ?? null;
}
function sanitizeCustom(value) {
    if (!Array.isArray(value))
        return [];
    const taken = new Set(PRESETS.map((t) => t.id));
    const out = [];
    for (const item of value) {
        if (!item || typeof item !== "object")
            continue;
        const rec = item;
        const doc = parseThemeDocuments(JSON.stringify(rec))[0];
        if (!doc)
            continue;
        let id = typeof rec.id === "string" && rec.id ? rec.id : uniqueThemeId(doc.name, doc.scheme, [...taken]);
        if (taken.has(id))
            id = uniqueThemeId(doc.name, doc.scheme, [...taken]);
        taken.add(id);
        out.push({ ...doc, id });
    }
    return out;
}
function sanitizeInputs(value) {
    if (!value || typeof value !== "object")
        return {};
    const out = {};
    for (const [id, colors] of Object.entries(value)) {
        const parsed = hexes(colors);
        if (parsed.length)
            out[id] = parsed;
    }
    return out;
}
function sanitizeFontEdits(value) {
    if (!value || typeof value !== "object")
        return {};
    const out = {};
    for (const [id, edits] of Object.entries(value)) {
        const map = sanitizeFontMap(edits);
        if (Object.keys(map).length)
            out[id] = map;
    }
    return out;
}
function sanitizeTokenEdits(value) {
    if (!value || typeof value !== "object")
        return {};
    const out = {};
    for (const [id, edits] of Object.entries(value)) {
        if (!edits || typeof edits !== "object")
            continue;
        const partial = {};
        for (const [key, raw] of Object.entries(edits)) {
            if (!TOKEN_KEYS.includes(key) || typeof raw !== "string")
                continue;
            if (isHslTriplet(raw))
                partial[key] = raw.trim();
        }
        if (Object.keys(partial).length)
            out[id] = partial;
    }
    return out;
}
/** Legacy pair files become two fixed themes; a saved accent is baked into tokens. */
function migratePair(rec, accent, taken) {
    const modes = rec.modes;
    if (!modes)
        return [];
    const docs = parseThemeDocuments(JSON.stringify({ rundockTheme: 1, name: rec.name, modes }));
    const out = [];
    for (const doc of docs) {
        const tokens = accent ? recolorPrimary(doc.tokens, accent, doc.scheme) : doc.tokens;
        let id = `${typeof rec.id === "string" ? rec.id : "theme"}-${doc.scheme}`;
        if (taken.has(id))
            id = uniqueThemeId(String(rec.name ?? "theme"), doc.scheme, [...taken]);
        taken.add(id);
        out.push({
            ...doc,
            id,
            tokens,
            blurb: typeof rec.blurb === "string" && rec.blurb ? rec.blurb : "Saved on this computer.",
            recipe: undefined,
            authoredColors: undefined,
        });
    }
    return out;
}
function migrateV1(raw) {
    const accents = {};
    if (raw.primary && typeof raw.primary === "object") {
        for (const [id, hex] of Object.entries(raw.primary)) {
            if (typeof hex === "string" && parseHex(hex))
                accents[id] = hslToHex(parseHex(hex));
        }
    }
    const taken = new Set(PRESETS.map((t) => t.id));
    const custom = [];
    if (Array.isArray(raw.custom)) {
        for (const item of raw.custom) {
            if (!item || typeof item !== "object")
                continue;
            const rec = item;
            const id = typeof rec.id === "string" ? rec.id : "";
            custom.push(...migratePair(rec, accents[id], taken));
        }
    }
    const active = typeof raw.activeId === "string" ? raw.activeId : "dusk";
    let lightId = DEFAULT_LIGHT_ID;
    let darkId = DEFAULT_DARK_ID;
    const inputs = {};
    if (active === "oled") {
        lightId = "paper";
        darkId = "oled";
    }
    else if (active !== "dusk" && active !== "") {
        const light = custom.find((t) => t.id === `${active}-light`);
        const dark = custom.find((t) => t.id === `${active}-dark`);
        if (light)
            lightId = light.id;
        if (dark)
            darkId = dark.id;
    }
    else if (accents.dusk) {
        const light = presetById(DEFAULT_LIGHT_ID);
        const dark = presetById(DEFAULT_DARK_ID);
        if (light?.recipe)
            inputs[light.id] = [light.recipe.colors[0], accents.dusk];
        if (dark?.recipe)
            inputs[dark.id] = [dark.recipe.colors[0], accents.dusk];
    }
    const modeTheme = asMode(raw.mode?.theme);
    const modeSystem = asMode(raw.mode?.system);
    return {
        v: 2,
        lightId,
        darkId,
        mode: modeTheme && modeSystem ? { theme: modeTheme, system: modeSystem } : null,
        custom,
        inputs,
        tokenEdits: {},
        fontEdits: {},
        applied: { light: {}, dark: {} },
    };
}
function withEdits(tokens, edits) {
    return edits ? { ...tokens, ...edits } : tokens;
}
function liveColors(theme, inputs) {
    const count = inputCount(theme);
    const over = inputs[theme.id];
    if (!count || !over || over.length < count)
        return undefined;
    return over.slice(0, count);
}
function paint(s, id, fallbackLightId = DEFAULT_LIGHT_ID, fallbackDarkId = DEFAULT_DARK_ID) {
    const themeDoc = byId(s.custom, id) ?? presetById(id.endsWith("dark") ? fallbackDarkId : fallbackLightId);
    return withEdits(resolveTheme(themeDoc, liveColors(themeDoc, s.inputs)), s.tokenEdits[id]);
}
function displayName(name, scheme) {
    const trimmed = name.trim().slice(0, 80) || "Custom";
    const clash = PRESETS.some((t) => t.scheme === scheme && t.name.toLowerCase() === trimmed.toLowerCase());
    return clash ? `${trimmed} custom`.slice(0, 80) : trimmed;
}
function toEntry(t, builtin) {
    return {
        id: t.id,
        name: t.name,
        scheme: t.scheme,
        blurb: t.blurb ?? "",
        builtin,
        inputs: inputCount(t),
        labels: inputLabels(t),
    };
}
function ensureThemeSwitchStyle(root) {
    const doc = root.ownerDocument;
    if (!doc?.head || doc.getElementById(THEME_SWITCH_STYLE_ID))
        return;
    const style = doc.createElement("style");
    style.id = THEME_SWITCH_STYLE_ID;
    style.textContent = THEME_SWITCH_CSS;
    doc.head.appendChild(style);
}
function releaseThemeSwitch(root, generation) {
    if (generation !== themeSwitchGeneration)
        return;
    root.classList.remove("theme-switching");
}
export function applyThemeAppearance(root, mode, tokens, fonts) {
    if (!root)
        return;
    ensureThemeSwitchStyle(root);
    const generation = ++themeSwitchGeneration;
    root.classList.add("theme-switching");
    root.classList.toggle("dark", mode === "dark");
    root.style.colorScheme = mode;
    if (root.ownerDocument?.body)
        root.ownerDocument.body.style.colorScheme = mode;
    const map = { ...cssSourceVars(tokens), ...fontCssVars(fonts ?? {}) };
    for (const name of SOURCE_CSS_VARS) {
        if (typeof map[name] === "string")
            root.style.setProperty(name, map[name]);
    }
    // Hold transitions off until the framework flush and the next paint have both landed.
    void root.offsetHeight;
    scheduleThemeSwitchRelease(root, generation);
}
function scheduleThemeSwitchRelease(root, generation) {
    const finish = () => releaseThemeSwitch(root, generation);
    if (typeof queueMicrotask === "function" && typeof requestAnimationFrame === "function") {
        queueMicrotask(() => {
            requestAnimationFrame(() => {
                requestAnimationFrame(finish);
            });
        });
    }
    else if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => {
            requestAnimationFrame(finish);
        });
    }
    else {
        finish();
    }
}
export function formatThemeDiscussionBody(appName, doc) {
    const half = doc.scheme === "dark" ? "dark" : "light";
    return [
        `${appName} theme **${doc.name}** (${half}).`,
        "",
        "The block below is one theme file. It is a single scheme.",
        `Light and dark are chosen separately. In ${appName}, open Themes and choose Import.`,
        "",
        "```json5",
        serializeTheme(doc),
        "```",
        "",
    ].join("\n");
}
export function createThemeStore(options) {
    const fallbackLightId = options.defaultLightId && presetById(options.defaultLightId)?.scheme === "light"
        ? options.defaultLightId
        : DEFAULT_LIGHT_ID;
    const fallbackDarkId = options.defaultDarkId && presetById(options.defaultDarkId)?.scheme === "dark"
        ? options.defaultDarkId
        : DEFAULT_DARK_ID;
    const storage = options.storage !== undefined
        ? options.storage
        : typeof globalThis.localStorage !== "undefined"
            ? globalThis.localStorage
            : null;
    const media = options.matchMedia
        ? options.matchMedia("(prefers-color-scheme: dark)")
        : typeof globalThis.window !== "undefined" && typeof globalThis.window.matchMedia === "function"
            ? globalThis.window.matchMedia("(prefers-color-scheme: dark)")
            : null;
    const rootGetter = options.documentRoot ??
        (() => (typeof globalThis.document !== "undefined" ? globalThis.document.documentElement : null));
    const systemFromMedia = () => (media?.matches ? "dark" : "light");
    const readLegacyMode = () => {
        if (!storage || !options.legacyKey)
            return null;
        try {
            const saved = JSON.parse(storage.getItem(options.legacyKey) ?? "null");
            const mode = asMode(saved?.theme);
            const sys = asMode(saved?.system);
            if (mode && sys)
                return { theme: mode, system: sys };
        }
        catch {
            /* ignore */
        }
        return null;
    };
    const loadInitial = () => {
        const blank = () => ({
            v: 2,
            lightId: fallbackLightId,
            darkId: fallbackDarkId,
            mode: readLegacyMode(),
            custom: [],
            inputs: {},
            tokenEdits: {},
            fontEdits: {},
            applied: { light: {}, dark: {} },
        });
        if (!storage)
            return blank();
        try {
            const raw = JSON.parse(storage.getItem(options.storageKey) ?? "null");
            if (!raw)
                return blank();
            if (raw.v === 1 && (options.enableV1Migration ?? true))
                return migrateV1(raw);
            if (raw.v !== 2)
                return blank();
            const custom = sanitizeCustom(raw.custom);
            const known = new Set([...PRESETS.map((t) => t.id), ...custom.map((t) => t.id)]);
            const rawLight = typeof raw.lightId === "string" && known.has(raw.lightId) ? raw.lightId : fallbackLightId;
            const rawDark = typeof raw.darkId === "string" && known.has(raw.darkId) ? raw.darkId : fallbackDarkId;
            const modeTheme = asMode(raw.mode?.theme);
            const modeSystem = asMode(raw.mode?.system);
            return {
                v: 2,
                lightId: byId(custom, rawLight)?.scheme === "light" ? rawLight : fallbackLightId,
                darkId: byId(custom, rawDark)?.scheme === "dark" ? rawDark : fallbackDarkId,
                mode: modeTheme && modeSystem ? { theme: modeTheme, system: modeSystem } : null,
                custom,
                inputs: sanitizeInputs(raw.inputs),
                tokenEdits: sanitizeTokenEdits(raw.tokenEdits),
                fontEdits: sanitizeFontEdits(raw.fontEdits),
                applied: { light: {}, dark: {} },
            };
        }
        catch {
            return blank();
        }
    };
    // Plain mirrors keep consecutive mutations in the same tick consistent even with batched UI frameworks (Solid 2).
    let systemNow = systemFromMedia();
    let settingsNow = loadInitial();
    const listeners = new Set();
    let started = false;
    const authoredFonts = (doc) => mergeFonts(options.defaultFonts, doc.fonts);
    const resolveFonts = (s, id) => {
        const doc = byId(s.custom, id);
        return mergeFonts(options.defaultFonts, doc?.fonts, s.fontEdits[id]);
    };
    const appliedFor = (s, id) => ({
        ...cssSourceVars(paint(s, id, fallbackLightId, fallbackDarkId)),
        ...fontCssVars(resolveFonts(s, id)),
    });
    const currentMode = (s = settingsNow, sys = systemNow) => {
        if (s.mode && s.mode.system === sys)
            return s.mode.theme;
        return sys;
    };
    const notify = () => {
        for (const listener of listeners)
            listener(settingsNow, systemNow);
    };
    const commit = (next) => {
        const lightTheme = byId(next.custom, next.lightId);
        const darkTheme = byId(next.custom, next.darkId);
        const lightId = lightTheme?.scheme === "light" ? lightTheme.id : fallbackLightId;
        const darkId = darkTheme?.scheme === "dark" ? darkTheme.id : fallbackDarkId;
        const resolvedInput = { ...next, lightId, darkId };
        const stored = {
            v: 2,
            lightId,
            darkId,
            mode: next.mode,
            custom: next.custom,
            inputs: next.inputs,
            tokenEdits: next.tokenEdits,
            fontEdits: next.fontEdits ?? {},
            applied: {
                light: appliedFor(resolvedInput, lightId),
                dark: appliedFor(resolvedInput, darkId),
            },
        };
        if (storage) {
            storage.setItem(options.storageKey, JSON.stringify(stored));
            if (options.legacyKey)
                storage.removeItem(options.legacyKey);
        }
        settingsNow = stored;
        const mode = currentMode(stored, systemNow);
        const tokens = mode === "dark"
            ? paint(stored, darkId, fallbackLightId, fallbackDarkId)
            : paint(stored, lightId, fallbackLightId, fallbackDarkId);
        const fonts = resolveFonts(stored, mode === "dark" ? darkId : lightId);
        applyThemeAppearance(rootGetter(), mode, tokens, fonts);
        options.onApply?.(mode, tokens);
        notify();
        const root = rootGetter();
        if (root) {
            root.classList.add("theme-switching");
            scheduleThemeSwitchRelease(root, themeSwitchGeneration);
        }
    };
    const onMediaChange = () => {
        systemNow = systemFromMedia();
        commit({ ...settingsNow, mode: null });
    };
    return {
        getSettings: () => settingsNow,
        getSystemMode: () => systemNow,
        subscribe(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        init() {
            commit(settingsNow);
            if (started)
                return;
            started = true;
            media?.addEventListener?.("change", onMediaChange);
        },
        dispose() {
            if (!started)
                return;
            started = false;
            media?.removeEventListener?.("change", onMediaChange);
        },
        theme: () => currentMode(settingsNow, systemNow),
        isOverridden: () => settingsNow.mode !== null && settingsNow.mode.system === systemNow,
        themeEntries: () => [
            ...PRESETS.map((t) => toEntry(t, true)),
            ...settingsNow.custom.map((t) => toEntry(t, false)),
        ],
        lightThemeId: () => settingsNow.lightId,
        darkThemeId: () => settingsNow.darkId,
        themeTokens(id) {
            const s = settingsNow;
            const doc = byId(s.custom, id);
            if (!doc)
                return null;
            return withEdits(resolveTheme(doc, liveColors(doc, s.inputs)), s.tokenEdits[id]);
        },
        themeInputColors(id) {
            const s = settingsNow;
            const doc = byId(s.custom, id);
            if (!doc || !doc.recipe)
                return [];
            return liveColors(doc, s.inputs) ?? doc.recipe.colors;
        },
        hasInputOverride: (id) => Boolean(settingsNow.inputs[id]),
        hasTokenEdits: (id) => Boolean(settingsNow.tokenEdits[id] && Object.keys(settingsNow.tokenEdits[id]).length),
        themeFonts(id) {
            if (!byId(settingsNow.custom, id))
                return null;
            return resolveFonts(settingsNow, id);
        },
        registeredFonts() {
            return collectFontFaces(options.fonts, [
                options.defaultFonts,
                ...PRESETS.map((theme) => theme.fonts),
                ...settingsNow.custom.map((theme) => theme.fonts),
                ...Object.values(settingsNow.fontEdits),
            ]);
        },
        hasFontEdits: (id) => Boolean(settingsNow.fontEdits[id] && Object.keys(settingsNow.fontEdits[id]).length),
        setThemeFont(id, className, family) {
            const s = settingsNow;
            const doc = byId(s.custom, id);
            if (!doc || !isFontClassName(className))
                return false;
            const cleaned = cleanFontFamily(family);
            if (!cleaned)
                return false;
            const authored = authoredFonts(doc)[className];
            const edits = { ...(s.fontEdits[id] ?? {}) };
            if (cleaned === authored)
                delete edits[className];
            else
                edits[className] = cleaned;
            const fontEdits = { ...s.fontEdits };
            if (Object.keys(edits).length)
                fontEdits[id] = edits;
            else
                delete fontEdits[id];
            commit({ ...s, fontEdits });
            return true;
        },
        toggleTheme() {
            const s = settingsNow;
            const sys = systemNow;
            const next = currentMode(s, sys) === "dark" ? "light" : "dark";
            commit({ ...s, mode: next === sys ? null : { theme: next, system: sys } });
        },
        selectTheme(id) {
            const s = settingsNow;
            const doc = byId(s.custom, id);
            if (!doc)
                return false;
            if (doc.scheme === "light")
                commit({ ...s, lightId: id });
            else
                commit({ ...s, darkId: id });
            return true;
        },
        setThemeColors(id, colors) {
            const s = settingsNow;
            const doc = byId(s.custom, id);
            if (!doc || !doc.recipe)
                return false;
            const need = inputCount(doc);
            const parsed = colors.slice(0, need).map((c) => parseHex(c));
            if (parsed.length < need || parsed.some((c) => !c))
                return false;
            const hexesNext = parsed.map((c) => hslToHex(c));
            const authored = (doc.authoredColors ?? doc.recipe.colors).map((c) => c.toLowerCase());
            const matches = hexesNext.every((c, idx) => c.toLowerCase() === authored[idx]);
            const inputs = { ...s.inputs };
            const tokenEdits = { ...s.tokenEdits };
            delete tokenEdits[id];
            if (matches)
                delete inputs[id];
            else
                inputs[id] = hexesNext;
            commit({ ...s, inputs, tokenEdits });
            return true;
        },
        setTokenValue(id, key, value) {
            const s = settingsNow;
            const doc = byId(s.custom, id);
            if (!doc)
                return false;
            const parsed = parseHex(value);
            const triplet = parsed ? fmt(parsed) : isHslTriplet(value) ? value.trim() : null;
            if (!triplet)
                return false;
            const base = resolveTheme(doc, liveColors(doc, s.inputs));
            const edits = { ...(s.tokenEdits[id] ?? {}) };
            if (base[key] === triplet)
                delete edits[key];
            else
                edits[key] = triplet;
            const tokenEdits = { ...s.tokenEdits };
            if (Object.keys(edits).length)
                tokenEdits[id] = edits;
            else
                delete tokenEdits[id];
            commit({ ...s, tokenEdits });
            return true;
        },
        resetTheme(id) {
            const s = settingsNow;
            const inputs = { ...s.inputs };
            const tokenEdits = { ...s.tokenEdits };
            const fontEdits = { ...s.fontEdits };
            delete inputs[id];
            delete tokenEdits[id];
            delete fontEdits[id];
            commit({ ...s, inputs, tokenEdits, fontEdits });
        },
        clearThemeColors(id) {
            const s = settingsNow;
            const inputs = { ...s.inputs };
            const tokenEdits = { ...s.tokenEdits };
            const fontEdits = { ...s.fontEdits };
            delete inputs[id];
            delete tokenEdits[id];
            delete fontEdits[id];
            commit({ ...s, inputs, tokenEdits, fontEdits });
        },
        saveCustomTheme(doc) {
            const s = settingsNow;
            const name = displayName(doc.name, doc.scheme);
            const existing = s.custom.find((t) => t.scheme === doc.scheme && t.name.toLowerCase() === name.toLowerCase());
            const taken = [...PRESETS.map((t) => t.id), ...s.custom.map((t) => t.id)];
            const id = existing?.id ?? uniqueThemeId(name, doc.scheme, taken);
            const inputs = { ...s.inputs };
            const tokenEdits = { ...s.tokenEdits };
            const fontEdits = { ...s.fontEdits };
            delete inputs[id];
            delete tokenEdits[id];
            delete fontEdits[id];
            const fonts = sanitizeFontMap(doc.fonts);
            const stored = {
                ...doc,
                id,
                name,
                blurb: doc.blurb || "Saved on this computer.",
                fonts: Object.keys(fonts).length ? fonts : undefined,
            };
            const custom = existing ? s.custom.map((t) => (t.id === id ? stored : t)) : [...s.custom, stored];
            commit({
                ...s,
                custom,
                inputs,
                tokenEdits,
                fontEdits,
                lightId: doc.scheme === "light" ? id : s.lightId,
                darkId: doc.scheme === "dark" ? id : s.darkId,
            });
            return id;
        },
        deleteCustomTheme(id) {
            const s = settingsNow;
            if (!s.custom.some((t) => t.id === id))
                return;
            const inputs = { ...s.inputs };
            const tokenEdits = { ...s.tokenEdits };
            const fontEdits = { ...s.fontEdits };
            delete inputs[id];
            delete tokenEdits[id];
            delete fontEdits[id];
            commit({
                ...s,
                custom: s.custom.filter((t) => t.id !== id),
                inputs,
                tokenEdits,
                fontEdits,
                lightId: s.lightId === id ? fallbackLightId : s.lightId,
                darkId: s.darkId === id ? fallbackDarkId : s.darkId,
            });
        },
        importThemeText(text) {
            const docs = parseThemeDocuments(text);
            if (!docs.length)
                throw new Error("That file is not a theme.");
            return docs.map((doc) => this.saveCustomTheme(doc));
        },
        documentFor(id) {
            const s = settingsNow;
            const doc = byId(s.custom, id);
            if (!doc)
                throw new Error("That theme is not on this computer.");
            const colors = liveColors(doc, s.inputs);
            let out = stripId(doc);
            if (doc.recipe && colors) {
                const authored = (doc.authoredColors ?? doc.recipe.colors).map((c) => c.toLowerCase());
                if (colors.some((c, idx) => c.toLowerCase() !== authored[idx]))
                    out = withColors(out, colors);
            }
            const edits = s.tokenEdits[id];
            if (edits)
                out = { ...out, tokens: { ...out.tokens, ...edits } };
            out = { ...out, fonts: resolveFonts(s, id) };
            return out;
        },
    };
}
