import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { CheckCircle2, MessageCircle, PlayCircle, Undo2, ChevronRight } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import EmployeeCalendar, { CalendarLegend } from '@/components/payroll/EmployeeCalendar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { deleteSalaryPayment, saveSalaryPayment } from '@/lib/supabase';
import { usePayroll } from '@/hooks/usePayroll';
import { advanceBalance, money, monthLabel, summarize, wa, ymd, MonthSummary } from '@/lib/payroll';
import { Employee, SalaryPayment } from '@/types';
import { Empty, Loading, MonthPicker, PageHead, SetupNeeded, Stat, useMonth } from '@/components/payroll/common';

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
    // Advance owed before this month's payment (when already paid, add this month's cut back)
    const owed = advanceBalance(advances, payments, emp.id) + (paid ? Number(paid.advance_deducted) : 0);
    return { emp, s, paid, owed };
  }), [employees, attendance, payments, advances, key]);

  const deductionFor = (r: typeof rows[number]) => {
    if (r.paid) return Number(r.paid.advance_deducted);
    const typed = deductions[r.emp.id];
    const v = typed === undefined ? Math.min(r.owed, r.s.gross) : parseFloat(typed);
    if (isNaN(v) || v < 0) return 0;
    return Math.min(v, r.owed, r.s.gross);
  };

  const pay = async (r: typeof rows[number]) => {
    if (r.s.gross <= 0 && !confirm(`${r.emp.name} has no salary this month. Mark as paid anyway?`)) return;
    const deduct = deductionFor(r);
    setBusy(r.emp.id);
    const { error } = await saveSalaryPayment({
      employee_id: r.emp.id, month: key, gross: r.s.gross, advance_deducted: deduct,
      net_paid: r.s.gross - deduct, paid_on: ymd(new Date()), notes: null,
    });
    setBusy(null);
    if (error) return toast.error('Could not save. Try again.');
    toast.success(`Salary marked paid for ${r.emp.name}`);
    reload(true);
  };

  const undo = async (r: typeof rows[number]) => {
    if (!r.paid || !confirm(`Undo the payment for ${r.emp.name}? The advance cut will go back to their balance.`)) return;
    setBusy(r.emp.id);
    const { error } = await deleteSalaryPayment(r.paid.id);
    setBusy(null);
    if (error) return toast.error('Could not undo');
    reload(true);
  };

  const saveRun = async () => {
    const pending = rows.filter(r => !r.paid && r.s.gross > 0);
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

  const totalNet = rows.reduce((t, r) => t + (r.s.gross - deductionFor(r)), 0);
  const unpaidNet = rows.filter(r => !r.paid).reduce((t, r) => t + (r.s.gross - deductionFor(r)), 0);

  if (setupNeeded) return <SetupNeeded />;
  if (loading) return <Loading />;

  return (
    <div className="space-y-5">
      <PageHead title="Salary" subtitle="Check, cut advance, mark paid, send slip">
        <MonthPicker year={year} month={month} onChange={setMonth} />
        <Button className="gap-1.5" onClick={() => setRunOpen(true)} disabled={employees.length === 0}>
          <PlayCircle className="h-4 w-4" />Run payroll
        </Button>
      </PageHead>

      {employees.length === 0 ? (
        <Empty title="Add employees first." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Total net pay" value={money(totalNet)} tone="blue" />
            <Stat label="Still to pay" value={money(unpaidNet)} tone="amber" />
          </div>

          <div className="space-y-4">
            {rows.map(r => {
              const deduct = deductionFor(r);
              const net = r.s.gross - deduct;
              return (
                <div key={r.emp.id} className="overflow-hidden rounded-2xl border bg-background shadow-sm">
                  <div className="flex items-start justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold">{r.emp.name}</p>
                      <p className="text-sm text-muted-foreground">{breakdown(r.s)}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.s.payableDays % 1 === 0 ? r.s.payableDays : r.s.payableDays.toFixed(2)} paid days × {money(Number(r.emp.daily_wage))}
                        {r.s.ot > 0 && ` (OT days at ${Number(r.emp.overtime_rate)}x)`}
                      </p>
                    </div>
                    <p className="shrink-0 text-right text-lg font-bold">{money(r.s.gross)}</p>
                  </div>

                  <div className="space-y-2.5 border-t bg-muted/30 p-4 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium">Advance cut</p>
                        <p className="text-xs text-muted-foreground">Owed: {money(r.owed)}</p>
                      </div>
                      {r.paid || r.owed === 0 ? (
                        <p className="font-semibold text-rose-600">{deduct > 0 ? `−${money(deduct)}` : '—'}</p>
                      ) : (
                        <Input
                          type="number"
                          inputMode="decimal"
                          className="h-10 w-32 text-right"
                          value={deductions[r.emp.id] ?? String(Math.min(r.owed, r.s.gross))}
                          onChange={e => setDeductions(d => ({ ...d, [r.emp.id]: e.target.value }))}
                        />
                      )}
                    </div>
                    <div className="flex items-center justify-between border-t pt-2.5">
                      <p className="font-semibold">Net pay</p>
                      <p className="text-xl font-bold text-emerald-700">{money(net)}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t p-3">
                    {r.paid ? (
                      <>
                        <span className="mr-auto inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-sm font-medium text-emerald-800">
                          <CheckCircle2 className="h-4 w-4" />Paid on {format(new Date(r.paid.paid_on + 'T00:00:00'), 'd MMM')}
                        </span>
                        <Button variant="ghost" size="sm" className="gap-1.5" disabled={busy === r.emp.id} onClick={() => undo(r)}>
                          <Undo2 className="h-4 w-4" />Undo
                        </Button>
                      </>
                    ) : (
                      <Button className="mr-auto" disabled={busy === r.emp.id} onClick={() => pay(r)}>
                        {busy === r.emp.id ? 'Saving…' : `Mark ${money(net)} as paid`}
                      </Button>
                    )}
                    <Button asChild variant="outline" size="sm" className="gap-1.5">
                      <a href={wa(r.emp.phone_number, slipText(r.emp, key, r.s, deduct, net))} target="_blank" rel="noopener noreferrer">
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
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Run payroll – {monthLabel(key)}</DialogTitle>
            <DialogDescription>Check everyone's salary. Tap an employee to see their calendar, then save.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Total earned" value={money(rows.reduce((t, r) => t + r.s.gross, 0))} tone="slate" />
            <Stat label="Advance cut" value={money(rows.reduce((t, r) => t + deductionFor(r), 0))} tone="rose" />
            <Stat label="Total net pay" value={money(totalNet)} tone="green" />
          </div>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[34rem] text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Employee</th>
                  <th className="px-2 py-2 text-right font-medium">Days</th>
                  <th className="px-2 py-2 text-right font-medium">Earned</th>
                  <th className="px-2 py-2 text-right font-medium">Advance cut</th>
                  <th className="px-2 py-2 text-right font-medium">Net pay</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {rows.map(r => {
                  const d = deductionFor(r);
                  return (
                    <tr key={r.emp.id} className="cursor-pointer border-t hover:bg-muted/40" onClick={() => setDetailId(r.emp.id)}>
                      <td className="px-3 py-3">
                        <p className="font-medium">{r.emp.name}</p>
                        {r.paid && <p className="text-[11px] font-medium text-emerald-700">Already paid</p>}
                      </td>
                      <td className="px-2 py-3 text-right">{r.s.payableDays % 1 === 0 ? r.s.payableDays : r.s.payableDays.toFixed(1)}</td>
                      <td className="px-2 py-3 text-right">{money(r.s.gross)}</td>
                      <td className="px-2 py-3 text-right text-rose-600">{d > 0 ? `−${money(d)}` : '—'}</td>
                      <td className="px-2 py-3 text-right font-semibold text-emerald-700">{money(r.s.gross - d)}</td>
                      <td className="pr-2"><ChevronRight className="h-4 w-4 text-muted-foreground" /></td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 bg-muted/40 font-semibold">
                  <td className="px-3 py-3">Total</td>
                  <td className="px-2 py-3 text-right">{rows.reduce((t, r) => t + r.s.payableDays, 0).toFixed(1).replace(/\.0$/, '')}</td>
                  <td className="px-2 py-3 text-right">{money(rows.reduce((t, r) => t + r.s.gross, 0))}</td>
                  <td className="px-2 py-3 text-right text-rose-600">−{money(rows.reduce((t, r) => t + deductionFor(r), 0))}</td>
                  <td className="px-2 py-3 text-right text-emerald-700">{money(totalNet)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setRunOpen(false)}>Close</Button>
            <Button onClick={saveRun} disabled={runSaving || rows.filter(r => !r.paid && r.s.gross > 0).length === 0}>
              {runSaving ? 'Saving…' : rows.filter(r => !r.paid && r.s.gross > 0).length === 0 ? 'Everyone is paid' : `Save payroll (${money(unpaidNet)})`}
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
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{r.emp.name}</DialogTitle>
                <DialogDescription>{monthLabel(key)} · {money(Number(r.emp.daily_wage))} per day</DialogDescription>
              </DialogHeader>
              <EmployeeCalendar year={year} month={month} employeeId={r.emp.id} records={attendance} />
              <CalendarLegend />
              <div className="space-y-1.5 rounded-xl bg-muted/40 p-3 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Days</span><span>{breakdown(r.s)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Salary earned</span><span className="font-semibold">{money(r.s.gross)}</span></div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Advance cut <span className="text-xs">(owed {money(r.owed)})</span></span>
                  {r.paid || r.owed === 0 ? (
                    <span className="font-semibold text-rose-600">{d > 0 ? `−${money(d)}` : '—'}</span>
                  ) : (
                    <Input type="number" inputMode="decimal" className="h-9 w-28 text-right" value={deductions[r.emp.id] ?? String(Math.min(r.owed, r.s.gross))} onChange={e => setDeductions(x => ({ ...x, [r.emp.id]: e.target.value }))} />
                  )}
                </div>
                <div className="flex justify-between border-t pt-2 text-base"><span className="font-semibold">Net pay</span><span className="font-bold text-emerald-700">{money(r.s.gross - d)}</span></div>
              </div>
              <DialogFooter><Button onClick={() => setDetailId(null)}>Back to payroll</Button></DialogFooter>
            </DialogContent>
          </Dialog>
        );
      })()}
    </div>
  );
};

export default Salary;
