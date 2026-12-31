import { useState } from 'react';
import { Pencil, Phone, Plus, Trash2, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { addEmployee, deleteEmployee, updateEmployee } from '@/lib/supabase';
import { usePayroll } from '@/hooks/usePayroll';
import { advanceBalance, money } from '@/lib/payroll';
import { Employee } from '@/types';
import { Empty, Loading, PageHead, SetupNeeded, useMonth } from '@/components/payroll/common';

const blank = { name: '', phone_number: '', address: '', daily_wage: '', overtime_rate: '1.5' };

const Employees = () => {
  const { year, month } = useMonth();
  const { employees, advances, payments, loading, setupNeeded, reload } = usePayroll(year, month);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);

  const openNew = () => { setEditing(null); setForm(blank); setOpen(true); };
  const openEdit = (e: Employee) => {
    setEditing(e);
    setForm({
      name: e.name, phone_number: e.phone_number || '', address: e.address || '',
      daily_wage: String(e.daily_wage), overtime_rate: String(e.overtime_rate ?? 1.5),
    });
    setOpen(true);
  };

  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const wage = parseFloat(form.daily_wage);
    const rate = parseFloat(form.overtime_rate || '1.5');
    if (!form.name.trim()) return toast.error('Enter the employee name');
    if (isNaN(wage) || wage <= 0) return toast.error('Enter a valid daily wage');
    if (isNaN(rate) || rate <= 0) return toast.error('Enter a valid overtime rate');
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      phone_number: form.phone_number.trim() || null,
      address: form.address.trim() || null,
      daily_wage: wage,
      overtime_rate: rate,
    };
    const result = editing ? await updateEmployee(editing.id, payload) : await addEmployee(payload);
    setSaving(false);
    if (!result) return toast.error('Could not save. If this keeps happening, run the payroll setup SQL.');
    toast.success(editing ? 'Employee updated' : 'Employee added');
    setOpen(false);
    reload(true);
  };

  const remove = async (e: Employee) => {
    if (!confirm(`Delete ${e.name}? Their attendance, advances and salary records will be deleted too. This cannot be undone.`)) return;
    const ok = await deleteEmployee(e.id);
    if (!ok) return toast.error('Could not delete');
    toast.success('Employee deleted');
    reload(true);
  };

  if (setupNeeded) return <SetupNeeded />;
  if (loading) return <Loading />;

  return (
    <div>
      <PageHead title="Employees" subtitle={`${employees.length} on the list`}>
        <Button onClick={openNew} className="gap-1.5"><Plus className="h-4 w-4" />Add employee</Button>
      </PageHead>

      {employees.length === 0 ? (
        <Empty title="No employees yet"><Button onClick={openNew}>Add your first employee</Button></Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {employees.map(e => {
            const bal = advanceBalance(advances, payments, e.id);
            return (
              <div key={e.id} className="rounded-2xl border bg-background p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <UserRound className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold">{e.name}</p>
                    {e.phone_number && (
                      <a href={`tel:${e.phone_number}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
                        <Phone className="h-3.5 w-3.5" />{e.phone_number}
                      </a>
                    )}
                    {e.address && <p className="truncate text-xs text-muted-foreground">{e.address}</p>}
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 py-2">
                    <p className="text-[11px] text-muted-foreground">Daily wage</p>
                    <p className="font-semibold">{money(Number(e.daily_wage))}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 py-2">
                    <p className="text-[11px] text-muted-foreground">OT rate</p>
                    <p className="font-semibold">{Number(e.overtime_rate)}x</p>
                  </div>
                  <div className="rounded-xl bg-rose-50 py-2">
                    <p className="text-[11px] text-muted-foreground">Advance owed</p>
                    <p className="font-semibold text-rose-700">{money(bal)}</p>
                  </div>
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={() => openEdit(e)}><Pencil className="h-3.5 w-3.5" />Edit</Button>
                  <Button variant="outline" size="sm" className="gap-1.5 text-destructive hover:text-destructive" onClick={() => remove(e)}><Trash2 className="h-3.5 w-3.5" />Delete</Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit employee' : 'Add employee'}</DialogTitle>
            <DialogDescription>Daily wage is what they earn for one full day.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="e-name">Name</Label>
              <Input id="e-name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Employee name" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="e-phone">Phone number</Label>
              <Input id="e-phone" type="tel" inputMode="tel" value={form.phone_number} onChange={e => setForm({ ...form, phone_number: e.target.value })} placeholder="Optional" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="e-addr">Address</Label>
              <Textarea id="e-addr" rows={2} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="Optional" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="e-wage">Daily wage (₹)</Label>
                <Input id="e-wage" type="number" inputMode="decimal" value={form.daily_wage} onChange={e => setForm({ ...form, daily_wage: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="e-ot">OT day rate (x)</Label>
                <Input id="e-ot" type="number" step="0.1" inputMode="decimal" value={form.overtime_rate} onChange={e => setForm({ ...form, overtime_rate: e.target.value })} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">OT day = a day worked on overtime/holiday. It pays daily wage × this rate (1.5 = one and a half times).</p>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Employees;
