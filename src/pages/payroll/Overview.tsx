import { useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CalendarCheck, CheckCircle2, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { usePayroll } from '@/hooks/usePayroll';
import { advanceBalance, money, summarize, ymd } from '@/lib/payroll';
import { Empty, Loading, MonthPicker, PageHead, SetupNeeded, Stat, useMonth } from '@/components/payroll/common';

const Overview = () => {
  const { year, month, key, setMonth } = useMonth();
  const { search } = useLocation();
  const { employees, advances, payments, attendance, loading, setupNeeded, error } = usePayroll(year, month);

  const rows = useMemo(() => employees.map(emp => {
    const s = summarize(emp, attendance);
    const paid = payments.find(p => p.employee_id === emp.id && p.month === key);
    const balance = advanceBalance(advances, payments, emp.id);
    const deduct = paid ? Number(paid.advance_deducted) : Math.min(balance, s.gross);
    return { emp, s, paid, balance, net: paid ? Number(paid.net_paid) : s.gross - deduct };
  }), [employees, attendance, payments, advances, key]);

  const totalGross = rows.reduce((t, r) => t + r.s.gross, 0);
  const toPay = rows.filter(r => !r.paid).reduce((t, r) => t + r.net, 0);
  const paidOut = rows.filter(r => r.paid).reduce((t, r) => t + r.net, 0);
  const outstanding = employees.reduce((t, e) => t + advanceBalance(advances, payments, e.id), 0);
  const today = ymd(new Date());
  const markedToday = new Set(attendance.filter(a => a.date === today).map(a => a.employee_id)).size;

  if (setupNeeded) return <SetupNeeded />;
  if (loading) return <Loading />;

  return (
    <div className="space-y-5">
      <PageHead title="Payroll overview" subtitle="Everyone's days, salary and advances for the month">
        <MonthPicker year={year} month={month} onChange={setMonth} />
      </PageHead>
      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

      {employees.length === 0 ? (
        <Empty title="No employees yet">
          <Button asChild><Link to={{ pathname: '/payroll/employees', search }}>Add your first employee</Link></Button>
        </Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Employees" value={employees.length} tone="blue" />
            <Stat label="Salary earned" value={money(totalGross)} hint="before advance cut" />
            <Stat label="Still to pay" value={money(toPay)} tone="amber" hint={`Paid so far ${money(paidOut)}`} />
            <Stat label="Advance outstanding" value={money(outstanding)} tone="rose" hint="to recover" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-background p-4">
            <div className="flex items-center gap-3">
              <div className="rounded-full bg-primary/10 p-2.5 text-primary"><CalendarCheck className="h-5 w-5" /></div>
              <div>
                <p className="font-semibold">Today's attendance</p>
                <p className="text-sm text-muted-foreground">{markedToday} of {employees.length} marked</p>
              </div>
            </div>
            <Button asChild><Link to={{ pathname: '/payroll/attendance', search }}>Mark attendance</Link></Button>
          </div>

          <div className="space-y-3">
            {rows.map(({ emp, s, paid, balance, net }) => (
              <Link
                key={emp.id}
                to={{ pathname: '/payroll/salary', search }}
                className="block rounded-2xl border bg-background p-4 shadow-sm transition hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold">{emp.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {s.payableDays % 1 === 0 ? s.payableDays : s.payableDays.toFixed(1)} days · {money(Number(emp.daily_wage))}/day
                      {s.absent > 0 && ` · ${s.absent} absent`}
                    </p>
                  </div>
                  {paid ? (
                    <Badge className="gap-1 bg-emerald-100 text-emerald-800 hover:bg-emerald-100"><CheckCircle2 className="h-3.5 w-3.5" />Paid</Badge>
                  ) : (
                    <Badge variant="secondary" className="gap-1 bg-amber-100 text-amber-800 hover:bg-amber-100"><Clock className="h-3.5 w-3.5" />Pending</Badge>
                  )}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 py-2">
                    <p className="text-[11px] text-muted-foreground">Earned</p>
                    <p className="font-semibold">{money(s.gross)}</p>
                  </div>
                  <div className="rounded-xl bg-rose-50 py-2">
                    <p className="text-[11px] text-muted-foreground">Advance owed</p>
                    <p className="font-semibold text-rose-700">{money(balance)}</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 py-2">
                    <p className="text-[11px] text-muted-foreground">{paid ? 'Paid' : 'To pay'}</p>
                    <p className="font-semibold text-emerald-700">{money(net)}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default Overview;
