import { AppKitWithLakebase } from './types';

const DDL = `
  CREATE SCHEMA IF NOT EXISTS app;

  CREATE TABLE IF NOT EXISTS app.fiscal_years (
    year INT PRIMARY KEY,
    active BOOLEAN NOT NULL DEFAULT false
  );

  CREATE TABLE IF NOT EXISTS app.cost_centers (
    id SERIAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    manager TEXT NOT NULL DEFAULT '',
    active BOOLEAN NOT NULL DEFAULT true
  );

  CREATE TABLE IF NOT EXISTS app.budgets (
    id SERIAL PRIMARY KEY,
    cost_center_id INT NOT NULL REFERENCES app.cost_centers(id) ON DELETE CASCADE,
    fiscal_year INT NOT NULL REFERENCES app.fiscal_years(year),
    status TEXT NOT NULL DEFAULT 'rascunho'
      CHECK (status IN ('rascunho', 'em_aprovacao', 'aprovado', 'rejeitado')),
    rejection_comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (cost_center_id, fiscal_year)
  );

  CREATE TABLE IF NOT EXISTS app.budget_lines (
    id SERIAL PRIMARY KEY,
    budget_id INT NOT NULL REFERENCES app.budgets(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    annual_amount NUMERIC(14,2) NOT NULL,
    monthly_amounts NUMERIC(14,2)[] NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app.expenses (
    id SERIAL PRIMARY KEY,
    budget_line_id INT NOT NULL REFERENCES app.budget_lines(id) ON DELETE CASCADE,
    expense_date DATE NOT NULL,
    description TEXT NOT NULL,
    amount NUMERIC(14,2) NOT NULL,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS idx_budget_lines_budget ON app.budget_lines(budget_id);
  CREATE INDEX IF NOT EXISTS idx_expenses_line_date ON app.expenses(budget_line_id, expense_date);
`;

/** Distribuição uniforme: anual ÷ 12, com ajuste de arredondamento no 12º mês. */
export function uniformMonthly(annual: number): number[] {
  const base = Math.floor((annual / 12) * 100) / 100;
  const months = Array.from({ length: 12 }, () => base);
  months[11] = Math.round((annual - base * 11) * 100) / 100;
  return months;
}

interface SeedCenter {
  code: string;
  name: string;
  manager: string;
  managerEmail: string;
}

const SEED_YEAR = 2026;

const SEED_CENTERS: SeedCenter[] = [
  { code: 'TEC', name: 'Tecnologia', manager: 'Ana Souza', managerEmail: 'ana.souza@empresa.com' },
  { code: 'MKT', name: 'Marketing', manager: 'Bruno Lima', managerEmail: 'bruno.lima@empresa.com' },
  { code: 'COM', name: 'Comercial', manager: 'Carla Mendes', managerEmail: 'carla.mendes@empresa.com' },
  { code: 'OPS', name: 'Operações', manager: 'Diego Alves', managerEmail: 'diego.alves@empresa.com' },
];

// categoria → valor anual planejado
const SEED_LINES: Record<string, [string, number][]> = {
  TEC: [
    ['Pessoal', 1_200_000],
    ['Software', 240_000],
    ['Infraestrutura', 180_000],
    ['Viagens', 36_000], // linha "estourada" (>100%)
  ],
  MKT: [
    ['Pessoal', 480_000],
    ['Marketing', 360_000], // linha "crítico" (>90%)
    ['Software', 60_000],
    ['Viagens', 48_000],
  ],
  COM: [
    ['Pessoal', 720_000],
    ['Viagens', 120_000], // linha "atenção" (75–90%)
    ['Marketing', 60_000],
    ['Software', 36_000],
  ],
  OPS: [
    ['Pessoal', 600_000],
    ['Infraestrutura', 240_000],
    ['Software', 48_000],
    ['Viagens', 24_000],
  ],
};

