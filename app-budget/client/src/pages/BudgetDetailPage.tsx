import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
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
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '@databricks/appkit-ui/react';
import { ArrowLeft, Pencil, Plus, Send, Trash2, Undo2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useApi } from '../lib/useApi';
import { api } from '../lib/api';
import type { BudgetDetail, BudgetLine } from '../lib/api';
import { PageTitle, BudgetStatusBadge, ConsumptionBadge, SectionTitle } from '../components/dex';
import { MONTHS_SHORT, consumptionStatus, formatBRL, formatPct, pctOf } from '../lib/format';

const EDITABLE = ['rascunho', 'rejeitado'];

interface LineFormState {
  id: number | null;
  category: string;
  annual: string;
  monthly: string[];
  touchedMonthly: boolean;
}

const emptyForm: LineFormState = {
  id: null,
  category: '',
  annual: '',
  monthly: Array.from({ length: 12 }, () => ''),
  touchedMonthly: false,
};

export function BudgetDetailPage() {
  const { id } = useParams();
  const { role } = useApp();
  const { data, loading, error, reload } = useApi<BudgetDetail>(id ? `/api/budgets/${id}` : null);

  const [lineOpen, setLineOpen] = useState(false);
  const [form, setForm] = useState<LineFormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectComment, setRejectComment] = useState('');
  const [deleteLine, setDeleteLine] = useState<BudgetLine | null>(null);

  useEffect(() => {
    if (!lineOpen) {
      setForm(emptyForm);
      setFormError(null);
    }
  }, [lineOpen]);

  if (loading) return <Skeleton className="h-96 rounded-lg" />;
  if (error || !data) {
    return (
      <Alert variant="destructive">
        <AlertDescription>Não foi possível carregar o orçamento: {error}</AlertDescription>
      </Alert>
    );
  }

  const editable = EDITABLE.includes(data.status);
  const totalPlanned = data.lines.reduce((s, l) => s + l.annual_amount, 0);
  const totalActual = data.lines.reduce((s, l) => s + l.actual, 0);

  function openCreate() {
    setForm(emptyForm);
    setLineOpen(true);
  }

  function openEdit(line: BudgetLine) {
    setForm({
      id: line.id,
      category: line.category,
      annual: String(line.annual_amount),
      monthly: line.monthly_amounts.map((m) => String(m)),
      touchedMonthly: false,
    });
    setLineOpen(true);
  }

  async function saveLine() {
    const annual = parseFloat(form.annual.replace(',', '.'));
    if (!form.category.trim()) {
      setFormError('Informe a categoria da despesa');
      return;
    }
    if (!form.touchedMonthly && (Number.isNaN(annual) || annual <= 0)) {
      setFormError('Informe um valor anual maior que zero');
      return;
    }
    let monthly: number[] | undefined;
    if (form.touchedMonthly) {
      monthly = form.monthly.map((m) => parseFloat(m.replace(',', '.')) || 0);
      if (monthly.every((m) => m === 0)) {
        setFormError('A distribuição mensal não pode ser toda zero');
        return;
      }
    }
    setSaving(true);
    setFormError(null);
    try {
      const body = {
        category: form.category.trim(),
        annualAmount: Number.isNaN(annual) ? undefined : annual,
        monthlyAmounts: monthly,
      };
      if (form.id === null) {
        await api.post(`/api/budgets/${data!.id}/lines`, body);
        toast.success('Linha orçamentária adicionada');
      } else {
        await api.patch(`/api/lines/${form.id}`, body);
        toast.success('Linha orçamentária atualizada');
      }
      setLineOpen(false);
      reload();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteLine() {
    if (!deleteLine) return;
    try {
      await api.delete(`/api/lines/${deleteLine.id}`);
      toast.success('Linha removida');
      setDeleteLine(null);
      reload();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function transition(action: 'submit' | 'approve' | 'reopen') {
    const labels = { submit: 'enviado para aprovação', approve: 'aprovado', reopen: 'reaberto para edição' };
    try {
      await api.post(`/api/budgets/${data!.id}/${action}`);
      toast.success(`Orçamento ${labels[action]}`);
      reload();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function reject() {
    if (!rejectComment.trim()) return;
    try {
      await api.post(`/api/budgets/${data!.id}/reject`, { comment: rejectComment.trim() });
      toast.success('Orçamento rejeitado');
      setRejectOpen(false);
      setRejectComment('');
      reload();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  function distributeUniform() {
    const annual = parseFloat(form.annual.replace(',', '.'));
    if (Number.isNaN(annual) || annual <= 0) return;
    const base = Math.floor((annual / 12) * 100) / 100;
    const months = Array.from({ length: 12 }, () => base);
    months[11] = Math.round((annual - base * 11) * 100) / 100;
    setForm((f) => ({ ...f, monthly: months.map(String), touchedMonthly: false }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
            <Link to="/orcamentos"><ArrowLeft className="h-4 w-4" /> Orçamentos</Link>
          </Button>
          <PageTitle subtitle={`${data.cost_center_code} · Gestor: ${data.manager} · Exercício ${data.fiscal_year}`}>
            Orçamento — {data.cost_center_name}
          </PageTitle>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BudgetStatusBadge status={data.status} />
          {editable && (
            <Button onClick={() => void transition('submit')} disabled={data.lines.length === 0}>
              <Send className="h-4 w-4" /> Enviar para aprovação
            </Button>
          )}
          {role === 'admin' && data.status === 'em_aprovacao' && (
            <>
              <Button onClick={() => void transition('approve')}>Aprovar</Button>
              <Button variant="destructive" onClick={() => setRejectOpen(true)}>Rejeitar</Button>
            </>
          )}
          {data.status === 'aprovado' && (
            <Button variant="outline" onClick={() => void transition('reopen')}>
              <Undo2 className="h-4 w-4" /> Reabrir para edição
            </Button>
          )}
        </div>
      </div>

      {data.status === 'rejeitado' && data.rejection_comment && (
        <Alert variant="destructive">
          <AlertDescription>
            <strong>Rejeitado pelo financeiro:</strong> {data.rejection_comment}
          </AlertDescription>
        </Alert>
      )}
      {data.status === 'aprovado' && (
        <Alert>
          <AlertDescription>
            Orçamento aprovado — as linhas estão somente-leitura e admitem apenas lançamentos.
            Alterações exigem reabrir para um novo ciclo de aprovação.
          </AlertDescription>
        </Alert>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <SectionTitle>Linhas orçamentárias</SectionTitle>
          {editable && (
            <Button variant="outline" size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Adicionar linha
            </Button>
          )}
        </div>

        {data.lines.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Nenhuma linha orçamentária</EmptyTitle>
              <EmptyDescription>
                Adicione categorias de despesa (ex.: Pessoal, Software, Viagens) com o valor planejado anual.
              </EmptyDescription>
            </EmptyHeader>
            {editable && (
              <Button onClick={openCreate}><Plus className="h-4 w-4" /> Adicionar a primeira linha</Button>
            )}
          </Empty>
        ) : (
          <Card>
            <CardContent className="overflow-x-auto pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Categoria</TableHead>
                    <TableHead className="text-right">Planejado (ano)</TableHead>
                    <TableHead className="text-right">Realizado</TableHead>
                    <TableHead className="text-right">%</TableHead>
                    <TableHead className="text-right">Saldo</TableHead>
                    <TableHead>Status</TableHead>
                    {editable && <TableHead />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.lines.map((l) => {
                    const status = consumptionStatus(l.annual_amount, l.actual);
                    return (
                      <TableRow key={l.id}>
                        <TableCell className="font-medium">{l.category}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatBRL(l.annual_amount)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatBRL(l.actual)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatPct(pctOf(l.annual_amount, l.actual))}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatBRL(l.annual_amount - l.actual)}</TableCell>
                        <TableCell><ConsumptionBadge status={status} /></TableCell>
                        {editable && (
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button variant="ghost" size="icon" onClick={() => openEdit(l)} aria-label="Editar linha">
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => setDeleteLine(l)} aria-label="Excluir linha">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                  <TableRow>
                    <TableCell className="font-semibold">Total</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{formatBRL(totalPlanned)}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{formatBRL(totalActual)}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{formatPct(pctOf(totalPlanned, totalActual))}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{formatBRL(totalPlanned - totalActual)}</TableCell>
                    <TableCell colSpan={editable ? 2 : 1} />
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </section>

      {/* Diálogo de linha (criar/editar) */}
      <Dialog open={lineOpen} onOpenChange={setLineOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form.id === null ? 'Nova linha orçamentária' : 'Editar linha orçamentária'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="line-category">Categoria</Label>
                <Input
                  id="line-category"
                  placeholder="Ex.: Pessoal, Software, Viagens"
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="line-annual">Valor planejado anual (R$)</Label>
                <Input
                  id="line-annual"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0,00"
                  value={form.annual}
                  onChange={(e) => setForm((f) => ({ ...f, annual: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Distribuição mensal</Label>
                <Button type="button" variant="ghost" size="sm" onClick={distributeUniform}>
                  Distribuir uniformemente (÷ 12)
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                {MONTHS_SHORT.map((m, i) => (
                  <div key={m} className="space-y-1">
                    <Label className="text-xs text-muted-foreground">{m}</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      className="h-8 text-xs"
                      value={form.monthly[i]}
                      onChange={(e) =>
                        setForm((f) => {
                          const monthly = [...f.monthly];
                          monthly[i] = e.target.value;
                          return { ...f, monthly, touchedMonthly: true };
                        })
                      }
                    />
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Sem ajuste manual, o valor anual é distribuído uniformemente. Ao ajustar meses, o
                anual passa a ser a soma da distribuição.
              </p>
            </div>
            {formError && (
              <Alert variant="destructive">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLineOpen(false)}>Cancelar</Button>
            <Button onClick={() => void saveLine()} disabled={saving}>{saving ? 'Salvando…' : 'Salvar linha'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo de rejeição */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rejeitar orçamento</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reject-comment">Comentário (obrigatório)</Label>
            <Textarea
              id="reject-comment"
              placeholder="Explique o motivo da rejeição para o gestor da área"
              value={rejectComment}
              onChange={(e) => setRejectComment(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => void reject()} disabled={!rejectComment.trim()}>
              Rejeitar orçamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação de exclusão de linha */}
      <Dialog open={deleteLine !== null} onOpenChange={(o) => !o && setDeleteLine(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir linha “{deleteLine?.category}”?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Os lançamentos associados a esta linha também serão removidos. Esta ação não pode ser desfeita.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteLine(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => void confirmDeleteLine()}>Excluir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
