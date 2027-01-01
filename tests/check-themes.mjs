import { readFileSync } from "node:fs";
import {
  COMPONENT_SPECS,
  CONVERT_TARGETS,
  DUI_FIELDS,
  DUO_PATTERNS,
  PRESETS,
  SOLID_UI_ALIASES,
  SOLO_PATTERNS,
  contrastIssues,
  convertTheme,
  createThemeStore,
  formatThemeDiscussionBody,
  generateDuo,
  generateSolo,
  parseHsl,
  parseThemeDocuments,
  partToken,
  resolveTheme,
  serializeComponentSpecs,
  serializeTheme,
  cleanFontFamily,
  fontCssVars,
} from "../dist/index.js";

let failed = 0;

if (!serializeComponentSpecs().includes('"kind": "components"')) {
  console.error("component specification did not serialize");
  failed++;
}
for (const component of COMPONENT_SPECS) {
  for (const part of component.parts) {
    if (partToken(component.id, part.id) !== part.token) {
      console.error(`part ${component.id}.${part.id} did not resolve`);
      failed++;
    }
  }
}
for (const alias of SOLID_UI_ALIASES) partToken(alias.component, alias.part);
for (const field of DUI_FIELDS) partToken(field.component, field.part);

function report(label, tokens) {
  for (const issue of contrastIssues(tokens)) {
    console.error(`${label}: ${issue.pair} is ${issue.ratio.toFixed(2)} (needs ${issue.minimum})`);
    failed++;
  }
}

for (const theme of PRESETS) {
  report(`${theme.name} ${theme.scheme}`, theme.tokens);
  const parsed = parseThemeDocuments(serializeTheme(theme))[0];
  if (!parsed || parsed.name !== theme.name || parsed.scheme !== theme.scheme || parsed.tokens.copper !== theme.tokens.copper) {
    console.error(`round-trip failed for ${theme.id}`);
    failed++;
  }
  if (theme.fonts && JSON.stringify(parsed?.fonts ?? {}) !== JSON.stringify(theme.fonts)) {
    console.error(`font map round-trip failed for ${theme.id}`);
    failed++;
  }
  if (theme.id === "dusk" || theme.id === "day") {
    for (const [key, value] of Object.entries(theme.tokens)) {
      if (key.startsWith("status")) continue;
      const sat = parseHsl(value).s;
      if (sat > 12) {
        console.error(`${theme.id} ${key} saturation ${sat} is too strong for a near-neutral theme`);
        failed++;
      }
    }
  }
  const painted = resolveTheme(theme);
  if (painted.copper !== theme.tokens.copper) {
    console.error(`${theme.id} resolved away from its authored tokens`);
    failed++;
  }
  for (const target of CONVERT_TARGETS) {
    const text = convertTheme(theme, target.id);
    if (!text.trim()) {
      console.error(`${theme.id} ${target.id} converter was empty`);
      failed++;
    }
  }
}

const dusk = PRESETS.find((theme) => theme.id === "dusk");
const duskTint = resolveTheme(dusk, ["#c45050"]);
report("dusk tint", duskTint);
if (duskTint.surface0 === dusk.tokens.surface0) {
  console.error("dusk tint did not move the ground");
  failed++;
}
if (duskTint.statusError !== dusk.tokens.statusError) {
  console.error("dusk tint recolored the failure hue");
  failed++;
}

const paper = PRESETS.find((theme) => theme.id === "paper");
const paperAccent = resolveTheme(paper, ["#2255aa"]);
report("paper accent", paperAccent);
if (paperAccent.surface0 !== paper.tokens.surface0) {
  console.error("paper accent recolored the ground");
  failed++;
}
if (paperAccent.copper === paper.tokens.copper) {
  console.error("paper accent did not move the accent");
  failed++;
}

const pastels = PRESETS.find((theme) => theme.id === "pastels-light");
report("pastels rehue", resolveTheme(pastels, ["#d8b4fe", "#99f6e4", "#fecdd3"]));

const leather = PRESETS.find((theme) => theme.id === "leather-dark");
const shifted = resolveTheme(leather, [leather.recipe.colors[0], "#2255aa"]);
if (shifted.copper === leather.tokens.copper) {
  console.error("leather dark did not re-derive from a new accent");
  failed++;
}

const seeds = ["#2563eb", "#f5d90a", "#111111", "#e11d48"];
for (const seed of seeds) {
  for (const pattern of SOLO_PATTERNS) {
    const modes = generateSolo(pattern.id, seed);
    if (!modes) {
      console.error(`no solo ${pattern.id} ${seed}`);
      failed++;
      continue;
    }
    report(`solo ${pattern.id} ${seed} light`, modes.light);
    report(`solo ${pattern.id} ${seed} dark`, modes.dark);
  }
}

