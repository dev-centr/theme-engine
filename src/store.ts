import { fmt, hslToHex, isHslTriplet, parseHex } from "./color.js";
import {
  inputCount,
  inputLabels,
  parseThemeDocuments,
  resolveTheme,
  serializeTheme,
  uniqueThemeId,
  withColors,
  type ThemeDocument,
} from "./document.js";
import { DEFAULT_DARK_ID, DEFAULT_LIGHT_ID, PRESETS, presetById, type PresetTheme } from "./presets.js";
import { recolorPrimary } from "./recipe.js";
import {
  FONT_CSS_VARS,
  cleanFontFamily,
  collectFontFaces,
  fontCssVars,
  isFontClassName,
  mergeFonts,
  sanitizeFontMap,
  type FontClassName,
  type FontFace,
  type ThemeFontMap,
} from "./fonts.js";
import { cssSourceVars, TOKEN_CSS, TOKEN_KEYS, type ThemeMode, type ThemeTokens } from "./tokens.js";

export const SOURCE_CSS_VARS = [...Object.values(TOKEN_CSS), ...FONT_CSS_VARS];

const THEME_SWITCH_STYLE_ID = "theme-engine-theme-switching";
const THEME_SWITCH_CSS =
  ":root.theme-switching,:root.theme-switching *,:root.theme-switching *::before,:root.theme-switching *::after{transition:none!important;transition-duration:0s!important;transition-delay:0s!important}";

let themeSwitchGeneration = 0;

export interface StoredTheme extends ThemeDocument {
  id: string;
}

export interface ModeChoice {
  theme: ThemeMode;
  system: ThemeMode;
}

export interface ThemeSettingsState {
  v: 2;
  lightId: string;
  darkId: string;
  mode: ModeChoice | null;
  custom: StoredTheme[];
  /** Replacement input colors for a theme that has a recipe. */
  inputs: Record<string, string[]>;
  /** Hand edits of individual tokens, layered on the derived paint. */
  tokenEdits: Record<string, Partial<ThemeTokens>>;
  /** Per-theme class-to-font overrides. Light and dark themes keep separate maps. */
  fontEdits: Record<string, ThemeFontMap>;
  /** Resolved source custom properties for boot scripts. */
  applied: { light: Record<string, string>; dark: Record<string, string> };
}

