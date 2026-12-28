# HSoCrack Liquid Glass design system

## Renderer architecture

Liquid Glass chooses the renderer by browser capability and backdrop type. A surface is owned by exactly one renderer; the SVG, WebGL and CSS fallback layers are never stacked.

- **Still wallpaper:** gentpan's vendored \`Surface\` clones the selected wallpaper layer and bends its aligned pixels with an SVG \`feDisplacementMap\`. This displacement-map path works across Chromium, WebKit and Gecko.
- **Live backgrounds in Chromium:** gentpan's documented \`mode: 'backdrop'\` path uses Chromium's \`backdrop-filter: url(...)\` support to refract the actual rendered backdrop, including Heatwave and ReactBits canvas scenes. The host fill is cleared while this mode is active, so the filter sees the real page/canvas pixels rather than a translucent CSS card fill.
- **Live backgrounds in WebKit/Gecko:** the Ybouane shared WebGL2 scene-capture renderer is used to capture and refract live DOM/canvas pixels. It shares a WebGL2 stage across visible surfaces.
- **WebGL2 unavailable:** the dashboard uses an explicit CSS blur/frost fallback and reports \`fallback-blur\`; it does not claim that blur is refraction.
- **Reduced transparency:** the optical renderer is detached and the theme uses opaque, high-contrast surfaces.

The mode manager starts on every dashboard load, including when a saved non-Liquid theme is active. It watches theme and background changes so switching into Liquid Glass after sign-in, or switching between wallpaper and a live background, selects the correct renderer without a reload. A still-wallpaper backdrop is attached only when a wallpaper is actually selected; a missing wallpaper never gets substituted with an empty wallpaper layer.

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
