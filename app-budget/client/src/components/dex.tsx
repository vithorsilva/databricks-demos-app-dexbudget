import type { ReactNode } from 'react';
import { Badge } from '@databricks/appkit-ui/react';
import { STATUS_META, BUDGET_STATUS_LABEL, formatPct } from '../lib/format';
import type { ConsumptionStatus } from '../lib/format';

/** Título de seção com a redline DEX (regra de marca, spec §5). */
export function SectionTitle({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <h2 className={`flex items-center gap-2.5 text-xl font-semibold text-foreground ${className}`}>
      <span aria-hidden className="inline-block h-5 w-1 rounded-sm bg-brand-red" />
      {children}
    </h2>
  );
}

export function PageTitle({ children, subtitle }: { children: ReactNode; subtitle?: string }) {
  return (
    <div className="mb-6">
      <h1 className="flex items-center gap-3 text-2xl font-bold text-foreground">
        <span aria-hidden className="inline-block h-6 w-1.5 rounded-sm bg-brand-red" />
        {children}
      </h1>
      {subtitle && <p className="mt-1 ml-[18px] text-sm text-muted-foreground">{subtitle}</p>}
    </div>
  );
}

/** Selo do status de consumo (normal / atenção / crítico / estourado). */
export function ConsumptionBadge({ status, pct }: { status: ConsumptionStatus; pct?: number }) {
  const meta = STATUS_META[status];
  return (
    <Badge
      variant="outline"
      className="gap-1.5 border-transparent font-medium"
      style={{ backgroundColor: `color-mix(in srgb, ${meta.cssVar} 14%, transparent)`, color: meta.cssVar }}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.cssVar }} />
      {meta.label}
      {pct !== undefined && <span className="tabular-nums">{formatPct(pct)}</span>}
    </Badge>
  );
}

/** Barra de progresso de consumo com cor semântica; excedente marcado além de 100%. */
export function ConsumptionBar({ status, pct }: { status: ConsumptionStatus; pct: number }) {
  const meta = STATUS_META[status];
  const width = Math.min(pct, 100);
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary" role="progressbar"
      aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div
        className="h-full rounded-full transition-all"
        style={{ width: `${width}%`, backgroundColor: meta.cssVar }}
      />
    </div>
  );
}

const BUDGET_STATUS_CLASS: Record<string, string> = {
  rascunho: 'bg-secondary text-secondary-foreground',
  em_aprovacao: 'bg-accent text-accent-foreground',
  aprovado: 'bg-status-normal/15 text-status-normal',
  rejeitado: 'bg-status-overrun/15 text-status-overrun',
};

export function BudgetStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={`border-transparent font-medium ${BUDGET_STATUS_CLASS[status] ?? ''}`}>
      {BUDGET_STATUS_LABEL[status] ?? status}
    </Badge>
  );
}
