# HSoCrack Liquid Glass — supplied WebGL2 engine

The active dashboard implementation is the complete React GlassSurface component source supplied for HSoCrack. It renders a live backdrop using WebGL2 fragment shaders rather than a flat translucent card, a CSS-only blur, or a DOM-to-image capture of external resources.

## Source files

- src/web/liquid-glass/GlassSurface.jsx — supplied React implementation, including shader programs, page capture, optical surface renderer, grouping, and lens controls.
- src/web/liquid-glass/GlassSurface.css — supplied component CSS plus HSoCrack dashboard mounting and transparent-surface overrides.
- src/web/liquid-glass/integration.jsx — React portal integration for dashboard surfaces.
- src/web/backgrounds/manager.jsx — existing React bundle entrypoint; imports the integration so Docker's backgrounds bundle includes the renderer.

The supplied source is kept as a React component. It exports GlassSurface, GlassGroup, and GlassLens. HSoCrack uses GlassGroup for a shared page capture and portals individual GlassSurface pieces into existing dashboard elements, preserving their markup, account controls, tab behavior, and event handlers.

## Active dashboard surfaces

- Dashboard top bar and dashboard cards.
- Account avatar control and account popover.
- Account Center outer panel and navigation.
- Selected Account Center tab.
- Account detail cards, Jupiter connection panel, and customization group.

The single GlassGroup maintains one shared page capture for these surfaces; independent pieces are kept separate rather than merging into one large glass shape. Surface tint is kept light so the captured Stockton background and page content remain visible through the material.

## Appearance and fallback behavior

- Actual refraction, chromatic dispersion, depth, rim lighting, and shine are produced by the supplied WebGL2 shader pipeline.
- Old opaque background fills and CSS pseudo-gloss are disabled while the WebGL2 theme is active, so they cannot wash the panels into solid gray cards.
- The renderer is not mounted when the user selects another interface theme.
- prefers-reduced-transparency: reduce leaves the existing accessible opaque theme styling in place and tears down the glass surface.
- The supplied engine retains its own CSS frost fallback for browsers or devices where WebGL2 cannot initialize.

The earlier gentpan and ybouane ports remain in the repository as vendored legacy implementations and are not mounted by the dashboard's default Liquid Glass appearance. The page no longer loads the old liquid-glass-ui.js dual-engine integration.

## Build

The existing Docker build bundles src/web/backgrounds/manager.jsx with React, React DOM, and esbuild into assets/web/backgrounds.bundle.js and assets/web/backgrounds.bundle.css. The supplied component is now part of that same build, so no extra production runtime package or external image-capture dependency is required for this integration.
