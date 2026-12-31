-- Pankti payroll reset: keep only Jitu (wage 764), clear advances, mark Dec 2026 attendance.
-- WARNING: permanently deletes other employees and ALL advances. Run once in Supabase > SQL Editor.
do $$
declare jid uuid;
begin
  delete from employee_advances;

  select id into jid from employees where name ilike 'jitu%' order by created_at limit 1;
  if jid is null then
    insert into employees (name, daily_wage, overtime_rate) values ('Jitu', 764, 1.5) returning id into jid;
  else
    update employees set daily_wage = 764 where id = jid;
  end if;

  delete from salary_payments where employee_id <> jid;
  delete from attendance where employee_id <> jid;
  delete from employees where id <> jid;

  -- Dec 2026: 1st to 30th, Sundays-Saturdays except Mondays = 26 days
  delete from attendance where employee_id = jid and date between '2026-12-01' and '2026-12-31';
  insert into attendance (employee_id, date, attendance_type)
  select jid, d::date, 'full_day'
  from generate_series('2026-12-01'::date, '2026-12-30'::date, '1 day') d
  where extract(isodow from d) <> 1;
end $$;

select (select count(*) from employees) employees, (select count(*) from employee_advances) advances,
       (select count(*) from attendance) attendance_days;
