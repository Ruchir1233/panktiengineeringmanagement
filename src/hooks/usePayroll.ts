import { useCallback, useEffect, useState } from 'react';
import { Attendance, Employee, EmployeeAdvance, SalaryPayment } from '@/types';
import { fetchAdvancesRaw, fetchAttendanceRange, fetchEmployeesRaw, fetchSalaryPayments } from '@/lib/supabase';
import { monthRange } from '@/lib/payroll';

const isMissingTable = (e: any) =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache|Could not find the table/i.test(e.message || ''));

/** Loads everything the payroll screens need for one month. */
export function usePayroll(year: number, month: number) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [advances, setAdvances] = useState<EmployeeAdvance[]>([]);
  const [payments, setPayments] = useState<SalaryPayment[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    const { start, end } = monthRange(year, month);
    const [e, a, att, p] = await Promise.all([
      fetchEmployeesRaw(), fetchAdvancesRaw(), fetchAttendanceRange(start, end), fetchSalaryPayments(),
    ]);
    const firstError = e.error || a.error || att.error || p.error;
    setSetupNeeded([e.error, a.error, att.error, p.error].some(isMissingTable));
    setError(firstError && !isMissingTable(firstError) ? firstError.message : null);
    setEmployees(e.data);
    setAdvances(a.data);
    setAttendance(att.data);
    setPayments(p.data);
    setLoading(false);
  }, [year, month]);

  useEffect(() => { reload(); }, [reload]);

  return { employees, advances, payments, attendance, setAttendance, loading, setupNeeded, error, reload };
}
