import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import {
  Alert,
  AlertDescription,
  Badge,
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
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from '@databricks/appkit-ui/react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useApi } from '../lib/useApi';
import { api } from '../lib/api';
import type { BudgetSummary, CostCenter } from '../lib/api';
import { PageTitle } from '../components/dex';
import { formatBRL } from '../lib/format';

export function AdminPage() {
  const { activeYear, fiscalYears, costCenters, refresh } = useApp();

  // ── Aprovações pendentes ───────────────────────────────────────────────────
  const budgetsUrl = activeYear !== null ? `/api/budgets?year=${activeYear}` : null;
  const { data: budgets, loading: loadingBudgets, reload: reloadBudgets } = useApi<BudgetSummary[]>(budgetsUrl);
  const pending = (budgets ?? []).filter((b) => b.status === 'em_aprovacao');
  const [rejecting, setRejecting] = useState<BudgetSummary | null>(null);
  const [rejectComment, setRejectComment] = useState('');

  async function approve(b: BudgetSummary) {
    try {
      await api.post(`/api/budgets/${b.id}/approve`);
      toast.success(`Orçamento de ${b.cost_center_name} aprovado`);
      reloadBudgets();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function reject() {
    if (!rejecting || !rejectComment.trim()) return;
    try {
      await api.post(`/api/budgets/${rejecting.id}/reject`, { comment: rejectComment.trim() });
      toast.success(`Orçamento de ${rejecting.cost_center_name} rejeitado`);
      setRejecting(null);
      setRejectComment('');
      reloadBudgets();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  // ── Centros de custo ───────────────────────────────────────────────────────
  const [centerOpen, setCenterOpen] = useState(false);
  const [editingCenter, setEditingCenter] = useState<CostCenter | null>(null);
  const [ccCode, setCcCode] = useState('');
  const [ccName, setCcName] = useState('');
  const [ccManager, setCcManager] = useState('');
  const [ccError, setCcError] = useState<string | null>(null);
  const [deletingCenter, setDeletingCenter] = useState<CostCenter | null>(null);

  function openCenterDialog(center: CostCenter | null) {
    setEditingCenter(center);
    setCcCode(center?.code ?? '');
    setCcName(center?.name ?? '');
    setCcManager(center?.manager ?? '');
    setCcError(null);
    setCenterOpen(true);
  }

  async function saveCenter() {
    if (!ccCode.trim() || !ccName.trim() || !ccManager.trim()) {
      setCcError('Código, nome e gestor são obrigatórios');
      return;
    }
    try {
      const body = { code: ccCode.trim(), name: ccName.trim(), manager: ccManager.trim() };
      if (editingCenter) {
        await api.patch(`/api/cost-centers/${editingCenter.id}`, body);
        toast.success('Centro de custo atualizado');
      } else {
        await api.post('/api/cost-centers', body);
        toast.success('Centro de custo criado');
      }
      setCenterOpen(false);
      await refresh();
    } catch (err) {
      setCcError((err as Error).message);
    }
  }

  async function toggleCenterActive(center: CostCenter, active: boolean) {
    try {
      await api.patch(`/api/cost-centers/${center.id}`, { active });
      toast.success(active ? `${center.name} ativado` : `${center.name} desativado`);
      await refresh();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function confirmDeleteCenter() {
    if (!deletingCenter) return;
    try {
      await api.delete(`/api/cost-centers/${deletingCenter.id}`);
      toast.success('Centro de custo excluído');
      setDeletingCenter(null);
      await refresh();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  // ── Exercício fiscal ───────────────────────────────────────────────────────
  const [newYear, setNewYear] = useState('');

  async function createYear() {
    const year = parseInt(newYear, 10);
    if (Number.isNaN(year) || year < 2000 || year > 2100) {
      toast.error('Informe um ano válido (ex.: 2027)');
      return;
    }
    try {
      await api.post('/api/fiscal-years', { year });
      toast.success(`Exercício ${year} criado`);
      setNewYear('');
      await refresh();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function activateYear(year: number) {
    try {
      await api.post(`/api/fiscal-years/${year}/activate`);
      toast.success(`Exercício ${year} definido como ativo`);
      await refresh();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="space-y-6">
      <PageTitle subtitle="Aprovações, centros de custo e exercício fiscal">Administração</PageTitle>

      <Tabs defaultValue="approvals">
        <TabsList>
          <TabsTrigger value="approvals">
            Aprovações pendentes
            {pending.length > 0 && (
              <Badge variant="secondary" className="ml-1.5">{pending.length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="centers">Centros de custo</TabsTrigger>
          <TabsTrigger value="years">Exercício fiscal</TabsTrigger>
        </TabsList>

        <TabsContent value="approvals" className="mt-4">
          {loadingBudgets ? (
            <Skeleton className="h-40 rounded-lg" />
          ) : pending.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>Nenhuma aprovação pendente</EmptyTitle>
                <EmptyDescription>
                  Quando um gestor enviar um orçamento para aprovação, ele aparecerá aqui.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Card>
              <CardContent className="pt-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Centro de custo</TableHead>
                      <TableHead className="text-right">Total planejado</TableHead>
                      <TableHead className="text-right">Linhas</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pending.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell>
                          <p className="font-medium">{b.cost_center_name}</p>
                          <p className="text-xs text-muted-foreground">{b.cost_center_code} · {b.manager}</p>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{formatBRL(b.planned)}</TableCell>
                        <TableCell className="text-right tabular-nums">{b.line_count}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button asChild variant="ghost" size="sm">
                              <Link to={`/orcamentos/${b.id}`}>Ver detalhe</Link>
                            </Button>
                            <Button size="sm" onClick={() => void approve(b)}>
                              <Check className="h-4 w-4" /> Aprovar
                            </Button>
                            <Button size="sm" variant="destructive" onClick={() => setRejecting(b)}>
                              <X className="h-4 w-4" /> Rejeitar
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="centers" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <Button onClick={() => openCenterDialog(null)}>
              <Plus className="h-4 w-4" /> Novo centro de custo
            </Button>
          </div>
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Código</TableHead>
                    <TableHead>Nome</TableHead>
                    <TableHead>Gestor responsável</TableHead>
                    <TableHead>Ativo</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {costCenters.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-mono text-sm">{c.code}</TableCell>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell>{c.manager}</TableCell>
                      <TableCell>
                        <Switch
                          checked={c.active}
                          onCheckedChange={(v) => void toggleCenterActive(c, v)}
                          aria-label={`Ativar/desativar ${c.name}`}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openCenterDialog(c)} aria-label="Editar centro">
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setDeletingCenter(c)} aria-label="Excluir centro">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="years" className="mt-4 space-y-3">
          <Card>
            <CardContent className="space-y-4 pt-6">
              <div className="flex items-end gap-3">
                <div className="space-y-1">
                  <Label htmlFor="new-year">Novo exercício</Label>
                  <Input
                    id="new-year"
                    type="number"
                    placeholder="2027"
                    className="w-32"
                    value={newYear}
                    onChange={(e) => setNewYear(e.target.value)}
                  />
                </div>
                <Button onClick={() => void createYear()}><Plus className="h-4 w-4" /> Criar</Button>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Exercício</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fiscalYears.map((y) => (
                    <TableRow key={y.year}>
                      <TableCell className="font-medium tabular-nums">{y.year}</TableCell>
                      <TableCell>
                        {y.active ? (
                          <Badge className="bg-status-normal/15 text-status-normal border-transparent">Ativo</Badge>
                        ) : (
                          <span className="text-sm text-muted-foreground">Inativo</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {!y.active && (
                          <Button variant="outline" size="sm" onClick={() => void activateYear(y.year)}>
                            Definir como ativo
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="text-xs text-muted-foreground">
                Apenas um exercício fica ativo por vez — todo o app opera sobre o exercício ativo.
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Diálogo de rejeição */}
      <Dialog open={rejecting !== null} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rejeitar orçamento — {rejecting?.cost_center_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="admin-reject-comment">Comentário (obrigatório)</Label>
            <Textarea
              id="admin-reject-comment"
              placeholder="Explique o motivo da rejeição para o gestor da área"
              value={rejectComment}
              onChange={(e) => setRejectComment(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => void reject()} disabled={!rejectComment.trim()}>Rejeitar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo de centro de custo */}
      <Dialog open={centerOpen} onOpenChange={setCenterOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingCenter ? 'Editar centro de custo' : 'Novo centro de custo'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="cc-code">Código</Label>
                <Input id="cc-code" placeholder="TEC" maxLength={10} value={ccCode} onChange={(e) => setCcCode(e.target.value.toUpperCase())} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="cc-name">Nome</Label>
                <Input id="cc-name" placeholder="Tecnologia" value={ccName} onChange={(e) => setCcName(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cc-manager">Gestor responsável</Label>
              <Input id="cc-manager" placeholder="Nome do gestor" value={ccManager} onChange={(e) => setCcManager(e.target.value)} />
            </div>
            {ccError && (
              <Alert variant="destructive"><AlertDescription>{ccError}</AlertDescription></Alert>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCenterOpen(false)}>Cancelar</Button>
            <Button onClick={() => void saveCenter()}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Exclusão de centro */}
      <Dialog open={deletingCenter !== null} onOpenChange={(o) => !o && setDeletingCenter(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir “{deletingCenter?.name}”?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Centros com orçamentos não podem ser excluídos — nesse caso, desative-o. Esta ação não pode ser desfeita.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingCenter(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => void confirmDeleteCenter()}>Excluir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
