# HSoCrack Liquid Glass design system

## Renderer architecture

Liquid Glass chooses the renderer by browser capability and backdrop type. A surface is owned by exactly one renderer; the SVG, WebGL and CSS fallback layers are never stacked.

- **Still wallpaper:** gentpan's vendored \`Surface\` clones the selected wallpaper layer and bends its aligned pixels with an SVG \`feDisplacementMap\`. This displacement-map path works across Chromium, WebKit and Gecko.
- **Live backgrounds in Chromium:** gentpan's documented \`mode: 'backdrop'\` path uses Chromium's \`backdrop-filter: url(...)\` support to refract the actual rendered backdrop, including Heatwave and ReactBits canvas scenes. The host fill is cleared while this mode is active, so the filter sees the real page/canvas pixels rather than a translucent CSS card fill.
- **Live backgrounds in WebKit/Gecko:** the Ybouane shared WebGL2 scene-capture renderer is used to capture and refract live DOM/canvas pixels. It shares a WebGL2 stage across visible surfaces.
- **WebGL2 unavailable:** the dashboard uses an explicit CSS blur/frost fallback and reports \`fallback-blur\`; it does not claim that blur is refraction.
- **Reduced transparency:** the optical renderer is detached and the theme uses opaque, high-contrast surfaces.

The mode manager starts on every dashboard load, including when a saved non-Liquid theme is active. It watches theme and background changes so switching into Liquid Glass after sign-in, or switching between wallpaper and a live background, selects the correct renderer without a reload. A still-wallpaper backdrop is attached only when a wallpaper is actually selected; a missing wallpaper never gets substituted with an empty wallpaper layer.

## Application integration

`assets/web/liquid-glass-system.css` is the sole application-level material stylesheet for Liquid Glass. Theme-neutral layout CSS must not add a second Liquid Glass fill, backdrop blur, highlight pseudo-element or selected-tab background. The dedicated stylesheet coordinates the optical renderer's host transparency, layer order, fallback material and mobile layout.

Each visible surface has one optical owner at a time: gentpan's SVG/backdrop `Surface`, Ybouane's shared WebGL2 `GlassSurface`, or the explicitly labelled CSS fallback. Renderer-specific host rules remove duplicate fills and decorative gloss while preserving the host's geometry and readable DOM.

The Account Center is a single glass shell with a 20:80 desktop split. Its inner details are quieter groupings. One `GlassLens` tracks the active navigation item; the real tab buttons remain responsible for semantics, keyboard access and selection. The selected button itself never paints a second pill.

The mobile wordmark remains visible without a surrounding border or extra glass chip. Responsive changes retain the same material hierarchy instead of introducing a second set of theme-specific surfaces.

## Material hierarchy

- **Floating chrome:** the topbar is a floating element in document flow, not a sticky header. It uses one material sheet, a restrained rim and a soft shadow.
- **Primary panels:** dashboard cards and the Account Center receive the full optical effect. Account Center is one broad shell, with an approximately 20:80 desktop sidebar/content split.
- **Inner content:** account detail cards are quieter tonal groupings inside the Account Center. They do not create a second heavy refractive rim around each card.
- **Controls:** real buttons, links, inputs, selects and textareas remain in the DOM and retain their keyboard, focus and form behavior. Glass canvases and SVG surfaces are decorative and pointer-inert.
- **Account navigation:** one lens follows the tab whose \`aria-selected\` value is true. The selected tab itself has no static border or background, so the moving lens is the only active indicator. The lens follows the vertical desktop navigation and the horizontal mobile layout.
- **Secondary overlays:** the account popover, wallpaper chooser and custom select menus use smaller optical treatments with the same tint and lighting language.

## Optical tuning

The gentpan path retains the upstream lens-map model and browser-specific displacement scaling. Large surfaces use the engine's 18px refraction profile; controls use a lower 9px profile. Bezel, curvature, index of refraction, chromatic fringe and specular width are tuned by surface category.

The live WebGL path uses restrained refraction, depth, zoom, frost, saturation and rim-light settings per target. The Chromium backdrop-filter path uses gentpan's real displacement/refraction filter, not an imitation CSS blur. Host backgrounds remain transparent while an optical renderer is active, and the surface layer follows the upstream z-order so it is painted above the host fill but below its readable content.

## Accessibility and lifecycle

Native semantics are preserved. Decorative layers are hidden from assistive technology and do not intercept pointer events. Focus indicators remain visible. \`prefers-reduced-motion\` stops spring and entrance motion; \`prefers-reduced-transparency\` removes the optical renderer and switches to opaque materials. Hidden and inert overlays are not mounted as glass surfaces.

Theme, wallpaper, overlay, selected-tab, resize, scroll and visual-viewport changes are observed. Surfaces detach and restore the host's original inline positioning when no longer needed. WebGL context loss and unsupported WebGL2 are handled without preventing the dashboard itself from working.

## Responsive behavior

The desktop Account Center uses a 20:80 sidebar/content layout. At the tablet breakpoint the sidebar becomes a top section and its tab row scrolls horizontally; the single active lens continues to track the selected tab. Safe-area and compact-screen sizing remain controlled by the dashboard's shared responsive layout.


## Engine decision and material refresh (2026-12-30)

The selected primary engine is **gentpan/liquidglass (liquidglass.dev)**. It is the owner of the SVG displacement map, browser-specific scaling and filter lifecycle. Do not add a second general-purpose glass engine to compete for the same DOM surfaces.

Renderer policy:
- Chromium + live DOM/canvas: gentpan's upstream backdrop-refraction path.
- Still wallpaper or a known static backdrop: gentpan SVG displacement-map surface.
- WebKit/Gecko live canvas/video: use a WebGL scene renderer only where the SVG filter cannot see the media; never create a competing glass layer over a surface already owned by gentpan.
- Unsupported renderer or reduced transparency: explicit frosted/opaque fallback, never label blur as real refraction.

The visual material uses five roles: floating chrome, primary panel, modal sheet, compact control, and selection lens. Optical intensity is restrained: low chromatic fringe, curved edge-only refraction, directional specular rim, and a readable flat center. The material tint is deliberately darker and less luminous than the prior pass to prevent bright, washed-out glass. Account Center is one frosted overlay shell; inner sections remain quiet and do not receive independent heavy glass rims.

Keep the engine files vendored locally. Do not load the runtime from a CDN in production. Keep native controls and text in the DOM, preserve focus rings, and detach renderer resources when surfaces are hidden or the page is unloaded.
