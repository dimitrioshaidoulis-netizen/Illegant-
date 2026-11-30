/**
 * Minimal SVG charts (no chart library). Two forms only:
 *  - PairedBars: income vs expense per month (two categorical series, slots 1 & 2 of a validated palette)
 *  - BalanceLine: a single projected balance series with a zero baseline
 * Both have a legend (or a titled single series), hover/focus tooltips and sit next to a table view.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { formatMoney } from '../core/money';

/** Renders at the container's real pixel width so text and strokes are never stretched. */
function useWidth(): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

export interface PairDatum {
  label: string;
  a: number;
  b: number;
}

export function PairedBars({ data, aLabel, bLabel, currency, height = 220 }: { data: PairDatum[]; aLabel: string; bLabel: string; currency: string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const [box, W] = useWidth();
  const pad = { l: 8, r: 8, t: 12, b: 26 };
  const max = niceMax(Math.max(0, ...data.flatMap((d) => [d.a, d.b])));
  const innerH = height - pad.t - pad.b;
  const slot = (W - pad.l - pad.r) / Math.max(1, data.length);
  const barW = Math.min(22, slot * 0.28);
  const y = (v: number) => pad.t + innerH - (v / max) * innerH;
  const ticks = [0, 0.5, 1].map((f) => f * max);
  // Bars: 4px rounded data-end, square at baseline.
  const bar = (x: number, v: number) => {
    const top = y(v);
    const h = pad.t + innerH - top;
    if (h <= 0.5) return '';
    const r = Math.min(4, h, barW / 2);
    return `M${x},${pad.t + innerH}V${top + r}Q${x},${top} ${x + r},${top}H${x + barW - r}Q${x + barW},${top} ${x + barW},${top + r}V${pad.t + innerH}Z`;
  };
  return (
    <figure className="chart">
      <div className="chart-legend" aria-hidden="true">
        <span><i className="sw sw-1" />{aLabel}</span>
        <span><i className="sw sw-2" />{bLabel}</span>
      </div>
      <div className="chart-box" ref={box}>
        <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={`${aLabel} και ${bLabel} ανά μήνα`} width={W} height={height} className="chart-svg">
          {ticks.map((t) => (
            <line key={t} x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid'} />
          ))}
          {data.map((d, i) => {
            const cx = pad.l + slot * i + slot / 2;
            return (
              <g key={d.label}>
                <path d={bar(cx - barW - 1, d.a)} className="s1" />
                <path d={bar(cx + 1, d.b)} className="s2" />
                <text x={cx} y={height - 8} className="tick" textAnchor="middle">{d.label}</text>
                <rect
                  x={pad.l + slot * i}
                  y={pad.t}
                  width={slot}
                  height={innerH}
                  className="hit"
                  tabIndex={0}
                  aria-label={`${d.label}: ${aLabel} ${formatMoney(d.a, currency)}, ${bLabel} ${formatMoney(d.b, currency)}`}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  onTouchStart={() => setHover(i)}
                />
                {hover === i && <rect x={pad.l + slot * i + 2} y={pad.t} width={slot - 4} height={innerH} className="hover-band" />}
              </g>
            );
          })}
        </svg>
        <div className="chart-ymax">{formatMoney(max, currency, { compact: true })}</div>
        {hover !== null && data[hover] && (
          <div className="chart-tip" style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}>
            <strong>{data[hover].label}</strong>
            <span><i className="sw sw-1" />{aLabel} <b>{formatMoney(data[hover].a, currency)}</b></span>
            <span><i className="sw sw-2" />{bLabel} <b>{formatMoney(data[hover].b, currency)}</b></span>
            <span className="tip-net">Καθαρό <b>{formatMoney(data[hover].a - data[hover].b, currency)}</b></span>
          </div>
        )}
      </div>
    </figure>
  );
}

export function BalanceLine({ values, labels, currency, title, height = 200 }: { values: number[]; labels: string[]; currency: string; title: string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const [box, W] = useWidth();
  const pad = { l: 8, r: 8, t: 14, b: 24 };
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const span = niceMax(hi - lo || 1);
  const min = lo < 0 ? -niceMax(-lo) : 0;
  const max = Math.max(min + span, hi > 0 ? niceMax(hi) : 0) || 1;
  const innerH = height - pad.t - pad.b;
  const innerW = W - pad.l - pad.r;
  const x = (i: number) => pad.l + (values.length <= 1 ? innerW / 2 : (i / (values.length - 1)) * innerW);
  const y = (v: number) => pad.t + innerH - ((v - min) / (max - min)) * innerH;
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const step = Math.ceil(values.length / Math.max(3, Math.floor(W / 90)));
  return (
    <figure className="chart">
      <div className="chart-legend" aria-hidden="true"><span><i className="sw sw-1" />{title}</span></div>
      <div className="chart-box" ref={box}>
        <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={title} width={W} height={height} className="chart-svg">
          <line x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} className="axis" />
          <line x1={pad.l} x2={W - pad.r} y1={y(max)} y2={y(max)} className="grid" />
          {min < 0 && <rect x={pad.l} y={y(0)} width={innerW} height={y(min) - y(0)} className="neg-zone" />}
          <path d={d} className="line-1" />
          {labels.map((l, i) => (i % step === 0 || i === labels.length - 1 ? <text key={i} x={x(i)} y={height - 7} className="tick" textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'}>{l}</text> : null))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + innerH} className="crosshair" />}
          {values.map((v, i) => (
            <rect key={i} x={x(i) - innerW / values.length / 2} y={pad.t} width={innerW / values.length} height={innerH} className="hit" tabIndex={0}
              aria-label={`${labels[i]}: ${formatMoney(v, currency)}`}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onTouchStart={() => setHover(i)} />
          ))}
        </svg>
        {hover !== null && <span className="chart-dot" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(values[hover]) / height) * 100}%` }} />}
        <div className="chart-ymax">{formatMoney(max, currency, { compact: true })}</div>
        {hover !== null && (
          <div className="chart-tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
            <strong>{labels[hover]}</strong>
            <span>Υπόλοιπο <b className={values[hover] < 0 ? 'tone-neg' : ''}>{formatMoney(values[hover], currency)}</b></span>
          </div>
        )}
      </div>
    </figure>
  );
}
