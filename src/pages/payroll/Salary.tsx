import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { CheckCircle2, MessageCircle, Undo2 } from 'lucide-react';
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

  const totalNet = rows.reduce((t, r) => t + (r.s.gross - deductionFor(r)), 0);
  const unpaidNet = rows.filter(r => !r.paid).reduce((t, r) => t + (r.s.gross - deductionFor(r)), 0);

  if (setupNeeded) return <SetupNeeded />;
  if (loading) return <Loading />;

  return (
    <div className="space-y-5">
      <PageHead title="Salary" subtitle="Check, cut advance, mark paid, send slip">
        <MonthPicker year={year} month={month} onChange={setMonth} />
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
    </div>
  );
};

export default Salary;
