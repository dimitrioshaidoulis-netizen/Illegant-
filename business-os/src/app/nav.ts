import type { IconName } from '../ui/icons';

export interface NavItem {
  path: string;
  label: string;
  short: string;
  icon: IconName;
}

export const NAV: NavItem[] = [
  { path: '/', label: 'Κέντρο Ελέγχου', short: 'Κέντρο', icon: 'command' },
  { path: '/execution', label: 'Εκτέλεση & Έργα', short: 'Εκτέλεση', icon: 'execution' },
  { path: '/opportunities', label: 'Ευκαιρίες', short: 'Ευκαιρίες', icon: 'opportunity' },
  { path: '/finance', label: 'Οικονομικά', short: 'Οικονομικά', icon: 'finance' },
  { path: '/deals', label: 'Συμφωνίες', short: 'Συμφωνίες', icon: 'deal' },
  { path: '/contacts', label: 'Σχέσεις', short: 'Σχέσεις', icon: 'people' },
  { path: '/market', label: 'Αγορά & Ανταγωνισμός', short: 'Αγορά', icon: 'market' },
];
