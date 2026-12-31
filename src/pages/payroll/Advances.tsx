import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ArrowDownCircle, ArrowUpCircle, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { addEmployeeAdvance, deleteEmployeeAdvance } from '@/lib/supabase';
import { usePayroll } from '@/hooks/usePayroll';
import { advanceBalance, advanceTotal, money, monthLabel, ymd } from '@/lib/payroll';
import { cn } from '@/lib/utils';
import { Empty, Loading, PageHead, SetupNeeded, useMonth } from '@/components/payroll/common';

const MODES = ['Cash', 'UPI', 'Bank Transfer', 'Other'];

const Advances = () => {
  const { year, month } = useMonth();
  const { employees, advances, payments, loading, setupNeeded, reload } = usePayroll(year, month);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ employee_id: '', date: ymd(new Date()), amount: '', mode: MODES[0], notes: '' });

  const empName = (id: string) => employees.find(e => e.id === id)?.name || 'Unknown';

  const ledger = useMemo(() => {
    const given = advances.map(a => ({
      key: 'a' + a.id, id: a.id, kind: 'given' as const, employee_id: a.employee_id,
      date: a.date, amount: Number(a.amount), note: [a.transaction_type, a.notes].filter(Boolean).join(' · '),
    }));
    const recovered = payments.filter(p => Number(p.advance_deducted) > 0).map(p => ({
      key: 'p' + p.id, id: p.id, kind: 'recovered' as const, employee_id: p.employee_id,
      date: p.paid_on, amount: Number(p.advance_deducted), note: `Cut from ${monthLabel(p.month)} salary`,
    }));
    return [...given, ...recovered]
      .filter(r => r.employee_id === detailId)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }, [advances, payments, detailId]);

  const outstanding = employees.reduce((t, e) => t + advanceBalance(advances, payments, e.id), 0);

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const amount = parseFloat(form.amount);
    if (!form.employee_id) return toast.error('Choose the employee');
    if (isNaN(amount) || amount <= 0) return toast.error('Enter a valid amount');
    setSaving(true);
    const res = await addEmployeeAdvance({
      employee_id: form.employee_id, amount, transaction_type: form.mode, date: form.date, notes: form.notes.trim() || null,
    });
    setSaving(false);
    if (!res) return toast.error('Could not save the advance');
    toast.success('Advance recorded');
    setOpen(false);
    setForm({ ...form, amount: '', notes: '' });
    reload(true);
  };

  const removeAdvance = async (id: string) => {
    if (!confirm('Delete this advance entry?')) return;
    const ok = await deleteEmployeeAdvance(id);
    if (!ok) return toast.error('Could not delete');
    reload(true);
  };

  if (setupNeeded) return <SetupNeeded />;
  if (loading) return <Loading />;

  return (
    <div className="space-y-5">
      <PageHead title="Advances" subtitle={`Total still to recover: ${money(outstanding)}`}>
        <Button className="gap-1.5" onClick={() => { setForm(f => ({ ...f, date: ymd(new Date()) })); setOpen(true); }} disabled={employees.length === 0}>
          <Plus className="h-4 w-4" />Give advance
        </Button>
      </PageHead>

      {employees.length === 0 ? (
        <Empty title="Add employees first." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {employees.map(e => {
              const given = advanceTotal(advances, e.id);
              const bal = advanceBalance(advances, payments, e.id);
              return (
                <button
                  key={e.id}
                  onClick={() => setDetailId(e.id)}
                  className="flex w-full min-w-0 items-center gap-3 rounded-2xl border bg-background p-4 text-left shadow-sm transition active:scale-[0.99]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-lg font-semibold">{e.name}</p>
                    <p className="text-xs text-muted-foreground">{money(given)} given in total</p>
                  </div>
                  <div className="text-right">
                    <p className={cn('text-2xl font-bold leading-none', bal > 0 ? 'text-rose-600' : 'text-emerald-600')}>{money(bal)}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{bal > 0 ? 'still owed' : 'nothing owed'}</p>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* One employee's transactions */}
      <Dialog open={!!detailId} onOpenChange={o => !o && setDetailId(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          {detailId && (() => {
            const given = advanceTotal(advances, detailId);
            const bal = advanceBalance(advances, payments, detailId);
            return (
              <>
                <DialogHeader>
                  <DialogTitle>{empName(detailId)}</DialogTitle>
                  <DialogDescription>All advance transactions</DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 p-2.5"><p className="text-[11px] text-muted-foreground">Given</p><p className="font-bold">{money(given)}</p></div>
                  <div className="rounded-xl bg-emerald-50 p-2.5"><p className="text-[11px] text-muted-foreground">Recovered</p><p className="font-bold text-emerald-700">{money(given - bal)}</p></div>
                  <div className="rounded-xl bg-rose-50 p-2.5"><p className="text-[11px] text-muted-foreground">Owed</p><p className="font-bold text-rose-600">{money(bal)}</p></div>
                </div>
                <Button className="w-full gap-1.5" onClick={() => { setForm(f => ({ ...f, employee_id: detailId, date: ymd(new Date()) })); setOpen(true); }}>
                  <Plus className="h-4 w-4" />Give advance to {empName(detailId).split(' ')[0]}
                </Button>
                {ledger.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">No transactions yet.</p>
                ) : (
                  <div className="divide-y rounded-xl border">
                    {ledger.map(r => (
                      <div key={r.key} className="flex items-center gap-3 p-3">
                        {r.kind === 'given'
                          ? <ArrowUpCircle className="h-6 w-6 shrink-0 text-rose-500" />
                          : <ArrowDownCircle className="h-6 w-6 shrink-0 text-emerald-500" />}
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">{r.kind === 'given' ? 'Advance given' : 'Cut from salary'}</p>
                          <p className="truncate text-xs text-muted-foreground">{format(new Date(r.date + 'T00:00:00'), 'd MMM yyyy')}{r.note ? ` · ${r.note}` : ''}</p>
                        </div>
                        <p className={cn('font-semibold', r.kind === 'given' ? 'text-rose-600' : 'text-emerald-600')}>
                          {r.kind === 'given' ? '+' : '−'}{money(r.amount)}
                        </p>
                        {r.kind === 'given' && (
                          <Button variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground hover:text-destructive" onClick={() => removeAdvance(r.id)} aria-label="Delete">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Give advance</DialogTitle>
            <DialogDescription>It will be cut from salary when you mark salary as paid.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Employee</Label>
              <Select value={form.employee_id} onValueChange={v => setForm({ ...form, employee_id: v })}>
                <SelectTrigger><SelectValue placeholder="Choose employee" /></SelectTrigger>
                <SelectContent>{employees.map(e => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="a-amt">Amount (₹)</Label>
                <Input id="a-amt" type="number" inputMode="decimal" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="a-date">Date</Label>
                <Input id="a-date" type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Paid by</Label>
              <Select value={form.mode} onValueChange={v => setForm({ ...form, mode: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{MODES.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="a-notes">Note</Label>
              <Textarea id="a-notes" rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save advance'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Advances;
