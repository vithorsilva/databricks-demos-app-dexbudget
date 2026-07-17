import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@databricks/appkit-ui/react';
import { Pencil, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useApi } from '../lib/useApi';
import { api } from '../lib/api';
import type { BudgetDetail, Expense } from '../lib/api';
import { PageTitle, SectionTitle } from '../components/dex';
import { formatBRL, formatDate } from '../lib/format';

const ALL = '__all__';

export function ExpensesPage() {
  const { role, centerId, activeYear, costCenters, userEmail } = useApp();

  // ── Formulário rápido ──────────────────────────────────────────────────────
  const [formCenterId, setFormCenterId] = useState<string>('');
  const [formLineId, setFormLineId] = useState<string>('');
  const [formDate, setFormDate] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (role === 'gestor' && centerId !== null) setFormCenterId(String(centerId));
  }, [role, centerId]);

  const budgetUrl =
    formCenterId && activeYear !== null
      ? `/api/cost-centers/${formCenterId}/budget?year=${activeYear}`
      : null;
  const { data: budget } = useApi<BudgetDetail>(budgetUrl);
  const budgetApproved = budget?.status === 'aprovado';

  // ── Filtros da lista ───────────────────────────────────────────────────────
  const [filterCenter, setFilterCenter] = useState<string>(ALL);
  const [filterCategory, setFilterCategory] = useState<string>(ALL);
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');

  const listUrl = useMemo(() => {
    if (activeYear === null) return null;
    const params = new URLSearchParams({ year: String(activeYear) });
    const cc = role === 'gestor' ? String(centerId ?? '') : filterCenter === ALL ? '' : filterCenter;
    if (cc) params.set('costCenterId', cc);
    if (filterCategory !== ALL) params.set('category', filterCategory);
    if (filterFrom) params.set('from', filterFrom);
    if (filterTo) params.set('to', filterTo);
    return `/api/expenses?${params.toString()}`;
  }, [activeYear, role, centerId, filterCenter, filterCategory, filterFrom, filterTo]);

  const { data: expenses, loading, error, reload } = useApi<Expense[]>(listUrl);
  const categories = useMemo(
    () => Array.from(new Set((expenses ?? []).map((e) => e.category))).sort(),
    [expenses],
  );

  // ── Edição / exclusão ──────────────────────────────────────────────────────
  const [editing, setEditing] = useState<Expense | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [deleting, setDeleting] = useState<Expense | null>(null);

  function canMutate(e: Expense): boolean {
    return role === 'admin' || e.created_by === userEmail;
  }

  function openEdit(e: Expense) {
    setEditing(e);
    setEditDate(e.expense_date.slice(0, 10));
    setEditDescription(e.description);
    setEditAmount(String(e.amount));
  }

  async function saveExpense() {
    const amount = parseFloat(formAmount.replace(',', '.'));
    if (!formLineId) { setFormError('Selecione a linha orçamentária'); return; }
    if (!formDate) { setFormError('Informe a data do lançamento'); return; }
    if (!formDescription.trim()) { setFormError('Informe a descrição'); return; }
    if (Number.isNaN(amount) || amount <= 0) { setFormError('Informe um valor maior que zero'); return; }
    setSaving(true);
    setFormError(null);
    try {
      await api.post('/api/expenses', {
        budgetLineId: parseInt(formLineId, 10),
        date: formDate,
        description: formDescription.trim(),
        amount,
        createdBy: userEmail || 'dev@local',
      });
      toast.success('Lançamento registrado — consumo atualizado');
      setFormLineId('');
      setFormDate('');
      setFormDescription('');
      setFormAmount('');
      reload();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    const amount = parseFloat(editAmount.replace(',', '.'));
    try {
      await api.patch(`/api/expenses/${editing.id}`, {
        date: editDate || undefined,
        description: editDescription.trim() || undefined,
        amount: Number.isNaN(amount) ? undefined : amount,
        actor: userEmail || 'dev@local',
        isAdmin: role === 'admin',
      });
      toast.success('Lançamento atualizado');
      setEditing(null);
      reload();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await api.delete(
        `/api/expenses/${deleting.id}?actor=${encodeURIComponent(userEmail || 'dev@local')}&isAdmin=${role === 'admin'}`,
      );
      toast.success('Lançamento excluído');
      setDeleting(null);
      reload();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="space-y-6">
      <PageTitle subtitle={`Despesas realizadas no exercício ${activeYear ?? '—'}`}>
        Lançamento de despesas
      </PageTitle>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Novo lançamento</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <div className="space-y-2">
              <Label>Centro de custo</Label>
              <Select
                value={formCenterId}
                onValueChange={(v) => { setFormCenterId(v); setFormLineId(''); }}
                disabled={role === 'gestor'}
              >
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {costCenters.filter((c) => c.active).map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.code} — {c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Linha orçamentária</Label>
              <Select value={formLineId} onValueChange={setFormLineId} disabled={!budgetApproved}>
                <SelectTrigger><SelectValue placeholder={budgetApproved ? 'Selecione a categoria' : 'Sem orçamento aprovado'} /></SelectTrigger>
                <SelectContent>
                  {(budget?.lines ?? []).map((l) => (
                    <SelectItem key={l.id} value={String(l.id)}>{l.category}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="exp-date">Data</Label>
              <Input id="exp-date" type="date" value={formDate} onChange={(e) => setFormDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="exp-desc">Descrição</Label>
              <Input id="exp-desc" placeholder="Ex.: Licenças de software" value={formDescription} onChange={(e) => setFormDescription(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="exp-amount">Valor (R$)</Label>
              <Input id="exp-amount" type="number" min="0" step="0.01" placeholder="0,00" value={formAmount} onChange={(e) => setFormAmount(e.target.value)} />
            </div>
          </div>
          {formCenterId && budget && !budgetApproved && (
            <Alert>
              <AlertDescription>
                O orçamento deste centro ainda não está aprovado — lançamentos só são admitidos em orçamentos aprovados.
              </AlertDescription>
            </Alert>
          )}
          {formError && (
            <Alert variant="destructive"><AlertDescription>{formError}</AlertDescription></Alert>
          )}
          <div className="flex justify-end">
            <Button onClick={() => void saveExpense()} disabled={saving || !budgetApproved}>
              {saving ? 'Registrando…' : 'Registrar lançamento'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <SectionTitle>Lançamentos</SectionTitle>
        <div className="flex flex-wrap items-end gap-3">
          {role === 'admin' && (
            <div className="space-y-1">
              <Label className="text-xs">Centro de custo</Label>
              <Select value={filterCenter} onValueChange={setFilterCenter}>
                <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todos os centros</SelectItem>
                  {costCenters.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.code} — {c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1">
            <Label className="text-xs">Categoria</Label>
            <Select value={filterCategory} onValueChange={setFilterCategory}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todas</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs" htmlFor="filter-from">De</Label>
            <Input id="filter-from" type="date" className="w-40" value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs" htmlFor="filter-to">Até</Label>
            <Input id="filter-to" type="date" className="w-40" value={filterTo} onChange={(e) => setFilterTo(e.target.value)} />
          </div>
        </div>

        {loading ? (
          <Skeleton className="h-64 rounded-lg" />
        ) : error ? (
          <Alert variant="destructive"><AlertDescription>Não foi possível carregar os lançamentos: {error}</AlertDescription></Alert>
        ) : (expenses ?? []).length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Nenhum lançamento encontrado</EmptyTitle>
              <EmptyDescription>
                Ajuste os filtros ou registre a primeira despesa no formulário acima.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Card>
            <CardContent className="overflow-x-auto pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Centro</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead>Lançado por</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(expenses ?? []).map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="whitespace-nowrap tabular-nums">{formatDate(e.expense_date)}</TableCell>
                      <TableCell className="font-medium">{e.description}</TableCell>
                      <TableCell className="whitespace-nowrap">{e.cost_center_code}</TableCell>
                      <TableCell>{e.category}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatBRL(e.amount)}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{e.created_by}</TableCell>
                      <TableCell className="text-right">
                        {canMutate(e) && (
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon" onClick={() => openEdit(e)} aria-label="Editar lançamento">
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => setDeleting(e)} aria-label="Excluir lançamento">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </section>

      {/* Edição */}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar lançamento</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-date">Data</Label>
              <Input id="edit-date" type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-desc">Descrição</Label>
              <Input id="edit-desc" value={editDescription} onChange={(e) => setEditDescription(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-amount">Valor (R$)</Label>
              <Input id="edit-amount" type="number" min="0" step="0.01" value={editAmount} onChange={(e) => setEditAmount(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button onClick={() => void saveEdit()}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Exclusão */}
      <Dialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Excluir lançamento?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            “{deleting?.description}” ({deleting ? formatBRL(deleting.amount) : ''}) será removido e o
            consumo do centro de custo será recalculado.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => void confirmDelete()}>Excluir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
