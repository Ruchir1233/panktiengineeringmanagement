import { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Copy, DatabaseZap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { MONTH_NAMES, SETUP_SQL, monthKey } from '@/lib/payroll';
import { cn } from '@/lib/utils';

/** The selected month lives in the URL (?m=2026-12) so every payroll tab shows the same month. */
export function useMonth() {
  const [params, setParams] = useSearchParams();
  const now = new Date();
  const m = params.get('m');
  let year = now.getFullYear();
  let month = now.getMonth();
  if (m && /^\d{4}-\d{2}$/.test(m)) {
    year = parseInt(m.slice(0, 4), 10);
    month = parseInt(m.slice(5, 7), 10) - 1;
  }
  const setMonth = (y: number, mo: number) => {
    const next = new URLSearchParams(params);
    next.set('m', monthKey(y, mo));
    setParams(next, { replace: true });
  };
  return { year, month, key: monthKey(year, month), setMonth };
}

export function MonthPicker({ year, month, onChange }: { year: number; month: number; onChange: (y: number, m: number) => void }) {
  const go = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    onChange(d.getFullYear(), d.getMonth());
  };
  return (
    <div className="inline-flex items-center rounded-full border bg-background shadow-sm">
      <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full" onClick={() => go(-1)} aria-label="Previous month">
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <span className="min-w-[8.5rem] text-center text-sm font-semibold">{MONTH_NAMES[month]} {year}</span>
      <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full" onClick={() => go(1)} aria-label="Next month">
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}

export function PageHead({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{children}</div>
    </div>
  );
}

export function Stat({ label, value, tone = 'slate', hint }: { label: string; value: ReactNode; tone?: 'slate' | 'blue' | 'green' | 'amber' | 'rose'; hint?: string }) {
  const tones = {
    slate: 'bg-slate-50 text-slate-900 border-slate-200',
    blue: 'bg-blue-50 text-blue-900 border-blue-200',
    green: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    amber: 'bg-amber-50 text-amber-900 border-amber-200',
    rose: 'bg-rose-50 text-rose-900 border-rose-200',
  };
  return (
    <div className={cn('rounded-2xl border p-4', tones[tone])}>
      <p className="text-xs font-medium opacity-70">{label}</p>
      <p className="mt-1 text-xl font-bold leading-none sm:text-2xl">{value}</p>
      {hint && <p className="mt-1.5 text-[11px] opacity-70">{hint}</p>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed bg-muted/30 p-10 text-center">
      <p className="mb-3 text-muted-foreground">{title}</p>
      {children}
    </div>
  );
}

export function Loading() {
  return <p className="py-16 text-center text-muted-foreground">Loading…</p>;
}

export function SetupNeeded() {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SETUP_SQL);
      toast.success('Setup SQL copied');
    } catch {
      toast.error('Could not copy. Open the file supabase/payroll_setup.sql instead.');
    }
  };
  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950">
      <div className="mb-2 flex items-center gap-2 font-semibold">
        <DatabaseZap className="h-5 w-5" /> One-time database setup needed
      </div>
      <p className="mb-3 text-sm">
        The payroll tables are not in your database yet. Do this once:
      </p>
      <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm">
        <li>Tap <b>Copy setup SQL</b> below.</li>
        <li>Open Supabase → your project → <b>SQL Editor</b> → New query.</li>
        <li>Paste, press <b>Run</b>, then come back here and refresh.</li>
      </ol>
      <Button onClick={copy} className="gap-2"><Copy className="h-4 w-4" /> Copy setup SQL</Button>
    </div>
  );
}
