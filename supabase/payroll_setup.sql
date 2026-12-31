-- Pankti Engineering - Payroll setup (safe to run more than once)
-- Paste this whole file into Supabase > SQL Editor > Run.

create extension if not exists pgcrypto;

create table if not exists employees (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone_number text,
  address text,
  daily_wage numeric(12,2) not null,
  overtime_rate numeric(4,2) default 1.5,
  created_at timestamptz not null default now(),
  user_id uuid not null default '00000000-0000-0000-0000-000000000000'
);

create table if not exists attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete cascade,
  date date not null,
  attendance_type text not null,
  hours numeric(4,2),
  created_at timestamptz not null default now(),
  user_id uuid not null default '00000000-0000-0000-0000-000000000000',
  constraint unique_employee_date unique (employee_id, date)
);
alter table attendance drop constraint if exists attendance_attendance_type_check;
alter table attendance add constraint attendance_attendance_type_check
  check (attendance_type in ('full_day','half_day','hourly','absent','ot_day'));
create index if not exists idx_attendance_date on attendance (date);

create table if not exists employee_advances (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete cascade,
  amount numeric(12,2) not null,
  transaction_type text not null,
  date date not null,
  notes text,
  created_at timestamptz not null default now(),
  user_id uuid not null default '00000000-0000-0000-0000-000000000000'
);
create index if not exists idx_employee_advances_employee on employee_advances (employee_id);

-- New: one row per employee per month once salary is paid
create table if not exists salary_payments (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete cascade,
  month text not null,                       -- e.g. 2026-12
  gross numeric(12,2) not null,
  advance_deducted numeric(12,2) not null default 0,
  net_paid numeric(12,2) not null,
  paid_on date not null default current_date,
  notes text,
  created_at timestamptz not null default now(),
  user_id uuid not null default '00000000-0000-0000-0000-000000000000',
  constraint unique_salary_month unique (employee_id, month)
);

-- Same open access the rest of the app already uses (the app is protected by its PIN screen)
do $$
declare t text;
begin
  foreach t in array array['employees','attendance','employee_advances','salary_payments'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists payroll_open_access on %I', t);
    execute format('create policy payroll_open_access on %I for all to anon, authenticated using (true) with check (true)', t);
  end loop;
end $$;
