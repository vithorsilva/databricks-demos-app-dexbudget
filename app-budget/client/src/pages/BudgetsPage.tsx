import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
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
import { Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useApi } from '../lib/useApi';
import { api } from '../lib/api';
import type { BudgetSummary } from '../lib/api';
import { PageTitle, BudgetStatusBadge, ConsumptionBadge } from '../components/dex';
import { consumptionStatus, formatBRL, formatPct, pctOf } from '../lib/format';

export function BudgetsPage() {
  const { role, centerId, activeYear, costCenters } = useApp();
  const navigate = useNavigate();
  const url = activeYear !== null ? `/api/budgets?year=${activeYear}` : null;
  const { data, loading, error } = useApi<BudgetSummary[]>(url);
  const [createOpen, setCreateOpen] = useState(false);
  const [newCenterId, setNewCenterId] = useState<string>('');
  const [creating, setCreating] = useState(false);

  const budgets = (data ?? []).filter(
    (b) => role === 'admin' || b.cost_center_id === centerId,
  );
  const centersWithBudget = new Set((data ?? []).map((b) => b.cost_center_id));
  const availableCenters = costCenters.filter(
    (c) => c.active && !centersWithBudget.has(c.id) && (role === 'admin' || c.id === centerId),
  );

  async function createBudget() {
    const ccId = role === 'gestor' ? centerId : parseInt(newCenterId, 10);
    if (!ccId || Number.isNaN(ccId) || activeYear === null) return;
    setCreating(true);
    try {
      const created = await api.post<{ id: number }>('/api/budgets', {
        costCenterId: ccId,
        fiscalYear: activeYear,
      });
      toast.success('Orçamento criado em rascunho');
      setCreateOpen(false);
      void navigate(`/orcamentos/${created.id}`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageTitle subtitle={`Orçamentos do exercício ${activeYear ?? '—'}`}>
          Gestão de orçamento
        </PageTitle>
        <Button onClick={() => setCreateOpen(true)} disabled={availableCenters.length === 0}>
          <Plus className="h-4 w-4" /> Novo orçamento
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-64 rounded-lg" />
      ) : error ? (
        <Alert variant="destructive">
          <AlertDescription>Não foi possível carregar os orçamentos: {error}</AlertDescription>
        </Alert>
      ) : budgets.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Nenhum orçamento neste exercício</EmptyTitle>
            <EmptyDescription>Crie o primeiro orçamento para o seu centro de custo.</EmptyDescription>
          </EmptyHeader>
          <Button onClick={() => setCreateOpen(true)} disabled={availableCenters.length === 0}>
            <Plus className="h-4 w-4" /> Criar o primeiro
          </Button>
        </Empty>
      ) : (
        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Centro de custo</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead className="text-right">Planejado</TableHead>
                  <TableHead className="text-right">Realizado</TableHead>
                  <TableHead className="text-right">% consumido</TableHead>
                  <TableHead>Consumo</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {budgets.map((b) => {
                  const pct = pctOf(b.planned, b.actual);
                  return (
                    <TableRow key={b.id}>
                      <TableCell>
                        <p className="font-medium">{b.cost_center_name}</p>
                        <p className="text-xs text-muted-foreground">{b.cost_center_code} · {b.line_count} linha(s)</p>
                      </TableCell>
                      <TableCell>
                        <BudgetStatusBadge status={b.status} />
                        {b.status === 'rejeitado' && b.rejection_comment && (
                          <p className="mt-1 max-w-56 text-xs text-status-overrun">“{b.rejection_comment}”</p>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatBRL(b.planned)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatBRL(b.actual)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatPct(pct)}</TableCell>
                      <TableCell>
                        {b.status === 'aprovado' ? (
                          <ConsumptionBadge status={consumptionStatus(b.planned, b.actual)} />
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="outline" size="sm">
                          <Link to={`/orcamentos/${b.id}`}>Abrir</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo orçamento — exercício {activeYear}</DialogTitle>
          </DialogHeader>
          {role === 'gestor' ? (
            <p className="text-sm text-muted-foreground">
              O orçamento será criado em rascunho para o centro de custo{' '}
              <strong>{costCenters.find((c) => c.id === centerId)?.name ?? '—'}</strong>.
            </p>
          ) : (
            <div className="space-y-2">
              <Label>Centro de custo</Label>
              <Select value={newCenterId} onValueChange={setNewCenterId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o centro de custo" />
                </SelectTrigger>
                <SelectContent>
                  {availableCenters.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.code} — {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {availableCenters.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  Todos os centros ativos já possuem orçamento neste exercício.
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => void createBudget()}
              disabled={creating || (role === 'admin' && !newCenterId)}
            >
              {creating ? 'Criando…' : 'Criar orçamento'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
