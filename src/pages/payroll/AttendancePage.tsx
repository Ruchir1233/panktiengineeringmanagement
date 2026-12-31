import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight, Grid3x3, Check, CalendarRange, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import EmployeeCalendar, { CalendarLegend } from '@/components/payroll/EmployeeCalendar';
import { summarize } from '@/lib/payroll';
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

/** Extra overtime hours on top of a full day (paid at the employee's OT rate, 1.5x by default). */
const OtRow = ({ current, onSave, disabled }: { current: number; onSave: (h: number) => void; disabled?: boolean }) => {
  const [v, setV] = useState(current ? String(current) : '');
  return (
    <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-blue-50 p-2">
      <span className="text-sm font-medium text-blue-800">OT hours</span>
      <Input type="number" inputMode="decimal" step="0.5" min="0" max="16" placeholder="0" value={v} onChange={e => setV(e.target.value)} className="h-9 w-20 bg-white" />
      <Button
        size="sm"
        className="ml-auto"
        disabled={disabled}
        onClick={() => {
          const h = v === '' ? 0 : parseFloat(v);
          if (isNaN(h) || h < 0 || h > 16) return toast.error('Enter OT hours between 0 and 16');
          onSave(h);
        }}
      >
        Save OT
      </Button>
    </div>
  );
};

