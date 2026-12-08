# Axion Softech — website

A complete static marketing site built with hand-written HTML, CSS and vanilla JavaScript. No build step, no dependencies. Open `index.html` or serve the folder locally.

## Pages

- `index.html` — home (hero orb, work, pinned process, growth lab, pricing, testimonials, insights, FAQ)
- `services.html` — six service details and visual artifacts
- `packages.html` — pricing, full comparison table, add-ons
- `insights.html` — filterable field notes index
- `contact.html` — project brief builder (prefilled email flow)
- `insights/*.html` — six article pages with generated TOC and share links

## Before launch

### 1. Logo
The header and footer currently use an inline SVG placeholder (`.brand-mark`) plus a type lockup. Replace the `<a class="brand">` contents with:

```html
<img class="brand-logo" src="assets/logo.svg" alt="Axion Softech">
```

A placeholder `assets/logo.svg` and `assets/favicon.svg` are included. Replace both with the final identity. Header/footer markup is duplicated across all 11 pages — search for `LOGO SWAP`.

### 2. Contact details and social profiles
`hello@axionsoftech.com` is a placeholder address, used in every page and in `assets/js/main.js` (mailto builder). Replace it globally when the real inbox exists.

All social links in the footer point to `#` and are marked `data-placeholder-link`. Add real LinkedIn, Instagram, X and WhatsApp URLs. There is no phone number or physical address on the site; add them when available.

### 3. Project brief / form backend
The contact form intentionally has **no backend**. It validates inputs, then opens the visitor's email app with a prefilled draft via `mailto:`. It also offers a copy-to-clipboard fallback. This is honest behavior, but it depends on the visitor having a mail client.

To use a real backend (Formspree, Netlify Forms, your own API), update `initContact()` in `assets/js/main.js` and replace the mailto redirect with a `fetch()` POST. Keep the existing validation and honeypot (`name="website"`).

### 4. Sample content
The following are illustrative placeholders and must be replaced or approved before a public launch:

- Case studies (`PULSE`, `Atelier N°9`, `ORBIT`) and their result figures (`+312%`, `4.1×`).
- Testimonials and names on the home page, marked `(sample)`.
- Growth Lab outputs are a directional model, labelled illustrative on-page.
- Package prices, add-on prices, availability ("Two project slots open for Q1 2027") and response times.
- Article bylines are attributed to “Axion Softech Studio”.

### 5. SEO plumbing
Update the domain in canonical tags, Open Graph metadata, JSON-LD, `sitemap.xml` and `robots.txt` if it is not `https://axionsoftech.com`. Submit the sitemap in Search Console after launch.

`assets/og.png` (1200×630), `assets/apple-touch-icon.png` (180×180), `assets/icon-192.png` and `assets/icon-512.png` are generated from a branded social card. Regenerate them when the logo changes.

## Local preview

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.

## Notes

- Fonts are self-hosted in `assets/fonts/` (Bricolage Grotesque + Manrope), so the site has no third-party font calls.
- The theme preference is stored in `localStorage` under `axion-theme`.
- Motion respects `prefers-reduced-motion`.
- The mobile bottom dock appears at ≤900px; it hides when a form field is focused.
- The hero orb is a WebGL shader in `assets/js/orb.js` with a CSS fallback if WebGL is unavailable.
- The process section becomes a pinned horizontal scroll on desktop and a swipeable rail on mobile.
