import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { FileText, MessageCircle, PlayCircle, Undo2, ChevronRight } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import EmployeeCalendar, { CalendarLegend } from '@/components/payroll/EmployeeCalendar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { generateSalaryReport } from '@/lib/salaryReport';
import { deleteSalaryPayment, saveSalaryPayment } from '@/lib/supabase';
import { usePayroll } from '@/hooks/usePayroll';
import { advanceBalance, money, monthLabel, summarize, wa, ymd, MonthSummary } from '@/lib/payroll';
import { Employee, SalaryPayment } from '@/types';
import { Empty, Loading, MonthPicker, PageHead, SetupNeeded, useMonth } from '@/components/payroll/common';

const breakdown = (s: MonthSummary) => {
  const parts: string[] = [];
  if (s.full) parts.push(`${s.full} full`);
  if (s.otHours) parts.push(`${s.otHours} OT hrs`);
  if (s.half) parts.push(`${s.half} half`);
  if (s.ot) parts.push(`${s.ot} OT`);
  if (s.hourlyHours) parts.push(`${s.hourlyHours} hrs`);
  if (s.absent) parts.push(`${s.absent} absent`);
  return parts.length ? parts.join(' · ') : 'No attendance marked';
};

const slipText = (emp: Employee, key: string, s: MonthSummary, deduct: number, net: number) =>
  [
    '*PANKTI ENGINEERING*',
    `Salary slip – ${monthLabel(key)}`,
    `Name: ${emp.name}`,
    '',
    `Days: ${breakdown(s)}`,
    `Daily wage: ${money(Number(emp.daily_wage))}`,
    `Salary earned: ${money(s.gross)}`,
    deduct > 0 ? `Advance cut: -${money(deduct)}` : null,
    `*Net pay: ${money(net)}*`,
  ].filter(x => x !== null).join('\n');

