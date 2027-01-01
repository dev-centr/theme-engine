# @devcentr/theme-engine

A theme is one scheme: light or dark. A file records the paint, and, when the theme is built from colors, the one or two input colors and the pattern that derives the rest. A theme can also map each type class (`font-sans`, `font-display`, `font-mono`) to a font-family stack. Light and dark stay independently selected; the active scheme paints that theme's colors and class fonts.

Shared across DevCentr desktop and web applications (including [Rundock](https://github.com/dev-centr/rundock) and [Agent Rules Manager](https://github.com/dev-centr/rules-manager)).

## Install

```sh
pnpm add github:dev-centr/theme-engine
```

## Theme file

```json5
{
  "themeEngine": 1,
  "name": "Leather",
  "scheme": "dark",
  "recipe": { "pattern": "ground-accent", "colors": ["#16120f", "#d39a62"] },
  "authoredColors": ["#16120f", "#d39a62"],
  "tokens": { "surface0": "25 12% 8%" },
  "fonts": {
    "font-sans": "system-ui, sans-serif",
    "font-display": "system-ui, sans-serif",
    "font-mono": "ui-monospace, monospace"
  }
}
```

`tokens` are HSL triplets (`H S% L%`). A theme with no `recipe` is a fixed palette. A theme with a recipe uses the hand-tuned tokens while the colors match `authoredColors`. A different color re-derives the palette.

`fonts` is optional. Keys are the CSS classes the apps already use. Values are `font-family` stacks. An app registers extra faces so any theme can pick them. `createThemeStore` keeps a separate class map for the selected light theme and the selected dark theme, and writes `--font-sans`, `--font-display`, and `--font-mono` for the scheme that is currently on screen.

A scheme change adds `theme-switching` on the root and holds CSS transitions off until the new colors have painted, so controls and fields update together.

An older pair file (`rundockTheme` with `modes.light` and `modes.dark`) is read as two themes.

## Presets

| Id | Scheme | Inputs | Look |
| --- | --- | --- | --- |
| `leather-light` | light | ground, accent | Parchment and copper |
| `leather-dark` | dark | ground, accent | Walnut and copper |
| `paper` | light | accent | White grayscale |
| `oled` | dark | accent | True black grayscale |
| `day` | light | tint | Cool near-neutral paper |
| `dusk` | dark | tint | Cool near-neutral charcoal |
| `pastels-light` | light | lilac, mint, blush | Soft pastel grounds |
| `pastels-dark` | dark | lilac, mint, blush | The same pastels on a soft dark ground |
| `rules-manager` | dark | ground, accent | Slate navy and teal from the original Rules Manager window, with system UI and system mono fonts |

Dusk is not brown. Leather is the brown one.

## Component specification

`serializeComponentSpecs()` writes the parts of a window, card, button, field, and the other controls, in this same file format. A part points at a theme token. It does not name a framework.

A kit binds its own names to those parts:

* **solid-ui** is the Kobalte kit styled like shadcn. It reads `--background`, `--primary`, and the rest. That map is `toSolidUi`.
* **Solid** is the framework. It has no theme file. A Solid app that does not use solid-ui takes the engine's CSS tokens (`toCss`) instead.
* **dui** binds `ThemeColors` to the same parts. dew is the display list under dui and has no theme file.
* A React kit would bind its own names the same way. The specification does not become a React component, or a Solid component.

## Converters

`convertTheme(doc, target)` writes one of:

* CSS custom properties, using the engine's token names
* solid-ui variables
* SCSS variables
* a XAML resource dictionary
* dui `ThemeColors` as D (`ColorRgba.rgb`)
* Android `colors.xml`
* SwiftUI `Color` values
* a W3C design-token document

Patterns for new themes: neutral, tinted, monochrome, analogous, complementary, split complementary, triadic, and the two-color layouts ground-and-accent, split roles, trade, and duotone.

The CSS converter also writes the theme's class font variables when `fonts` is set.

## Changelog

See [CHANGELOG.adoc](CHANGELOG.adoc).

## Development

```sh
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```
