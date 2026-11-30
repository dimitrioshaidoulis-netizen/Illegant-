import { useEffect, useRef, useState } from 'react';
import { useSettings, useStoreVersion } from '../../app/hooks';
import { downloadFile, exportCsv, numStr } from '../../app/actions';
import { DEFAULT_SETTINGS, store } from '../../core/store';
import { CURRENCIES, formatNumber, isCurrencyCode, parseNumber } from '../../core/money';
import { formatDateTime } from '../../core/util';
import { backupFilename, buildBackup, decryptBackup, encryptBackup, isEncrypted, parseBackup, restore, type ParsedBackup } from '../../core/backup';
import { fromCsv, type CsvDialect, type CsvImportResult } from '../../core/csv';
import { COLLECTIONS, DEFAULT_MOBILE_TABS, type CollectionName, type ThemePreference } from '../../core/types';
import { NAV } from '../../app/nav';
import { CRITERIA, DEFAULT_WEIGHTS } from '../../finance/scoring';
import { Button, CurrencySelect, KV, NumberInput, PageHeader, Section, Segmented, Select, Sheet, TextInput, confirmAction, toast, toastError } from '../../ui/primitives';
import { Icon } from '../../ui/icons';
import { COLLECTION_LABEL, CRITERIA_LABELS } from '../../ui/labels';

export function SettingsPage() {
  useStoreVersion();
  const s = useSettings();
  return (
    <div className="page">
      <PageHeader title="Ρυθμίσεις & Δεδομένα" subtitle="Όλα τα δεδομένα αποθηκεύονται μόνο σε αυτή τη συσκευή." />
      <div className="grid-2">
        <div className="stack">
          <Section title="Εμφάνιση">
            <div className="pad">
              <Segmented<ThemePreference> label="Θέμα" value={s.theme} onChange={(theme) => store.updateSettings({ theme }).catch(toastError)} options={[{ value: 'system', label: 'Αυτόματο' }, { value: 'light', label: 'Φωτεινό' }, { value: 'dark', label: 'Σκοτεινό' }]} />
            </div>
          </Section>
          <TabsSection />
          <BackupSection />
          <CsvSection />
        </div>
        <div className="stack">
          <CurrencySection />
          <WeightsSection />
          <StorageSection />
        </div>
      </div>
    </div>
  );
}

/* ---------------- Phone tab bar ---------------- */

function TabsSection() {
  const { mobileTabs } = useSettings();
  const change = (slot: number, path: string) => {
    const next = [...mobileTabs];
    const other = next.indexOf(path);
    if (other >= 0) next[other] = next[slot]; // swap so the four stay distinct
    next[slot] = path;
    store.updateSettings({ mobileTabs: next }).catch(toastError);
  };
  return (
    <Section title="Γραμμή καρτελών (κινητό)" footnote="Τέσσερις ενότητες στη γραμμή καρτελών του τηλεφώνου· όλες οι υπόλοιπες βρίσκονται στο «Περισσότερα».">
      <div className="pad form">
        <div className="weights-grid">
          {mobileTabs.map((p, i) => (
            <Select key={i} label={`Θέση ${i + 1}`} value={p} onChange={(x) => change(i, x)} options={NAV.map((n) => ({ value: n.path, label: n.label }))} />
          ))}
        </div>
        <div className="btn-row"><Button variant="plain" onClick={() => store.updateSettings({ mobileTabs: [...DEFAULT_MOBILE_TABS] }).catch(toastError)}>Προεπιλογές</Button></div>
      </div>
    </Section>
  );
}

/* ---------------- Backup & restore ---------------- */

