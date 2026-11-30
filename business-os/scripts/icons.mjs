// Renders PNG app icons from public/icons/icon.svg using the pre-installed Playwright Chromium.
// Run once after changing the SVG: npm run icons
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const svg = readFileSync(new URL('../public/icons/icon.svg', import.meta.url), 'utf8');
const out = (n) => new URL(`../public/icons/${n}`, import.meta.url);
const browser = await chromium.launch();
const page = await browser.newPage();
async function render(size, name, { inset = 0, square = false } = {}) {
  await page.setViewportSize({ width: size, height: size });
  const body = square
    ? `<div style="width:${size}px;height:${size}px;background:#121214;display:grid;place-items:center"><div style="width:${size * (1 - inset)}px;height:${size * (1 - inset)}px">${svg.replace('rx="112"', 'rx="0"')}</div></div>`
    : `<div style="width:${size}px;height:${size}px">${svg}</div>`;
  await page.setContent(`<html><body style="margin:0;background:transparent">${body}</body></html><style>svg{width:100%;height:100%;display:block}</style>`);
  writeFileSync(out(name), await page.screenshot({ omitBackground: !square, clip: { x: 0, y: 0, width: size, height: size } }));
}
await render(192, 'icon-192.png');
await render(512, 'icon-512.png');
await render(512, 'icon-maskable-512.png', { inset: 0.2, square: true });
await render(180, 'apple-touch-icon.png', { square: true }); // iOS applies its own mask; no transparency
await browser.close();
console.log('icons written');
