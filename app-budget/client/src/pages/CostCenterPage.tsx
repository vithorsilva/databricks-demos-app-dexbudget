import { Link, useParams } from 'react-router';
import {
  Button,
  Card,
  CardContent,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@databricks/appkit-ui/react';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useApi } from '../lib/useApi';
import type { BudgetDetail } from '../lib/api';
import { PageTitle, SectionTitle, ConsumptionBadge, BudgetStatusBadge } from '../components/dex';
import {
  MONTHS_SHORT,
  STATUS_META,
  consumptionStatus,
  formatBRL,
  formatBRLCompact,
  formatPct,
  pctOf,
} from '../lib/format';

export function CostCenterPage() {
  const { id } = useParams();
  const { activeYear } = useApp();
  const url = id && activeYear !== null ? `/api/cost-centers/${id}/budget?year=${activeYear}` : null;
  const { data, loading, error } = useApi<BudgetDetail>(url);

  if (loading || activeYear === null) return <Skeleton className="h-96 rounded-lg" />;

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link to="/"><ArrowLeft className="h-4 w-4" /> Dashboard</Link>
        </Button>
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Sem orçamento neste exercício</EmptyTitle>
            <EmptyDescription>
              Este centro de custo ainda não possui orçamento no exercício {activeYear}.
            </EmptyDescription>
          </EmptyHeader>
          <Button asChild>
            <Link to="/orcamentos">Criar orçamento</Link>
          </Button>
        </Empty>
      </div>
    );
  }

  const totalPlanned = data.lines.reduce((s, l) => s + l.annual_amount, 0);
  const totalActual = data.lines.reduce((s, l) => s + l.actual, 0);

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
          <Link to="/"><ArrowLeft className="h-4 w-4" /> Dashboard</Link>
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PageTitle subtitle={`${data.cost_center_code} · Gestor: ${data.manager} · Exercício ${data.fiscal_year}`}>
            {data.cost_center_name}
          </PageTitle>
          <BudgetStatusBadge status={data.status} />
        </div>
      </div>

      {data.lines.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Orçamento sem linhas</EmptyTitle>
            <EmptyDescription>Adicione linhas orçamentárias para acompanhar o consumo.</EmptyDescription>
          </EmptyHeader>
          <Button asChild>
            <Link to={`/orcamentos/${data.id}`}>Abrir orçamento</Link>
          </Button>
        </Empty>
      ) : (
        <>
          <section className="space-y-3">
            <SectionTitle>Consumo por linha orçamentária</SectionTitle>
            <Card>
              <CardContent className="overflow-x-auto pt-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Categoria</TableHead>
                      <TableHead className="text-right">Planejado</TableHead>
                      <TableHead className="text-right">Realizado</TableHead>
                      <TableHead className="text-right">%</TableHead>
                      <TableHead className="text-right">Saldo</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.lines.map((l) => {
                      const status = consumptionStatus(l.annual_amount, l.actual);
                      const highlight = status !== 'normal';
                      return (
                        <TableRow
                          key={l.id}
                          style={highlight ? { backgroundColor: `color-mix(in srgb, ${STATUS_META[status].cssVar} 7%, transparent)` } : undefined}
                        >
                          <TableCell className="font-medium">{l.category}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatBRL(l.annual_amount)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatBRL(l.actual)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatPct(pctOf(l.annual_amount, l.actual))}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatBRL(l.annual_amount - l.actual)}</TableCell>
                          <TableCell><ConsumptionBadge status={status} /></TableCell>
                        </TableRow>
                      );
                    })}
                    <TableRow>
                      <TableCell className="font-semibold">Total</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{formatBRL(totalPlanned)}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{formatBRL(totalActual)}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{formatPct(pctOf(totalPlanned, totalActual))}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{formatBRL(totalPlanned - totalActual)}</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </section>

          <section className="space-y-3">
            <SectionTitle>Visão mensal — realizado sobre planejado</SectionTitle>
            <Card>
              <CardContent className="overflow-x-auto pt-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="sticky left-0 bg-card">Categoria</TableHead>
                      {MONTHS_SHORT.map((m) => (
                        <TableHead key={m} className="text-right">{m}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.lines.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell className="sticky left-0 bg-card font-medium">{l.category}</TableCell>
                        {MONTHS_SHORT.map((m, i) => {
                          const planned = l.monthly_amounts[i] ?? 0;
                          const actual = l.monthly_actuals[i] ?? 0;
                          const over = actual > planned && actual > 0;
                          return (
                            <TableCell key={m} className="text-right align-top">
                              <span
                                className="block text-sm font-medium tabular-nums"
                                style={over ? { color: 'var(--status-overrun)' } : undefined}
                              >
                                {actual > 0 ? formatBRLCompact(actual) : '—'}
                              </span>
                              <span className="block text-xs text-muted-foreground tabular-nums">
                                {formatBRLCompact(planned)}
                              </span>
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <p className="mt-3 text-xs text-muted-foreground">
                  Em cada célula: realizado (acima) sobre planejado (abaixo). Valores em vermelho excedem o planejado do mês.
                </p>
              </CardContent>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