function BackupSection() {
  const s = useSettings();
  const [encrypt, setEncrypt] = useState(false);
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ parsed: ParsedBackup; name: string } | null>(null);
  const [needPass, setNeedPass] = useState<{ raw: unknown; name: string } | null>(null);

  const doExport = async () => {
    if (encrypt && pass.length < 8) return toast('Ο κωδικός πρέπει να έχει τουλάχιστον 8 χαρακτήρες', 'error');
    if (encrypt && pass !== pass2) return toast('Οι κωδικοί δεν ταιριάζουν', 'error');
    setBusy(true);
    try {
      const backup = buildBackup(store);
      const out = encrypt ? await encryptBackup(backup, pass) : backup;
      await downloadFile(backupFilename(new Date(), encrypt), JSON.stringify(out, null, encrypt ? 0 : 1), 'application/json');
      await store.updateSettings({ lastBackupAt: new Date().toISOString() });
      toast('Το αντίγραφο ασφαλείας δημιουργήθηκε');
      setPass('');
      setPass2('');
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > 50 * 1024 * 1024) throw new Error('Το αρχείο είναι πολύ μεγάλο (>50 MB).');
      const raw = JSON.parse(await file.text());
      if (isEncrypted(raw)) setNeedPass({ raw, name: file.name });
      else setPending({ parsed: parseBackup(raw), name: file.name });
    } catch (e) {
      toastError(e instanceof SyntaxError ? new Error('Το αρχείο δεν είναι έγκυρο JSON.') : e);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <Section title="Αντίγραφα ασφαλείας" footnote={s.lastBackupAt ? `Τελευταίο αντίγραφο: ${formatDateTime(s.lastBackupAt)}` : 'Δεν έχει δημιουργηθεί ακόμη αντίγραφο. Κρατάτε αντίγραφα τακτικά — τα δεδομένα υπάρχουν μόνο σε αυτή τη συσκευή.'}>
      <div className="pad form">
        <label className="check-label"><input type="checkbox" checked={encrypt} onChange={(e) => setEncrypt(e.target.checked)} /> Κρυπτογράφηση με κωδικό (AES-256)</label>
        {encrypt && (
          <div className="form-row">
            <TextInput label="Κωδικός" type="password" autoComplete="new-password" value={pass} onChange={setPass} hint="Τουλάχιστον 8 χαρακτήρες. Δεν ανακτάται αν χαθεί." />
            <TextInput label="Επανάληψη" type="password" autoComplete="new-password" value={pass2} onChange={setPass2} />
          </div>
        )}
        <div className="btn-row">
          <Button variant="primary" icon="download" disabled={busy} onClick={doExport}>{busy ? 'Δημιουργία…' : 'Εξαγωγή αντιγράφου (JSON)'}</Button>
          <Button icon="upload" onClick={() => fileRef.current?.click()}>Επαναφορά…</Button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
      </div>
      {needPass && <DecryptSheet name={needPass.name} onCancel={() => setNeedPass(null)} onDecrypt={async (p) => {
        const raw = await decryptBackup(needPass.raw as never, p);
        setPending({ parsed: parseBackup(raw), name: needPass.name });
        setNeedPass(null);
      }} />}
      {pending && <RestoreSheet {...pending} onClose={() => setPending(null)} />}
    </Section>
  );
}

