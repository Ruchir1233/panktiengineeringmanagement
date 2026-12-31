import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight, Grid3x3, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { clearAttendance, saveAttendance } from '@/lib/supabase';
import { usePayroll } from '@/hooks/usePayroll';
import { ATTENDANCE_LABEL, MONTH_NAMES, ymd } from '@/lib/payroll';
import { Attendance, Employee } from '@/types';
import { cn } from '@/lib/utils';
import { Empty, Loading, PageHead, SetupNeeded } from '@/components/payroll/common';

type AType = Attendance['attendance_type'];

const OPTIONS: { type: AType; short: string; on: string }[] = [
  { type: 'full_day', short: 'Full', on: 'bg-emerald-600 text-white border-emerald-600' },
  { type: 'half_day', short: 'Half', on: 'bg-amber-500 text-white border-amber-500' },
  { type: 'ot_day', short: 'OT', on: 'bg-blue-600 text-white border-blue-600' },
  { type: 'hourly', short: 'Hours', on: 'bg-violet-600 text-white border-violet-600' },
  { type: 'absent', short: 'Absent', on: 'bg-rose-600 text-white border-rose-600' },
];

const cellStyle = (r?: Attendance) => {
  if (!r) return { text: '·', cls: 'text-slate-300' };
  switch (r.attendance_type) {
    case 'full_day': return { text: 'P', cls: 'bg-emerald-100 text-emerald-800' };
    case 'half_day': return { text: 'H', cls: 'bg-amber-100 text-amber-800' };
    case 'ot_day': return { text: 'OT', cls: 'bg-blue-100 text-blue-800' };
    case 'hourly': return { text: String(Number(r.hours || 0)), cls: 'bg-violet-100 text-violet-800' };
    default: return { text: 'A', cls: 'bg-rose-100 text-rose-800' };
  }
};

