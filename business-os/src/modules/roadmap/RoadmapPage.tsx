import { Badge, PageHeader, Section } from '../../ui/primitives';

type Status = 'done' | 'next' | 'planned';
interface Mod {
  name: string;
  status: Status;
  items: { text: string; done: boolean }[];
}

const MODULES: Mod[] = [
  { name: 'Κέντρο Ελέγχου', status: 'done', items: [
    { text: 'Δείκτες μήνα και έτους από πραγματικές κινήσεις', done: true },
    { text: 'Προτεραιότητες, εκκρεμείς αποφάσεις, ημερολόγιο αποφάσεων', done: true },
    { text: 'Υπενθυμίσεις επικοινωνίας και πρόσφατη δραστηριότητα', done: true },
    { text: 'Εβδομαδιαία ανασκόπηση και στόχοι', done: false },
  ] },
  { name: 'Ευκαιρίες', status: 'done', items: [
    { text: 'Βάση ευκαιριών, βαθμολόγηση 8 κριτηρίων με ρυθμιζόμενα βάρη', done: true },
    { text: 'Ζήτηση, ανταγωνισμός, κεφάλαιο, κίνδυνοι, πηγές', done: true },
    { text: 'Σύγκριση 2–4 ευκαιριών, εξαγωγή CSV', done: true },
    { text: 'Σύνδεση ευκαιρίας με κλάδο, ανταγωνιστές και ευρήματα αγοράς', done: true },
  ] },
  { name: 'Οικονομικά', status: 'done', items: [
    { text: 'Έσοδα/έξοδα, κατηγορίες, πολλαπλά νομίσματα με δικές σας ισοτιμίες', done: true },
    { text: 'Κέρδος & περιθώριο, νεκρό σημείο, ROI, ταμειακές ροές, τιμολόγηση, σενάρια', done: true },
    { text: 'Αποθηκευμένοι υπολογισμοί', done: true },
    { text: 'Προϋπολογισμοί ανά κατηγορία, επαναλαμβανόμενες κινήσεις, ΦΠΑ ανά κίνηση', done: false },
  ] },
  { name: 'Συμφωνίες', status: 'done', items: [
    { text: 'Κοστολόγηση: αγορά, πώληση, μεταφορικά, έξοδα, προμήθειες', done: true },
    { text: 'Κέρδος, περιθώριο, απόδοση κεφαλαίου, νεκρό σημείο, προειδοποιήσεις', done: true },
    { text: 'Κίνδυνοι, διαπραγμάτευση, σύνδεση με επαφές, καταχώριση στα οικονομικά', done: true },
    { text: 'Συμφωνίες με πολλά προϊόντα και διαφορετικά νομίσματα αγοράς/πώλησης', done: false },
  ] },
  { name: 'Σχέσεις', status: 'done', items: [
    { text: 'Πελάτες, προμηθευτές, επενδυτές, συνεργάτες, επαγγελματίες', done: true },
    { text: 'Ιστορικό επικοινωνίας και υπενθυμίσεις', done: true },
    { text: 'Ειδοποιήσεις push και εξαγωγή σε ημερολόγιο (.ics)', done: false },
  ] },
  { name: 'Αγορά & Ανταγωνισμός', status: 'done', items: [
    { text: 'Βάση πηγών έρευνας με είδος, ημερομηνίες και βαθμό αξιοπιστίας', done: true },
    { text: 'Προφίλ κλάδων: πελάτες, μέγεθος, ανάπτυξη, κανονισμοί, παράγοντες επιτυχίας', done: true },
    { text: 'Βάση ανταγωνιστών: τοποθέτηση, κανάλια, δυνατά/αδύνατα σημεία, απειλή, χάρτης ανταγωνισμού', done: true },
    { text: 'Χρονολογημένες τιμές ανταγωνιστών και σύγκριση τιμών (διάμεσος, τεταρτημόρια, θέση της δικής μου τιμής)', done: true },
    { text: 'Τάσεις και ευρήματα με πηγές, βεβαιότητα, επίδραση και έλεγχο τεκμηρίωσης / παλαιότητας', done: true },
    { text: 'Υπενθύμιση επανελέγχου τιμών και ευρημάτων ανά περίοδο', done: false },
    { text: 'Επισύναψη εγγράφων (PDF, εικόνες) στις πηγές, αποθηκευμένων τοπικά', done: false },
  ] },
  { name: 'Εκτέλεση & Έργα', status: 'planned', items: [
    { text: 'Έργα, στόχοι, εργασίες, ορόσημα', done: false },
    { text: 'Παρακολούθηση προόδου', done: false },
    { text: 'Ενοποίηση του ημερολογίου αποφάσεων του Κέντρου Ελέγχου', done: false },
  ] },
  { name: 'Κέντρο Γνώσης', status: 'planned', items: [
    { text: 'Προσωπικές σημειώσεις και διδάγματα', done: false },
    { text: 'Εμπορική ορολογία και επιχειρηματικά πλαίσια', done: false },
    { text: 'Εκπαιδευτικό υλικό', done: false },
  ] },
];

const STATUS: Record<Status, [string, 'pos' | 'accent' | 'neutral']> = {
  done: ['Διαθέσιμο', 'pos'],
  next: ['Επόμενο', 'accent'],
  planned: ['Σχεδιάζεται', 'neutral'],
};

export function RoadmapPage() {
  return (
    <div className="page">
      <PageHeader title="Οδικός χάρτης" subtitle="Τι λειτουργεί σήμερα και τι ακολουθεί. Οι μη διαθέσιμες ενότητες δεν εμφανίζονται ως λειτουργικές οθόνες." />
      <div className="roadmap">
        {MODULES.map((m) => (
          <Section key={m.name} title={<>{m.name} <Badge tone={STATUS[m.status][1]}>{STATUS[m.status][0]}</Badge></>}>
            <ul className="checklist">
              {m.items.map((i) => (
                <li key={i.text} className={i.done ? 'is-done' : ''}>
                  <span className="cl-mark" aria-label={i.done ? 'Υλοποιήθηκε' : 'Προγραμματίζεται'}>{i.done ? '✓' : '○'}</span>
                  {i.text}
                </li>
              ))}
            </ul>
          </Section>
        ))}
      </div>
    </div>
  );
}