function DecryptSheet({ name, onCancel, onDecrypt }: { name: string; onCancel: () => void; onDecrypt: (p: string) => Promise<void> }) {
  const [p, setP] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await onDecrypt(p);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open onClose={onCancel} title="Κρυπτογραφημένο αντίγραφο" footer={<><Button onClick={onCancel}>Άκυρο</Button><Button variant="primary" disabled={busy || !p} onClick={go}>{busy ? 'Αποκρυπτογράφηση…' : 'Συνέχεια'}</Button></>}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <p className="muted">{name}</p>
        <TextInput label="Κωδικός" type="password" autoComplete="current-password" value={p} onChange={setP} />
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

function RestoreSheet({ parsed, name, onClose }: { parsed: ParsedBackup; name: string; onClose: () => void }) {
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [busy, setBusy] = useState(false);
  const total = Object.values(parsed.counts).reduce((a, b) => a + b, 0);
  const go = async () => {
    if (mode === 'replace') {
      const ok = await confirmAction({ title: 'Αντικατάσταση όλων;', text: 'Όλα τα τρέχοντα δεδομένα και οι ρυθμίσεις θα αντικατασταθούν από το αντίγραφο. Συνιστάται να εξαγάγετε πρώτα αντίγραφο της τρέχουσας κατάστασης.', confirm: 'Αντικατάσταση' });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await restore(store, parsed, mode);
      toast(`Επαναφορά ολοκληρώθηκε (${total} εγγραφές)`);
      onClose();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open onClose={onClose} title="Επαναφορά αντιγράφου" footer={<><Button onClick={onClose}>Άκυρο</Button><Button variant={mode === 'replace' ? 'danger' : 'primary'} disabled={busy} onClick={go}>{busy ? 'Επαναφορά…' : 'Επαναφορά'}</Button></>}>
      <p className="muted">{name}{parsed.backup.exportedAt && ` · ${formatDateTime(parsed.backup.exportedAt)}`}</p>
      <div className="kv-list">
        {COLLECTIONS.filter((c) => parsed.counts[c] > 0).map((c) => <KV key={c} k={COLLECTION_LABEL[c]} v={parsed.counts[c]} />)}
        <KV k="Σύνολο" v={total} strong />
      </div>
      {parsed.rejected.length > 0 && (
        <div className="callout callout-warn"><Icon name="alert" size={16} /><div>{parsed.rejected.length} εγγραφές απορρίφθηκαν ως μη έγκυρες και δεν θα εισαχθούν.<ul className="small">{parsed.rejected.slice(0, 5).map((r, i) => <li key={i}>{COLLECTION_LABEL[r.collection]} #{r.index + 1}: {r.reason}</li>)}</ul></div></div>
      )}
      <div className="field">
        <span className="field-label">Τρόπος</span>
        <Segmented label="Τρόπος επαναφοράς" value={mode} onChange={setMode} options={[{ value: 'merge', label: 'Συγχώνευση' }, { value: 'replace', label: 'Αντικατάσταση' }]} />
        <p className="field-hint">{mode === 'merge' ? 'Προσθέτει ό,τι λείπει· όπου υπάρχει ίδια εγγραφή κρατά τη νεότερη. Οι ρυθμίσεις δεν αλλάζουν.' : 'Διαγράφει τα τρέχοντα δεδομένα και επαναφέρει ακριβώς το αντίγραφο, μαζί με τις ρυθμίσεις.'}</p>
      </div>
    </Sheet>
  );
}

/* ---------------- CSV ---------------- */

const CSV_COLLECTIONS: CollectionName[] = ['transactions', 'contacts', 'opportunities', 'deals', 'interactions', 'followups', 'priorities', 'decisions', 'industries', 'competitors', 'insights', 'sources', 'objectives', 'projects', 'milestones', 'tasks', 'reviews'];

function CsvSection() {
  const [coll, setColl] = useState<CollectionName>('transactions');
  const [dialect, setDialect] = useState<CsvDialect>('excel-gr');
  const [preview, setPreview] = useState<{ res: CsvImportResult<Record<string, unknown>>; name: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error('Το αρχείο είναι πολύ μεγάλο (>20 MB).');
      setPreview({ res: fromCsv(coll, await file.text()), name: file.name });
    } catch (e) {
      toastError(e);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const doImport = async () => {
    if (!preview) return;
    try {
      const refCheck = coll === 'interactions' || coll === 'followups';
      const records = refCheck ? preview.res.records.filter((r) => store.get('contacts', r.contactId as string)) : preview.res.records;
      const skipped = preview.res.records.length - records.length;
      const r = await store.importRecords(coll, records as never);
      toast(`Εισαγωγή: ${r.created} νέες, ${r.updated} ενημερώσεις${skipped ? `, ${skipped} χωρίς υπαρκτή επαφή παραλείφθηκαν` : ''}`);
      setPreview(null);
    } catch (e) {
      toastError(e);
    }
  };

  return (
    <Section title="CSV (Excel)" footnote="Η μορφή «Excel Ελλάδα» χρησιμοποιεί ; και δεκαδικό κόμμα. Κατά την εισαγωγή αναγνωρίζονται και οι δύο μορφές. Για πρότυπο, εξαγάγετε πρώτα ένα αρχείο και χρησιμοποιήστε τις ίδιες στήλες.">
      <div className="pad form">
        <div className="form-row">
          <Select label="Δεδομένα" value={coll} onChange={setColl} options={CSV_COLLECTIONS.map((c) => ({ value: c, label: `${COLLECTION_LABEL[c]} (${store.list(c).length})` }))} />
          <Select<CsvDialect> label="Μορφή εξαγωγής" value={dialect} onChange={setDialect} options={[{ value: 'excel-gr', label: 'Excel Ελλάδα (;)' }, { value: 'standard', label: 'Τυπικό CSV (,)' }]} />
        </div>
        <div className="btn-row">
          <Button icon="download" onClick={() => exportCsv(coll, dialect)}>Εξαγωγή CSV</Button>
          <Button icon="upload" onClick={() => fileRef.current?.click()}>Εισαγωγή CSV…</Button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
      </div>
      {preview && (
        <Sheet open onClose={() => setPreview(null)} title={`Εισαγωγή: ${COLLECTION_LABEL[coll]}`} footer={<><Button onClick={() => setPreview(null)}>Άκυρο</Button><Button variant="primary" disabled={!preview.res.records.length} onClick={doImport}>Εισαγωγή {preview.res.records.length}</Button></>}>
          <p className="muted">{preview.name}</p>
          <div className="kv-list">
            <KV k="Έγκυρες γραμμές" v={preview.res.records.length} strong />
            <KV k="Γραμμές με σφάλματα (θα παραλειφθούν)" v={preview.res.errors.length} tone={preview.res.errors.length ? 'neg' : null} />
          </div>
          {preview.res.unknownColumns.length > 0 && <p className="footnote">Αγνοούνται άγνωστες στήλες: {preview.res.unknownColumns.join(', ')}</p>}
          {preview.res.errors.length > 0 && <ul className="small error-list">{preview.res.errors.slice(0, 8).map((e) => <li key={e.line}>Γραμμή {e.line}: {e.messages.join(' ')}</li>)}</ul>}
          <p className="field-hint">Γραμμές με id που υπάρχει ήδη ενημερώνουν την υπάρχουσα εγγραφή.</p>
        </Sheet>
      )}
    </Section>
  );
}

/* ---------------- Currency ---------------- */

function CurrencySection() {
  const s = useSettings();
  const [code, setCode] = useState('USD');
  const [rate, setRate] = useState('');
  const add = async () => {
    const r = parseNumber(rate, { dotDecimal: true });
    if (!isCurrencyCode(code) || code === s.baseCurrency) return toast('Επιλέξτε άλλο νόμισμα από το βασικό', 'error');
    if (r === null || r <= 0) return toast('Μη έγκυρη ισοτιμία', 'error');
    await store.updateSettings({ fxRates: { ...s.fxRates, [code]: r } }).catch(toastError);
    setRate('');
  };
  const remove = (c: string) => {
    const { [c]: _, ...rest } = s.fxRates;
    store.updateSettings({ fxRates: rest }).catch(toastError);
  };
  const changeBase = async (c: string) => {
    if (c === s.baseCurrency) return;
    const ok = await confirmAction({ title: 'Αλλαγή βασικού νομίσματος;', text: `Τα σύνολα θα εμφανίζονται σε ${c}. Τα ποσά των εγγραφών ΔΕΝ μετατρέπονται· για εγγραφές σε ${s.baseCurrency} θα χρειαστεί ισοτιμία. Οι υπάρχουσες ισοτιμίες θα διαγραφούν επειδή αναφέρονται στο παλιό νόμισμα.`, confirm: 'Αλλαγή', danger: false });
    if (ok) store.updateSettings({ baseCurrency: c, fxRates: {} }).catch(toastError);
  };
  return (
    <Section title="Νόμισμα & ισοτιμίες" footnote="Οι ισοτιμίες καταχωρούνται από εσάς (π.χ. από την ΕΚΤ ή την τράπεζά σας) και δεν ανανεώνονται αυτόματα. Ποσά χωρίς ισοτιμία εξαιρούνται από τα σύνολα και επισημαίνονται.">
      <div className="pad form">
        <CurrencySelect label="Βασικό νόμισμα" value={s.baseCurrency} onChange={changeBase} className="narrow" />
        {Object.keys(s.fxRates).length > 0 && (
          <ul className="list compact">
            {Object.entries(s.fxRates).map(([c, r]) => (
              <li key={c} className="row">
                <div className="row-main static"><span className="row-title">1 {c} = {formatNumber(r, 6)} {s.baseCurrency}</span></div>
                <Button size="sm" variant="plain" icon="trash" aria-label={`Αφαίρεση ${c}`} onClick={() => remove(c)} />
              </li>
            ))}
          </ul>
        )}
        <div className="form-row fx-row">
          <Select label="Νόμισμα" value={code} onChange={setCode} options={CURRENCIES.filter((c) => c !== s.baseCurrency).map((c) => ({ value: c, label: c }))} />
          <NumberInput label={`1 ${code} =`} suffix={s.baseCurrency} value={rate} onChange={setRate} placeholder="" dotDecimal />
          <Button onClick={add}>Ορισμός</Button>
        </div>
      </div>
    </Section>
  );
}

/* ---------------- Scoring weights ---------------- */

function WeightsSection() {
  const s = useSettings();
  const [vals, setVals] = useState(() => Object.fromEntries(CRITERIA.map((k) => [k, numStr(s.scoringWeights[k])])));
  useEffect(() => setVals(Object.fromEntries(CRITERIA.map((k) => [k, numStr(s.scoringWeights[k])]))), [s.scoringWeights]);
  const save = async () => {
    const w = { ...DEFAULT_WEIGHTS };
    for (const k of CRITERIA) {
      const x = parseNumber(vals[k]);
      if (x === null || x < 0 || x > 100) return toast(`Μη έγκυρο βάρος: ${CRITERIA_LABELS[k].label}`, 'error');
      w[k] = x;
    }
    await store.updateSettings({ scoringWeights: w }).then(() => toast('Τα βάρη αποθηκεύτηκαν'), toastError);
  };
  return (
    <Section title="Βάρη βαθμολόγησης ευκαιριών" footnote="Σχετικά βάρη 0–100. Μετατρέπονται σε ποσοστά αυτόματα. Βάρος 0 αγνοεί το κριτήριο.">
      <div className="pad form">
        <div className="weights-grid">
          {CRITERIA.map((k) => <NumberInput key={k} label={CRITERIA_LABELS[k].label} value={vals[k]} onChange={(x) => setVals((v) => ({ ...v, [k]: x }))} />)}
        </div>
        <div className="btn-row">
          <Button variant="primary" onClick={save}>Αποθήκευση βαρών</Button>
          <Button variant="plain" onClick={() => store.updateSettings({ scoringWeights: { ...DEFAULT_WEIGHTS } }).then(() => toast('Επαναφορά προεπιλογών'), toastError)}>Προεπιλογές</Button>
        </div>
      </div>
    </Section>
  );
}

/* ---------------- Storage ---------------- */

function StorageSection() {
  const [est, setEst] = useState<{ usage?: number; quota?: number; persisted?: boolean } | null>(null);
  useEffect(() => {
    (async () => {
      const e = await navigator.storage?.estimate?.().catch(() => undefined);
      const p = await navigator.storage?.persisted?.().catch(() => undefined);
      setEst({ usage: e?.usage, quota: e?.quota, persisted: p });
    })();
  }, []);
  const total = COLLECTIONS.reduce((s, c) => s + store.list(c).length, 0);
  const eraseAll = async () => {
    const ok = await confirmAction({ title: 'Διαγραφή όλων των δεδομένων;', text: `Θα διαγραφούν οριστικά ${total} εγγραφές και οι ρυθμίσεις από αυτή τη συσκευή. Δεν υπάρχει αναίρεση χωρίς αντίγραφο ασφαλείας.`, confirm: 'Συνέχεια' });
    if (!ok) return;
    const ok2 = await confirmAction({ title: 'Σίγουρα;', text: 'Τελευταία επιβεβαίωση. Έχετε κρατήσει αντίγραφο ασφαλείας;', confirm: 'Οριστική διαγραφή' });
    if (!ok2) return;
    try {
      const empty = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as never;
      await store.replaceAll(empty, { ...DEFAULT_SETTINGS }, []);
      toast('Όλα τα δεδομένα διαγράφηκαν');
    } catch (e) {
      toastError(e);
    }
  };
  const mb = (b?: number) => (b === undefined ? '—' : `${formatNumber(b / 1024 / 1024, 2)} MB`);
  return (
    <Section title="Αποθήκευση">
      <div className="kv-list">
        <KV k="Μέσο" v={store.backend.kind === 'indexeddb' ? 'IndexedDB (μόνιμη, τοπική)' : <span className="tone-neg">Προσωρινή μνήμη</span>} />
        <KV k="Εγγραφές" v={total} />
        <KV k="Χρήση" v={mb(est?.usage)} />
        <KV k="Προστασία από αυτόματη εκκαθάριση" v={est?.persisted === undefined ? '—' : est.persisted ? 'Ναι' : 'Όχι (απόφαση του browser)'} />
      </div>
      <p className="footnote">Στο iPhone, το Safari μπορεί να διαγράψει δεδομένα ιστοτόπων που δεν χρησιμοποιούνται για εβδομάδες. Η εγκατάσταση στην Αρχική οθόνη και τα τακτικά αντίγραφα ασφαλείας προστατεύουν τα δεδομένα σας.</p>
      <div className="pad btn-row">
        <Button variant="danger" icon="trash" onClick={eraseAll}>Διαγραφή όλων των δεδομένων</Button>
      </div>
    </Section>
  );
}
