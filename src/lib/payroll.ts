import { format } from 'date-fns';
import { Attendance, Employee, EmployeeAdvance, SalaryPayment } from '@/types';
import setupSql from '../../supabase/payroll_setup.sql?raw';

export const SETUP_SQL = setupSql;

/** A normal working day is this many hours (used to turn "hourly" attendance into a part of a day). */
export const HOURS_PER_DAY = 8;

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Local-date string (yyyy-MM-dd). Never use toISOString() for this: in India it gives the previous day. */
export const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
export const monthKey = (year: number, month: number) => `${year}-${String(month + 1).padStart(2, '0')}`;
export const monthRange = (year: number, month: number) => ({
  start: ymd(new Date(year, month, 1)),
  end: ymd(new Date(year, month + 1, 0)),
});
export const money = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

export interface MonthSummary {
  full: number;
  half: number;
  ot: number;
  hourlyHours: number;
  otHours: number;
  absent: number;
  payableDays: number;
  basePay: number;
  otPay: number;
  gross: number;
}

export function summarize(emp: Employee, records: Attendance[]): MonthSummary {
  const s: MonthSummary = { full: 0, half: 0, ot: 0, hourlyHours: 0, otHours: 0, absent: 0, payableDays: 0, basePay: 0, otPay: 0, gross: 0 };
  for (const r of records) {
    if (r.employee_id !== emp.id) continue;
    switch (r.attendance_type) {
      case 'full_day': s.full += 1; s.otHours += Number(r.hours || 0); break;
      case 'half_day': s.half += 1; break;
      case 'ot_day': s.ot += 1; break;
      case 'hourly': s.hourlyHours += Number(r.hours || 0); break;
      case 'absent': s.absent += 1; break;
    }
  }
  const wage = Number(emp.daily_wage);
  const rate = Number(emp.overtime_rate || 1.5);
  s.payableDays = s.full + s.half * 0.5 + s.hourlyHours / HOURS_PER_DAY + s.ot;
  s.basePay = wage * (s.full + s.half * 0.5 + s.hourlyHours / HOURS_PER_DAY);
  s.otPay = wage * rate * s.ot + (wage / HOURS_PER_DAY) * rate * s.otHours;
  s.gross = Math.round(s.basePay + s.otPay);
  return s;
}

export const advanceTotal = (advances: EmployeeAdvance[], employeeId: string) =>
  advances.filter(a => a.employee_id === employeeId).reduce((t, a) => t + Number(a.amount), 0);

export const deductedTotal = (payments: SalaryPayment[], employeeId: string) =>
  payments.filter(p => p.employee_id === employeeId).reduce((t, p) => t + Number(p.advance_deducted), 0);

/** Advance still to be recovered from this employee. */
export const advanceBalance = (advances: EmployeeAdvance[], payments: SalaryPayment[], employeeId: string) =>
  Math.max(0, advanceTotal(advances, employeeId) - deductedTotal(payments, employeeId));

export const ATTENDANCE_LABEL: Record<Attendance['attendance_type'], string> = {
  full_day: 'Full day',
  half_day: 'Half day',
  ot_day: 'OT day',
  hourly: 'Hours',
  absent: 'Absent',
};

export const wa = (phone: string | null | undefined, text: string) => {
  const digits = (phone || '').replace(/\D/g, '');
  const num = digits.length === 10 ? '91' + digits : digits;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
};

export const monthLabel = (key: string) => {
  const y = parseInt(key.slice(0, 4), 10);
  const m = parseInt(key.slice(5, 7), 10) - 1;
  return `${MONTH_NAMES[m]} ${y}`;
};
