# Print & Paint (`printnpaint.net`) — Mandatory Project & Deploy Rules

READ AND FOLLOW THESE RULES BEFORE MAKING ANY EDIT, BUILD, OR ARCHIVE IN THIS WORKSPACE.

## 1. Live Hosting Data Safety (CRITICAL — NEVER OVERWRITE LIVE DATA!)
- Until a database is introduced later, the **live production site on hosting** stores all user-edited models, categories, translations, texts, logo/favicon, contacts, and SEO inside `public_html/data/site-data.json` (with automatic backups in `public_html/data/backups/`), and uploaded images inside `public_html/assets/`.
- On every live save in `/admin/`, PHP (`admin/handler.php`) also auto-regenerates `sitemap.xml` and `llms.txt` on the hosting server.
- **DEFAULT DEPLOY RULE:** Whenever the user asks to "build", "make an archive", "deploy", or "upload changes" after code/design edits, **ALWAYS use `npm run pack:update`** to generate **`printnpaint-update.zip`** (code-only update!).
  - `printnpaint-update.zip` intentionally **EXCLUDES** `data/site-data.json`, `data/backups/`, `sitemap.xml`, `llms.txt`, and images in `assets/` / root (`logo.svg`, `favicon.svg`, `og-image.jpg`) so extracting it in `public_html/` **NEVER overwrites models, photos, or translations edited on the live hosting**.
- **ONLY** use `npm run pack:full` (`printnpaint-full.zip`) if the user explicitly asks for a **full / fresh installation** archive, and always warn them if they already edited content on the live hosting.
- If the user wants to sync live hosting data back to this local workspace, remind them to click **Настройки & SEO → Изтегли Backup (JSON)** in `https://printnpaint.net/admin/` and place it into both `public/data/site-data.json` and `src/site-data.json`.

## 2. Project Architecture Constraints
- **NO `/api/` folder:** Do NOT recreate `/api/` or reference `/api/` in code or `robots.txt`.
  - Contact/order form posts directly to `/order.php` (`public/order.php`).
  - Admin Panel backend lives inside `/admin/handler.php` (`public/admin/handler.php`), with dev parity intercepted at `/admin/handler.php` in `vite.config.js`.
- **Admin Accounts:** Both `pvidev` and `hristo` (hashed credentials only — never plaintext in client JS) must remain active in both `public/admin/handler.php` and `vite.config.js`.
- **Logo = Favicon:** Changing `siteConfig.logo` must continue to automatically sync `<link rel="icon">` and `<link rel="apple-touch-icon">` in runtime (`src/main.js`), build (`vite.config.js`), Admin Studio (`public/admin/admin.js`), and error pages (`public/errors/*.html`).
- **Auto-generated SEO & AI files:** Keep automatic regeneration of `sitemap.xml` (canonical URLs + hreflang + image sitemap, NO `#fragment` URLs) and `llms.txt` in both `public/admin/handler.php` and `vite.config.js`.
- **Branded Error Pages & `.htaccess`:** Keep `public/.htaccess` and `public/errors/400.html`–`503.html` intact and matching the site design.

## 3. PageSpeed & Agentic Browsing (3/3) Rules
- Maintain **3/3 Lighthouse Agentic Browsing** compliance:
  - Keep valid `/llms.txt` (H1, summary blockquote, links) and `<link rel="alternate" type="text/markdown" href="/llms.txt" />`.
  - Keep WebMCP declarative attributes (`toolname`, `tooldescription`, `toolparamdescription`) on `#order-form` and imperative `navigator.modelContext.registerTool` in `src/main.js`.
  - Keep valid Accessibility Tree: **NEVER** put `role="button"` on `<article>` or clickable `<div>`s (use native `<button type="button">` triggers like `.card-trigger-btn` and `.thumb-item`). Keep anti-spam honeypot and decorative `<canvas>` marked `aria-hidden="true"`.
  - Maintain full responsiveness across `320px`–`4K` (no horizontal overflow, `min-width: 0` on grid columns, `100dvh` on fullscreen dialog).
