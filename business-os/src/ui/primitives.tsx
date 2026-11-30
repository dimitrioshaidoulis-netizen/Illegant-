import { useEffect, useId, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './icons';
import { CURRENCIES, parseNumber } from '../core/money';

const plainNf = new Intl.NumberFormat('el-GR', { useGrouping: false, maximumFractionDigits: 6 });
const plainNumber = (n: number) => plainNf.format(n);

/* ---------------- Buttons ---------------- */

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'plain' | 'danger'; icon?: IconName; size?: 'sm' | 'md' };

export function Button({ variant = 'secondary', icon, size = 'md', children, className = '', type = 'button', ...rest }: BtnProps) {
  return (
    <button type={type} className={`btn btn-${variant} btn-${size} ${!children ? 'btn-icon' : ''} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 16 : 18} />}
      {children && <span>{children}</span>}
    </button>
  );
}

export function LinkButton({ href, icon, children, variant = 'secondary' }: { href: string; icon?: IconName; children?: ReactNode; variant?: 'primary' | 'secondary' | 'plain' }) {
  return (
    <a href={href} className={`btn btn-${variant} btn-md ${!children ? 'btn-icon' : ''}`}>
      {icon && <Icon name={icon} size={18} />}
      {children && <span>{children}</span>}
    </a>
  );
}

/* ---------------- Form fields ---------------- */

interface FieldProps {
  label: string;
  error?: string;
  hint?: ReactNode;
  children: (id: string) => ReactNode;
  className?: string;
}

export function Field({ label, error, hint, children, className = '' }: FieldProps) {
  const id = useId();
  return (
    <div className={`field ${error ? 'has-error' : ''} ${className}`}>
      <label htmlFor={id} className="field-label">{label}</label>
      {children(id)}
      {error ? <p className="field-error" role="alert">{error}</p> : hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}

type Common = { label: string; error?: string; hint?: ReactNode; className?: string };

export function TextInput({ label, error, hint, className, value, onChange, type = 'text', placeholder, required, autoFocus, inputMode, autoComplete }: Common & { value: string; onChange: (v: string) => void; type?: string; placeholder?: string; required?: boolean; autoFocus?: boolean; inputMode?: 'text' | 'email' | 'tel' | 'url'; autoComplete?: string }) {
  return (
    <Field label={label + (required ? ' *' : '')} error={error} hint={hint} className={className}>
      {(id) => <input id={id} className="input" type={type} value={value} placeholder={placeholder} autoFocus={autoFocus} inputMode={inputMode} autoComplete={autoComplete ?? 'off'} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

/** Numeric text input: keeps what the user types ("12,5"); the schema parses it on save. */
export function NumberInput({ label, error, hint, className, value, onChange, suffix, placeholder, required, dotDecimal }: Common & { value: string; onChange: (v: string) => void; suffix?: string; placeholder?: string; required?: boolean; dotDecimal?: boolean }) {
  // A dot is ambiguous (decimal or thousands); show how it was read — without digit grouping,
  // so «3.000» shows as «3000» and «1.5» as «1,5» and the reading can't look like the input.
  const parsed = value.includes('.') ? parseNumber(value, { dotDecimal }) : null;
  const shown = parsed !== null ? <>Ερμηνεύεται ως <strong>{plainNumber(parsed)}</strong>{hint ? <> · {hint}</> : null}</> : hint;
  return (
    <Field label={label + (required ? ' *' : '')} error={error} hint={shown} className={className}>
      {(id) => (
        <div className="input-affix">
          <input id={id} className="input num" type="text" inputMode="decimal" value={value} placeholder={placeholder ?? '0'} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} />
          {suffix && <span className="affix">{suffix}</span>}
        </div>
      )}
    </Field>
  );
}

export function DateInput({ label, error, hint, className, value, onChange, required }: Common & { value: string; onChange: (v: string) => void; required?: boolean }) {
  return (
    <Field label={label + (required ? ' *' : '')} error={error} hint={hint} className={className}>
      {(id) => <input id={id} className="input" type="date" value={value} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

export function TextArea({ label, error, hint, className, value, onChange, rows = 3, placeholder }: Common & { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(id) => <textarea id={id} className="input textarea" rows={rows} value={value} placeholder={placeholder} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

export function Select<T extends string>({ label, error, hint, className, value, onChange, options }: Common & { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(id) => (
        <div className="select-wrap">
          <select id={id} className="input select" value={value} onChange={(e) => onChange(e.target.value as T)}>
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      )}
    </Field>
  );
}

export function CurrencySelect({ label = 'Νόμισμα', value, onChange, className, error }: { label?: string; value: string; onChange: (v: string) => void; className?: string; error?: string }) {
  const opts = (CURRENCIES as readonly string[]).includes(value) ? [...CURRENCIES] : [value, ...CURRENCIES];
  return <Select label={label} className={className} error={error} value={value} onChange={onChange} options={opts.map((c) => ({ value: c, label: c }))} />;
}

export function Segmented<T extends string>({ value, onChange, options, label, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; size?: 'sm' | 'md' }) {
  return (
    <div className={`segmented seg-${size}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId();
  return (
    <div className="toggle-row">
      <label htmlFor={id}>
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </label>
      <input id={id} type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </div>
  );
}

export function RatingInput({ label, value, onChange, low, high, error }: { label: string; value: number; onChange: (v: number) => void; low: string; high: string; error?: string }) {
  return (
    <div className={`rating ${error ? 'has-error' : ''}`} role="radiogroup" aria-label={label}>
      <div className="rating-head">
        <span className="field-label">{label}</span>
        <span className="rating-scale">{low} → {high}</span>
      </div>
      <div className="rating-dots">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} από 5`} className={n <= value ? 'on' : ''} onClick={() => onChange(n)}>
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SearchField({ value, onChange, placeholder = 'Αναζήτηση' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="search">
      <Icon name="search" size={17} />
      <input type="search" value={value} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/* ---------------- Layout ---------------- */

export function PageHeader({ title, subtitle, actions, back }: { title: string; subtitle?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="page-header">
      {back && (
        <a className="back-link" href={back.href}>
          <Icon name="chevronLeft" size={18} />
          {back.label}
        </a>
      )}
      <div className="page-header-row">
        <div className="page-titles">
          <h1>{title}</h1>
          {subtitle && <p className="page-subtitle">{subtitle}</p>}
        </div>
        {actions && <div className="page-actions">{actions}</div>}
      </div>
    </header>
  );
}

export function Section({ title, action, children, className = '', footnote }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; footnote?: ReactNode }) {
  return (
    <section className={`section ${className}`}>
      {(title || action) && (
        <div className="section-head">
          {title && <h2>{title}</h2>}
          {action}
        </div>
      )}
      {children}
      {footnote && <p className="footnote">{footnote}</p>}
    </section>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'pos' | 'neg' | 'warn' | null }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className={`stat-value ${tone ? `tone-${tone}` : ''}`}>{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'pos' | 'neg' | 'warn' | 'accent' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Empty({ title, text, action }: { title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {text && <p className="empty-text">{text}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

/** Key/value line used in breakdowns ("Τιμή αγοράς ........ 800,00 €"). */
export function KV({ k, v, strong, tone, indent }: { k: ReactNode; v: ReactNode; strong?: boolean; tone?: 'pos' | 'neg' | null; indent?: boolean }) {
  return (
    <div className={`kv ${strong ? 'kv-strong' : ''} ${indent ? 'kv-indent' : ''}`}>
      <span className="kv-k">{k}</span>
      <span className={`kv-v ${tone ? `tone-${tone}` : ''}`}>{v}</span>
    </div>
  );
}

/* ---------------- Sheet (modal) ---------------- */

export function Sheet({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // Keep the latest onClose without re-running the open/close effect on every render
  // (re-running it would steal focus back to the first field while the user types).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const body = document.body;
    const prevOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
    const t = window.setTimeout(() => {
      const el = ref.current;
      // Never move focus if the user is already working inside the sheet — a late timer would
      // otherwise redirect their typing into the first field (found by the deal stress test).
      if (!el || el.contains(document.activeElement)) return;
      // On touch screens focus the dialog itself (screen readers announce it; no surprise keyboard).
      const fine = window.matchMedia('(pointer: fine)').matches;
      const first = fine ? el.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea') : null;
      (first ?? el).focus({ preventScroll: true });
    }, 60);
    const onKey = (e: KeyboardEvent) => {
      // Only the topmost sheet reacts (a confirmation can open above a form).
      const sheets = document.querySelectorAll('.sheet');
      if (sheets[sheets.length - 1] !== ref.current) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter((x) => !x.hasAttribute('disabled'));
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
          e.preventDefault();
          f[0].focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      body.style.overflow = prevOverflow;
      prev?.focus?.({ preventScroll: true });
    };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet ${wide ? 'sheet-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref} tabIndex={-1}>
        <div className="sheet-head">
          <h2 id={titleId}>{title}</h2>
          <Button variant="plain" icon="close" aria-label="Κλείσιμο" onClick={onClose} />
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ---------------- Toasts & confirmation (module-level bus) ---------------- */

type Toast = { id: number; text: string; tone: 'ok' | 'error' };
let toasts: Toast[] = [];
const toastListeners = new Set<() => void>();
const emitToasts = () => toastListeners.forEach((l) => l());

export function toast(text: string, tone: Toast['tone'] = 'ok'): void {
  const t = { id: Date.now() + Math.random(), text, tone };
  toasts = [...toasts, t];
  emitToasts();
  window.setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    emitToasts();
  }, tone === 'error' ? 6000 : 2800);
}

export function toastError(e: unknown): void {
  toast(e instanceof Error ? e.message : 'Κάτι πήγε στραβά.', 'error');
}

export function Toasts() {
  const list = useSyncExternalStore(
    (l) => {
      toastListeners.add(l);
      return () => toastListeners.delete(l);
    },
    () => toasts,
  );
  return (
    <div className="toasts" aria-live="polite" role="status">
      {list.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone}`}>{t.text}</div>
      ))}
    </div>
  );
}

