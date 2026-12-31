import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { LayoutDashboard, Users, CalendarCheck, Wallet, Banknote } from 'lucide-react';
import Navbar from '@/components/Navbar';
import { cn } from '@/lib/utils';

const tabs = [
  { to: '/payroll', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/payroll/employees', label: 'Employees', icon: Users },
  { to: '/payroll/attendance', label: 'Attendance', icon: CalendarCheck },
  { to: '/payroll/advances', label: 'Advances', icon: Wallet },
  { to: '/payroll/salary', label: 'Salary', icon: Banknote },
];

const PayrollLayout = () => {
  const { search } = useLocation(); // keeps the chosen month when switching tabs
  return (
    <div className="min-h-screen flex flex-col bg-slate-50/60">
      <Navbar />
      <div className="sticky top-16 z-40 border-b bg-background/95 backdrop-blur">
        <div className="container">
          <nav className="grid grid-cols-5 gap-1 py-2 sm:flex sm:gap-1.5">
            {tabs.map(t => (
              <NavLink
                key={t.to}
                to={{ pathname: t.to, search }}
                end={t.end}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-medium transition-colors sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-4 sm:py-2 sm:text-sm',
                    isActive ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted'
                  )
                }
              >
                <t.icon className="h-4 w-4" />
                {t.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </div>
      <main className="container flex-1 py-5 pb-16">
        <div className="mx-auto max-w-5xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default PayrollLayout;
