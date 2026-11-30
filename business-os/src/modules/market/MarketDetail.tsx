import { useState } from 'react';
import { useCollection } from '../../app/hooks';
import { formatMoney } from '../../core/money';
import { formatDate } from '../../core/util';
import type { MarketInsight } from '../../core/types';
import { Badge, Button, Empty, KV, PageHeader, Section } from '../../ui/primitives';
import { Icon } from '../../ui/icons';
import { INDUSTRY_STATUS, POSITIONING } from '../../ui/labels';
import { CompetitorForm, IndustryForm, InsightForm, PriceForm } from './forms';
import { Citations, Freshness, InsightRow, Pips } from './shared';

function NotFound({ back }: { back: { href: string; label: string } }) {
  return <div className="page"><PageHeader title="Δεν βρέθηκε" back={back} /><Empty title="Η εγγραφή δεν υπάρχει ή διαγράφηκε." /></div>;
}

function Notes({ items }: { items: [string, string][] }) {
  return (
    <div className="notes">
      {items.map(([k, v]) => (
        <div key={k} className="note">
          <h3>{k}</h3>
          {v ? <p className="pre">{v}</p> : <p className="muted">Δεν έχει συμπληρωθεί.</p>}
        </div>
      ))}
    </div>
  );
}

/* ---------------- Industry ---------------- */

