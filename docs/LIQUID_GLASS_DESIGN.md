# HSoCrack Liquid Glass design system

## Documentation-aligned renderer

The Liquid Glass theme uses the locally vendored liquidglass.dev v1 engine (assets/web/liquid-glass.js and assets/web/liquid-glass-components.js) as its sole active material renderer. The dashboard GlassSurface/WebGL2 integration remains available to alternate themes that use its selected-navigation treatment, but is disabled for Liquid Glass so two renderers never paint the same surface.

The official engine bends a host's own rendered pixels with an SVG feDisplacementMap filter. For arbitrary page backdrops it uses the Chromium backdrop-filter URL path where supported and the configured frosted-glass fallback in WebKit and Gecko. When a stable image or CSS background exists, hosts specify its selector through the backdrop attribute so the engine refracts an aligned copy consistently across engines.

## Material hierarchy

- Chrome: the top navigation is a floating, medium-strength curved glass surface.
- Primary panels: dashboard cards and the Account Center use one broad material layer with a low-opacity blue-neutral tint, readable frost, one optical rim and a soft shadow.
- Inner surfaces: account detail cards sit one level quieter than the shell; they do not repeat the outer panel's bright border or strong gloss.
- Controls: native buttons, links, inputs, selects and textareas remain interactive. Optical surfaces are decorative and pointer-inert; pressed controls use small spring-driven compression.
- Navigation: Account Center uses one lens moved to the tab whose aria-selected state is true. Hover never creates another selected lens. A spring moves it in either the vertical desktop layout or horizontal mobile layout.
- Overlays: Account Center, account popover, wallpaper chooser and the wallpaper chooser and custom font/background menus use the same tokens with different tint strengths by depth.

## Optical tokens

The system uses light from above, 18px refraction for large surfaces, 9px for controls, a 1.5px specular rim, low chromatic fringe and 1.6px frost. The values are restrained so labels and icons stay crisp rather than looking like colored plastic.

Shared CSS tokens follow the docs API: --lg-accent, --lg-on, --lg-surface, --lg-track, --lg-track-off, --lg-text, --lg-on-glass, --lg-tint, --lg-tint-strong, --lg-indicator, --lg-shadow-1, --lg-shadow-2, --lg-fallback and --lg-focus.

## Accessibility and lifecycle

Native semantics, keyboard navigation and form submission are unchanged. Decorative surfaces are pointer-inert and hidden from accessibility APIs. prefers-reduced-motion removes spring movement; prefers-reduced-transparency removes the optical layer and uses an opaque material. Hidden and inert elements do not consume renderer work. Resize, scroll, visual viewport changes, selected-tab changes and page teardown are observed and cleaned up.

## Responsive behavior

Existing layout breakpoints and safe-area handling remain intact. The navigation lens reads the selected tab's rectangle so it follows the same single selected control in desktop and horizontal mobile layouts. Glass is attached only to individual UI elements, never to a page-sized canvas or screenshot of the full dashboard.
