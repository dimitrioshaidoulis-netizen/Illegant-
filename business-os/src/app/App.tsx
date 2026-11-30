import { useEffect } from 'react';
import { useRoute, useSettings } from './hooks';
import { Icon } from '../ui/icons';
import { NAV, type NavItem } from './nav';
import { ConfirmHost, Toasts } from '../ui/primitives';
import { store } from '../core/store';
import { CommandCenter } from '../modules/command/CommandCenter';
import { OpportunitiesPage } from '../modules/opportunities/OpportunitiesPage';
import { OpportunityDetail } from '../modules/opportunities/OpportunityDetail';
import { ComparePage } from '../modules/opportunities/ComparePage';
import { FinancePage } from '../modules/finance/FinancePage';
import { DealsPage } from '../modules/deals/DealsPage';
import { DealDetail } from '../modules/deals/DealDetail';
import { ContactsPage } from '../modules/relationships/ContactsPage';
import { ContactDetail } from '../modules/relationships/ContactDetail';
import { SettingsPage } from '../modules/settings/SettingsPage';
import { MarketPage } from '../modules/market/MarketPage';
import { ExecutionPage } from '../modules/execution/ExecutionPage';
import { ObjectiveDetail, ProjectDetail } from '../modules/execution/ExecutionDetail';
import { MorePage } from './MorePage';
import { CompetitorDetail, IndustryDetail } from '../modules/market/MarketDetail';
import { RoadmapPage } from '../modules/roadmap/RoadmapPage';



const PLANNED = ['Κέντρο Γνώσης'];

function useTheme() {
  const { theme } = useSettings();
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0d0d0f' : '#f4f4f2');
  }, [theme]);
}

function Page({ route }: { route: string[] }) {
  const [a, b, c] = route;
  switch (a) {
    case undefined:
      return <CommandCenter />;
    case 'opportunities':
      if (b === 'compare') return <ComparePage ids={(c ?? '').split(',').filter(Boolean)} />;
      return b ? <OpportunityDetail id={b} /> : <OpportunitiesPage />;
    case 'finance':
      return <FinancePage tab={b} sub={c} />;
    case 'deals':
      return b ? <DealDetail id={b} /> : <DealsPage />;
    case 'contacts':
      return b ? <ContactDetail id={b} /> : <ContactsPage />;
    case 'execution':
      if (b === 'projects' && c) return <ProjectDetail id={c} />;
      if (b === 'objectives' && c) return <ObjectiveDetail id={c} />;
      return <ExecutionPage tab={b} />;
    case 'more':
      return <MorePage />;
    case 'market':
      if (b === 'industries' && c) return <IndustryDetail id={c} />;
      if (b === 'competitors' && c) return <CompetitorDetail id={c} />;
      return <MarketPage tab={b} />;
    case 'settings':
      return <SettingsPage />;
    case 'roadmap':
      return <RoadmapPage />;
    default:
      return (
        <div className="page">
          <h1>Η σελίδα δεν βρέθηκε</h1>
          <p><a href="#/">Επιστροφή στο Κέντρο Ελέγχου</a></p>
        </div>
      );
  }
}

export function App({ storageWarning }: { storageWarning: string | null }) {
  useTheme();
  const route = useRoute();
  const top = '/' + (route[0] ?? '');
  const { mobileTabs } = useSettings();
  const tabItems = mobileTabs.map((p) => NAV.find((n) => n.path === p)).filter((n): n is NavItem => !!n);
  const moreActive = !tabItems.some((n) => n.path === top);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.join('/')]);

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Κύρια πλοήγηση">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">B</span>
          <span className="brand-name">Business OS</span>
        </div>
        <nav className="side-nav">
          {NAV.map((n) => (
            <a key={n.path} href={'#' + n.path} className={top === n.path ? 'active' : ''} aria-current={top === n.path ? 'page' : undefined}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
            </a>
          ))}
        </nav>
        <div className="side-group">
          <p className="side-label">Σε σχεδιασμό</p>
          {PLANNED.map((p) => (
            <a key={p} href="#/roadmap" className={`planned ${top === '/roadmap' ? '' : ''}`}>
              <span>{p}</span>
            </a>
          ))}
        </div>
        <nav className="side-nav side-bottom">
          <a href="#/roadmap" className={top === '/roadmap' ? 'active' : ''}><Icon name="roadmap" /><span>Οδικός χάρτης</span></a>
          <a href="#/settings" className={top === '/settings' ? 'active' : ''}><Icon name="settings" /><span>Ρυθμίσεις & Δεδομένα</span></a>
        </nav>
        <p className="side-version">1.2 · τοπική αποθήκευση</p>
      </aside>

      <main className="main" id="main">
        {storageWarning && <div className="banner banner-warn" role="alert"><Icon name="alert" size={18} />{storageWarning}</div>}
        {store.ready && <Page route={route} />}
      </main>

      <nav className="tabbar" aria-label="Κύρια πλοήγηση">
        {tabItems.map((n) => (
          <a key={n.path} href={'#' + n.path} className={top === n.path ? 'active' : ''} aria-current={top === n.path ? 'page' : undefined}>
            <Icon name={n.icon} size={22} />
            <span>{n.short}</span>
          </a>
        ))}
        <a href="#/more" className={moreActive ? 'active' : ''} aria-current={top === '/more' ? 'page' : undefined}>
          <Icon name="more" size={22} />
          <span>Περισσότερα</span>
        </a>
      </nav>
      <Toasts />
      <ConfirmHost />
    </div>
  );
}