export interface ThemeEntry {
  id: string;
  name: string;
  scheme: ThemeMode;
  blurb: string;
  builtin: boolean;
  inputs: number;
  labels: string[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface MediaQueryLike {
  readonly matches: boolean;
  addEventListener?(type: "change", listener: () => void): void;
  removeEventListener?(type: "change", listener: () => void): void;
}

export interface ThemeStoreOptions {
  storageKey: string;
  legacyKey?: string;
  /** Default light preset id used when no theme is saved or a custom theme is deleted. */
  defaultLightId?: string;
  /** Default dark preset id used when no theme is saved or a custom theme is deleted. */
  defaultDarkId?: string;
  /** Default true when `legacyKey` is provided or `v: 1` settings are encountered. */
  enableV1Migration?: boolean;
  storage?: StorageLike | null;
  matchMedia?: (query: string) => MediaQueryLike;
  documentRoot?: () => HTMLElement | null;
  onApply?: (mode: ThemeMode, tokens: ThemeTokens) => void;
  /** App stacks used when a theme does not name a class font. */
  defaultFonts?: ThemeFontMap;
  /** Extra faces the app ships, such as a bundled Inter or JetBrains Mono. */
  fonts?: FontFace[];
}

export interface ThemeStore {
  getSettings(): ThemeSettingsState;
  getSystemMode(): ThemeMode;
  subscribe(listener: (settings: ThemeSettingsState, system: ThemeMode) => void): () => void;
  init(): void;
  dispose(): void;
  theme(): ThemeMode;
  isOverridden(): boolean;
  themeEntries(): ThemeEntry[];
  lightThemeId(): string;
  darkThemeId(): string;
  themeTokens(id: string): ThemeTokens | null;
  themeInputColors(id: string): string[];
  hasInputOverride(id: string): boolean;
  hasTokenEdits(id: string): boolean;
  themeFonts(id: string): Required<ThemeFontMap> | null;
  registeredFonts(): FontFace[];
  hasFontEdits(id: string): boolean;
  setThemeFont(id: string, className: string, family: string): boolean;
  toggleTheme(): void;
  selectTheme(id: string): boolean;
  setThemeColors(id: string, colors: string[]): boolean;
  setTokenValue(id: string, key: keyof ThemeTokens, value: string): boolean;
  resetTheme(id: string): void;
  clearThemeColors(id: string): void;
  saveCustomTheme(doc: ThemeDocument): string;
  deleteCustomTheme(id: string): void;
  importThemeText(text: string): string[];
  documentFor(id: string): ThemeDocument;
}

function asMode(value: unknown): ThemeMode | null {
  return value === "light" || value === "dark" ? value : null;
}

function hexes(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string" && parseHex(item) != null)
    .map((item) => hslToHex(parseHex(item)!));
}

function stripId(theme: StoredTheme | PresetTheme): ThemeDocument {
  const { id: _id, ...doc } = theme;
  return doc;
}

function byId(custom: readonly StoredTheme[], id: string): StoredTheme | PresetTheme | null {
  return presetById(id) ?? custom.find((t) => t.id === id) ?? null;
}

function sanitizeCustom(value: unknown): StoredTheme[] {
  if (!Array.isArray(value)) return [];
  const taken = new Set(PRESETS.map((t) => t.id));
  const out: StoredTheme[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const doc = parseThemeDocuments(JSON.stringify(rec))[0];
    if (!doc) continue;
    let id = typeof rec.id === "string" && rec.id ? rec.id : uniqueThemeId(doc.name, doc.scheme, [...taken]);
    if (taken.has(id)) id = uniqueThemeId(doc.name, doc.scheme, [...taken]);
    taken.add(id);
    out.push({ ...doc, id });
  }
  return out;
}

function sanitizeInputs(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, string[]> = {};
  for (const [id, colors] of Object.entries(value as Record<string, unknown>)) {
    const parsed = hexes(colors);
    if (parsed.length) out[id] = parsed;
  }
  return out;
}

function sanitizeFontEdits(value: unknown): Record<string, ThemeFontMap> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, ThemeFontMap> = {};
  for (const [id, edits] of Object.entries(value as Record<string, unknown>)) {
    const map = sanitizeFontMap(edits);
    if (Object.keys(map).length) out[id] = map;
  }
  return out;
}

function sanitizeTokenEdits(value: unknown): Record<string, Partial<ThemeTokens>> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, Partial<ThemeTokens>> = {};
  for (const [id, edits] of Object.entries(value as Record<string, unknown>)) {
    if (!edits || typeof edits !== "object") continue;
    const partial: Partial<ThemeTokens> = {};
    for (const [key, raw] of Object.entries(edits as Record<string, unknown>)) {
      if (!(TOKEN_KEYS as readonly string[]).includes(key) || typeof raw !== "string") continue;
      if (isHslTriplet(raw)) partial[key as keyof ThemeTokens] = raw.trim();
    }
    if (Object.keys(partial).length) out[id] = partial;
  }
  return out;
}

