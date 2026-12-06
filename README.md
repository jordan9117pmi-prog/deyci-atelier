# Deyci Atelier

A sewing and outfit design studio for Deyci: a 3D avatar from her real measurements, skirts and dresses designed from a fabric + a description (typed or dictated), a live fitting room, made-to-measure patterns, and a step-by-step workshop for her **Brother LX27NT**.

**App:** https://jordan9117pmi-prog.github.io/deyci-atelier/

## What works without any setup
- Avatar (Me): 13 measurements, skin tone, monthly history and reminder. Rotate 360°, zoom, back view.
- Designs: skirts (pencil, straight, A-line, gathered, half circle, full circle) and dresses (natural/empire/shift waist, round/V/square neck, straps/sleeveless/cap/short sleeves), closures (zip, elastic, buttons, shirring), hem band, belt, pockets.
- Describe: type or dictate (EN/ES) and the offline parser builds the design.
- Fitting room: sliders and quick alterations update the avatar in real time.
- Workshop: pattern pieces from her measurements (print tiled A4 at 100% or download a full-size SVG), fabric metres, notions, warnings + workarounds for the LX27NT, step-by-step checklist with saved progress.
- Fabrics (manual or photo, stock status + delete), Base gallery (uploads), Collections, Wardrobe (made items appear automatically), Share as image.
- Everything is stored on the device (IndexedDB). Use Settings → Export/Import backup to move between phone, iPad and PC.

## Optional AI helper (Cloudflare Worker, free tier)
Adds: Claude for smarter designs from text and from Base photos, reading fabric labels, fetching product links and stock checks, and the realistic try-on (fal.ai FASHN, about US$0.075 per image, only for designs marked "Almost ready", with a monthly limit).

1. Create accounts: Cloudflare (free), Anthropic Console (API key, add AU$10 credit), fal.ai (API key, add a few dollars).
2. On a computer with Node: `npm i -g wrangler && cd worker && wrangler login`
3. `wrangler secret put ANTHROPIC_API_KEY`, `wrangler secret put FAL_KEY`, `wrangler secret put PASSCODE` (any word you choose)
4. `wrangler deploy` and copy the `https://atelier-helper.<you>.workers.dev` URL.
5. In the app: Settings → AI helper → paste the URL and passcode → Test.

Spotlight: the helper only reads a product page when Deyci saves or re-checks that link (no crawling, no logging into her account).
