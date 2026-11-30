import { NAV } from './nav';
import { useSettings } from './hooks';
import { Icon } from '../ui/icons';
import { PageHeader, Section } from '../ui/primitives';

/** Phone "More" page: every module, plus the ones not pinned to the tab bar first. */
export function MorePage() {
  const { mobileTabs } = useSettings();
  const others = NAV.filter((n) => !mobileTabs.includes(n.path));
  const pinned = NAV.filter((n) => mobileTabs.includes(n.path));
  const row = (href: string, icon: Parameters<typeof Icon>[0]['name'], label: string) => (
    <li key={href} className="row">
      <a className="row-main with-lead" href={href}>
        <span className="more-icon"><Icon name={icon} size={20} /></span>
        <span className="row-text"><span className="row-title">{label}</span></span>
        <Icon name="chevronRight" size={16} className="chev" />
      </a>
    </li>
  );
  return (
    <div className="page">
      <PageHeader title="Περισσότερα" />
      {others.length > 0 && <Section><ul className="list">{others.map((n) => row('#' + n.path, n.icon, n.label))}</ul></Section>}
      <Section title="Στη γραμμή καρτελών" footnote="Αλλάξτε ποιες ενότητες εμφανίζονται στη γραμμή καρτελών από τις Ρυθμίσεις.">
        <ul className="list">{pinned.map((n) => row('#' + n.path, n.icon, n.label))}</ul>
      </Section>
      <Section>
        <ul className="list">
          {row('#/settings', 'settings', 'Ρυθμίσεις & Δεδομένα')}
          {row('#/roadmap', 'roadmap', 'Οδικός χάρτης')}
        </ul>
      </Section>
    </div>
  );
}
