import { Attendance } from '@/types';
import { ymd } from '@/lib/payroll';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const dayLook = (r?: Attendance) => {
  if (!r) return { label: '', cls: 'bg-background text-muted-foreground' };
  switch (r.attendance_type) {
    case 'full_day': return { label: Number(r.hours) > 0 ? `F+${Number(r.hours)}` : 'Full', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    case 'half_day': return { label: 'Half', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
    case 'ot_day': return { label: 'OT', cls: 'bg-blue-100 text-blue-800 border-blue-200' };
    case 'hourly': return { label: `${Number(r.hours || 0)}h`, cls: 'bg-violet-100 text-violet-800 border-violet-200' };
    default: return { label: 'Abs', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
  }
};

export function CalendarLegend() {
  return (
    <div className="flex flex-wrap gap-1.5 text-[11px]">
      <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-800">Full</span>
      <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-800">Half</span>
      <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-800">OT day</span>
      <span className="rounded bg-violet-100 px-2 py-0.5 text-violet-800">Hours</span>
      <span className="rounded bg-rose-100 px-2 py-0.5 text-rose-800">Absent</span>
      <span className="rounded border px-2 py-0.5 text-muted-foreground">Not marked</span>
    </div>
  );
}

/** Full month calendar for one employee. `records` may contain other employees; only matching ones are used. */
export default function EmployeeCalendar({
  year, month, employeeId, records, onDayClick,
}: {
  year: number;
  month: number;
  employeeId: string;
  records: Attendance[];
  onDayClick?: (date: string) => void;
}) {
  const map = new Map<string, Attendance>();
  records.forEach(r => { if (r.employee_id === employeeId) map.set(r.date, r); });
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const today = ymd(new Date());
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div>
      <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
        {WEEKDAYS.map((w, i) => <div key={w} className={i === 0 ? 'text-rose-500' : ''}>{w}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (d === null) return <div key={i} />;
          const date = ymd(new Date(year, month, d));
          const look = dayLook(map.get(date));
          const Tag = onDayClick ? 'button' : 'div';
          return (
            <Tag
              key={i}
              {...(onDayClick ? { onClick: () => onDayClick(date), type: 'button' as const } : {})}
              className={cn(
                'flex aspect-square flex-col items-center justify-center rounded-lg border text-center leading-tight',
                look.cls,
                date === today && 'ring-2 ring-primary',
                onDayClick && 'transition active:scale-95'
              )}
            >
              <span className="text-sm font-semibold">{d}</span>
              <span className="text-[10px] font-medium">{look.label || '\u00A0'}</span>
            </Tag>
          );
        })}
      </div>
    </div>
  );
}