/** Legacy pair files become two fixed themes; a saved accent is baked into tokens. */
function migratePair(rec: Record<string, unknown>, accent: string | undefined, taken: Set<string>): StoredTheme[] {
  const modes = rec.modes as Record<string, unknown> | undefined;
  if (!modes) return [];
  const docs = parseThemeDocuments(JSON.stringify({ rundockTheme: 1, name: rec.name, modes }));
  const out: StoredTheme[] = [];
  for (const doc of docs) {
    const tokens = accent ? recolorPrimary(doc.tokens, accent, doc.scheme) : doc.tokens;
    let id = `${typeof rec.id === "string" ? rec.id : "theme"}-${doc.scheme}`;
    if (taken.has(id)) id = uniqueThemeId(String(rec.name ?? "theme"), doc.scheme, [...taken]);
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

function migrateV1(raw: Record<string, unknown>): ThemeSettingsState {
  const accents: Record<string, string> = {};
  if (raw.primary && typeof raw.primary === "object") {
    for (const [id, hex] of Object.entries(raw.primary as Record<string, unknown>)) {
      if (typeof hex === "string" && parseHex(hex)) accents[id] = hslToHex(parseHex(hex)!);
    }
  }
  const taken = new Set(PRESETS.map((t) => t.id));
  const custom: StoredTheme[] = [];
  if (Array.isArray(raw.custom)) {
    for (const item of raw.custom) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === "string" ? rec.id : "";
      custom.push(...migratePair(rec, accents[id], taken));
    }
  }
  const active = typeof raw.activeId === "string" ? raw.activeId : "dusk";
  let lightId = DEFAULT_LIGHT_ID;
  let darkId = DEFAULT_DARK_ID;
  const inputs: Record<string, string[]> = {};
  if (active === "oled") {
    lightId = "paper";
    darkId = "oled";
  } else if (active !== "dusk" && active !== "") {
    const light = custom.find((t) => t.id === `${active}-light`);
    const dark = custom.find((t) => t.id === `${active}-dark`);
    if (light) lightId = light.id;
    if (dark) darkId = dark.id;
  } else if (accents.dusk) {
    const light = presetById(DEFAULT_LIGHT_ID);
    const dark = presetById(DEFAULT_DARK_ID);
    if (light?.recipe) inputs[light.id] = [light.recipe.colors[0], accents.dusk];
    if (dark?.recipe) inputs[dark.id] = [dark.recipe.colors[0], accents.dusk];
  }
  const modeTheme = asMode((raw.mode as ModeChoice | null)?.theme);
  const modeSystem = asMode((raw.mode as ModeChoice | null)?.system);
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

function withEdits(tokens: ThemeTokens, edits: Partial<ThemeTokens> | undefined): ThemeTokens {
  return edits ? { ...tokens, ...edits } : tokens;
}

function liveColors(theme: StoredTheme | PresetTheme, inputs: Record<string, string[]>): string[] | undefined {
  const count = inputCount(theme);
  const over = inputs[theme.id];
  if (!count || !over || over.length < count) return undefined;
  return over.slice(0, count);
}

function paint(
  s: ThemeSettingsState,
  id: string,
  fallbackLightId: string = DEFAULT_LIGHT_ID,
  fallbackDarkId: string = DEFAULT_DARK_ID,
): ThemeTokens {
  const themeDoc = byId(s.custom, id) ?? presetById(id.endsWith("dark") ? fallbackDarkId : fallbackLightId)!;
  return withEdits(resolveTheme(themeDoc, liveColors(themeDoc, s.inputs)), s.tokenEdits[id]);
}

function displayName(name: string, scheme: ThemeMode): string {
  const trimmed = name.trim().slice(0, 80) || "Custom";
  const clash = PRESETS.some((t) => t.scheme === scheme && t.name.toLowerCase() === trimmed.toLowerCase());
  return clash ? `${trimmed} custom`.slice(0, 80) : trimmed;
}

function toEntry(t: StoredTheme | PresetTheme, builtin: boolean): ThemeEntry {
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

function ensureThemeSwitchStyle(root: HTMLElement): void {
  const doc = root.ownerDocument;
  if (!doc?.head || doc.getElementById(THEME_SWITCH_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = THEME_SWITCH_STYLE_ID;
  style.textContent = THEME_SWITCH_CSS;
  doc.head.appendChild(style);
}

function releaseThemeSwitch(root: HTMLElement, generation: number): void {
  if (generation !== themeSwitchGeneration) return;
  root.classList.remove("theme-switching");
}

export function applyThemeAppearance(
  root: HTMLElement | null,
  mode: ThemeMode,
  tokens: ThemeTokens,
  fonts?: ThemeFontMap,
): void {
  if (!root) return;
  ensureThemeSwitchStyle(root);
  const generation = ++themeSwitchGeneration;
  root.classList.add("theme-switching");
  root.classList.toggle("dark", mode === "dark");
  root.style.colorScheme = mode;
  if (root.ownerDocument?.body) root.ownerDocument.body.style.colorScheme = mode;
  const map = { ...cssSourceVars(tokens), ...fontCssVars(fonts ?? {}) };
  for (const name of SOURCE_CSS_VARS) {
    if (typeof map[name] === "string") root.style.setProperty(name, map[name]);
  }
  // Hold transitions off until the framework flush and the next paint have both landed.
  void root.offsetHeight;
  scheduleThemeSwitchRelease(root, generation);
}

function scheduleThemeSwitchRelease(root: HTMLElement, generation: number): void {
  const finish = () => releaseThemeSwitch(root, generation);
  if (typeof queueMicrotask === "function" && typeof requestAnimationFrame === "function") {
    queueMicrotask(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(finish);
      });
    });
  } else if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => {
      requestAnimationFrame(finish);
    });
  } else {
    finish();
  }
}

