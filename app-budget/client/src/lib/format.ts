const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatBRL(value: number): string {
  return brl.format(value);
}

export function formatBRLCompact(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `R$ ${(value / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (Math.abs(value) >= 1_000) return `R$ ${(value / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`;
  return brl.format(value);
}

export function formatDate(iso: string): string {
  const d = iso.slice(0, 10);
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

export function formatPct(value: number): string {
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

export const MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export type ConsumptionStatus = 'normal' | 'atencao' | 'critico' | 'estourado';

/** Código visual de alerta por consumo (spec §4.1). */
export function consumptionStatus(planned: number, actual: number): ConsumptionStatus {
  if (planned <= 0) return actual > 0 ? 'estourado' : 'normal';
  const pct = (actual / planned) * 100;
  if (pct > 100) return 'estourado';
  if (pct > 90) return 'critico';
  if (pct >= 75) return 'atencao';
  return 'normal';
}

export const STATUS_META: Record<ConsumptionStatus, { label: string; cssVar: string }> = {
  normal: { label: 'Normal', cssVar: 'var(--status-normal)' },
  atencao: { label: 'Atenção', cssVar: 'var(--status-attention)' },
  critico: { label: 'Crítico', cssVar: 'var(--status-critical)' },
  estourado: { label: 'Estourado', cssVar: 'var(--status-overrun)' },
};

export const BUDGET_STATUS_LABEL: Record<string, string> = {
  rascunho: 'Rascunho',
  em_aprovacao: 'Em aprovação',
  aprovado: 'Aprovado',
  rejeitado: 'Rejeitado',
};

export function pctOf(planned: number, actual: number): number {
  return planned > 0 ? (actual / planned) * 100 : 0;
}