const MarkCard = ({ emp, rec, off, onMark, onOt }: {
  emp: Employee; rec?: Attendance; off: boolean;
  onMark: (type: AType, hours?: number | null) => void; onOt: (h: number) => void;
}) => {
  const [hoursFor, setHoursFor] = useState(false);
  const [hoursValue, setHoursValue] = useState('8');
  const ot = rec?.attendance_type === 'full_day' ? Number(rec.hours || 0) : 0;
  const big: { type: AType; label: string; on: string }[] = [
    { type: 'full_day', label: 'Present', on: 'bg-emerald-600 text-white border-emerald-600' },
    { type: 'half_day', label: 'Half', on: 'bg-amber-500 text-white border-amber-500' },
    { type: 'absent', label: 'Absent', on: 'bg-rose-600 text-white border-rose-600' },
  ];
  return (
  <div className="rounded-2xl border bg-background p-3 shadow-sm">
    <div className="mb-3 flex items-center justify-between gap-2">
      <p className="truncate text-lg font-semibold">{emp.name}</p>
      <span className={cn('shrink-0 rounded-full px-3 py-1 text-xs font-medium', rec ? 'bg-slate-100 text-slate-700' : 'bg-amber-50 text-amber-700')}>
        {rec
          ? rec.attendance_type === 'hourly' ? `${Number(rec.hours)} hrs`
            : rec.attendance_type === 'full_day' && ot > 0 ? `Present + ${ot}h OT`
            : rec.attendance_type === 'full_day' ? 'Present' : ATTENDANCE_LABEL[rec.attendance_type]
          : 'Not marked'}
      </span>
    </div>
    <div className="grid grid-cols-3 gap-2">
      {big.map(o => (
        <button
          key={o.type}
          disabled={off}
          onClick={() => { setHoursFor(false); onMark(o.type); }}
          className={cn(
            'h-14 rounded-xl border-2 text-base font-semibold transition active:scale-95 disabled:opacity-60',
            rec?.attendance_type === o.type ? o.on : 'bg-background text-slate-700'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>

    {rec?.attendance_type === 'full_day' && (
      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-blue-50 px-3 py-2">
        <span className="whitespace-nowrap text-sm font-medium text-blue-900">OT hours</span>
        <div className="flex items-center gap-2">
          <button disabled={off || ot <= 0} onClick={() => onOt(Math.max(0, ot - 0.5))} className="h-9 w-9 shrink-0 rounded-full border-2 border-blue-300 bg-white text-xl font-bold text-blue-800 active:scale-95 disabled:opacity-40" aria-label="Less OT">−</button>
          <span className="w-9 text-center text-lg font-bold text-blue-900">{ot}</span>
          <button disabled={off || ot >= 16} onClick={() => onOt(ot + 0.5)} className="h-9 w-9 shrink-0 rounded-full border-2 border-blue-300 bg-white text-xl font-bold text-blue-800 active:scale-95 disabled:opacity-40" aria-label="More OT">+</button>
        </div>
      </div>
    )}

    <div className="mt-2 flex gap-2">
      {OPTIONS.filter(o => o.type === 'ot_day' || o.type === 'hourly').map(o => (
        <button
          key={o.type}
          disabled={off}
          onClick={() => {
            if (o.type === 'hourly') {
              setHoursFor(h => !h);
              setHoursValue(String(rec?.hours ?? 8));
            } else { setHoursFor(false); onMark(o.type); }
          }}
          className={cn('flex-1 rounded-lg border py-2 text-xs font-medium active:scale-95', rec?.attendance_type === o.type ? o.on : 'bg-muted/40 text-slate-600')}
        >
          {o.type === 'ot_day' ? 'Full OT day (1.5x)' : 'Only some hours'}
        </button>
      ))}
    </div>
    {hoursFor && (
      <div className="mt-2.5 flex items-center gap-2">
        <Input type="number" inputMode="decimal" step="0.5" min="0" max="24" value={hoursValue} onChange={e => setHoursValue(e.target.value)} className="h-11 w-24 text-base" />
        <span className="text-sm text-muted-foreground">hours worked</span>
        <Button
          className="ml-auto h-11"
          onClick={() => {
            const h = parseFloat(hoursValue);
            if (isNaN(h) || h <= 0 || h > 24) return toast.error('Enter hours between 0 and 24');
            setHoursFor(false);
            onMark('hourly', h);
          }}
        >
          Save
        </Button>
      </div>
    )}
  </div>
  );
};

const AttendancePage = () => {
  const [date, setDate] = useState(new Date());
  const [view, setView] = useState<'day' | 'all' | 'month' | 'calendar'>('day');
  const [dayOpen, setDayOpen] = useState<string | null>(null);
  const [calEmp, setCalEmp] = useState<string>('');
  const [editDate, setEditDate] = useState<string | null>(null);
  const [editHours, setEditHours] = useState('8');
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

  const mark = async (emp: Employee, type: AType, hours: number | null = null, ds: string = dateStr) => {
    const existing = byKey.get(`${emp.id}|${ds}`);
    setBusy(emp.id);
    // Tapping the active choice again clears it
    if (existing && existing.attendance_type === type && type !== 'hourly') {
      const { error } = await clearAttendance(emp.id, ds);
      setBusy(null);
      if (error) return toast.error('Could not clear');
      setAttendance(prev => prev.filter(a => a.id !== existing.id));
      return;
    }
    const { data, error } = await saveAttendance(emp.id, ds, type, type === 'hourly' || type === 'full_day' ? hours : null);
    setBusy(null);
    if (error || !data) return toast.error('Could not save. Try again.');
    setAttendance(prev => [...prev.filter(a => !(a.employee_id === emp.id && a.date === ds)), data]);
  };

  const setOt = async (emp: Employee, h: number, ds: string = dateStr) => {
    setBusy(emp.id);
    const { data, error } = await saveAttendance(emp.id, ds, 'full_day', h > 0 ? h : null);
    setBusy(null);
    if (error || !data) return toast.error('Could not save. Try again.');
    setAttendance(prev => [...prev.filter(a => !(a.employee_id === emp.id && a.date === ds)), data]);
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
      <PageHead title="Attendance" subtitle={view === 'day' ? 'Tap a button to mark. It saves instantly.' : view === 'all' ? 'Everyone in one calendar. Tap a day to update it.' : view === 'month' ? 'Whole month at a glance. Tap a cell to open that day.' : 'One employee, full month calendar. Tap a date to change it.'}>
        <div className="grid w-full grid-cols-4 rounded-full border bg-background p-0.5 shadow-sm sm:inline-grid sm:w-auto">
          {([
            ['day', 'Day', CalendarDays],
            ['all', 'Calendar', CalendarRange],
            ['month', 'Grid', Grid3x3],
            ['calendar', 'Person', Users],
          ] as const).map(([v, label, Icon]) => (
            <button
              key={v}
              onClick={() => { setView(v); if (v === 'calendar' && !calEmp && employees[0]) setCalEmp(employees[0].id); }}
              className={cn('flex items-center justify-center gap-1 rounded-full px-2 py-2 text-xs font-medium sm:px-3.5 sm:text-sm', view === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
            >
              <Icon className="h-4 w-4" />{label}
            </button>
          ))}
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
            {employees.map(emp => (
              <MarkCard
                key={emp.id}
                emp={emp}
                rec={byKey.get(`${emp.id}|${dateStr}`)}
                off={busy === emp.id || busy === 'all'}
                onMark={(t, h = null) => mark(emp, t, h)}
                onOt={h => setOt(emp, h)}
              />
            ))}
          </div>
        </div>
      ) : view === 'all' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-2xl border bg-background p-2 shadow-sm">
            <Button variant="ghost" size="icon" onClick={() => shiftMonth(-1)}><ChevronLeft className="h-5 w-5" /></Button>
            <p className="font-semibold">{MONTH_NAMES[date.getMonth()]} {date.getFullYear()}</p>
            <Button variant="ghost" size="icon" onClick={() => shiftMonth(1)}><ChevronRight className="h-5 w-5" /></Button>
          </div>
          <div className="rounded-2xl border bg-background p-2 shadow-sm sm:p-4">
            <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((w, i) => <div key={w} className={i === 0 ? 'text-rose-500' : ''}>{w}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {[...Array(new Date(date.getFullYear(), date.getMonth(), 1).getDay()).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)].map((d, i) => {
                if (d === null) return <div key={i} />;
                const ds = ymd(new Date(date.getFullYear(), date.getMonth(), d));
                const day = attendance.filter(a => a.date === ds);
                const P = day.filter(a => a.attendance_type === 'full_day' || a.attendance_type === 'ot_day' || a.attendance_type === 'hourly').length;
                const H = day.filter(a => a.attendance_type === 'half_day').length;
                const A = day.filter(a => a.attendance_type === 'absent').length;
                const OT = day.filter(a => a.attendance_type === 'ot_day' || (a.attendance_type === 'full_day' && Number(a.hours) > 0)).length;
                const chip = (n: number, label: string, cls: string) => n > 0 && <span className={cn('rounded px-1 text-[10px] font-semibold leading-4', cls)}>{n}{label}</span>;
                return (
                  <button
                    key={i}
                    onClick={() => setDayOpen(ds)}
                    className={cn('flex min-h-[4.5rem] flex-col items-center gap-0.5 rounded-lg border p-1 text-center transition active:scale-95', ds === ymd(new Date()) ? 'border-primary ring-1 ring-primary' : 'bg-background', day.length === 0 && 'bg-muted/20')}
                  >
                    <span className="text-sm font-semibold">{d}</span>
                    {chip(P, 'P', 'bg-emerald-100 text-emerald-800')}
                    {chip(H, 'H', 'bg-amber-100 text-amber-800')}
                    {chip(A, 'A', 'bg-rose-100 text-rose-800')}
                    {chip(OT, 'OT', 'bg-blue-100 text-blue-800')}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-800">P present</span>
            <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-800">H half</span>
            <span className="rounded bg-rose-100 px-2 py-0.5 text-rose-800">A absent</span>
            <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-800">OT overtime</span>
          </div>

          <Dialog open={!!dayOpen} onOpenChange={o => !o && setDayOpen(null)}>
            <DialogContent className="max-h-[92vh] w-[calc(100vw-1.5rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-2xl p-4 sm:max-w-md sm:p-6">
              {dayOpen && (
                <>
                  <DialogHeader>
                    <DialogTitle className="pr-6 text-left">{format(new Date(dayOpen + 'T00:00:00'), 'EEEE, d MMMM')}</DialogTitle>
                    <DialogDescription className="text-left">Update attendance. It saves instantly.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-3">
                    {employees.map(emp => (
                      <MarkCard
                        key={emp.id}
                        emp={emp}
                        rec={byKey.get(`${emp.id}|${dayOpen}`)}
                        off={busy === emp.id}
                        onMark={(t, h = null) => mark(emp, t, h, dayOpen)}
                        onOt={h => setOt(emp, h, dayOpen)}
                      />
                    ))}
                  </div>
                  <Button className="h-12" onClick={() => setDayOpen(null)}>Done</Button>
                </>
              )}
            </DialogContent>
          </Dialog>
        </div>
      ) : view === 'month' ? (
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
      ) : (
        <div className="space-y-4">
          <Select value={calEmp || employees[0]?.id} onValueChange={setCalEmp}>
            <SelectTrigger className="h-11 bg-background"><SelectValue placeholder="Choose employee" /></SelectTrigger>
            <SelectContent>{employees.map(e => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent>
          </Select>
          <div className="flex items-center justify-between rounded-2xl border bg-background p-2 shadow-sm">
            <Button variant="ghost" size="icon" onClick={() => shiftMonth(-1)}><ChevronLeft className="h-5 w-5" /></Button>
            <p className="font-semibold">{MONTH_NAMES[date.getMonth()]} {date.getFullYear()}</p>
            <Button variant="ghost" size="icon" onClick={() => shiftMonth(1)}><ChevronRight className="h-5 w-5" /></Button>
          </div>
          {(() => {
            const emp = employees.find(e => e.id === (calEmp || employees[0]?.id));
            if (!emp) return null;
            const sm = summarize(emp, attendance);
            return (
              <>
                <div className="rounded-2xl border bg-background p-3 shadow-sm sm:p-4">
                  <EmployeeCalendar
                    year={date.getFullYear()}
                    month={date.getMonth()}
                    employeeId={emp.id}
                    records={attendance}
                    onDayClick={d => { setEditDate(d); const r = byKey.get(`${emp.id}|${d}`); setEditHours(String(r?.hours ?? 8)); }}
                  />
                </div>
                <CalendarLegend />
                <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
                  {[['Full', sm.full, 'bg-emerald-50 text-emerald-800'], ['Half', sm.half, 'bg-amber-50 text-amber-800'], ['OT days', sm.ot, 'bg-blue-50 text-blue-800'],
                    ['Hours', sm.hourlyHours, 'bg-violet-50 text-violet-800'], ['Absent', sm.absent, 'bg-rose-50 text-rose-800'], ['Paid days', sm.payableDays % 1 === 0 ? sm.payableDays : sm.payableDays.toFixed(1), 'bg-slate-100 text-slate-800']].map(([l, v, c]) => (
                    <div key={String(l)} className={cn('rounded-xl py-2', String(c))}>
                      <p className="text-lg font-bold leading-none">{v}</p>
                      <p className="mt-1 text-[11px]">{l}</p>
                    </div>
                  ))}
                </div>
                <Dialog open={!!editDate} onOpenChange={o => !o && setEditDate(null)}>
                  <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                      <DialogTitle>{emp.name}</DialogTitle>
                      <DialogDescription>{editDate && format(new Date(editDate + 'T00:00:00'), 'EEEE, d MMMM yyyy')}</DialogDescription>
                    </DialogHeader>
                    {editDate && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                          {OPTIONS.filter(o => o.type !== 'hourly').map(o => {
                            const active = byKey.get(`${emp.id}|${editDate}`)?.attendance_type === o.type;
                            return (
                              <button
                                key={o.type}
                                onClick={async () => { await mark(emp, o.type, null, editDate); setEditDate(null); }}
                                className={cn('rounded-xl border py-3 text-sm font-semibold', active ? o.on : 'bg-background hover:bg-muted')}
                              >
                                {ATTENDANCE_LABEL[o.type]}
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex items-center gap-2">
                          <Input type="number" inputMode="decimal" step="0.5" value={editHours} onChange={e => setEditHours(e.target.value)} className="h-10 w-24" />
                          <Button
                            variant="outline"
                            className="flex-1"
                            onClick={async () => {
                              const h = parseFloat(editHours);
                              if (isNaN(h) || h <= 0 || h > 24) return toast.error('Enter hours between 0 and 24');
                              await mark(emp, 'hourly', h, editDate);
                              setEditDate(null);
                            }}
                          >
                            Save as hours
                          </Button>
                        </div>
                        {byKey.get(`${emp.id}|${editDate}`)?.attendance_type === 'full_day' && (
                          <OtRow key={editDate + String(byKey.get(`${emp.id}|${editDate}`)?.hours)} current={Number(byKey.get(`${emp.id}|${editDate}`)?.hours || 0)} onSave={async h => { await setOt(emp, h, editDate); setEditDate(null); }} />
                        )}
                        {byKey.get(`${emp.id}|${editDate}`) && (
                          <Button
                            variant="ghost"
                            className="w-full text-destructive hover:text-destructive"
                            onClick={async () => {
                              const { error } = await clearAttendance(emp.id, editDate);
                              if (error) return toast.error('Could not clear');
                              setAttendance(prev => prev.filter(a => !(a.employee_id === emp.id && a.date === editDate)));
                              setEditDate(null);
                            }}
                          >
                            Clear this day
                          </Button>
                        )}
                      </div>
                    )}
                  </DialogContent>
                </Dialog>
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
};

export default AttendancePage;