type ConfirmReq = { title: string; text: string; confirm: string; danger: boolean; resolve: (v: boolean) => void };
let confirmReq: ConfirmReq | null = null;
const confirmListeners = new Set<() => void>();

export function confirmAction(opts: { title: string; text: string; confirm?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    confirmReq = { title: opts.title, text: opts.text, confirm: opts.confirm ?? 'Διαγραφή', danger: opts.danger ?? true, resolve };
    confirmListeners.forEach((l) => l());
  });
}

export function ConfirmHost() {
  const req = useSyncExternalStore(
    (l) => {
      confirmListeners.add(l);
      return () => confirmListeners.delete(l);
    },
    () => confirmReq,
  );
  const close = (v: boolean) => {
    req?.resolve(v);
    confirmReq = null;
    confirmListeners.forEach((l) => l());
  };
  return (
    <Sheet
      open={!!req}
      onClose={() => close(false)}
      title={req?.title ?? ''}
      footer={
        <>
          <Button onClick={() => close(false)}>Άκυρο</Button>
          <Button variant={req?.danger ? 'danger' : 'primary'} onClick={() => close(true)}>{req?.confirm}</Button>
        </>
      }
    >
      <p className="confirm-text">{req?.text}</p>
    </Sheet>
  );
}

/** Small helper for async save buttons. */
export function useBusy(): [boolean, <T>(fn: () => Promise<T>) => Promise<T | undefined>] {
  const [busy, setBusy] = useState(false);
  const run = async <T,>(fn: () => Promise<T>) => {
    setBusy(true);
    try {
      return await fn();
    } catch (e) {
      toastError(e);
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return [busy, run];
}

/* ---------------- Multi-select (chips + add menu) ---------------- */

/**
 * Picks several items from a list: selected items are removable chips; a native <select>
 * adds more (works well with the iPhone picker and screen readers).
 */
export function ChipPicker({ label, options, value, onChange, empty = 'Καμία επιλογή', hint }: { label: string; options: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void; empty?: string; hint?: ReactNode }) {
  const id = useId();
  const byId = new Map(options.map((o) => [o.value, o.label]));
  const remaining = options.filter((o) => !value.includes(o.value));
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      {value.length > 0 && (
        <div className="chips">
          {value.map((v) => (
            <span key={v} className="chip chip-picked">
              <span className="chip-text">{byId.get(v) ?? 'Διαγραμμένο'}</span>
              <button type="button" aria-label={`Αφαίρεση: ${byId.get(v) ?? v}`} onClick={() => onChange(value.filter((x) => x !== v))}><Icon name="close" size={14} /></button>
            </span>
          ))}
        </div>
      )}
      {options.length === 0 ? (
        <p className="field-hint">{empty}</p>
      ) : (
        <div className="select-wrap">
          <select id={id} className="input select" value="" disabled={!remaining.length} onChange={(e) => e.target.value && onChange([...value, e.target.value])}>
            <option value="">{remaining.length ? 'Προσθήκη…' : 'Όλα επιλεγμένα'}</option>
            {remaining.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      )}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}
