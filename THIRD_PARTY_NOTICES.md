# Third-party notices

HSoCrack uses the following open-source software for its private Jupiter browser feature:

- Chromium, installed from Debian's `chromium` package in the Render image. Debian's package copyright and license notices are included under `/usr/share/doc/chromium/copyright`; upstream source and license: https://chromium.googlesource.com/chromium/src/+/main/LICENSE
- Puppeteer Core (`puppeteer-core`), version 26.3.0 — Apache License 2.0. Source and license: https://github.com/puppeteer/puppeteer
- Lightpanda Browser (`@lightpanda/browser`), version 2.0.5 — optional local fallback only; the Node.js package is Apache License 2.0 and the platform browser binary is AGPL-3.0. Source and licenses: https://github.com/lightpanda-io/node-packages

The Render image includes Chromium and Puppeteer. Local/non-Docker installs can retain the Lightpanda fallback with `npm run install:jupiter-browser`. Browser processes launch only after a signed-in member explicitly requests a Jupiter check; normal bot and dashboard startup do not launch a browser.


## icons-d2 SVG icons

HSoCrack uses the plain HTML/SVG package `@icons-d2/svg` from [icons-d2](https://github.com/godwin159/icons-d2) (MIT package code). The selected Solar icon artwork is by 480 Design and is distributed under Creative Commons Attribution 4.0 International (CC BY 4.0). Attribution: Solar icons by 480 Design, via icons-d2.


## React Bits backgrounds

HSoCrack incorporates the Antigravity, Aero Shards, CRT Warp, Gradient Waves, and Faulty Terminal background components from [DavidHDev/react-bits](https://github.com/DavidHDev/react-bits). The components are included only as part of the HSoCrack application, with pointer and click interactions disabled. Their source is licensed under the MIT + Commons Clause License Condition v1.0. Copyright (c) 2026 David Haz.

The Commons Clause permits use as part of an application, website, or product, but does not permit selling, sublicensing, or redistributing the components themselves, alone, in a bundle, or as a ported version.

```text
MIT + Commons Clause License Condition v1.0

Copyright (c) 2026 David Haz

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, and distribute the Software as part of an
application, website, or product, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

## Commons Clause Restriction

You may use this Software, including for any commercial purpose, so long as you
do not sell, sublicense, or redistribute the components themselves—whether
alone, in a bundle, or as a ported version.

The same restriction covers the React Bits tools (Background Studio, Texture Lab,
Shape Magic, Center Stage, Sound Lab and any tools added later) and the sounds in
the sound library. You may not sell, sublicense, or redistribute the tools or the
sounds themselves, or offer the tools or a substantially similar copy of them as
a hosted service—whether alone, in a bundle, or as a ported version.

What you make with the tools is yours to use. You can use exported code, images,
videos, and audio files in any personal or commercial application, website, or
product, including paid ones. You may not sell or redistribute the exports on
their own, either individually or as the product itself, such as a sound,
texture, background, or template pack.

No Warranty

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## React and React DOM

The browser background bundle includes React and React DOM 19.3.1, distributed under the MIT License. Copyright (c) Meta Platforms, Inc. and affiliates.

```text
MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## vgpu

The Aero Shards background uses `vgpu` 0.7.1, licensed under the MIT License. Copyright (c) 2025 Vercel, Inc.

```text
MIT License

Copyright (c) 2025 Vercel, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```


## gentpan/liquidglass

The HSoCrack browser dashboard vendors the upstream MIT-licensed Liquid Glass optics engine, Web Components and WebGL media renderer from https://github.com/gentpan/liquidglass.

Upstream tree: `d5db099ef00828496aa2733e4f35542c05a0b1f8`

Ported source files: `lib/liquid-glass.js`, `lib/components.js`, and `lib/glass-webgl.js`. The upstream `LICENSE` is included as `assets/web/LICENSE-liquidglass.txt`.

## ybouane/liquidglass

The HSoCrack browser dashboard ports the TypeScript/WebGL LiquidGlass engine from https://github.com/ybouane/liquidglass, package `@ybouane/liquidglass@1.0.3`.

Upstream tree: `59af227103795f06421a96e2c7d3dceb081decd2`

Ported source files: `src/index.ts`, `src/LiquidGlass.ts`, `src/GlassRenderer.ts`, `src/HtmlCapture.ts`, `src/defaults.ts`, and `src/shaders.ts`. The upstream package metadata and README declare the package MIT-licensed. The inspected repository tree did not include a separate LICENSE file; the included `assets/web/LICENSE-liquidglass-ybouane.txt` records that declared license and attribution. The build uses `html-to-image` and esbuild at fixed versions.