// [centro, categoria, data, descrição, valor]
const SEED_EXPENSES: [string, string, string, string, number][] = [
  // TEC — Pessoal (700.000 de 1.200.000 ≈ 58%)
  ['TEC', 'Pessoal', '2026-03-31', 'Folha de pagamento — 1º trimestre', 300_000],
  ['TEC', 'Pessoal', '2026-06-30', 'Folha de pagamento — 2º trimestre', 300_000],
  ['TEC', 'Pessoal', '2026-07-31', 'Folha de pagamento — julho', 100_000],
  // TEC — Software (132.000 de 240.000 = 55%)
  ['TEC', 'Software', '2026-02-10', 'Licenças Databricks — renovação anual', 45_000],
  ['TEC', 'Software', '2026-04-15', 'GitHub Enterprise — assinatura', 38_000],
  ['TEC', 'Software', '2026-06-08', 'Licenças Microsoft 365', 49_000],
  // TEC — Infraestrutura (90.000 de 180.000 = 50%)
  ['TEC', 'Infraestrutura', '2026-01-28', 'Consumo Azure — janeiro', 28_000],
  ['TEC', 'Infraestrutura', '2026-03-28', 'Consumo Azure — março', 30_500],
  ['TEC', 'Infraestrutura', '2026-05-28', 'Consumo Azure — maio', 31_500],
  // TEC — Viagens (40.100 de 36.000 = 111% → ESTOURADA)
  ['TEC', 'Viagens', '2026-03-12', 'Visita técnica a cliente — São Paulo', 9_800],
  ['TEC', 'Viagens', '2026-05-20', 'Offsite do time de engenharia', 11_800],
  ['TEC', 'Viagens', '2026-06-17', 'Conferência Data + AI Summit', 18_500],
  // MKT — Pessoal (280.000 de 480.000 ≈ 58%)
  ['MKT', 'Pessoal', '2026-03-31', 'Folha de pagamento — 1º trimestre', 120_000],
  ['MKT', 'Pessoal', '2026-06-30', 'Folha de pagamento — 2º trimestre', 120_000],
  ['MKT', 'Pessoal', '2026-07-31', 'Folha de pagamento — julho', 40_000],
  // MKT — Marketing (334.000 de 360.000 ≈ 93% → CRÍTICO)
  ['MKT', 'Marketing', '2026-02-05', 'Campanha de lançamento — Q1', 120_000],
  ['MKT', 'Marketing', '2026-04-10', 'Mídia paga — Q2', 98_000],
  ['MKT', 'Marketing', '2026-05-22', 'Evento de produto — clientes', 76_000],
  ['MKT', 'Marketing', '2026-07-08', 'Patrocínio de feira setorial', 40_000],
  // MKT — Software (27.000 de 60.000 = 45%)
  ['MKT', 'Software', '2026-02-18', 'Plataforma de automação de marketing', 27_000],
  // MKT — Viagens (19.200 de 48.000 = 40%)
  ['MKT', 'Viagens', '2026-03-25', 'Reunião com agência — Rio de Janeiro', 8_000],
  ['MKT', 'Viagens', '2026-05-14', 'Feira B2B — estande e equipe', 11_200],
  // COM — Pessoal (410.000 de 720.000 ≈ 57%)
  ['COM', 'Pessoal', '2026-06-30', 'Folha + comissões — 1º semestre', 350_000],
  ['COM', 'Pessoal', '2026-07-31', 'Folha de pagamento — julho', 60_000],
  // COM — Viagens (96.000 de 120.000 = 80% → ATENÇÃO)
  ['COM', 'Viagens', '2026-02-20', 'Roadshow comercial — região Sul', 22_000],
  ['COM', 'Viagens', '2026-04-16', 'Visitas a clientes — Nordeste', 26_000],
  ['COM', 'Viagens', '2026-06-11', 'Convenção anual de vendas', 31_000],
  ['COM', 'Viagens', '2026-07-15', 'Deslocamentos da equipe — julho', 17_000],
  // COM — Marketing (18.000 de 60.000 = 30%)
  ['COM', 'Marketing', '2026-03-05', 'Materiais de apoio a vendas', 18_000],
  // COM — Software (18.000 de 36.000 = 50%)
  ['COM', 'Software', '2026-01-15', 'Licenças CRM — semestre', 18_000],
  // OPS — Pessoal (350.000 de 600.000 ≈ 58%)
  ['OPS', 'Pessoal', '2026-06-30', 'Folha de pagamento — 1º semestre', 300_000],
  ['OPS', 'Pessoal', '2026-07-31', 'Folha de pagamento — julho', 50_000],
  // OPS — Infraestrutura (132.000 de 240.000 = 55%)
  ['OPS', 'Infraestrutura', '2026-02-12', 'Manutenção preventiva da frota', 52_000],
  ['OPS', 'Infraestrutura', '2026-04-24', 'Reforma do centro de distribuição', 48_000],
  ['OPS', 'Infraestrutura', '2026-06-19', 'Energia e utilidades — 1º semestre', 32_000],
  // OPS — Software (19.200 de 48.000 = 40%)
  ['OPS', 'Software', '2026-01-20', 'Assinatura do sistema WMS', 19_200],
  // OPS — Viagens (8.400 de 24.000 = 35%)
  ['OPS', 'Viagens', '2026-05-07', 'Visitas operacionais às filiais', 8_400],
];

export async function initSchema(appkit: AppKitWithLakebase) {
  await appkit.lakebase.query(DDL);
}

/** Popula dados de demonstração apenas quando o banco está vazio (idempotente). */
export async function seedIfEmpty(appkit: AppKitWithLakebase) {
  const { rows } = await appkit.lakebase.query('SELECT 1 FROM app.cost_centers LIMIT 1');
  if (rows.length > 0) return;

  await appkit.lakebase.query(
    'INSERT INTO app.fiscal_years (year, active) VALUES ($1, true) ON CONFLICT (year) DO NOTHING',
    [SEED_YEAR],
  );

  const centerIds = new Map<string, number>();
  for (const c of SEED_CENTERS) {
    const { rows: r } = await appkit.lakebase.query(
      'INSERT INTO app.cost_centers (code, name, manager) VALUES ($1, $2, $3) RETURNING id',
      [c.code, c.name, c.manager],
    );
    centerIds.set(c.code, r[0].id as number);
  }

  const lineIds = new Map<string, number>(); // "TEC/Software" → id
  for (const [code, lines] of Object.entries(SEED_LINES)) {
    const { rows: b } = await appkit.lakebase.query(
      `INSERT INTO app.budgets (cost_center_id, fiscal_year, status)
       VALUES ($1, $2, 'aprovado') RETURNING id`,
      [centerIds.get(code), SEED_YEAR],
    );
    for (const [category, annual] of lines) {
      const { rows: l } = await appkit.lakebase.query(
        `INSERT INTO app.budget_lines (budget_id, category, annual_amount, monthly_amounts)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [b[0].id, category, annual, uniformMonthly(annual)],
      );
      lineIds.set(`${code}/${category}`, l[0].id as number);
    }
  }

  const emailByCode = new Map(SEED_CENTERS.map((c) => [c.code, c.managerEmail]));
  for (const [code, category, date, description, amount] of SEED_EXPENSES) {
    await appkit.lakebase.query(
      `INSERT INTO app.expenses (budget_line_id, expense_date, description, amount, created_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [lineIds.get(`${code}/${category}`), date, description, amount, emailByCode.get(code)],
    );
  }

  console.log('[seed] Dados de demonstração criados (exercício 2026, 4 centros, 37 lançamentos)');
}
