<div align="center">

# ARLEN — Try the Look

**A fashion lookbook you can shop by tapping the outfit.**

Six complete looks in a coverflow carousel, sixteen garments hanging on
one rail — every piece with front and back views, two colourways, sizes,
and a working bag.

<img src="assets/model-1.svg" alt="ARLEN lookbook — first look" width="320">
<img src="assets/rail1-hang.svg" alt="Black bomber jacket on a hanger" width="320">

</div>

## Highlights

- **Try the Look** — swipe, drag, or let it auto-advance through six
  complete outfits. Tap the model and `+` hotspots mark every piece;
  the side rail lists the items with the full-look total.
- **The Rail** — sixteen garments hanging on one rail, front and back,
  two colourways each. Changing colour keeps the same piece; flipping to
  the back shows that colour's back.
- **Product detail** — tap any piece for a large photo, fabric, fit,
  care, size guide, colour and size selection, and zoom with pan.
  Shoes get a full angle gallery: side, front, back, top, sole, on model.
- **One model, every piece** — the same model wears each rail piece as
  you browse, so you see the fit before you choose.
- **Bag** — sizes, quantities (max 10 per item), remove, correct totals,
  and a fly-to-bag animation.
- **Account** — sign in / create account UI with inline validation and a
  My orders view, wired to a separate backend API.
- **Fast** — images load progressively and the next view is prefetched,
  so front/back and colour switches are instant without quality loss.
- **Hardened frontend** — escaped rendering, quantity and input caps,
  no fake signed-in state, honest error messages.

## Quick start

Serve this folder with any static file server:

```bash
npx serve . -l 5173
```

Then open http://localhost:5173 in your browser.

Opening `index.html` directly from disk also works in most browsers, but
a local server is recommended so every image loads exactly as it would
online.

## Structure

- `index.html` — page structure
- `css/style.css` — all styles
- `js/data.js` — catalog data (looks, rail pieces, sizes)
- `js/app.js` — carousel, rail, product detail, bag, and account logic
- `assets/` — model, garment, and product photography (256 images)

## Notes

- This repository is the **frontend only**. The Account sign in / create
  account form talks to a separate backend API at
  `http://localhost:3000/api/v1` (override with `window.ARLEN_API_BASE`
  before the page script runs). With no backend running, sign in shows a
  connection message instead of a signed-in state.
- Checkout is a demo: no payment is taken and no order is placed.
- Fonts load from Google Fonts, so an internet connection gives the
  intended typography; the page still works without it.

## Tech

Plain HTML, CSS, and JavaScript — no build step, no framework, no
dependencies. Deploys to any static host.
