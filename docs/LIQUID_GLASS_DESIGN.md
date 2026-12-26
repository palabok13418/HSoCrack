# HSoCrack Liquid Glass — visual and performance tuning

The dashboard uses the supplied React GlassSurface WebGL2 shader renderer. Each glass layer is anchored inside its own existing dashboard element, while the supplied module-level renderer shares one WebGL2 stage across the visible surfaces.

## Screenshot-driven corrections

- Preserve each target's original layout position. Only static targets temporarily become relative positioning anchors; absolute and fixed elements such as the account popover keep their original placement. Original inline styles are restored when a target leaves the scene, the theme changes, or the page unloads.
- Do not mount surfaces inside hidden or inert UI. Hidden tabs and the closed account popover do not consume WebGL work. When the Account Center is open, inert dashboard surfaces leave the scene.
- Paint the optical layer inside each element behind its real text and controls. This avoids a fixed full-screen glass canvas drawing over page content.
- Remove duplicate CSS gradients, pseudo-element gloss, and backdrop filters from the surfaces now rendered by WebGL2. Preserve separate control styling and focus states.
- Reduce the optical intensity: lower refraction, zoom, saturation, brightness, highlights, tint opacity, and shadow. Remove chromatic dispersion from the dashboard preset.
- Cap the renderer's working device-pixel ratio at 2. The existing 8.4-million-pixel canvas budget remains in place.
- Version both generated background bundle URLs so browsers fetch the current renderer CSS and JavaScript together.

## Rendering settings

The dashboard preset uses refraction 0.96, depth 20, zoom 1.015, dispersion 0, frost 2.2, saturation 1.04, brightness 0.97, shine 0.58, and shadow 0.3. Surface tint opacity ranges from 0.10 to 0.12 depending on the element.

These settings retain visible curvature and rim highlights without allowing edge gleam or multi-tap chromatic sampling to overwhelm the page content. `dispersion=0` selects the shader's single-sample refraction path instead of its seven-tap chromatic path.

## Performance and accessibility

- One module-level WebGL2 stage serves the individually positioned glass sheets; the integration does not create a separate WebGL context per panel.
- Hidden and inert targets are removed from the scene. The Account Center therefore does not keep the background dashboard's glass cards rendering beneath its modal.
- `prefers-reduced-transparency: reduce` continues to disable the WebGL renderer and use the existing opaque CSS theme.
- Existing ReactBits backgrounds, Stockton palette behavior, account controls, and modal keyboard handling are unchanged.

## Build

The existing `src/web/backgrounds/manager.jsx` entry bundles this integration with the supplied component. The existing Docker and GitHub Pages asset builds generate the browser bundle; no new production dependency is added.
