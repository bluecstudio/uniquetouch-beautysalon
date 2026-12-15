# Unique Touch · Higgsfield product image set

Status: complete. Five final product images, full-size PNGs and website WebP exports are saved in `../assets/generated/`. Higgsfield / Seedream 5.5 supplied the studio background; the original packshots were composited intact to preserve their labels.

## Visual direction

Use the website's implemented colors: warm near-black `#0A0906`, dark surfaces `#161310`, soft gold `#C9A84C`, and neutral cream highlights `#F4EDD6`. Keep the actual KLAPP and Starpil packaging intact. The product takes the visual lead; the background stays quiet.

All five scenes share one camera, low bronze surface, lighting direction, product baseline and soft edge treatment. Use one product per image, with no extra props or printed copy. Avoid baking the site's animated ellipse into the photography.

## Production notes

- Use the existing files as image-edit inputs, not just appearance references.
- Final masters are 2048 × 2048 PNG; website exports are 1200 × 1200 WebP. Files ending in `final` are the finished deliverables; the original model takes are drafts.
- Preserve the source images. Do not overwrite them or replace the current site references with unreviewed generations.
- Inspect each generated label against the source at full size. Rework changed or illegible lettering.
- Check the five outputs together for consistent background tone, product scale and light.
- The current interface animates a separate product cutout above its own platform. A full rectangular scene must not be inserted directly into that cutout animation; inspect the real outputs before choosing the image treatment for the page.

## Shared edit prompt

Use case: precise-object-edit / product photo background replacement.
Asset type: one finished product scene for Unique Touch Beauty & Wellness homecare.
Primary request: use the supplied existing product photograph as the actual product and replace its surrounding background with a setting that matches the website. Keep the product packaging faithful to the photograph.
Input image: the supplied packshot is the edit target and sole authority for the physical product, its proportions, logo, label, cap, color and all printed wording. It is not merely a style reference.
Scene/backdrop: seamless warm near-black (#0A0906) that softly deepens to the same tone at every edge. A low, broad, matte dark-bronze surface (#161310, with restrained warm brown highlights), photographed as part of the scene. Very subtle material grain. No sharp horizon or rectangular vignette boundary.
Lighting/mood: calm, intimate, quietly luxurious. Large soft neutral key light keeps the front label readable and the packaging's real color unchanged. A subtle warm gold (#C9A84C) rim light separates its edges. Gentle bronze ambient light behind it, soft realistic contact shadow, minimal reflection. Keep the surrounding scene darker than the product.
Composition/framing: square master image, highest practical native resolution. One product only, upright, centered, with the whole product visible and adequate clear space above and to both sides. Preserve its photographed front-facing perspective. Uniformly scale the product so its longest dimension occupies about 62–68% of the frame. Set the base around 80% of image height. Allow a centered portrait crop without cutting the label, lid or pump. Use the same camera, background palette, surface and lighting across all five products.
Constraints: change only the surroundings and background. Preserve product identity, geometry, proportions, colors and typography. Do not redraw or invent label characters. No added advertising text, prices, claims, badges or Unique Touch logo. No hands, people, flowers, leaves, fruit, water splashes, extra containers or ingredient props. No glitter, strong yellow wash, floating objects, decorative light rings, outlines, frames or borders. The website supplies its own animated ellipse; do not bake that UI into the photograph. Avoid heavy reflections that repeat the product or its label.
Quality gate: if the product logo or lettering changes, the image is not acceptable. Revise the background edit with stronger foreground preservation rather than approving an inaccurate package.

## Product jobs

### KLAPP Day + Night Cream

Input: `../assets/klapp-cream.png`
Initial draft output: `../assets/generated/cream-unique-touch-v1.png`

The white cylindrical jar with its closed white lid. Keep the black KLAPP wordmark, Hyaluronic and Triple Action Moisture lettering, and the red DAY + NIGHT CREAM line exactly as photographed. Preserve the lid seam, rounded shoulders, original white tone and proportions.

### KLAPP Moisture Sheet Mask

Input: `../assets/klapp-mask.png`
Initial draft output: `../assets/generated/mask-unique-touch-v1.png`

The single upright white and silver foil sachet. Preserve the blue vertical Hyaluronic lettering, black KLAPP logo, fine wave illustration, coral-red BALANCE and SHEET MASK text, seams, notches and original proportions. Keep it sealed and front-facing.

### KLAPP Cleansing Gel

Input: `../assets/klapp-cleanser.png`
Initial draft output: `../assets/generated/cleanser-unique-touch-v1.png`

The tall pale bottle with its white pump. Preserve the exact pump shape and direction, the photographed PURIFY / KLAPP / Multi Level Performance / CLEANSING GEL lettering, the original label colors and the bottle proportions. Do not rename the packaging to match catalogue copy.

### Starpil Starsoft Acid Cream

Input: `../assets/starpil-cream.png`
Initial draft output: `../assets/generated/waxcream-unique-touch-v1.png`

The short, wide white jar with its closed white lid and brown-gold printed label. Preserve Starpil, StarSoft, Crema Ácida Post Epil / Post Epil Acid Cream and the photographed 200 ml marking exactly as they appear, including all original smaller print. The mirrored duplicate below the jar is a source-photo reflection, not part of the packaging; replace that old reflection with the new scene's restrained contact shadow.

### Starpil Starsoft Post Epil Emulsion

Input: `../assets/starpil-emulsion.png`
Initial draft output: `../assets/generated/emulsion-unique-touch-v1.png`

The tall bottle with the transparent cap, white pump and dark gold-speckled label. Preserve the cap transparency, Starpil and StarSoft marks, Emulsión Post Epil / Post Epil Emulsion wording and the photographed 200 ml marking exactly as they appear, including the original smaller print. Remove only the old mirrored floor reflection below the bottle and replace it with a soft contact shadow in the new scene.

The JSON companion contains the complete ready-to-submit prompt for every image, source-file checksums and planned output filenames.

## Final packaging-preserving method

The initial generative scenes were reviewed and small lettering changes were found. A clean background plate was edited from the KLAPP cream scene in Higgsfield. The original source product cutouts were then uniformly resized and composited over that plate inside Higgsfield, with their original colors and lettering retained. The old Starpil floor reflections were cropped below the product base. Soft contact shadows were added below the packaging. Comparison of fully opaque foreground pixels against the resized source layers returned zero RGB difference for all five. No product label was regenerated in the final assets.

The completed asset manifest is `higgsfield-final-assets.json`.

## Backdrop correction prompt

Edit this finished studio photograph into a clean EMPTY background plate for the same product series. Remove the jar and its product-shaped contact shadow entirely, filling their area naturally with the existing warm bronze and near-black studio surroundings. Preserve the original camera and matte dark bronze tabletop, soft warm gold background glow, restrained fine texture and near-black top and corners (#0A0906). The surface stays in the lower quarter with a gentle diffuse light pool around its centre. No visible horizon line, pedestal edge or border. No product, bottle, jar, sachet, object, writing, logo or graphic anywhere. No luminous ring. This is only the lighting/background layer: the exact original product photographs will be placed onto it without redrawing any packaging.
