# HSoCrack Liquid Glass — implementation and research notes

## Reference implementations studied

### 1. gentpan/liquidglass

Repository: https://github.com/gentpan/liquidglass

The implementation uses a runtime-generated displacement map and an SVG filter graph. The map encodes horizontal/vertical displacement in the red and green channels, a rim-light signal in blue, and shape coverage in alpha. The optical profile is calculated from rounded-rectangle distance, bezel depth, curvature, and index of refraction. The engine caches maps, decodes image data before attaching it to the SVG filter, and adjusts displacement scaling for Blink, WebKit, and Gecko.

HSoCrack vendors the repository's dependency-free \`lib/liquid-glass.js\` engine under its MIT license. HSoCrack uses its \`mode: 'backdrop'\` path for the dashboard toolbar, account popover, and Account Center. In Blink (Chrome/Edge) the library applies the SVG filter through \`backdrop-filter: url(#...)\`, giving genuine backdrop refraction. WebKit and Gecko use the library's documented frosted \`backdrop-filter\` fallback. This browser split is intentional; the implementation does not claim identical refraction where the engine does not provide it.

Relevant source: \`lib/liquid-glass.js\`, \`skill/liquid-glass-web/references/optics.md\`, \`patterns.md\` §D, and \`browser-quirks.md\`.

### 2. ybouane/liquidglass

Repository: https://github.com/ybouane/liquidglass

This project takes a WebGL route: it captures DOM content into cached canvases, crops local regions behind each glass panel, performs separable Gaussian blur passes, then applies a fragment shader with biconvex refraction, chromatic aberration, Fresnel reflection, specular lighting, a rim stroke, and drop shadow. Its shader defaults and shape model were used as a second optical reference.

HSoCrack borrows the restrained optical vocabulary—an index of refraction around 1.5, low chromatic separation, controlled edge highlights, a curved bezel, and a small amount of frost—but does not run its full capture-and-WebGL frame loop. The dashboard contains dynamic ReactBits canvases and animated UI; continuously rasterising the DOM would add significant work and resource cost for three small surfaces. The vendored SVG engine instead computes each lens map once per shape and only changes displacement scale during the short open/close spring.

Relevant source: \`src/HtmlCapture.ts\`, \`src/GlassRenderer.ts\`, \`src/shaders.ts\`, and \`src/defaults.ts\`.

## HSoCrack material system

| UI surface | Material | Reason |
|---|---|---|
| Dashboard toolbar | Regular refractive glass | Floating navigation over the dynamic page background |
| Discord account popover | Denser regular glass | Small text and account actions need stronger tint |
| Account Center modal | Large refractive glass sheet | A single floating functional surface |
| Account detail cards, forms, grades, settings | Solid content/control surfaces | Information stays legible; glass is not spread across every card |

The first library's map defaults are tuned per shape: the toolbar uses a broad glass rod profile, while the popover and modal use curved rounded lenses. The second library's shader design informed the small amount of chromatic edge separation and the stronger highlight at the rim. A pointer-following highlight is decorative; the spring increases refraction only while the popover or modal is being presented.

## Browser and accessibility behavior

- Blink (Chrome/Edge): genuine SVG-filter backdrop refraction from the vendored engine.
- WebKit and Gecko: the source engine's deliberate CSS blur/saturation fallback for arbitrary page backdrops.
- No CDN, npm dependency, WebGL render loop, or page-wide DOM capture is added.
- \`prefers-reduced-transparency\`: opaque surfaces, no backdrop refraction.
- \`prefers-reduced-motion\`: the source spring settles immediately and CSS transitions are removed.
- \`prefers-contrast: more\`: stronger edges and focus outlines.
- Glass is confined to three floating surfaces. Dashboard cards and the content layer remain solid.

## Upstream license

The refraction engine is copied from gentpan/liquidglass and is distributed under its MIT license. The full license is included at \`assets/web/LICENSE-liquidglass.txt\`. The ybouane repository was studied as a design/optics reference; its WebGL implementation is not vendored.