const AttendancePage = () => {
  const [date, setDate] = useState(new Date());
  const [view, setView] = useState<'day' | 'month'>('day');
  const [hoursFor, setHoursFor] = useState<string | null>(null);
  const [hoursValue, setHoursValue] = useState('8');
  const [busy, setBusy] = useState<string | null>(null);
  const { employees, attendance, setAttendance, loading, setupNeeded, reload } = usePayroll(date.getFullYear(), date.getMonth());

  const dateStr = ymd(date);
  const isToday = dateStr === ymd(new Date());
  const byKey = useMemo(() => {
    const m = new Map<string, Attendance>();
    attendance.forEach(a => m.set(`${a.employee_id}|${a.date}`, a));
    return m;
  }, [attendance]);

  const shift = (days: number) => setDate(d => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
  const shiftMonth = (n: number) => setDate(d => new Date(d.getFullYear(), d.getMonth() + n, 1));

  const mark = async (emp: Employee, type: AType, hours: number | null = null) => {
    const existing = byKey.get(`${emp.id}|${dateStr}`);
    setBusy(emp.id);
    // Tapping the active choice again clears it
    if (existing && existing.attendance_type === type && type !== 'hourly') {
      const { error } = await clearAttendance(emp.id, dateStr);
      setBusy(null);
      if (error) return toast.error('Could not clear');
      setAttendance(prev => prev.filter(a => a.id !== existing.id));
      return;
    }
    const { data, error } = await saveAttendance(emp.id, dateStr, type, type === 'hourly' ? hours : null);
    setBusy(null);
    if (error || !data) return toast.error('Could not save. Try again.');
    setAttendance(prev => [...prev.filter(a => !(a.employee_id === emp.id && a.date === dateStr)), data]);
  };

  const markAllFull = async () => {
    const todo = employees.filter(e => !byKey.has(`${e.id}|${dateStr}`));
    if (todo.length === 0) return toast.info('Everyone is already marked');
    setBusy('all');
    const results = await Promise.all(todo.map(e => saveAttendance(e.id, dateStr, 'full_day', null)));
    setBusy(null);
    const saved = results.filter(r => r.data).map(r => r.data as Attendance);
    setAttendance(prev => [...prev, ...saved]);
    if (saved.length < todo.length) toast.error('Some could not be saved');
    else toast.success(`${saved.length} marked full day`);
  };

  const counts = useMemo(() => {
    const c = { full_day: 0, half_day: 0, ot_day: 0, hourly: 0, absent: 0 } as Record<AType, number>;
    attendance.filter(a => a.date === dateStr).forEach(a => { c[a.attendance_type] += 1; });
    return c;
  }, [attendance, dateStr]);
  const unmarked = employees.filter(e => !byKey.has(`${e.id}|${dateStr}`)).length;

  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();

  if (setupNeeded) return <SetupNeeded />;
  if (loading && employees.length === 0) return <Loading />;
  if (!loading && employees.length === 0) {
    return <Empty title="Add employees first, then mark their attendance here." />;
  }

  return (
    <div>
      <PageHead title="Attendance" subtitle={view === 'day' ? 'Tap a button to mark. It saves instantly.' : 'Whole month at a glance. Tap a cell to open that day.'}>
        <div className="inline-flex rounded-full border bg-background p-0.5 shadow-sm">
          <button onClick={() => setView('day')} className={cn('flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium', view === 'day' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
            <CalendarDays className="h-4 w-4" />Day
          </button>
          <button onClick={() => setView('month')} className={cn('flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium', view === 'month' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
            <Grid3x3 className="h-4 w-4" />Month
          </button>
        </div>
      </PageHead>

      {view === 'day' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-2xl border bg-background p-2 shadow-sm">
            <Button variant="ghost" size="icon" onClick={() => shift(-1)} aria-label="Previous day"><ChevronLeft className="h-5 w-5" /></Button>
            <div className="text-center">
              <p className="font-semibold">{format(date, 'EEEE, d MMMM yyyy')}</p>
              <div className="mt-1 flex items-center justify-center gap-2">
                <Input
                  type="date"
                  value={dateStr}
                  onChange={e => e.target.value && setDate(new Date(e.target.value + 'T00:00:00'))}
                  className="h-8 w-40 text-sm"
                />
                {!isToday && <Button variant="outline" size="sm" className="h-8" onClick={() => setDate(new Date())}>Today</Button>}
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={() => shift(1)} aria-label="Next day"><ChevronRight className="h-5 w-5" /></Button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-emerald-100 px-3 py-1 font-medium text-emerald-800">Full {counts.full_day}</span>
            <span className="rounded-full bg-amber-100 px-3 py-1 font-medium text-amber-800">Half {counts.half_day}</span>
            <span className="rounded-full bg-blue-100 px-3 py-1 font-medium text-blue-800">OT {counts.ot_day}</span>
            <span className="rounded-full bg-violet-100 px-3 py-1 font-medium text-violet-800">Hours {counts.hourly}</span>
            <span className="rounded-full bg-rose-100 px-3 py-1 font-medium text-rose-800">Absent {counts.absent}</span>
            <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-600">Not marked {unmarked}</span>
            {unmarked > 0 && (
              <Button size="sm" variant="outline" className="ml-auto h-8 gap-1.5" disabled={busy === 'all'} onClick={markAllFull}>
                <Check className="h-4 w-4" />Mark rest as full day
              </Button>
            )}
          </div>

          <div className="space-y-3">
            {employees.map(emp => {
              const rec = byKey.get(`${emp.id}|${dateStr}`);
              return (
                <div key={emp.id} className="rounded-2xl border bg-background p-3.5 shadow-sm">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <p className="truncate font-semibold">{emp.name}</p>
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', rec ? 'bg-slate-100 text-slate-700' : 'bg-amber-50 text-amber-700')}>
                      {rec ? (rec.attendance_type === 'hourly' ? `${Number(rec.hours)} hrs` : ATTENDANCE_LABEL[rec.attendance_type]) : 'Not marked'}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {OPTIONS.map(o => {
                      const active = rec?.attendance_type === o.type;
                      return (
                        <button
                          key={o.type}
                          disabled={busy === emp.id || busy === 'all'}
                          onClick={() => {
                            if (o.type === 'hourly') {
                              setHoursFor(hoursFor === emp.id ? null : emp.id);
                              setHoursValue(String(rec?.hours ?? 8));
                            } else {
                              setHoursFor(null);
                              mark(emp, o.type);
                            }
                          }}
                          className={cn(
                            'rounded-xl border py-2.5 text-xs font-semibold transition active:scale-95 disabled:opacity-60',
                            active ? o.on : 'bg-background text-slate-700 hover:bg-muted'
                          )}
                        >
                          {o.short}
                        </button>
                      );
                    })}
                  </div>
                  {hoursFor === emp.id && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <Input type="number" inputMode="decimal" step="0.5" min="0" max="24" value={hoursValue} onChange={e => setHoursValue(e.target.value)} className="h-10 w-28" />
                      <span className="text-sm text-muted-foreground">hours worked</span>
                      <Button
                        size="sm"
                        className="ml-auto"
                        onClick={() => {
                          const h = parseFloat(hoursValue);
                          if (isNaN(h) || h <= 0 || h > 24) return toast.error('Enter hours between 0 and 24');
                          setHoursFor(null);
                          mark(emp, 'hourly', h);
                        }}
                      >
                        Save
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl border bg-background p-2 shadow-sm">
            <Button variant="ghost" size="icon" onClick={() => shiftMonth(-1)}><ChevronLeft className="h-5 w-5" /></Button>
            <p className="font-semibold">{MONTH_NAMES[date.getMonth()]} {date.getFullYear()}</p>
            <Button variant="ghost" size="icon" onClick={() => shiftMonth(1)}><ChevronRight className="h-5 w-5" /></Button>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-800">P full</span>
            <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-800">H half</span>
            <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-800">OT overtime day</span>
            <span className="rounded bg-violet-100 px-2 py-0.5 text-violet-800">number = hours</span>
            <span className="rounded bg-rose-100 px-2 py-0.5 text-rose-800">A absent</span>
          </div>
          <div className="overflow-x-auto rounded-2xl border bg-background shadow-sm">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-muted/50">
                  <th className="sticky left-0 z-10 min-w-[7rem] bg-muted px-3 py-2 text-left font-semibold">Employee</th>
                  {Array.from({ length: daysInMonth }, (_, i) => (
                    <th key={i} className="min-w-[2rem] px-1 py-2 text-center font-medium text-muted-foreground">{i + 1}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {employees.map(emp => (
                  <tr key={emp.id} className="border-t">
                    <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-medium">{emp.name}</td>
                    {Array.from({ length: daysInMonth }, (_, i) => {
                      const d = ymd(new Date(date.getFullYear(), date.getMonth(), i + 1));
                      const c = cellStyle(byKey.get(`${emp.id}|${d}`));
                      return (
                        <td key={i} className="p-0.5 text-center">
                          <button
                            onClick={() => { setDate(new Date(date.getFullYear(), date.getMonth(), i + 1)); setView('day'); }}
                            className={cn('h-7 w-full min-w-[1.8rem] rounded font-semibold', c.cls)}
                          >
                            {c.text}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button variant="ghost" size="sm" onClick={() => reload(true)}>Refresh</Button>
        </div>
      )}
    </div>
  );
};

export default AttendancePage;
