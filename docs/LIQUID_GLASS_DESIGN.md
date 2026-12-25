# HSoCrack Liquid Glass — dual upstream engine port

Liquid Glass is HSoCrack's default dashboard appearance. The default is set in both server-rendered dashboard markup and `assets/web/account.js` (`DEFAULT_APPEARANCE.theme = 'liquid-glass'`). It is powered by two actual upstream engine ports, not a CSS imitation or a design-only adaptation.

## Port 1 — gentpan/liquidglass

Upstream: https://github.com/gentpan/liquidglass  
Upstream tree: `d5db099ef00828496aa2733e4f35542c05a0b1f8`  
Optics source blob: `cfc3bcf518ef8985bfd9e673ec15cf7dee7e9b66`

Ported files:
- `assets/web/liquid-glass.js` — upstream SVG displacement-map optics engine (`createGlass`, `createSpring`, `renderLensMap`, `DEFAULTS`, browser-engine detection and map caching).
- `assets/web/liquid-glass-components.js` — upstream Web Component library and registrations (`lg-switch`, `lg-slider`, `lg-segmented`, `lg-button`, `lg-panel`, `lg-navbar`, `lg-menubar`, `lg-menu`, `lg-toast`, `lg-dock`, `lg-lens`).
- `assets/web/liquid-glass-webgl-renderer.js` — upstream WebGL lens renderer for canvas/video surfaces.
- `assets/web/LICENSE-liquidglass.txt` — upstream MIT license text.

The core implementation is vendored from upstream without an HSoCrack rewrite. Its arbitrary-page-backdrop mode uses SVG `backdrop-filter: url(...)` for Blink/Chromium. The upstream library supplies a CSS blur fallback on WebKit and Gecko for that specific mode. Its content-filter mode and dedicated video/canvas renderer cover other use cases.

## Port 2 — ybouane/liquidglass

Upstream: https://github.com/ybouane/liquidglass  
Upstream tree: `59af227103795f06421a96e2c7d3dceb081decd2`  
Package: `@ybouane/liquidglass@1.0.3` (upstream package metadata and README declare MIT).

Ported TypeScript sources:
- `assets/web/liquid-glass-ybouane/src/index.ts`
- `assets/web/liquid-glass-ybouane/src/LiquidGlass.ts`
- `assets/web/liquid-glass-ybouane/src/GlassRenderer.ts`
- `assets/web/liquid-glass-ybouane/src/HtmlCapture.ts`
- `assets/web/liquid-glass-ybouane/src/defaults.ts`
- `assets/web/liquid-glass-ybouane/src/shaders.ts`

The browser bundle is built to `assets/web/liquid-glass-webgl.js` from `scripts/build-liquid-glass.mjs` during development/CI `postinstall`, then committed as a static runtime asset. esbuild and `html-to-image` are development-only dependencies; production installs use that committed browser bundle and do not install build tooling. If the build tooling is absent, `postinstall` preserves the committed bundle. The source is retained in the repository so the browser bundle can be rebuilt from the vendored code.

The engine captures DOM siblings into cached canvases, composites them with a WebGL shader, and renders refractive panels with chromatic aberration, Fresnel, specular and rim lighting, bevel, tint and shadow controls. It tracks dirty content and avoids repeating full capture work on idle frames. Its glass elements must be direct children of their capture root.

### HSoCrack integration

- **Dashboard top bar:** YB WebGL engine; root is `.dashboard-shell`, and `#dashboard-topbar` is its direct child.
- **Account Center:** YB WebGL engine; root is `#manage-account-overlay`, and `.account-modal` is its direct child. The WebGL instance is created only while the overlay is open and destroyed when it closes.
- **Account popover:** gentpan's SVG `createGlass` backdrop lens, with the upstream fallback mode for browsers that do not support SVG-backed backdrop filters.
- **Components and media:** gentpan's component module is loaded locally and registers the complete upstream `lg-*` component set. Its canvas/video helper is exposed through `window.HSoLiquidGlassEngines.createGlassRenderer`.

Only the `liquid-glass` appearance enables these engines. Selecting another dashboard theme tears them down and leaves the selected theme's styles untouched. The stored default remains Liquid Glass.

### Small HSoCrack compatibility patches to the YB port

The upstream source is preserved with two narrowly scoped dashboard integration changes:
1. The source no longer sets `user-select: none` on its entire capture root, which would otherwise prevent text selection across the dashboard.
2. Its glass-subtree mutation observer also watches visibility and state attributes (`class`, `style`, `hidden`, `aria-hidden`, `aria-selected`, `aria-expanded`) so tab changes and visibility states are re-captured rather than leaving stale pixels.

An additional adapter observer invalidates only the affected sibling capture when content outside the glass surface changes. This keeps YB's cached scene accurate without changing its rendering pipeline.

## Browser and accessibility behavior

- YB's WebGL renderer requires WebGL 1.0 and canvas capture support. If WebGL is unavailable, the dashboard falls back to the gentpan backdrop lens and its browser-appropriate CSS fallback.
- Gentpan's arbitrary-backdrop SVG filter mode is refractive in Chromium. Safari/WebKit and Firefox/Gecko use the explicit frosted CSS fallback for that mode. This browser distinction is an upstream capability limitation.
- `prefers-reduced-transparency: reduce` tears down both engines and uses opaque dashboard surfaces.
- `prefers-reduced-motion: reduce` disables spring motion for the account popover; YB surfaces are not configured for dragging.
- Increased-contrast styles strengthen edge and focus treatment.

## Upstream attribution

The upstream repositories, source files and license information are listed in `THIRD_PARTY_NOTICES.md`. Gentpan's repository includes its MIT license file. The YB repository's package metadata and README declare MIT; the inspected repository tree did not contain a separate `LICENSE` file, so the included notice records that declared license basis rather than claiming to copy a missing file.