for (const pattern of DUO_PATTERNS) {
  const modes = generateDuo(pattern.id, "#243044", "#c4622d");
  if (!modes) {
    console.error(`no duo ${pattern.id}`);
    failed++;
    continue;
  }
  report(`duo ${pattern.id} light`, modes.light);
  report(`duo ${pattern.id} dark`, modes.dark);
}

const pair = parseThemeDocuments(
  JSON.stringify({
    rundockTheme: 1,
    name: "Old",
    modes: { light: PRESETS[0].tokens, dark: PRESETS[1].tokens },
  }),
);
if (pair.length !== 2 || pair[0].scheme !== "light" || pair[1].scheme !== "dark") {
  console.error("a pair file should become two themes");
  failed++;
}

// Store tests: v1 migration, sequential multi-theme import, overrides, token edits, and discussion body
const mem = new Map();
const mockStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
let mediaMatches = false;
let mediaCb = null;
const mockMedia = () => ({
  get matches() {
    return mediaMatches;
  },
  addEventListener: (_t, cb) => {
    mediaCb = cb;
  },
  removeEventListener: () => {
    mediaCb = null;
  },
});

mockStorage.setItem(
  "test-themes",
  JSON.stringify({
    v: 1,
    activeId: "oled",
    primary: { dusk: "#2255aa" },
    custom: [{ id: "legacy", name: "LegacyPair", modes: { light: PRESETS[0].tokens, dark: PRESETS[1].tokens } }],
  }),
);
const store = createThemeStore({
  storageKey: "test-themes",
  legacyKey: "test-legacy",
  storage: mockStorage,
  matchMedia: mockMedia,
});
store.init();
if (store.lightThemeId() !== "paper" || store.darkThemeId() !== "oled") {
  console.error("v1 oled migration did not select paper/oled");
  failed++;
}
if (!store.themeEntries().some((e) => e.id === "legacy-light") || !store.themeEntries().some((e) => e.id === "legacy-dark")) {
  console.error("v1 custom pair migration failed");
  failed++;
}
const imported = store.importThemeText(
  JSON.stringify({ rundockTheme: 1, name: "ImportedPair", modes: { light: PRESETS[2].tokens, dark: PRESETS[3].tokens } }),
);
if (imported.length !== 2 || store.lightThemeId() !== imported[0] || store.darkThemeId() !== imported[1]) {
  console.error("back-to-back pair import lost state");
  failed++;
}
store.toggleTheme();
if (store.theme() !== "dark" || !store.isOverridden()) {
  console.error("toggleTheme did not override to dark");
  failed++;
}
mediaMatches = true;
mediaCb?.();
if (store.isOverridden() || store.theme() !== "dark") {
  console.error("OS media change did not clear manual override");
  failed++;
}
store.setThemeColors("day", ["#112233"]);
store.setTokenValue("day", "copper", "#993311");
if (!store.hasInputOverride("day") || !store.hasTokenEdits("day")) {
  console.error("input override or token edit did not stick");
  failed++;
}
const body = formatThemeDiscussionBody("Agent Rules Manager", store.documentFor("day"));
if (!body.includes("Agent Rules Manager theme **Day**") || !body.includes('"themeEngine": 1')) {
  console.error("discussion body formatting failed");
  failed++;
}
store.resetTheme("day");
if (store.hasInputOverride("day") || store.hasTokenEdits("day")) {
  console.error("resetTheme did not clear overrides");
  failed++;
}
store.dispose();

// Neutral defaultLightId / defaultDarkId override test
const neutralMem = new Map();
const neutralStorage = {
  getItem: (k) => (neutralMem.has(k) ? neutralMem.get(k) : null),
  setItem: (k, v) => neutralMem.set(k, String(v)),
  removeItem: (k) => neutralMem.delete(k),
};
const neutralStore = createThemeStore({
  storageKey: "test-neutral-themes",
  defaultLightId: "day",
  defaultDarkId: "dusk",
  storage: neutralStorage,
  matchMedia: mockMedia,
});
neutralStore.init();
if (neutralStore.lightThemeId() !== "day" || neutralStore.darkThemeId() !== "dusk") {
  console.error("defaultLightId/defaultDarkId did not initialize to day/dusk");
  failed++;
}
const customLightId = neutralStore.saveCustomTheme({
  themeEngine: 1,
  name: "Temp Light",
  scheme: "light",
  tokens: PRESETS.find((t) => t.id === "paper").tokens,
});
if (neutralStore.lightThemeId() !== customLightId) {
  console.error("saveCustomTheme did not select custom light theme");
  failed++;
}
neutralStore.deleteCustomTheme(customLightId);
if (neutralStore.lightThemeId() !== "day") {
  console.error("deleteCustomTheme did not restore defaultLightId (day)");
  failed++;
}
const customDarkId = neutralStore.saveCustomTheme({
  themeEngine: 1,
  name: "Temp Dark",
  scheme: "dark",
  tokens: PRESETS.find((t) => t.id === "oled").tokens,
});
neutralStore.deleteCustomTheme(customDarkId);
if (neutralStore.darkThemeId() !== "dusk") {
  console.error("deleteCustomTheme did not restore defaultDarkId (dusk)");
  failed++;
}
neutralStore.dispose();