export function IndustryDetail({ id }: { id: string }) {
  const ind = useCollection('industries').find((x) => x.id === id);
  const competitors = useCollection('competitors').filter((c) => c.industryId === id);
  const insights = useCollection('insights').filter((i) => i.industryId === id);
  const opps = useCollection('opportunities').filter((o) => o.industryId === id);
  const [editing, setEditing] = useState(false);
  const [addComp, setAddComp] = useState(false);
  const [insight, setInsight] = useState<MarketInsight | 'new' | null>(null);
  if (!ind) return <NotFound back={{ href: '#/market/industries', label: 'Κλάδοι' }} />;

  return (
    <div className="page">
      <PageHeader
        back={{ href: '#/market/industries', label: 'Κλάδοι' }}
        title={ind.name}
        subtitle={<><Badge tone={ind.status === 'active' ? 'pos' : 'accent'}>{INDUSTRY_STATUS[ind.status]}</Badge>{ind.tags.map((t) => <Badge key={t}>{t}</Badge>)}</>}
        actions={<Button icon="edit" onClick={() => setEditing(true)}>Επεξεργασία</Button>}
      />
      <Section title="Προφίλ κλάδου">
        <Notes items={[['Σύνοψη', ind.summary], ['Πελάτες & ανάγκες', ind.customers], ['Μέγεθος αγοράς', ind.marketSize], ['Ανάπτυξη', ind.growth], ['Ρυθμιστικό πλαίσιο', ind.regulation], ['Κρίσιμοι παράγοντες επιτυχίας', ind.successFactors]]} />
      </Section>
      <div className="grid-2">
        <Section title={`Ανταγωνιστές (${competitors.length})`} action={<Button size="sm" variant="plain" icon="plus" onClick={() => setAddComp(true)}>Νέος</Button>}>
          {competitors.length === 0 ? <p className="muted pad">Κανένας ανταγωνιστής σε αυτόν τον κλάδο.</p> : (
            <ul className="list compact">
              {[...competitors].sort((a, b) => b.threatLevel - a.threatLevel).map((c) => (
                <li key={c.id} className="row">
                  <a className="row-main" href={`#/market/competitors/${c.id}`}>
                    <span className="row-text"><span className="row-title">{c.name}</span><span className="row-sub">{POSITIONING[c.positioning]}</span></span>
                    <Pips n={c.threatLevel} label="Απειλή" tone="risk" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title={`Τάσεις & ευρήματα (${insights.length})`} action={<Button size="sm" variant="plain" icon="plus" onClick={() => setInsight('new')}>Νέο</Button>}>
          {insights.length === 0 ? <p className="muted pad">Καμία καταγραφή για αυτόν τον κλάδο.</p> : (
            <ul className="list compact">{[...insights].sort((a, b) => b.observedAt.localeCompare(a.observedAt)).map((i) => <InsightRow key={i.id} i={i} onOpen={() => setInsight(i)} />)}</ul>
          )}
        </Section>
      </div>
      {opps.length > 0 && (
        <Section title="Συνδεδεμένες ευκαιρίες">
          <ul className="list compact">
            {opps.map((o) => <li key={o.id} className="row"><a className="row-main" href={`#/opportunities/${o.id}`}><span className="row-title">{o.title}</span></a></li>)}
          </ul>
        </Section>
      )}
      {editing && <IndustryForm editing={ind} onClose={() => setEditing(false)} />}
      {addComp && <CompetitorForm editing={null} presetIndustryId={id} onClose={() => setAddComp(false)} />}
      {insight && <InsightForm editing={insight === 'new' ? null : insight} preset={{ industryId: id }} onClose={() => setInsight(null)} />}
    </div>
  );
}

/* ---------------- Competitor ---------------- */

export function CompetitorDetail({ id }: { id: string }) {
  const c = useCollection('competitors').find((x) => x.id === id);
  const industries = useCollection('industries');
  const sources = useCollection('sources');
  const insights = useCollection('insights').filter((i) => i.competitorIds.includes(id));
  const opps = useCollection('opportunities');
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState<number | 'new' | null>(null);
  const [insight, setInsight] = useState<MarketInsight | 'new' | null>(null);
  if (!c) return <NotFound back={{ href: '#/market/competitors', label: 'Ανταγωνιστές' }} />;

  const industry = industries.find((i) => i.id === c.industryId);
  const linkedOpps = opps.filter((o) => c.opportunityIds.includes(o.id));
  const prices = c.prices.map((p, index) => ({ p, index })).sort((a, b) => b.p.date.localeCompare(a.p.date));

  return (
    <div className="page">
      <PageHeader
        back={{ href: '#/market/competitors', label: 'Ανταγωνιστές' }}
        title={c.name}
        subtitle={<><Badge>{POSITIONING[c.positioning]}</Badge>{industry && <a href={`#/market/industries/${industry.id}`}>{industry.name}</a>}{c.tags.map((t) => <Badge key={t}>{t}</Badge>)}</>}
        actions={<Button icon="edit" onClick={() => setEditing(true)}>Επεξεργασία</Button>}
      />
      <div className="grid-2">
        <div className="stack">
          <Section title="Προφίλ">
            <div className="kv-list">
              <KV k="Επίπεδο απειλής" v={<Pips n={c.threatLevel} label="Απειλή" tone="risk" />} />
              <KV k="Τοποθέτηση τιμής" v={POSITIONING[c.positioning]} />
              <KV k="Κανάλια" v={c.channels.join(', ') || '—'} />
              <KV k="Τοποθεσία" v={[c.city, c.country].filter(Boolean).join(', ') || '—'} />
              <KV k="Ιστότοπος" v={c.website ? <a href={c.website} target="_blank" rel="noopener noreferrer">{c.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a> : '—'} />
            </div>
          </Section>
          <Section title="Σχετικές ευκαιρίες">
            {linkedOpps.length === 0 ? <p className="muted pad">Καμία. Συνδέστε από την «Επεξεργασία».</p> : (
              <ul className="list compact">{linkedOpps.map((o) => <li key={o.id} className="row"><a className="row-main" href={`#/opportunities/${o.id}`}><span className="row-title">{o.title}</span></a></li>)}</ul>
            )}
          </Section>
        </div>
        <Section title={`Τιμές (${c.prices.length})`} action={<Button size="sm" variant="plain" icon="plus" onClick={() => setPrice('new')}>Καταγραφή</Button>} footnote={c.prices.length ? <a href="#/market/prices">Σύγκριση με άλλους ανταγωνιστές →</a> : undefined}>
          {prices.length === 0 ? <p className="muted pad">Καμία τιμή. Καταγράψτε τιμές με ημερομηνία για να τις συγκρίνετε.</p> : (
            <ul className="list compact">
              {prices.map(({ p, index }) => {
                const s = sources.find((x) => x.id === p.sourceId);
                return (
                  <li key={index} className="row">
                    <button className="row-main" onClick={() => setPrice(index)}>
                      <span className="row-text">
                        <span className="row-title">{p.item}</span>
                        <span className="row-sub">{formatDate(p.date)}{s ? ` · ${s.title}` : ' · χωρίς πηγή'}{p.note ? ` · ${p.note}` : ''}</span>
                      </span>
                      <span className="row-figure">
                        <span className="amount">{formatMoney(p.price, p.currency)}</span>
                        <span className="row-sub">{p.vatIncluded ? 'με ΦΠΑ' : 'χωρίς ΦΠΑ'} <Freshness date={p.date} /></span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>
      <Section title="Ανάλυση">
        <Notes items={[['Προϊόντα / υπηρεσίες', c.offering], ['Δυνατά σημεία', c.strengths], ['Αδύναμα σημεία', c.weaknesses], ['Σημειώσεις', c.notes]]} />
      </Section>
      <Section title={`Τάσεις & ευρήματα (${insights.length})`} action={<Button size="sm" variant="plain" icon="plus" onClick={() => setInsight('new')}>Νέο</Button>}>
        {insights.length === 0 ? <p className="muted pad">Κανένα εύρημα δεν αναφέρεται σε αυτόν τον ανταγωνιστή.</p> : (
          <ul className="list compact">{insights.map((i) => <InsightRow key={i.id} i={i} onOpen={() => setInsight(i)} />)}</ul>
        )}
      </Section>
      {editing && <CompetitorForm editing={c} onClose={() => setEditing(false)} />}
      {price !== null && <PriceForm competitor={c} index={price === 'new' ? null : price} onClose={() => setPrice(null)} />}
      {insight && <InsightForm editing={insight === 'new' ? null : insight} preset={{ competitorIds: [id], industryId: c.industryId }} onClose={() => setInsight(null)} />}
    </div>
  );
}

/** Market research block shown on an opportunity page. */
export function OpportunityMarket({ opportunityId, industryId }: { opportunityId: string; industryId: string | null }) {
  const industry = useCollection('industries').find((i) => i.id === industryId);
  const competitors = useCollection('competitors').filter((c) => c.opportunityIds.includes(opportunityId) || (!!industryId && c.industryId === industryId));
  const insights = useCollection('insights').filter((i) => i.opportunityIds.includes(opportunityId));
  const [insight, setInsight] = useState<MarketInsight | 'new' | null>(null);
  const avgThreat = competitors.length ? competitors.reduce((s, c) => s + c.threatLevel, 0) / competitors.length : null;
  return (
    <Section
      title="Έρευνα αγοράς"
      action={<Button size="sm" variant="plain" icon="plus" onClick={() => setInsight('new')}>Εύρημα</Button>}
      footnote="Εμφανίζονται ανταγωνιστές συνδεδεμένοι με την ευκαιρία ή με τον κλάδο της, και ευρήματα που την αφορούν. Οι βαθμοί της ευκαιρίας δεν αλλάζουν αυτόματα — χρησιμοποιήστε τα ως τεκμήρια."
    >
      <div className="kv-list">
        <KV k="Κλάδος" v={industry ? <a href={`#/market/industries/${industry.id}`}>{industry.name}</a> : <a href="#/market/industries">Σύνδεση από την «Επεξεργασία»</a>} />
        <KV k="Καταγεγραμμένοι ανταγωνιστές" v={competitors.length} />
        <KV k="Μέση απειλή ανταγωνιστών" v={avgThreat === null ? '—' : `${avgThreat.toLocaleString('el-GR', { maximumFractionDigits: 1 })} / 5`} />
        <KV k="Τεκμηριωμένα ευρήματα" v={`${insights.filter((i) => i.sourceIds.length).length} / ${insights.length}`} />
      </div>
      {competitors.length > 0 && (
        <ul className="list compact">
          {[...competitors].sort((a, b) => b.threatLevel - a.threatLevel).slice(0, 6).map((c) => (
            <li key={c.id} className="row"><a className="row-main" href={`#/market/competitors/${c.id}`}><span className="row-text"><span className="row-title">{c.name}</span><span className="row-sub">{POSITIONING[c.positioning]}</span></span><Pips n={c.threatLevel} label="Απειλή" tone="risk" /><Icon name="chevronRight" size={16} className="chev" /></a></li>
          ))}
        </ul>
      )}
      {insights.length > 0 && (
        <ul className="list compact">
          {insights.map((i) => (
            <li key={i.id} className="row insight-cite">
              <button className="row-main" onClick={() => setInsight(i)}>
                <span className="row-text"><span className="row-title">{i.title}</span><span className="row-sub"><Citations ids={i.sourceIds} compact /> · {formatDate(i.observedAt, { short: true })}</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {insight && <InsightForm editing={insight === 'new' ? null : insight} preset={{ opportunityIds: [opportunityId], industryId }} onClose={() => setInsight(null)} />}
    </Section>
  );
}