export function formatThemeDiscussionBody(appName: string, doc: ThemeDocument): string {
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

export function createThemeStore(options: ThemeStoreOptions): ThemeStore {
  const fallbackLightId =
    options.defaultLightId && presetById(options.defaultLightId)?.scheme === "light"
      ? options.defaultLightId
      : DEFAULT_LIGHT_ID;
  const fallbackDarkId =
    options.defaultDarkId && presetById(options.defaultDarkId)?.scheme === "dark"
      ? options.defaultDarkId
      : DEFAULT_DARK_ID;

  const storage: StorageLike | null =
    options.storage !== undefined
      ? options.storage
      : typeof globalThis.localStorage !== "undefined"
        ? globalThis.localStorage
        : null;

  const media: MediaQueryLike | null = options.matchMedia
    ? options.matchMedia("(prefers-color-scheme: dark)")
    : typeof globalThis.window !== "undefined" && typeof globalThis.window.matchMedia === "function"
      ? globalThis.window.matchMedia("(prefers-color-scheme: dark)")
      : null;

  const rootGetter =
    options.documentRoot ??
    (() => (typeof globalThis.document !== "undefined" ? globalThis.document.documentElement : null));

  const systemFromMedia = (): ThemeMode => (media?.matches ? "dark" : "light");

  const readLegacyMode = (): ModeChoice | null => {
    if (!storage || !options.legacyKey) return null;
    try {
      const saved = JSON.parse(storage.getItem(options.legacyKey) ?? "null") as { theme?: unknown; system?: unknown } | null;
      const mode = asMode(saved?.theme);
      const sys = asMode(saved?.system);
      if (mode && sys) return { theme: mode, system: sys };
    } catch {
      /* ignore */
    }
    return null;
  };

  const loadInitial = (): ThemeSettingsState => {
    const blank = (): ThemeSettingsState => ({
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
    if (!storage) return blank();
    try {
      const raw = JSON.parse(storage.getItem(options.storageKey) ?? "null") as Record<string, unknown> | null;
      if (!raw) return blank();
      if (raw.v === 1 && (options.enableV1Migration ?? true)) return migrateV1(raw);
      if (raw.v !== 2) return blank();
      const custom = sanitizeCustom(raw.custom);
      const known = new Set([...PRESETS.map((t) => t.id), ...custom.map((t) => t.id)]);
      const rawLight = typeof raw.lightId === "string" && known.has(raw.lightId) ? raw.lightId : fallbackLightId;
      const rawDark = typeof raw.darkId === "string" && known.has(raw.darkId) ? raw.darkId : fallbackDarkId;
      const modeTheme = asMode((raw.mode as ModeChoice | null)?.theme);
      const modeSystem = asMode((raw.mode as ModeChoice | null)?.system);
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
    } catch {
      return blank();
    }
  };

  // Plain mirrors keep consecutive mutations in the same tick consistent even with batched UI frameworks (Solid 2).
  let systemNow: ThemeMode = systemFromMedia();
  let settingsNow: ThemeSettingsState = loadInitial();
  const listeners = new Set<(settings: ThemeSettingsState, system: ThemeMode) => void>();
  let started = false;

  const authoredFonts = (doc: StoredTheme | PresetTheme): Required<ThemeFontMap> =>
    mergeFonts(options.defaultFonts, doc.fonts);

  const resolveFonts = (s: ThemeSettingsState, id: string): Required<ThemeFontMap> => {
    const doc = byId(s.custom, id);
    return mergeFonts(options.defaultFonts, doc?.fonts, s.fontEdits[id]);
  };

  const appliedFor = (s: ThemeSettingsState, id: string): Record<string, string> => ({
    ...cssSourceVars(paint(s, id, fallbackLightId, fallbackDarkId)),
    ...fontCssVars(resolveFonts(s, id)),
  });

  const currentMode = (s: ThemeSettingsState = settingsNow, sys: ThemeMode = systemNow): ThemeMode => {
    if (s.mode && s.mode.system === sys) return s.mode.theme;
    return sys;
  };

  const notify = () => {
    for (const listener of listeners) listener(settingsNow, systemNow);
  };

  const commit = (next: ThemeSettingsState) => {
    const lightTheme = byId(next.custom, next.lightId);
    const darkTheme = byId(next.custom, next.darkId);
    const lightId = lightTheme?.scheme === "light" ? lightTheme.id : fallbackLightId;
    const darkId = darkTheme?.scheme === "dark" ? darkTheme.id : fallbackDarkId;
    const resolvedInput: ThemeSettingsState = { ...next, lightId, darkId };
    const stored: ThemeSettingsState = {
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
      if (options.legacyKey) storage.removeItem(options.legacyKey);
    }
    settingsNow = stored;
    const mode = currentMode(stored, systemNow);
    const tokens =
      mode === "dark"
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
      if (started) return;
      started = true;
      media?.addEventListener?.("change", onMediaChange);
    },
    dispose() {
      if (!started) return;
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
      if (!doc) return null;
      return withEdits(resolveTheme(doc, liveColors(doc, s.inputs)), s.tokenEdits[id]);
    },
    themeInputColors(id) {
      const s = settingsNow;
      const doc = byId(s.custom, id);
      if (!doc || !doc.recipe) return [];
      return liveColors(doc, s.inputs) ?? doc.recipe.colors;
    },
    hasInputOverride: (id) => Boolean(settingsNow.inputs[id]),
    hasTokenEdits: (id) => Boolean(settingsNow.tokenEdits[id] && Object.keys(settingsNow.tokenEdits[id]).length),
    themeFonts(id) {
      if (!byId(settingsNow.custom, id)) return null;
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
      if (!doc || !isFontClassName(className)) return false;
      const cleaned = cleanFontFamily(family);
      if (!cleaned) return false;
      const authored = authoredFonts(doc)[className];
      const edits = { ...(s.fontEdits[id] ?? {}) };
      if (cleaned === authored) delete edits[className as FontClassName];
      else edits[className as FontClassName] = cleaned;
      const fontEdits = { ...s.fontEdits };
      if (Object.keys(edits).length) fontEdits[id] = edits;
      else delete fontEdits[id];
      commit({ ...s, fontEdits });
      return true;
    },
    toggleTheme() {
      const s = settingsNow;
      const sys = systemNow;
      const next: ThemeMode = currentMode(s, sys) === "dark" ? "light" : "dark";
      commit({ ...s, mode: next === sys ? null : { theme: next, system: sys } });
    },
    selectTheme(id) {
      const s = settingsNow;
      const doc = byId(s.custom, id);
      if (!doc) return false;
      if (doc.scheme === "light") commit({ ...s, lightId: id });
      else commit({ ...s, darkId: id });
      return true;
    },
    setThemeColors(id, colors) {
      const s = settingsNow;
      const doc = byId(s.custom, id);
      if (!doc || !doc.recipe) return false;
      const need = inputCount(doc);
      const parsed = colors.slice(0, need).map((c) => parseHex(c));
      if (parsed.length < need || parsed.some((c) => !c)) return false;
      const hexesNext = parsed.map((c) => hslToHex(c!));
      const authored = (doc.authoredColors ?? doc.recipe.colors).map((c) => c.toLowerCase());
      const matches = hexesNext.every((c, idx) => c.toLowerCase() === authored[idx]);
      const inputs = { ...s.inputs };
      const tokenEdits = { ...s.tokenEdits };
      delete tokenEdits[id];
      if (matches) delete inputs[id];
      else inputs[id] = hexesNext;
      commit({ ...s, inputs, tokenEdits });
      return true;
    },
    setTokenValue(id, key, value) {
      const s = settingsNow;
      const doc = byId(s.custom, id);
      if (!doc) return false;
      const parsed = parseHex(value);
      const triplet = parsed ? fmt(parsed) : isHslTriplet(value) ? value.trim() : null;
      if (!triplet) return false;
      const base = resolveTheme(doc, liveColors(doc, s.inputs));
      const edits = { ...(s.tokenEdits[id] ?? {}) };
      if (base[key] === triplet) delete edits[key];
      else edits[key] = triplet;
      const tokenEdits = { ...s.tokenEdits };
      if (Object.keys(edits).length) tokenEdits[id] = edits;
      else delete tokenEdits[id];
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
      const stored: StoredTheme = {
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
      if (!s.custom.some((t) => t.id === id)) return;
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
      if (!docs.length) throw new Error("That file is not a theme.");
      return docs.map((doc) => this.saveCustomTheme(doc));
    },
    documentFor(id) {
      const s = settingsNow;
      const doc = byId(s.custom, id);
      if (!doc) throw new Error("That theme is not on this computer.");
      const colors = liveColors(doc, s.inputs);
      let out = stripId(doc);
      if (doc.recipe && colors) {
        const authored = (doc.authoredColors ?? doc.recipe.colors).map((c) => c.toLowerCase());
        if (colors.some((c, idx) => c.toLowerCase() !== authored[idx])) out = withColors(out, colors);
      }
      const edits = s.tokenEdits[id];
      if (edits) out = { ...out, tokens: { ...out.tokens, ...edits } };
      out = { ...out, fonts: resolveFonts(s, id) };
      return out;
    },
  };
}
