# HSoCrack Liquid Glass design language

## Research basis

This web implementation translates Apple's Liquid Glass principles; it does not reproduce the native system renderer.

- Apple places Liquid Glass on the floating functional layer: toolbars, navigation, popovers and sheets. Cards, lists and other information surfaces remain content and should use standard, opaque materials. See [Apple Human Interface Guidelines — Materials](https://developer.apple.com/design/human-interface-guidelines/materials).
- The regular variant blurs and adjusts the luminosity of content beneath it to protect legibility, especially on text-heavy surfaces. The clear variant is highly translucent and intended for controls over visually rich media. If clear glass sits over bright media, Apple suggests considering a 35% darkening layer. See [Materials](https://developer.apple.com/design/human-interface-guidelines/materials).
- Liquid Glass has no inherent color: it reflects the content underneath. Color should be restrained and reserved for meaningful emphasis, such as a primary action or status. See [Apple Human Interface Guidelines — Color](https://developer.apple.com/design/human-interface-guidelines/color#liquid-glass-color).
- Apple describes Liquid Glass as responsive to touch and pointer input, with a lensing quality that bends and concentrates light. See [Applying Liquid Glass to custom views](https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views) and [WWDC25: Meet Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/219/).

## HSoCrack component map

| Layer | Component | Treatment |
|---|---|---|
| Functional | Sticky HSoCrack toolbar | Regular glass; page content scrolls beneath it |
| Functional | Discord account popover | Denser regular glass to keep account actions readable |
| Functional | Account Center | One regular-glass sheet over a dimmed, softened backdrop |
| Functional | Avatar control | Clear highlight integrated with the toolbar, not a second glass pane |
| Content | Heatwave and selected ReactBits background | Full-bleed backdrop behind the functional layer |
| Content | Dashboard cards and account detail cards | Solid standard surfaces, without backdrop blur |
| Content | Forms and ordinary buttons | Solid controls; a single understated primary action |

## Material and interaction behavior

- Dark regular glass uses a translucent deep-slate material. Light regular glass uses an adaptive pale material. Both use a hairline edge, a top-edge reflection and a restrained saturation increase.
- Content cards remain solid in both appearances. This keeps text and data as the visual focus while the backdrop provides depth.
- A pointer-following highlight shifts across the toolbar and account surfaces. Opening the account popover or Account Center triggers a brief SVG displacement pulse to suggest lensing.
- The pulse is decorative only: pointer movement, translucency and refraction are not required to understand or operate any control.
- The visual system responds to light/dark appearance, reduced transparency, reduced motion and increased contrast. Reduced transparency replaces blur with opaque surfaces.

## Web implementation limits

CSS backdrop filters and SVG displacement approximate translucency and lensing; they are not the same as Apple's native real-time material renderer. The implementation intentionally limits glass to a few floating surfaces, uses solid fallbacks, and keeps all essential interactions functional without motion.

## Sources

- [Materials — Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/materials)
- [Color — Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/color)
- [Liquid Glass — Apple Developer](https://developer.apple.com/documentation/technologyoverviews/liquid-glass)
- [Applying Liquid Glass to custom views — Apple Developer](https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views)
- [WWDC25 session 219: Meet Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/219/)