const Salary = () => {
  const { year, month, key, setMonth } = useMonth();
  const { employees, advances, payments, attendance, loading, setupNeeded, reload } = usePayroll(year, month);
  const [deductions, setDeductions] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [runOpen, setRunOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [runSaving, setRunSaving] = useState(false);

  useEffect(() => { setDeductions({}); }, [key]);

  const rows = useMemo(() => employees.map(emp => {
    const s = summarize(emp, attendance);
    const paid = payments.find((p: SalaryPayment) => p.employee_id === emp.id && p.month === key);
    // Advance owed before this month's payment (when already saved, add this month's cut back)
    const owed = advanceBalance(advances, payments, emp.id) + (paid ? Number(paid.advance_deducted) : 0);
    return { emp, s, paid, owed };
  }), [employees, attendance, payments, advances, key]);

  type Row = typeof rows[number];
  const deductionFor = (r: Row) => {
    if (r.paid) return Number(r.paid.advance_deducted);
    const typed = deductions[r.emp.id];
    const v = typed === undefined ? Math.min(r.owed, r.s.gross) : parseFloat(typed);
    if (isNaN(v) || v < 0) return 0;
    return Math.min(v, r.owed, r.s.gross);
  };
  // What is shown on the Salary page is only what has been saved
  const saved = rows.filter(r => r.paid);
  const pending = rows.filter(r => !r.paid && r.s.gross > 0);
  const savedGross = saved.reduce((t, r) => t + Number(r.paid!.gross), 0);
  const savedCut = saved.reduce((t, r) => t + Number(r.paid!.advance_deducted), 0);
  const savedNet = saved.reduce((t, r) => t + Number(r.paid!.net_paid), 0);
  const runNet = rows.reduce((t, r) => t + (r.s.gross - deductionFor(r)), 0);
  const pendingNet = pending.reduce((t, r) => t + (r.s.gross - deductionFor(r)), 0);

  const undo = async (r: Row) => {
    if (!r.paid || !confirm(`Undo saved salary for ${r.emp.name}? The advance cut will go back to their balance.`)) return;
    setBusy(r.emp.id);
    const { error } = await deleteSalaryPayment(r.paid.id);
    setBusy(null);
    if (error) return toast.error('Could not undo');
    reload(true);
  };

  const saveRun = async () => {
    if (pending.length === 0) return;
    setRunSaving(true);
    const results = await Promise.all(pending.map(r => {
      const d = deductionFor(r);
      return saveSalaryPayment({
        employee_id: r.emp.id, month: key, gross: r.s.gross, advance_deducted: d,
        net_paid: r.s.gross - d, paid_on: ymd(new Date()), notes: null,
      });
    }));
    setRunSaving(false);
    const failed = results.filter(x => x.error).length;
    if (failed) toast.error(`${failed} could not be saved. Try again.`);
    else { toast.success(`Payroll saved for ${pending.length} employee${pending.length > 1 ? 's' : ''}`); setRunOpen(false); }
    reload(true);
  };

  const report = () => {
    if (saved.length === 0) return toast.info('Save the payroll first, then generate the report');
    generateSalaryReport(key, saved.map(r => ({
      name: r.emp.name, days: r.s.payableDays, otHours: r.s.otHours, wage: Number(r.emp.daily_wage),
      gross: Number(r.paid!.gross), advance: Number(r.paid!.advance_deducted), net: Number(r.paid!.net_paid),
    })));
  };

  if (setupNeeded) return <SetupNeeded />;
  if (loading) return <Loading />;

  const days = (n: number) => (n % 1 === 0 ? String(n) : n.toFixed(1));

  return (
    <div className="space-y-5">
      <PageHead title="Salary" subtitle="Run payroll to calculate, save to record">
        <MonthPicker year={year} month={month} onChange={setMonth} />
      </PageHead>

      <div className="grid grid-cols-2 gap-2.5">
        <Button size="lg" className="h-12 gap-2 text-base" onClick={() => setRunOpen(true)} disabled={employees.length === 0}>
          <PlayCircle className="h-5 w-5" />Run payroll
        </Button>
        <Button size="lg" variant="outline" className="h-12 gap-2 text-base" onClick={report} disabled={saved.length === 0}>
          <FileText className="h-5 w-5" />PDF report
        </Button>
      </div>

      {employees.length === 0 ? (
        <Empty title="Add employees first." />
      ) : saved.length === 0 ? (
        <Empty title={`No payroll saved for ${monthLabel(key)} yet.`}>
          <p className="text-sm text-muted-foreground">Tap <b>Run payroll</b> to see everyone's salary, check it and save it.</p>
        </Empty>
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 p-5 text-white shadow-sm">
            <p className="text-xs font-medium opacity-80">Total to pay · {monthLabel(key)}</p>
            <p className="mt-1 text-4xl font-bold tracking-tight">{money(savedNet)}</p>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/20 pt-3 text-center">
              <div><p className="text-base font-semibold">{money(savedGross)}</p><p className="text-[11px] opacity-75">Earned</p></div>
              <div><p className="whitespace-nowrap text-base font-semibold">{savedCut > 0 ? `−${money(savedCut)}` : '—'}</p><p className="text-[11px] opacity-75">Advance cut</p></div>
              <div><p className="text-base font-semibold">{saved.length}</p><p className="text-[11px] opacity-75">Employees</p></div>
            </div>
          </div>

          {pending.length > 0 && (
            <button onClick={() => setRunOpen(true)} className="w-full rounded-xl border border-amber-300 bg-amber-50 p-3 text-left text-sm text-amber-900">
              <b>{pending.length} employee{pending.length > 1 ? 's' : ''}</b> not saved yet ({money(pendingNet)}). Tap to run payroll.
            </button>
          )}

          <div className="space-y-3">
            {saved.map(r => {
              const p = r.paid!;
              return (
                <div key={r.emp.id} className="rounded-2xl border bg-background p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-lg font-semibold">{r.emp.name}</p>
                      <p className="text-sm text-muted-foreground">{breakdown(r.s)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold leading-none text-emerald-700">{money(Number(p.net_paid))}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">net pay</p>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-muted/40 p-2.5 text-center text-sm">
                    <div><p className="font-semibold">{days(r.s.payableDays)}</p><p className="text-[11px] text-muted-foreground">paid days</p></div>
                    <div><p className="font-semibold">{money(Number(p.gross))}</p><p className="text-[11px] text-muted-foreground">earned</p></div>
                    <div><p className="whitespace-nowrap font-semibold text-rose-600">{Number(p.advance_deducted) > 0 ? `−${money(Number(p.advance_deducted))}` : '—'}</p><p className="text-[11px] text-muted-foreground">advance cut</p></div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="w-full text-xs text-muted-foreground">Saved {format(new Date(p.paid_on + 'T00:00:00'), 'd MMM')}</span>
                    <Button variant="outline" size="sm" className="h-10 flex-1 gap-1.5" disabled={busy === r.emp.id} onClick={() => undo(r)}>
                      <Undo2 className="h-4 w-4" />Undo
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-10 flex-1 gap-1.5">
                      <a href={wa(r.emp.phone_number, slipText(r.emp, key, r.s, Number(p.advance_deducted), Number(p.net_paid)))} target="_blank" rel="noopener noreferrer">
                        <MessageCircle className="h-4 w-4" />Send slip
                      </a>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Run payroll popup */}
      <Dialog open={runOpen} onOpenChange={setRunOpen}>
        <DialogContent className="max-h-[92vh] w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl p-4 sm:max-w-2xl sm:p-6">
          <DialogHeader>
            <DialogTitle className="pr-6 text-left">Run payroll</DialogTitle>
            <DialogDescription className="text-left">{monthLabel(key)} · tap an employee to see their calendar, then save.</DialogDescription>
          </DialogHeader>
          <div className="rounded-2xl bg-slate-900 p-4 text-white">
            <p className="text-xs opacity-70">Total net pay</p>
            <p className="text-3xl font-bold">{money(runNet)}</p>
            <p className="mt-1 text-xs opacity-70">
              Earned {money(rows.reduce((t, r) => t + r.s.gross, 0))} · Advance cut −{money(rows.reduce((t, r) => t + deductionFor(r), 0))}
            </p>
          </div>
          <div className="divide-y rounded-xl border">
            {rows.map(r => {
              const d = deductionFor(r);
              return (
                <button key={r.emp.id} onClick={() => setDetailId(r.emp.id)} className="flex w-full items-center gap-3 p-3.5 text-left active:bg-muted/60">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold">{r.emp.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {days(r.s.payableDays)} days · earned {money(r.s.gross)}{d > 0 && ` · advance −${money(d)}`}
                    </p>
                    {r.paid && <p className="text-[11px] font-medium text-emerald-700">Already saved</p>}
                  </div>
                  <p className="text-lg font-bold text-emerald-700">{money(r.s.gross - d)}</p>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              );
            })}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" className="h-12" onClick={() => setRunOpen(false)}>Close</Button>
            <Button className="h-12 text-base" onClick={saveRun} disabled={runSaving || pending.length === 0}>
              {runSaving ? 'Saving…' : pending.length === 0 ? 'Everything saved' : `Save payroll · ${money(pendingNet)}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Employee popup with calendar */}
      {(() => {
        const r = rows.find(x => x.emp.id === detailId);
        if (!r) return null;
        const d = deductionFor(r);
        return (
          <Dialog open onOpenChange={o => !o && setDetailId(null)}>
            <DialogContent className="max-h-[92vh] w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl p-4 sm:max-w-md sm:p-6">
              <DialogHeader>
                <DialogTitle>{r.emp.name}</DialogTitle>
                <DialogDescription>{monthLabel(key)} · {money(Number(r.emp.daily_wage))} per day</DialogDescription>
              </DialogHeader>
              <EmployeeCalendar year={year} month={month} employeeId={r.emp.id} records={attendance} />
              <CalendarLegend />
              <div className="space-y-1.5 rounded-xl bg-muted/40 p-3 text-sm">
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Days</span><span className="text-right">{breakdown(r.s)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Salary earned</span><span className="font-semibold">{money(r.s.gross)}</span></div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Advance cut <span className="text-xs">(owed {money(r.owed)})</span></span>
                  {r.paid || r.owed === 0 ? (
                    <span className="font-semibold text-rose-600">{d > 0 ? `−${money(d)}` : '—'}</span>
                  ) : (
                    <Input type="number" inputMode="decimal" className="h-10 w-28 text-right" value={deductions[r.emp.id] ?? String(Math.min(r.owed, r.s.gross))} onChange={e => setDeductions(x => ({ ...x, [r.emp.id]: e.target.value }))} />
                  )}
                </div>
                <div className="flex justify-between border-t pt-2 text-base"><span className="font-semibold">Net pay</span><span className="font-bold text-emerald-700">{money(r.s.gross - d)}</span></div>
              </div>
              <DialogFooter><Button className="h-12" onClick={() => setDetailId(null)}>Back to payroll</Button></DialogFooter>
            </DialogContent>
          </Dialog>
        );
      })()}
    </div>
  );
};

export default Salary;
