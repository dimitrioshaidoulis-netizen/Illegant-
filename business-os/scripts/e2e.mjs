// End-to-end smoke test against the production build, using the pre-installed Playwright Chromium.
//   npm run build && npm run e2e          (add --shots to save screenshots into e2e-shots/)
// Covers: data entry in every implemented module, persistence across reload, JSON backup →
// erase → restore, CSV export, no console errors, and no horizontal overflow at phone width.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const SHOTS = process.argv.includes('--shots');
const PORT = 4179;
const BASE = `http://localhost:${PORT}/`;
if (SHOTS) mkdirSync('e2e-shots', { recursive: true });

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('preview server timeout')), 15000);
  server.stdout.on('data', (d) => String(d).includes(String(PORT)) && (clearTimeout(t), resolve()));
});

let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? '✓' : '✗'} ${msg}`);
  if (!cond) failures++;
};

const countIs = async (loc, n) => {
  for (let i = 0; i < 50; i++) {
    if ((await loc.count()) === n) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};
const vis = (loc) => loc.first().waitFor({ timeout: 5000 }).then(() => true, () => false);
const browser = await chromium.launch();
try {
  /* ---------------- desktop: data entry ---------------- */
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true, locale: 'el-GR' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(BASE);
  await page.waitForSelector('h1');
  ok(await vis(page.getByText('Ξεκινήστε με τα δικά σας δεδομένα').first()), 'empty state shows onboarding, no fake data');

  const sheet = page.locator('.sheet');
  const fill = (label, value) => sheet.getByLabel(label, { exact: false }).first().fill(value);
  const save = () => sheet.getByRole('button', { name: 'Αποθήκευση' }).click();
  const sheetClosed = () => sheet.waitFor({ state: 'detached' });

  // Priority + decision
  await page.getByRole('button', { name: 'Νέα' }).first().click();
  await fill('Τίτλος', 'Κλείσιμο συμφωνίας με προμηθευτή');
  await sheet.getByRole('radio', { name: 'Σήμερα' }).click();
  await save();
  await sheetClosed();
  await page.getByRole('button', { name: 'Νέα' }).nth(1).click();
  await fill('Τι πρέπει να αποφασιστεί', 'Μίσθωση αποθήκης;');
  await save();
  await sheetClosed();
  ok(await vis(page.getByText('Μίσθωση αποθήκης;').first()), 'decision created');

  // Typing in a later field must not lose focus on re-render
  await page.getByRole('button', { name: 'Νέα' }).first().click();
  await sheet.getByLabel('Σημειώσεις').click();
  await page.keyboard.type('abc', { delay: 30 });
  await page.waitForTimeout(150);
  await page.keyboard.type('d');
  ok((await sheet.getByLabel('Σημειώσεις').inputValue()) === 'abcd', 'focus stays in the field being typed into');
  await sheet.getByRole('button', { name: 'Άκυρο' }).click();

  // Validation: empty title must be rejected with a field error
  await page.getByRole('button', { name: 'Νέα' }).first().click();
  await save();
  ok(await vis(sheet.locator('.field-error').first()), 'validation error shown for empty required field');
  await sheet.getByRole('button', { name: 'Άκυρο' }).click();

  // Transactions (Greek number format)
  await page.goto(BASE + '#/finance/transactions');
  for (const [kind, amount, cat] of [['Έσοδο', '1.250,50', 'Πωλήσεις'], ['Έξοδο', '400', 'Ενοίκιο'], ['Έξοδο', '99,90', 'Λογισμικό']]) {
    await page.getByRole('button', { name: 'Κίνηση', exact: true }).click();
    await sheet.getByRole('radio', { name: kind }).click();
    await fill('Ποσό', amount);
    await fill('Κατηγορία', cat);
    await save();
    await sheetClosed();
  }
  ok(await countIs(page.locator('.list .row'), 3), '3 transactions listed');
  ok(await vis(page.getByText('Καθαρό 750,60 €').first()), 'ledger footer: 1250.50 − 400 − 99.90 = 750.60');

  // Overview totals
  await page.goto(BASE + '#/finance');
  ok(await vis(page.locator('.stat', { hasText: 'Καθαρό αποτέλεσμα' }).getByText('750,60 €')), 'overview net result');

  // Break-even calculator + save
  await page.goto(BASE + '#/finance/tools/breakeven');
  await page.getByLabel('Σταθερά κόστη περιόδου').fill('10000');
  await page.getByLabel('Τιμή πώλησης / μον.').fill('50');
  await page.getByLabel('Μεταβλητό κόστος / μον.').fill('30');
  ok(await vis(page.locator('.kv', { hasText: 'Νεκρό σημείο (μονάδες)' }).getByText('500 μον.')), 'break-even = 500 units');
  await page.getByRole('button', { name: 'Αποθήκευση ως…' }).click();
  await fill('Όνομα', 'Κατάστημα — βασικό');
  await sheet.getByRole('button', { name: 'Αποθήκευση' }).click();
  await sheetClosed();
  ok(await vis(page.getByText('Κατάστημα — βασικό').first()), 'calculation saved');

  // Opportunity
  await page.goto(BASE + '#/opportunities');
  await page.getByRole('button', { name: 'Νέα', exact: true }).click();
  await fill('Τίτλος', 'Εισαγωγή κεραμικών');
  await sheet.getByRole('radiogroup', { name: 'Ζήτηση αγοράς' }).getByRole('radio', { name: '5 από 5' }).click();
  await fill('Απαιτούμενο κεφάλαιο', '12000');
  await fill('Μηνιαία έσοδα', '5000');
  await fill('Καθαρό περιθώριο', '20');
  await save();
  await page.waitForURL(/#\/opportunities\/.+/);
  ok(await vis(page.locator('.kv', { hasText: 'Απόσβεση κεφαλαίου' }).getByText('12 μήνες')), 'opportunity payback 12 months');
  ok(await page.locator('.score-hero .dial-num').textContent() === '59', 'opportunity score 59 = 100×(3×1 + 13×0.5)÷16');

  // Contact + interaction + follow-up
  await page.goto(BASE + '#/contacts');
  await page.getByRole('button', { name: 'Νέα επαφή' }).first().click();
  await fill('Ονοματεπώνυμο', 'Γιώργος Παπαδόπουλος');
  await sheet.getByLabel('Κατηγορία').selectOption('supplier');
  await fill('Email', 'gp@example.gr');
  await save();
  await page.waitForURL(/#\/contacts\/.+/);
  await page.getByRole('button', { name: 'Επικοινωνία' }).click();
  await fill('Τι συζητήθηκε', 'Τιμές για 2 παλέτες');
  await save();
  await sheetClosed();
  await page.getByRole('button', { name: 'Υπενθύμιση' }).click();
  await fill('Ενέργεια', 'Αποστολή προσφοράς');
  await sheet.getByRole('button', { name: 'Αύριο' }).click();
  await save();
  await sheetClosed();
  ok(await vis(page.getByText('Τιμές για 2 παλέτες').first()), 'interaction logged');

  // Deal
  await page.goto(BASE + '#/deals');
  await page.getByRole('button', { name: 'Νέα', exact: true }).click();
  await fill('Τίτλος', 'Ελαιόλαδο προς Γερμανία');
  await sheet.getByLabel('Ποσότητα').fill('100');
  await fill('Τιμή αγοράς / μον.', '8');
  await fill('Τιμή πώλησης / μον.', '12');
  await fill('Μεταφορικά', '150');
  await sheet.getByRole('button', { name: 'Πρόσθετο έξοδο' }).click();
  await fill('Έξοδο 1', 'Τελωνείο');
  await sheet.locator('.expense-row').getByLabel('Ποσό').fill('50');
  await sheet.getByLabel('Ποσοστό προμήθειας').fill('5');
  await sheet.getByLabel('Προμηθευτής').selectOption({ label: 'Γιώργος Παπαδόπουλος' });
  await save();
  await page.waitForURL(/#\/deals\/.+/);
  ok(await vis(page.locator('.stat', { hasText: 'Καθαρό κέρδος' }).getByText('140,00 €')), 'deal net profit 140,00 € (1200 − 800 − 150 − 50 − 60)');
  ok(await vis(page.locator('.stat', { hasText: 'Νεκρό σημείο' }).getByText('10,53 €')), 'deal break-even price 10,53 €');

  // Command Center aggregates
  await page.goto(BASE + '#/');
  ok(await vis(page.locator('.stat', { hasText: 'Ανοιχτές συμφωνίες' }).getByText('140,00 €')), 'command center pipeline profit');
  ok(await vis(page.getByText('Αποστολή προσφοράς').first()), 'follow-up surfaces in command center');

  /* ---------------- persistence ---------------- */
  await page.reload();
  await page.waitForSelector('h1');
  ok(await vis(page.getByText('Μίσθωση αποθήκης;').first()), 'data persists after reload (IndexedDB)');

  /* ---------------- CSV export ---------------- */
  await page.goto(BASE + '#/finance/transactions');
  const [csvDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Εξαγωγή CSV' }).click()]);
  const csv = readFileSync(await csvDl.path(), 'utf8');
  ok(csv.startsWith('﻿id;createdAt') && csv.includes('1250,5'), 'CSV export (Greek Excel dialect) contains data');

  /* ---------------- CSV import (re-import of the export updates, not duplicates) ---------------- */
  mkdirSync('e2e-shots', { recursive: true });
  await csvDl.saveAs('e2e-shots/transactions.csv');
  await page.goto(BASE + '#/settings');
  await page.locator('input[type=file][accept*="csv"]').setInputFiles('e2e-shots/transactions.csv');
  ok(await vis(page.locator('.sheet .kv', { hasText: 'Έγκυρες γραμμές' }).getByText('3')), 'CSV import preview: 3 valid rows');
  await page.locator('.sheet').getByRole('button', { name: /Εισαγωγή 3/ }).click();
  await page.getByText('Εισαγωγή: 0 νέες, 3 ενημερώσεις').first().waitFor();
  ok(true, 'CSV re-import updates existing records by id');

  /* ---------------- backup → erase → restore ---------------- */
  await page.goto(BASE + '#/settings');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Εξαγωγή αντιγράφου (JSON)' }).click()]);
  mkdirSync('e2e-shots', { recursive: true });
  const backupPath = 'e2e-shots/backup.json';
  await dl.saveAs(backupPath);
  const backup = JSON.parse(readFileSync(backupPath, 'utf8'));
  ok(backup.app === 'business-os' && backup.data.transactions.length === 3, 'backup file contains all transactions');

  await page.getByRole('button', { name: 'Διαγραφή όλων των δεδομένων' }).click();
  await sheet.getByRole('button', { name: 'Συνέχεια' }).click();
  await page.locator('.sheet', { hasText: 'Σίγουρα;' }).getByRole('button', { name: 'Οριστική διαγραφή' }).click();
  await page.getByText('Όλα τα δεδομένα διαγράφηκαν').waitFor();
  await page.goto(BASE + '#/finance/transactions');
  ok(await countIs(page.locator('.list .row'), 0), 'all data erased');

  await page.goto(BASE + '#/settings');
  await page.locator('input[type=file][accept*="json"]').setInputFiles(backupPath);
  await sheet.getByRole('radio', { name: 'Αντικατάσταση' }).click();
  await sheet.getByRole('button', { name: 'Επαναφορά' }).click();
  await page.locator('.sheet', { hasText: 'Αντικατάσταση όλων;' }).getByRole('button', { name: 'Αντικατάσταση' }).click();
  await page.getByText(/Επαναφορά ολοκληρώθηκε/).waitFor();
  await page.goto(BASE + '#/finance/transactions');
  ok(await countIs(page.locator('.list .row'), 3), 'restore brings back the 3 transactions');
  await page.reload();
  await page.waitForSelector('h1');
  ok(await countIs(page.locator('.list .row'), 3), 'restored data persists after reload');

  /* ---------------- encrypted backup round-trip ---------------- */
  await page.goto(BASE + '#/settings');
  await page.getByLabel('Κρυπτογράφηση με κωδικό').check();
  await page.getByLabel('Κωδικός', { exact: true }).fill('correct horse 42');
  await page.getByLabel('Επανάληψη').fill('correct horse 42');
  const [edl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Εξαγωγή αντιγράφου (JSON)' }).click()]);
  const encPath = await edl.path();
  const enc = readFileSync(encPath, 'utf8');
  ok(enc.includes('"encrypted":true') && !enc.includes('Παπαδόπουλος'), 'encrypted backup hides content');
  await page.locator('input[type=file][accept*="json"]').setInputFiles(encPath);
  await page.locator('.sheet').getByLabel('Κωδικός').fill('wrong password');
  await page.locator('.sheet').getByRole('button', { name: 'Συνέχεια' }).click();
  ok(await page.getByText('Λάθος κωδικός ή κατεστραμμένο αρχείο.').first().waitFor({ timeout: 10000 }).then(() => true, () => false), 'wrong passphrase rejected');
  await page.locator('.sheet').getByLabel('Κωδικός').fill('correct horse 42');
  await page.locator('.sheet').getByRole('button', { name: 'Συνέχεια' }).click();
  await page.locator('.sheet', { hasText: 'Επαναφορά αντιγράφου' }).waitFor();
  ok(await vis(page.locator('.sheet .kv', { hasText: 'Επαφές' }).getByText('1')), 'encrypted backup decrypts and parses');
  await page.locator('.sheet').getByRole('button', { name: 'Άκυρο' }).click();

  ok(errors.length === 0, `no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);

  /* ---------------- offline (service worker) ---------------- */
  await page.goto(BASE + '#/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(500);
  await ctx.setOffline(true);
  await page.reload();
  ok(await vis(page.getByText('Μίσθωση αποθήκης;')), 'app loads offline with data (service worker + IndexedDB)');
  await ctx.setOffline(false);

  /* ---------------- desktop screenshots ---------------- */
  const routes = ['', 'opportunities', 'finance', 'finance/tools/cashflow', 'deals', 'contacts', 'settings', 'roadmap'];
  if (SHOTS) {
    for (const r of routes.slice(0, 3)) {
      await page.goto(BASE + '#/' + r);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `e2e-shots/desktop-${r.replace(/\//g, '_') || 'home'}.png` });
    }
  }
  const state = await ctx.storageState();
  await ctx.close();

  /* ---------------- phone: layout checks ---------------- */
  for (const scheme of ['light', 'dark']) {
    const mctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: scheme, storageState: state, deviceScaleFactor: SHOTS ? 2 : 1 });
    const m = await mctx.newPage();
    // IndexedDB is not part of storageState; re-seed by restoring the backup on this origin.
    await m.goto(BASE + '#/settings');
    await m.waitForSelector('h1');
    await m.locator('input[type=file][accept*="json"]').setInputFiles(backupPath);
    await m.locator('.sheet').getByRole('button', { name: 'Επαναφορά' }).click();
    await m.getByText(/Επαναφορά ολοκληρώθηκε/).waitFor();
    const dealId = backup.data.deals[0].id;
    const oppId = backup.data.opportunities[0].id;
    const contactId = backup.data.contacts[0].id;
    for (const r of [...routes, `deals/${dealId}`, `opportunities/${oppId}`, `contacts/${contactId}`]) {
      await m.goto(BASE + '#/' + r);
      await m.waitForTimeout(350);
      const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      ok(overflow <= 0, `[phone ${scheme}] /${r} has no horizontal overflow (${overflow}px)`);
      if (SHOTS && (scheme === 'light' || ['', 'deals/' + dealId, 'finance'].includes(r))) await m.screenshot({ path: `e2e-shots/phone-${scheme}-${r.replace(/\//g, '_').slice(0, 24) || 'home'}.png` });
    }
    // Bottom sheet fits the phone
    await m.goto(BASE + '#/deals');
    await m.getByRole('button', { name: 'Νέα', exact: true }).click();
    await m.waitForTimeout(500);
    const box = await m.locator('.sheet').boundingBox();
    ok(box && box.width <= 390 && box.y >= 0, `[phone ${scheme}] form sheet fits the screen`);
    if (SHOTS && scheme === 'light') await m.screenshot({ path: 'e2e-shots/phone-light-deal-form.png' });
    await mctx.close();
  }
} catch (e) {
  console.error(e);
  failures++;
} finally {
  await browser.close();
  server.kill();
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll e2e checks passed');
process.exit(failures ? 1 : 0);
