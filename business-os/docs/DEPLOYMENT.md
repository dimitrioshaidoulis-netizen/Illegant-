# Free deployment & iPhone access

BUSINESS OS is a static site (HTML/CSS/JS). Any free static host works. Your business data is
**not** uploaded anywhere — it stays in the browser on each device. Hosting only serves the app.

> Important: data entered on one device (or one browser, or one host address) is separate from
> data on another. Move data with **Settings → Backups → Export / Restore**.

## Option A — GitHub Pages (set up)

**Address:** https://dimitrioshaidoulis-netizen.github.io/Illegant-/

* The workflow `.github/workflows/business-os-pages.yml` runs on every push to the default branch
  that changes `business-os/`: type-check → tests → build → pushes the build to the `gh-pages`
  branch. A failing test stops the publish, so a broken build never goes live.
* GitHub Pages serves the `gh-pages` branch. One-time setting (repository owner):
  **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `gh-pages`,
  folder `/ (root)` → Save.**
* Manual publish: **Actions → "Business OS — Publish to GitHub Pages" → Run workflow**.
* The site is public (the app's code; the repository is public anyway). Business data is never
  uploaded — it stays in the browser of each device.

## Option B — Cloudflare Pages (free, works with private repos too)

1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
2. Select the repository and branch.
3. Build settings: **Root directory** `business-os` · **Build command** `npm run build` ·
   **Output directory** `dist`.
4. Deploy. You get `https://<project>.pages.dev`.

## Option C — Netlify Drop (no Git, 2 minutes)

1. Locally: `cd business-os && npm ci && npm run build`.
2. Open <https://app.netlify.com/drop> and drag the `dist` folder onto the page.

## Running locally

```bash
cd business-os
npm ci
npm run dev        # http://localhost:5173 (development)
npm run build && npm run preview   # production build at http://localhost:4173
```

To open it from an iPhone on the same Wi-Fi: `npm run preview -- --host`, then visit
`http://<computer-ip>:4173`. (Over plain HTTP on a LAN the service worker/offline mode is
disabled by the browser; use an HTTPS host for full PWA behaviour.)

## Installing on iPhone

1. Open the HTTPS address in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Launch "Business OS" from the Home Screen. It opens full-screen, works offline after the first
   load, and follows the system light/dark setting (or your choice in Settings).

Tips
* **Back up regularly** (Settings → Export backup). On iPhone the share sheet opens: choose
  **Save to Files** (iCloud Drive) or send it to yourself. Encrypt it if it leaves your device.
* Safari may delete website data that has not been used for several weeks; Home Screen apps are
  treated more favourably, and a recent backup makes this harmless.
* To restore on a new phone: Settings → Restore… → pick the backup file from Files.
* Updating: after a new deploy, close and reopen the app (sometimes twice) to load the new version.