if (cleanFontFamily("Inter, sans-serif") !== "Inter, sans-serif") {
  console.error("cleanFontFamily rejected a normal stack");
  failed++;
}
if (cleanFontFamily("Inter; } body { background: red") != null) {
  console.error("cleanFontFamily allowed a CSS injection");
  failed++;
}

const rules = PRESETS.find((theme) => theme.id === "rules-manager");
if (rules?.fonts?.["font-sans"] !== "system-ui, sans-serif" || rules?.fonts?.["font-mono"] == null) {
  console.error("rules-manager is missing its class font map");
  failed++;
}
if (!convertTheme(rules, "css").includes("--font-sans: system-ui, sans-serif")) {
  console.error("css converter omitted the rules-manager font classes");
  failed++;
}

const fontMem = new Map();
const fontStorage = {
  getItem: (k) => (fontMem.has(k) ? fontMem.get(k) : null),
  setItem: (k, v) => fontMem.set(k, String(v)),
  removeItem: (k) => fontMem.delete(k),
};
const appFonts = {
  "font-sans": '"Inter Variable", sans-serif',
  "font-display": '"Inter Variable", sans-serif',
  "font-mono": '"JetBrains Mono Variable", monospace',
};
const fontStore = createThemeStore({
  storageKey: "test-font-themes",
  defaultLightId: "day",
  defaultDarkId: "rules-manager",
  defaultFonts: appFonts,
  fonts: [
    { id: "inter", name: "Inter", family: '"Inter Variable", sans-serif', roles: ["sans", "display"] },
    { id: "jetbrains", name: "JetBrains Mono", family: '"JetBrains Mono Variable", monospace', roles: ["mono"] },
  ],
  storage: fontStorage,
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
});
fontStore.init();
if (fontStore.themeFonts("day")?.["font-sans"] !== appFonts["font-sans"]) {
  console.error("a theme without fonts did not inherit the app stacks");
  failed++;
}
if (fontStore.themeFonts("rules-manager")?.["font-sans"] !== "system-ui, sans-serif") {
  console.error("rules-manager did not keep its authored body font");
  failed++;
}
if (fontStore.getSettings().applied.light["--font-sans"] !== appFonts["font-sans"]) {
  console.error("light scheme did not apply the light theme fonts");
  failed++;
}
if (fontStore.getSettings().applied.dark["--font-sans"] !== "system-ui, sans-serif") {
  console.error("dark scheme did not apply the dark theme fonts");
  failed++;
}
if (!fontStore.setThemeFont("day", "font-sans", "Georgia, serif")) {
  console.error("setThemeFont rejected a valid class font");
  failed++;
}
if (!fontStore.hasFontEdits("day") || fontStore.themeFonts("day")?.["font-sans"] !== "Georgia, serif") {
  console.error("class font edit did not stick on the light theme");
  failed++;
}
if (fontStore.themeFonts("rules-manager")?.["font-sans"] !== "system-ui, sans-serif") {
  console.error("editing the light theme fonts changed the dark theme");
  failed++;
}
if (fontStore.getSettings().applied.light["--font-sans"] !== "Georgia, serif") {
  console.error("active light scheme did not pick up the class font edit");
  failed++;
}
if (fontStore.setThemeFont("day", "font-sans", "Georgia; color: red")) {
  console.error("setThemeFont accepted a CSS injection");
  failed++;
}
const registered = fontStore.registeredFonts().map((face) => face.id);
if (!registered.includes("inter") || !registered.includes("system-ui")) {
  console.error("registered fonts missed the app or built-in faces");
  failed++;
}
const exported = fontStore.documentFor("day");
if (exported.fonts?.["font-sans"] !== "Georgia, serif") {
  console.error("documentFor did not bake the class font edit");
  failed++;
}
fontStore.resetTheme("day");
if (fontStore.hasFontEdits("day") || fontStore.themeFonts("day")?.["font-sans"] !== appFonts["font-sans"]) {
  console.error("resetTheme did not restore the class font map");
  failed++;
}
if (fontCssVars({ "font-display": "Georgia, serif" })["--font-display"] !== "Georgia, serif") {
  console.error("fontCssVars did not map the display class");
  failed++;
}
fontStore.dispose();
const storeSource = readFileSync(new URL("../dist/store.js", import.meta.url), "utf8");
if (!storeSource.includes("theme-switching") || !storeSource.includes("transition:none!important")) {
  console.error("scheme switch does not suppress transitions until paint");
  failed++;
}

if (failed) {
  console.error(`${failed} theme checks failed`);
  process.exit(1);
}
console.log("theme contrast ok");
