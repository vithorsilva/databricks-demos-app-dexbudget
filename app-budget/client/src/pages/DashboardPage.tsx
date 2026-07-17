import { Link } from 'react-router';
import { useTheme } from 'next-themes';
import {
  Alert,
  AlertDescription,
  BarChart,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Skeleton,
  Button,
} from '@databricks/appkit-ui/react';
import { useApp } from '../context/AppContext';
import { useApi } from '../lib/useApi';
import type { DashboardData } from '../lib/api';
import { PageTitle, SectionTitle, ConsumptionBadge, ConsumptionBar } from '../components/dex';
import {
  MONTHS_SHORT,
  consumptionStatus,
  formatBRL,
  formatDate,
  formatPct,
  pctOf,
} from '../lib/format';

function KpiCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-bold tabular-nums text-foreground">{value}</p>
        {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
      </CardContent>
    </Card>
  );
}

export function DashboardPage() {
  const { role, centerId, activeYear } = useApp();
  const { resolvedTheme } = useTheme();
  const gestorFilter = role === 'gestor' && centerId !== null ? `&costCenterId=${centerId}` : '';
  const url = activeYear !== null ? `/api/dashboard?year=${activeYear}${gestorFilter}` : null;
  const { data, loading, error } = useApi<DashboardData>(url);

  if (loading || activeYear === null) {
    return (
      <div className="space-y-6">
        <PageTitle>Dashboard</PageTitle>
        <div className="grid gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-lg" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div>
        <PageTitle>Dashboard</PageTitle>
        <Alert variant="destructive">
          <AlertDescription>Não foi possível carregar o dashboard: {error}</AlertDescription>
        </Alert>
      </div>
    );
  }

  const visibleCenters =
    role === 'gestor' && centerId !== null
      ? data.centers.filter((c) => c.id === centerId)
      : data.centers;

  const pct = pctOf(data.totals.planned, data.totals.actual);
  const chartData = data.monthly.map((m) => ({
    mes: MONTHS_SHORT[m.month - 1],
    Planejado: m.planned,
    Realizado: m.actual,
  }));
  const chartColors =
    resolvedTheme === 'dark' ? ['#3e6591', '#7fb3e8'] : ['#b9c6d6', '#0d4a8b'];

  return (
    <div className="space-y-8">
      <PageTitle subtitle={`Exercício ${data.year} — posição consolidada do orçamento`}>
        Dashboard
      </PageTitle>

      {visibleCenters.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Nenhum orçamento aprovado neste exercício</EmptyTitle>
            <EmptyDescription>
              Crie o primeiro orçamento para acompanhar o consumo por centro de custo.
            </EmptyDescription>
          </EmptyHeader>
          <Button asChild>
            <Link to="/orcamentos">Criar o primeiro orçamento</Link>
          </Button>
        </Empty>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-4">
            <KpiCard label="Total planejado" value={formatBRL(data.totals.planned)} detail={`Exercício ${data.year} · orçamentos aprovados`} />
            <KpiCard label="Total realizado" value={formatBRL(data.totals.actual)} detail="Lançamentos acumulados no ano" />
            <KpiCard label="% consumido" value={formatPct(pct)} detail="Realizado ÷ planejado anual" />
            <KpiCard label="Saldo disponível" value={formatBRL(data.totals.balance)} detail="Planejado − realizado" />
          </div>

          <section className="space-y-3">
            <SectionTitle>Consumo por centro de custo</SectionTitle>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {visibleCenters.map((c) => {
                const cPct = pctOf(c.planned, c.actual);
                const status = consumptionStatus(c.planned, c.actual);
                return (
                  <Link key={c.id} to={`/centros/${c.id}`} className="group">
                    <Card className="h-full transition-shadow group-hover:shadow-md">
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <CardTitle className="text-base">{c.name}</CardTitle>
                            <p className="text-xs text-muted-foreground">{c.code} · {c.manager}</p>
                          </div>
                          <ConsumptionBadge status={status} />
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        <ConsumptionBar status={status} pct={cPct} />
                        <div className="flex items-baseline justify-between text-sm">
                          <span className="font-semibold tabular-nums">{formatPct(cPct)}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {formatBRL(c.actual)} de {formatBRL(c.planned)}
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-3">
            <section className="space-y-3 lg:col-span-2">
              <SectionTitle>Consumo mensal — planejado vs. realizado</SectionTitle>
              <Card>
                <CardContent className="pt-6">
                  <BarChart
                    data={chartData}
                    xKey="mes"
                    yKey={['Planejado', 'Realizado']}
                    colors={chartColors}
                    height={300}
                    showLegend
                    ariaLabel="Consumo mensal: planejado versus realizado"
                  />
                </CardContent>
              </Card>
            </section>

            <section className="space-y-3">
              <SectionTitle>Lançamentos recentes</SectionTitle>
              <Card>
                <CardContent className="pt-6">
                  {data.recent.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      Nenhum lançamento neste exercício.
                    </p>
                  ) : (
                    <ul className="divide-y divide-border">
                      {data.recent.map((e) => (
                        <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-foreground">{e.description}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatDate(e.expense_date)} · {e.cost_center_name} · {e.category}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-semibold tabular-nums">
                            {formatBRL(e.amount)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
