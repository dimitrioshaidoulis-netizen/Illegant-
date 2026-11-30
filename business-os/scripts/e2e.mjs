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
  await page.getByRole('button', { name: 'Νέα απόφαση' }).click();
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

  // Regression: the sheet's delayed autofocus must not steal focus from a field already in use
  // (it used to redirect typing into the first field). Made deterministic with a fake clock:
  // time is paused, the user focuses a later field, then the clock is advanced past the timer.
  {
    const cctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const cp = await cctx.newPage();
    await cp.clock.install();
    await cp.goto(BASE + '#/');
    await cp.waitForSelector('h1');
    await cp.clock.pauseAt(Date.now() + 60_000);
    await cp.getByRole('button', { name: 'Νέα απόφαση' }).click();
    const cs = cp.locator('.sheet');
    await cs.getByLabel('Επιλογές').focus();
    await cp.clock.runFor(500);
    await cp.keyboard.type('abc');
    const later = await cs.getByLabel('Επιλογές').inputValue();
    const first = await cs.getByLabel('Τι πρέπει να αποφασιστεί', { exact: false }).inputValue();
    ok(later === 'abc' && first === '', `sheet autofocus never steals input from the field being typed in (later="${later}", first="${first}")`);
    await cctx.close();
  }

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

  /* ---------------- Market Intelligence ---------------- */
  await page.goto(BASE + '#/market');
  ok(await vis(page.getByText('Έρευνα αγοράς με τεκμηρίωση')), 'market: empty state explains no data is fetched or invented');
  await page.goto(BASE + '#/market/sources');
  await page.getByRole('button', { name: 'Πηγή', exact: true }).click();
  await fill('Τίτλος', 'ΕΛΣΤΑΤ — Εξαγωγές τροφίμων');
  await sheet.getByLabel('Είδος').selectOption('statistics');
  await fill('Σύνδεσμος', 'javascript:alert(1)');
  await save();
  ok(await vis(sheet.getByText('Μη έγκυρος σύνδεσμος')), 'market: javascript: URL rejected');
  await fill('Σύνδεσμος', 'www.statistics.gr');
  await sheet.getByRole('radiogroup', { name: 'Αξιοπιστία' }).getByRole('radio', { name: '5 από 5' }).click();
  await save();
  await sheetClosed();
  ok(await vis(page.locator('a[href="https://www.statistics.gr/"]')), 'market: bare domain stored as https link');

  await page.goto(BASE + '#/market/industries');
  await page.getByRole('button', { name: 'Κλάδος', exact: true }).click();
  await fill('Κλάδος', 'Ελαιόλαδο');
  await save();
  await page.waitForURL(/#\/market\/industries\/.+/);

  // Three competitors with prices (with VAT): 8, 10, 14 → median 10, quartiles 9 / 12
  for (const [name, pos, threat, price] of [['Άλφα Τρόφιμα', 'budget', '5', '8'], ['Βήτα Delicatessen', 'premium', '3', '14'], ['Γάμμα', 'mid', '4', '10']]) {
    await page.goto(BASE + '#/market/competitors');
    await page.getByRole('button', { name: 'Ανταγωνιστής', exact: true }).click();
    await fill('Επωνυμία', name);
    await sheet.getByLabel('Κλάδος').selectOption({ label: 'Ελαιόλαδο' });
    await sheet.getByLabel('Τοποθέτηση τιμής').selectOption(pos);
    await sheet.getByRole('radiogroup', { name: 'Επίπεδο απειλής' }).getByRole('radio', { name: `${threat} από 5` }).click();
    await save();
    await page.waitForURL(/#\/market\/competitors\/.+/);
    await page.getByRole('button', { name: 'Καταγραφή' }).click();
    await fill('Προϊόν / υπηρεσία', 'Ελαιόλαδο 1L');
    await sheet.getByLabel('Τιμή', { exact: false }).first().fill(price);
    await sheet.getByLabel('Πηγή').selectOption({ label: 'ΕΛΣΤΑΤ — Εξαγωγές τροφίμων' });
    await save();
    await sheetClosed();
  }
  ok(await vis(page.locator('.row', { hasText: 'Ελαιόλαδο 1L' }).getByText('10,00 €')), 'market: price observation recorded');

  await page.goto(BASE + '#/market/prices');
  await page.getByLabel('Η δική μου τιμή').fill('11');
  ok(await vis(page.locator('.kv', { hasText: 'Διάμεσος' }).getByText('10,00 €')), 'market: median of 8/10/14 = 10,00 €');
  ok(await vis(page.locator('.kv', { hasText: 'Κάτω τεταρτημόριο' }).getByText('9,00 €')), 'market: lower quartile 9,00 €');
  ok(await vis(page.locator('.kv', { hasText: 'Άνω τεταρτημόριο' }).getByText('12,00 €')), 'market: upper quartile 12,00 €');
  ok(await vis(page.locator('.kv', { hasText: 'έναντι διαμέσου' }).getByText(/10,0/)), 'market: my price 11 is +10 % vs median');
  ok(await vis(page.getByText(/Στο μεσαίο 50 %/)), 'market: my price band = middle 50 %');
  await page.getByRole('radio', { name: 'Χωρίς ΦΠΑ' }).click();
  ok(await vis(page.locator('.kv', { hasText: 'Διάμεσος' }).getByText('8,06 €')), 'market: net-of-VAT median 10 ÷ 1,24 = 8,06 €');

  // Insights: one sourced trend linked to the opportunity, one unsourced
  await page.goto(BASE + '#/market/insights');
  await page.getByRole('button', { name: 'Νέο', exact: true }).click();
  await sheet.getByRole('radio', { name: 'Τάση' }).click();
  await fill('Τίτλος', 'Άνοδος εξαγωγών ελαιολάδου');
  await sheet.getByLabel('Πηγές').selectOption({ label: 'ΕΛΣΤΑΤ — Εξαγωγές τροφίμων' });
  await sheet.getByLabel('Ευκαιρίες').selectOption({ label: 'Εισαγωγή κεραμικών' });
  await sheet.getByLabel('Ανταγωνιστές').selectOption({ label: 'Γάμμα' });
  await save();
  await sheetClosed();
  await page.getByRole('button', { name: 'Νέο', exact: true }).click();
  await fill('Τίτλος', 'Φήμη για νέο ανταγωνιστή');
  await save();
  await sheetClosed();
  await page.goto(BASE + '#/market');
  ok(await vis(page.locator('.kv', { hasText: 'Τεκμηριωμένα ευρήματα' }).getByText('1 / 2 (50%)')), 'market: evidence quality 1 of 2 sourced');
  ok(await vis(page.locator('.posmap').getByText('Άλφα Τρόφιμα')), 'market: positioning map lists competitors');

  const oppId = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('business-os'); r.onsuccess = () => { const q = r.result.transaction('opportunities').objectStore('opportunities').getAll(); q.onsuccess = () => res(q.result[0].id); }; }));
  await page.goto(BASE + '#/opportunities/' + oppId);
  ok(await vis(page.locator('.section', { hasText: 'Έρευνα αγοράς' }).getByText('Άνοδος εξαγωγών ελαιολάδου')), 'market: linked trend shown on the opportunity');

  // Deleting a cited source warns and unlinks it everywhere
  await page.goto(BASE + '#/market/sources');
  await page.getByRole('button', { name: /ΕΛΣΤΑΤ — Εξαγωγές τροφίμων/ }).click();
  await sheet.getByRole('button', { name: 'Διαγραφή' }).click();
  ok(await vis(page.getByText(/Χρησιμοποιείται σε 4 εγγραφές/)), 'market: delete warns source is used by 4 records');
  await page.locator('.sheet', { hasText: 'Διαγραφή;' }).getByRole('button', { name: 'Διαγραφή' }).click();
  await page.goto(BASE + '#/market');
  ok(await vis(page.locator('.kv', { hasText: 'Τεκμηριωμένα ευρήματα' }).getByText('0 / 2 (0%)')), 'market: after deleting the source, the trend is flagged unsourced');

  /* ---------------- Business Execution ---------------- */
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dayOffset = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  await page.goto(BASE + '#/execution');
  ok(await vis(page.getByText('Από τη στρατηγική στην καθημερινή δουλειά')), 'execution: onboarding when empty');

  // Objective with a key result 0 → 3000, currently 750 → 25 %
  await page.goto(BASE + '#/execution/objectives');
  await page.getByRole('button', { name: 'Στόχος', exact: true }).click();
  await fill('Στόχος', 'Κερδοφορία e-shop');
  await sheet.getByRole('button', { name: 'Μέτρηση', exact: true }).click();
  await sheet.getByLabel('Μέτρηση 1').fill('Μηνιαίο κέρδος');
  await sheet.getByLabel('Μονάδα').fill('€');
  await sheet.getByLabel('Στόχος', { exact: true }).fill('3.000');
  await sheet.getByLabel('Τρέχουσα').fill('750');
  await save();
  await page.waitForURL(/#\/execution\/objectives\/.+/);
  ok(await vis(page.locator('.kr-row .progress-num').getByText('25%')), 'execution: key result 750 of 0→3.000 (typed Greek-style) = 25 %');

  // Project under the objective: started 10 days ago, due in 10 days (50 % of time elapsed), budget 1000
  await page.getByRole('button', { name: 'Έργο', exact: true }).click();
  await fill('Έργο', 'Νέο e-shop');
  await sheet.getByLabel('Κατάσταση').selectOption('active');
  await sheet.getByLabel('Έναρξη').fill(dayOffset(-10));
  await sheet.getByLabel('Προθεσμία').fill(dayOffset(10));
  await sheet.getByLabel('Προϋπολογισμός').fill('1000');
  await save();
  await sheetClosed();
  await page.getByRole('link', { name: /Νέο e-shop/ }).click();
  await page.waitForURL(/#\/execution\/projects\/.+/);
  for (const t of ['Φωτογραφίες προϊόντων', 'Πάροχος πληρωμών', 'Όροι χρήσης', 'Δοκιμαστική παραγγελία']) {
    await page.getByLabel('Νέα εργασία στο έργο…').fill(t);
    await page.keyboard.press('Enter');
    await vis(page.locator('.row', { hasText: t }));
  }
  await page.getByRole('button', { name: 'Ολοκλήρωση: Φωτογραφίες προϊόντων' }).click();
  ok(await vis(page.locator('.stat', { hasText: 'Πρόοδος' }).getByText('25%')), 'execution: 1 of 4 tasks = 25 %');
  ok(await vis(page.locator('.stat', { hasText: 'Χρονοδιάγραμμα' }).getByText('Σε κίνδυνο')), 'execution: 25 % with 50 % of time elapsed → at risk');
  await page.getByRole('button', { name: 'Ολοκλήρωση: Πάροχος πληρωμών' }).click();
  ok(await vis(page.locator('.stat', { hasText: 'Χρονοδιάγραμμα' }).getByText('Εντός πλάνου')), 'execution: 50 % at 50 % of time → on track');

  // Expense linked to the project counts against the budget
  await page.getByRole('button', { name: 'Έξοδο', exact: true }).click();
  await fill('Ποσό', '250');
  await save();
  await sheetClosed();
  ok(await vis(page.locator('.stat', { hasText: 'Προϋπολογισμός' }).getByText('25%')), 'execution: 250 of 1000 budget = 25 % used');

  // Objective progress follows the key result
  await page.getByRole('link', { name: 'Κερδοφορία e-shop' }).click();
  await page.getByLabel('Τρέχουσα τιμή: Μηνιαίο κέρδος').fill('1500');
  await page.getByRole('button', { name: 'OK' }).click();
  ok(await vis(page.locator('.kr-row .progress-num').getByText('50%')), 'execution: key result updated inline to 50 %');

  // Decision journal: decide with expected outcome, review due today, review it
  await page.goto(BASE + '#/execution/decisions');
  await page.locator('.toolbar').getByRole('button', { name: 'Απόφαση', exact: true }).click();
  await fill('Τι πρέπει να αποφασιστεί', 'Πλατφόρμα e-shop');
  await fill('Αναμενόμενο αποτέλεσμα', 'Λειτουργία σε 3 εβδομάδες');
  await sheet.getByLabel('Έργο').selectOption({ label: 'Νέο e-shop' });
  await save();
  await sheetClosed();
  await page.locator('.row', { hasText: 'Πλατφόρμα e-shop' }).getByRole('button', { name: 'Απόφαση' }).click();
  await fill('Τι αποφασίστηκε και γιατί', 'Επιλέχθηκε η πλατφόρμα Α');
  await sheet.getByLabel('Επανεξέταση στις').fill(dayOffset(0));
  await sheet.getByRole('button', { name: 'Καταγραφή' }).click();
  await sheetClosed();
  await page.goto(BASE + '#/');
  const due = page.locator('.section').filter({ has: page.locator('h2', { hasText: /^Αποφάσεις$/ }) }).locator('.row', { hasText: 'Πλατφόρμα e-shop' });
  ok(await vis(due.getByRole('button', { name: 'Επανεξέταση', exact: true })), 'execution: decision due for review appears in the Command Center');
  await due.getByRole('button', { name: 'Επανεξέταση', exact: true }).click();
  ok(await vis(sheet.getByText('Λειτουργία σε 3 εβδομάδες')), 'execution: review shows the expected outcome recorded before deciding');
  await fill('Τι έγινε τελικά', 'Άνοιξε σε 4 εβδομάδες· υποτίμησα τις πληρωμές');
  await sheet.getByRole('button', { name: 'Ολοκλήρωση επανεξέτασης' }).click();
  await sheetClosed();
  ok(await countIs(due, 0), 'execution: reviewed decision leaves the due list');

  // Command Center quick task
  await page.getByLabel('Εργασία για σήμερα…').fill('Τηλεφώνημα λογιστή');
  await page.keyboard.press('Enter');
  ok(await vis(page.locator('.row', { hasText: 'Τηλεφώνημα λογιστή' })), 'execution: quick task from the Command Center');

  // Weekly review: facts computed, focus lines become priorities
  await page.locator('.section', { hasText: 'Εβδομαδιαία ανασκόπηση' }).getByRole('button', { name: 'Έναρξη' }).click();
  ok(await vis(sheet.locator('.kv', { hasText: 'Εργασίες που ολοκληρώθηκαν' }).getByText('2', { exact: true })), 'execution: weekly facts count the 2 tasks completed');
  await fill('Τι πήγε καλά', 'Πρόοδος στο e-shop');
  await fill('Εστίαση επόμενης εβδομάδας', '- Έναρξη πωλήσεων\n- Τιμοκατάλογος χονδρικής');
  await save();
  await sheetClosed();
  ok(await vis(page.locator('.section', { hasText: 'Προτεραιότητες' }).getByText('Τιμοκατάλογος χονδρικής')), 'execution: review focus lines became weekly priorities');
  ok(await vis(page.getByText('Ολοκληρώθηκε για αυτή την εβδομάδα')), 'execution: Command Center shows this week reviewed');

  /* ---------------- persistence ---------------- */
  await page.goto(BASE + '#/');
  await page.reload();
  await page.waitForSelector('h1');
  ok(await vis(page.getByText('Μίσθωση αποθήκης;').first()), 'data persists after reload (IndexedDB)');

  /* ---------------- CSV export ---------------- */
  await page.goto(BASE + '#/finance/transactions');
  await page.locator('.list .row').first().waitFor();
  const txCount = await page.locator('.list .row').count(); // 3 from finance + 1 project expense
  const [csvDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Εξαγωγή CSV' }).click()]);
  const csv = readFileSync(await csvDl.path(), 'utf8');
  ok(csv.startsWith('﻿id;createdAt') && csv.includes('1250,5'), 'CSV export (Greek Excel dialect) contains data');

  /* ---------------- CSV import (re-import of the export updates, not duplicates) ---------------- */
  mkdirSync('e2e-shots', { recursive: true });
  await csvDl.saveAs('e2e-shots/transactions.csv');
  await page.goto(BASE + '#/settings');
  await page.locator('input[type=file][accept*="csv"]').setInputFiles('e2e-shots/transactions.csv');
  ok(await vis(page.locator('.sheet .kv', { hasText: 'Έγκυρες γραμμές' }).getByText(String(txCount), { exact: true })), `CSV import preview: ${txCount} valid rows`);
  await page.locator('.sheet').getByRole('button', { name: `Εισαγωγή ${txCount}` }).click();
  await page.getByText(`Εισαγωγή: 0 νέες, ${txCount} ενημερώσεις`).first().waitFor();
  ok(true, 'CSV re-import updates existing records by id');

  /* ---------------- backup → erase → restore ---------------- */
  await page.goto(BASE + '#/settings');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Εξαγωγή αντιγράφου (JSON)' }).click()]);
  mkdirSync('e2e-shots', { recursive: true });
  const backupPath = 'e2e-shots/backup.json';
  await dl.saveAs(backupPath);
  const backup = JSON.parse(readFileSync(backupPath, 'utf8'));
  ok(backup.app === 'business-os' && backup.data.transactions.length === txCount, `backup file contains all ${txCount} transactions`);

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
  ok(await countIs(page.locator('.list .row'), txCount), `restore brings back all ${txCount} transactions`);
  await page.reload();
  await page.waitForSelector('h1');
  ok(await countIs(page.locator('.list .row'), txCount), 'restored data persists after reload');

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
  const routes = ['', 'opportunities', 'finance', 'finance/tools/cashflow', 'deals', 'contacts', 'settings', 'roadmap', 'market', 'market/industries', 'market/competitors', 'market/prices', 'market/insights', 'market/sources', 'execution', 'execution/tasks', 'execution/projects', 'execution/objectives', 'execution/decisions', 'execution/reviews', 'more'];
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
    const compId = backup.data.competitors[0].id;
    const indId = backup.data.industries[0].id;
    const projId = backup.data.projects[0].id;
    const objId = backup.data.objectives[0].id;
    for (const r of [...routes, `deals/${dealId}`, `opportunities/${oppId}`, `contacts/${contactId}`, `market/competitors/${compId}`, `market/industries/${indId}`, `execution/projects/${projId}`, `execution/objectives/${objId}`]) {
      await m.goto(BASE + '#/' + r);
      await m.waitForTimeout(350);
      const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      ok(overflow <= 0, `[phone ${scheme}] /${r} has no horizontal overflow (${overflow}px)`);
      if (SHOTS && (scheme === 'light' || ['', 'deals/' + dealId, 'finance'].includes(r))) await m.screenshot({ path: `e2e-shots/phone-${scheme}-${r.replace(/\//g, '_').slice(0, 24) || 'home'}.png` });
    }
    // Tab bar: 4 configurable modules + «Περισσότερα»
    if (scheme === 'light') {
      ok((await m.locator('.tabbar a').count()) === 5, '[phone] tab bar has 4 modules + More');
      await m.goto(BASE + '#/more');
      ok(await vis(m.locator('.row', { hasText: 'Αγορά & Ανταγωνισμός' })), '[phone] More page lists modules not in the tab bar');
      await m.goto(BASE + '#/settings');
      await m.getByLabel('Θέση 2').selectOption('/market');
      ok(await vis(m.locator('.tabbar').getByText('Αγορά')), '[phone] tab bar follows the chosen modules');
      await m.getByRole('button', { name: 'Προεπιλογές' }).first().click();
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
