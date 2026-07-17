import { z } from 'zod';
import { Request, Response } from 'express';
import { AppKitWithLakebase } from './types';
import { initSchema, seedIfEmpty, uniformMonthly } from './schema';

const EDITABLE_STATUSES = ['rascunho', 'rejeitado'];

const CostCenterBody = z.object({
  code: z.string().min(1).max(10),
  name: z.string().min(1),
  manager: z.string().min(1),
  active: z.boolean().optional(),
});

const LineBody = z.object({
  category: z.string().min(1),
  annualAmount: z.number().positive().optional(),
  monthlyAmounts: z.array(z.number().min(0)).length(12).optional(),
});

const ExpenseBody = z.object({
  budgetLineId: z.number().int(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().min(1),
  amount: z.number().positive(),
  createdBy: z.string().min(1),
});

const ExpensePatchBody = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  description: z.string().min(1).optional(),
  amount: z.number().positive().optional(),
  actor: z.string().min(1),
  isAdmin: z.boolean(),
});

function fail(res: Response, err: unknown, msg: string) {
  console.error(msg, err);
  res.status(500).json({ error: msg });
}

/** Extrai um parâmetro de query string com segurança (Express tipa como unknown/objeto). */
function qstr(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function intParam(req: Request, name: string): number | null {
  const raw = req.params[name];
  const v = parseInt(Array.isArray(raw) ? raw[0] : raw, 10);
  return Number.isNaN(v) ? null : v;
}

export async function setupBudgetRoutes(appkit: AppKitWithLakebase) {
  try {
    await initSchema(appkit);
    await seedIfEmpty(appkit);
  } catch (err) {
    console.warn('[lakebase] Falha ao preparar o banco:', (err as Error).message);
    console.warn('[lakebase] As rotas serão registradas, mas podem retornar erros');
  }

  const q = (text: string, params?: unknown[]) => appkit.lakebase.query(text, params);

  /** Detalhe de um orçamento: cabeçalho + linhas com realizado total e por mês. */
  async function budgetDetail(budgetId: number) {
    const { rows: header } = await q(
      `SELECT b.id, b.status, b.fiscal_year, b.rejection_comment,
              cc.id AS cost_center_id, cc.code AS cost_center_code,
              cc.name AS cost_center_name, cc.manager
       FROM app.budgets b
       JOIN app.cost_centers cc ON cc.id = b.cost_center_id
       WHERE b.id = $1`,
      [budgetId],
    );
    if (header.length === 0) return null;

    const { rows: lines } = await q(
      `SELECT bl.id, bl.category,
              bl.annual_amount::float8 AS annual_amount,
              bl.monthly_amounts::float8[] AS monthly_amounts,
              COALESCE(SUM(e.amount), 0)::float8 AS actual
       FROM app.budget_lines bl
       LEFT JOIN app.expenses e ON e.budget_line_id = bl.id
       WHERE bl.budget_id = $1
       GROUP BY bl.id
       ORDER BY bl.category`,
      [budgetId],
    );

    const { rows: monthly } = await q(
      `SELECT e.budget_line_id, EXTRACT(MONTH FROM e.expense_date)::int AS month,
              SUM(e.amount)::float8 AS actual
       FROM app.expenses e
       JOIN app.budget_lines bl ON bl.id = e.budget_line_id
       WHERE bl.budget_id = $1
       GROUP BY 1, 2`,
      [budgetId],
    );

    const actualByLine = new Map<number, number[]>();
    for (const m of monthly) {
      const lineId = m.budget_line_id as number;
      if (!actualByLine.has(lineId)) actualByLine.set(lineId, Array.from({ length: 12 }, () => 0));
      actualByLine.get(lineId)![(m.month as number) - 1] = m.actual as number;
    }

    return {
      ...header[0],
      lines: lines.map((l) => ({
        ...l,
        monthly_actuals: actualByLine.get(l.id as number) ?? Array.from({ length: 12 }, () => 0),
      })),
    };
  }

  /** Garante que as linhas do orçamento ainda são editáveis (rascunho/rejeitado). */
  async function assertEditable(budgetId: number): Promise<string | null> {
    const { rows } = await q('SELECT status FROM app.budgets WHERE id = $1', [budgetId]);
    if (rows.length === 0) return 'Orçamento não encontrado';
    if (!EDITABLE_STATUSES.includes(rows[0].status as string)) {
      return 'Orçamento em aprovação ou aprovado não admite edição de linhas — reabra para um novo ciclo';
    }
    return null;
  }

  appkit.server.extend((app) => {
    // ── Identidade ───────────────────────────────────────────────────────────
    app.get('/api/whoami', (req, res) => {
      const email = req.header('x-forwarded-email') || 'dev@local';
      res.json({ email });
    });

    // ── Exercícios fiscais ───────────────────────────────────────────────────
    app.get('/api/fiscal-years', async (_req, res) => {
      try {
        const { rows } = await q('SELECT year, active FROM app.fiscal_years ORDER BY year DESC');
        res.json(rows);
      } catch (err) {
        fail(res, err, 'Falha ao listar exercícios');
      }
    });

    app.post('/api/fiscal-years', async (req, res) => {
      const parsed = z.object({ year: z.number().int().min(2000).max(2100) }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Informe um ano válido' });
        return;
      }
      try {
        await q('INSERT INTO app.fiscal_years (year) VALUES ($1) ON CONFLICT (year) DO NOTHING', [
          parsed.data.year,
        ]);
        res.status(201).json({ year: parsed.data.year });
      } catch (err) {
        fail(res, err, 'Falha ao criar exercício');
      }
    });

    app.post('/api/fiscal-years/:year/activate', async (req, res) => {
      const year = intParam(req, 'year');
      if (year === null) {
        res.status(400).json({ error: 'Ano inválido' });
        return;
      }
      try {
        await q('INSERT INTO app.fiscal_years (year) VALUES ($1) ON CONFLICT (year) DO NOTHING', [year]);
        await q('UPDATE app.fiscal_years SET active = (year = $1)', [year]);
        res.json({ year, active: true });
      } catch (err) {
        fail(res, err, 'Falha ao ativar exercício');
      }
    });

    // ── Centros de custo ─────────────────────────────────────────────────────
    app.get('/api/cost-centers', async (_req, res) => {
      try {
        const { rows } = await q(
          'SELECT id, code, name, manager, active FROM app.cost_centers ORDER BY name',
        );
        res.json(rows);
      } catch (err) {
        fail(res, err, 'Falha ao listar centros de custo');
      }
    });

    app.post('/api/cost-centers', async (req, res) => {
      const parsed = CostCenterBody.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Código, nome e gestor são obrigatórios' });
        return;
      }
      try {
        const { rows } = await q(
          `INSERT INTO app.cost_centers (code, name, manager)
           VALUES ($1, $2, $3) RETURNING id, code, name, manager, active`,
          [parsed.data.code.toUpperCase(), parsed.data.name, parsed.data.manager],
        );
        res.status(201).json(rows[0]);
      } catch (err) {
        if ((err as { code?: string }).code === '23505') {
          res.status(409).json({ error: 'Já existe um centro de custo com esse código' });
          return;
        }
        fail(res, err, 'Falha ao criar centro de custo');
      }
    });

    app.patch('/api/cost-centers/:id', async (req, res) => {
      const id = intParam(req, 'id');
      const parsed = CostCenterBody.partial().safeParse(req.body);
      if (id === null || !parsed.success) {
        res.status(400).json({ error: 'Dados inválidos' });
        return;
      }
      try {
        const { rows } = await q(
          `UPDATE app.cost_centers SET
             code = COALESCE($2, code), name = COALESCE($3, name),
             manager = COALESCE($4, manager), active = COALESCE($5, active)
           WHERE id = $1 RETURNING id, code, name, manager, active`,
          [id, parsed.data.code?.toUpperCase() ?? null, parsed.data.name ?? null,
            parsed.data.manager ?? null, parsed.data.active ?? null],
        );
        if (rows.length === 0) {
          res.status(404).json({ error: 'Centro de custo não encontrado' });
          return;
        }
        res.json(rows[0]);
      } catch (err) {
        fail(res, err, 'Falha ao atualizar centro de custo');
      }
    });

    app.delete('/api/cost-centers/:id', async (req, res) => {
      const id = intParam(req, 'id');
      if (id === null) {
        res.status(400).json({ error: 'Id inválido' });
        return;
      }
      try {
        const { rows: budgets } = await q('SELECT 1 FROM app.budgets WHERE cost_center_id = $1 LIMIT 1', [id]);
        if (budgets.length > 0) {
          res.status(409).json({ error: 'Centro de custo possui orçamentos — desative-o em vez de excluir' });
          return;
        }
        const { rows } = await q('DELETE FROM app.cost_centers WHERE id = $1 RETURNING id', [id]);
        if (rows.length === 0) {
          res.status(404).json({ error: 'Centro de custo não encontrado' });
          return;
        }
        res.status(204).send();
      } catch (err) {
        fail(res, err, 'Falha ao excluir centro de custo');
      }
    });

    app.get('/api/cost-centers/:id/budget', async (req, res) => {
      const id = intParam(req, 'id');
      const year = parseInt(qstr(req.query.year), 10);
      if (id === null || Number.isNaN(year)) {
        res.status(400).json({ error: 'Centro e ano são obrigatórios' });
        return;
      }
      try {
        const { rows } = await q(
          'SELECT id FROM app.budgets WHERE cost_center_id = $1 AND fiscal_year = $2',
          [id, year],
        );
        if (rows.length === 0) {
          res.status(404).json({ error: 'Nenhum orçamento para este centro no exercício' });
          return;
        }
        res.json(await budgetDetail(rows[0].id as number));
      } catch (err) {
        fail(res, err, 'Falha ao buscar orçamento do centro');
      }
    });

    // ── Orçamentos ───────────────────────────────────────────────────────────
    app.get('/api/budgets', async (req, res) => {
      const year = parseInt(qstr(req.query.year), 10);
      if (Number.isNaN(year)) {
        res.status(400).json({ error: 'Informe o exercício (?year=)' });
        return;
      }
      try {
        const { rows } = await q(
          `SELECT b.id, b.status, b.rejection_comment, b.fiscal_year,
                  cc.id AS cost_center_id, cc.code AS cost_center_code,
                  cc.name AS cost_center_name, cc.manager,
                  COALESCE(SUM(bl.annual_amount), 0)::float8 AS planned,
                  COALESCE((SELECT SUM(e.amount) FROM app.expenses e
                            JOIN app.budget_lines bl2 ON bl2.id = e.budget_line_id
                            WHERE bl2.budget_id = b.id), 0)::float8 AS actual,
                  COUNT(bl.id)::int AS line_count
           FROM app.budgets b
           JOIN app.cost_centers cc ON cc.id = b.cost_center_id
           LEFT JOIN app.budget_lines bl ON bl.budget_id = b.id
           WHERE b.fiscal_year = $1
           GROUP BY b.id, cc.id
           ORDER BY cc.name`,
          [year],
        );
        res.json(rows);
      } catch (err) {
        fail(res, err, 'Falha ao listar orçamentos');
      }
    });

    app.post('/api/budgets', async (req, res) => {
      const parsed = z
        .object({ costCenterId: z.number().int(), fiscalYear: z.number().int() })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Centro de custo e exercício são obrigatórios' });
        return;
      }
      try {
        const { rows } = await q(
          `INSERT INTO app.budgets (cost_center_id, fiscal_year)
           VALUES ($1, $2) RETURNING id, status, fiscal_year`,
          [parsed.data.costCenterId, parsed.data.fiscalYear],
        );
        res.status(201).json(rows[0]);
      } catch (err) {
        if ((err as { code?: string }).code === '23505') {
          res.status(409).json({ error: 'Este centro já possui orçamento neste exercício' });
          return;
        }
        fail(res, err, 'Falha ao criar orçamento');
      }
    });

    app.get('/api/budgets/:id', async (req, res) => {
      const id = intParam(req, 'id');
      if (id === null) {
        res.status(400).json({ error: 'Id inválido' });
        return;
      }
      try {
        const detail = await budgetDetail(id);
        if (!detail) {
          res.status(404).json({ error: 'Orçamento não encontrado' });
          return;
        }
        res.json(detail);
      } catch (err) {
        fail(res, err, 'Falha ao buscar orçamento');
      }
    });

    // ── Fluxo de aprovação ───────────────────────────────────────────────────
    app.post('/api/budgets/:id/submit', async (req, res) => {
      const id = intParam(req, 'id');
      if (id === null) {
        res.status(400).json({ error: 'Id inválido' });
        return;
      }
      try {
        const { rows: lines } = await q('SELECT 1 FROM app.budget_lines WHERE budget_id = $1 LIMIT 1', [id]);
        if (lines.length === 0) {
          res.status(400).json({ error: 'Adicione pelo menos uma linha antes de enviar para aprovação' });
          return;
        }
        const { rows } = await q(
          `UPDATE app.budgets SET status = 'em_aprovacao', rejection_comment = NULL, updated_at = NOW()
           WHERE id = $1 AND status IN ('rascunho', 'rejeitado') RETURNING id, status`,
          [id],
        );
        if (rows.length === 0) {
          res.status(409).json({ error: 'Apenas orçamentos em rascunho ou rejeitados podem ser enviados' });
          return;
        }
        res.json(rows[0]);
      } catch (err) {
        fail(res, err, 'Falha ao enviar para aprovação');
      }
    });

    app.post('/api/budgets/:id/approve', async (req, res) => {
      const id = intParam(req, 'id');
      if (id === null) {
        res.status(400).json({ error: 'Id inválido' });
        return;
      }
      try {
        const { rows } = await q(
          `UPDATE app.budgets SET status = 'aprovado', updated_at = NOW()
           WHERE id = $1 AND status = 'em_aprovacao' RETURNING id, status`,
          [id],
        );
        if (rows.length === 0) {
          res.status(409).json({ error: 'Apenas orçamentos em aprovação podem ser aprovados' });
          return;
        }
        res.json(rows[0]);
      } catch (err) {
        fail(res, err, 'Falha ao aprovar orçamento');
      }
    });

    app.post('/api/budgets/:id/reject', async (req, res) => {
      const id = intParam(req, 'id');
      const parsed = z.object({ comment: z.string().min(1) }).safeParse(req.body);
      if (id === null || !parsed.success) {
        res.status(400).json({ error: 'O comentário é obrigatório na rejeição' });
        return;
      }
      try {
        const { rows } = await q(
          `UPDATE app.budgets SET status = 'rejeitado', rejection_comment = $2, updated_at = NOW()
           WHERE id = $1 AND status = 'em_aprovacao' RETURNING id, status, rejection_comment`,
          [id, parsed.data.comment],
        );
        if (rows.length === 0) {
          res.status(409).json({ error: 'Apenas orçamentos em aprovação podem ser rejeitados' });
          return;
        }
        res.json(rows[0]);
      } catch (err) {
        fail(res, err, 'Falha ao rejeitar orçamento');
      }
    });

    app.post('/api/budgets/:id/reopen', async (req, res) => {
      const id = intParam(req, 'id');
      if (id === null) {
        res.status(400).json({ error: 'Id inválido' });
        return;
      }
      try {
        const { rows } = await q(
          `UPDATE app.budgets SET status = 'rascunho', updated_at = NOW()
           WHERE id = $1 AND status = 'aprovado' RETURNING id, status`,
          [id],
        );
        if (rows.length === 0) {
          res.status(409).json({ error: 'Apenas orçamentos aprovados podem ser reabertos' });
          return;
        }
        res.json(rows[0]);
      } catch (err) {
        fail(res, err, 'Falha ao reabrir orçamento');
      }
    });

    // ── Linhas orçamentárias ─────────────────────────────────────────────────
    app.post('/api/budgets/:id/lines', async (req, res) => {
      const id = intParam(req, 'id');
      const parsed = LineBody.safeParse(req.body);
      if (id === null || !parsed.success || (!parsed.data.annualAmount && !parsed.data.monthlyAmounts)) {
        res.status(400).json({ error: 'Categoria e valor anual são obrigatórios' });
        return;
      }
      try {
        const editErr = await assertEditable(id);
        if (editErr) {
          res.status(409).json({ error: editErr });
          return;
        }
        const monthly = parsed.data.monthlyAmounts ?? uniformMonthly(parsed.data.annualAmount!);
        const annual = parsed.data.monthlyAmounts
          ? Math.round(monthly.reduce((a, b) => a + b, 0) * 100) / 100
          : parsed.data.annualAmount!;
        const { rows } = await q(
          `INSERT INTO app.budget_lines (budget_id, category, annual_amount, monthly_amounts)
           VALUES ($1, $2, $3, $4)
           RETURNING id, category, annual_amount::float8 AS annual_amount, monthly_amounts::float8[] AS monthly_amounts`,
          [id, parsed.data.category, annual, monthly],
        );
        res.status(201).json(rows[0]);
      } catch (err) {
        fail(res, err, 'Falha ao criar linha orçamentária');
      }
    });

    app.patch('/api/lines/:lineId', async (req, res) => {
      const lineId = intParam(req, 'lineId');
      const parsed = LineBody.partial().safeParse(req.body);
      if (lineId === null || !parsed.success) {
        res.status(400).json({ error: 'Dados inválidos' });
        return;
      }
      try {
        const { rows: found } = await q('SELECT budget_id FROM app.budget_lines WHERE id = $1', [lineId]);
        if (found.length === 0) {
          res.status(404).json({ error: 'Linha não encontrada' });
          return;
        }
        const editErr = await assertEditable(found[0].budget_id as number);
        if (editErr) {
          res.status(409).json({ error: editErr });
          return;
        }
        // Se a distribuição mensal veio, o anual passa a ser a soma dela; se só o
        // anual veio, a distribuição é recalculada uniformemente.
        let monthly: number[] | null = null;
        let annual: number | null = null;
        if (parsed.data.monthlyAmounts) {
          monthly = parsed.data.monthlyAmounts;
          annual = Math.round(monthly.reduce((a, b) => a + b, 0) * 100) / 100;
        } else if (parsed.data.annualAmount) {
          annual = parsed.data.annualAmount;
          monthly = uniformMonthly(annual);
        }
        const { rows } = await q(
          `UPDATE app.budget_lines SET
             category = COALESCE($2, category),
             annual_amount = COALESCE($3, annual_amount),
             monthly_amounts = COALESCE($4, monthly_amounts)
           WHERE id = $1
           RETURNING id, category, annual_amount::float8 AS annual_amount, monthly_amounts::float8[] AS monthly_amounts`,
          [lineId, parsed.data.category ?? null, annual, monthly],
        );
        res.json(rows[0]);
      } catch (err) {
        fail(res, err, 'Falha ao atualizar linha orçamentária');
      }
    });

    app.delete('/api/lines/:lineId', async (req, res) => {
      const lineId = intParam(req, 'lineId');
      if (lineId === null) {
        res.status(400).json({ error: 'Id inválido' });
        return;
      }
      try {
        const { rows: found } = await q('SELECT budget_id FROM app.budget_lines WHERE id = $1', [lineId]);
        if (found.length === 0) {
          res.status(404).json({ error: 'Linha não encontrada' });
          return;
        }
        const editErr = await assertEditable(found[0].budget_id as number);
        if (editErr) {
          res.status(409).json({ error: editErr });
          return;
        }
        await q('DELETE FROM app.budget_lines WHERE id = $1', [lineId]);
        res.status(204).send();
      } catch (err) {
        fail(res, err, 'Falha ao excluir linha orçamentária');
      }
    });

    // ── Lançamentos (despesas) ───────────────────────────────────────────────
    app.get('/api/expenses', async (req, res) => {
      const year = parseInt(qstr(req.query.year), 10);
      if (Number.isNaN(year)) {
        res.status(400).json({ error: 'Informe o exercício (?year=)' });
        return;
      }
      try {
        const where: string[] = ['b.fiscal_year = $1'];
        const params: unknown[] = [year];
        const push = (clause: string, value: unknown) => {
          params.push(value);
          where.push(clause.replace('?', `$${params.length}`));
        };
        const costCenterId = parseInt(qstr(req.query.costCenterId), 10);
        if (!Number.isNaN(costCenterId)) push('cc.id = ?', costCenterId);
        const category = qstr(req.query.category);
        if (category) push('bl.category = ?', category);
        const from = qstr(req.query.from);
        if (from) push('e.expense_date >= ?', from);
        const to = qstr(req.query.to);
        if (to) push('e.expense_date <= ?', to);

        const { rows } = await q(
          `SELECT e.id, e.expense_date, e.description, e.amount::float8 AS amount,
                  e.created_by, e.budget_line_id, bl.category,
                  cc.id AS cost_center_id, cc.name AS cost_center_name, cc.code AS cost_center_code
           FROM app.expenses e
           JOIN app.budget_lines bl ON bl.id = e.budget_line_id
           JOIN app.budgets b ON b.id = bl.budget_id
           JOIN app.cost_centers cc ON cc.id = b.cost_center_id
           WHERE ${where.join(' AND ')}
           ORDER BY e.expense_date DESC, e.id DESC
           LIMIT 500`,
          params,
        );
        res.json(rows);
      } catch (err) {
        fail(res, err, 'Falha ao listar lançamentos');
      }
    });

    app.post('/api/expenses', async (req, res) => {
      const parsed = ExpenseBody.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Linha, data, descrição e valor são obrigatórios' });
        return;
      }
      try {
        const { rows: status } = await q(
          `SELECT b.status FROM app.budget_lines bl
           JOIN app.budgets b ON b.id = bl.budget_id WHERE bl.id = $1`,
          [parsed.data.budgetLineId],
        );
        if (status.length === 0) {
          res.status(404).json({ error: 'Linha orçamentária não encontrada' });
          return;
        }
        if (status[0].status !== 'aprovado') {
          res.status(409).json({ error: 'Lançamentos só são admitidos em orçamentos aprovados' });
          return;
        }
        const { rows } = await q(
          `INSERT INTO app.expenses (budget_line_id, expense_date, description, amount, created_by)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, budget_line_id, expense_date, description, amount::float8 AS amount, created_by`,
          [parsed.data.budgetLineId, parsed.data.date, parsed.data.description,
            parsed.data.amount, parsed.data.createdBy],
        );
        res.status(201).json(rows[0]);
      } catch (err) {
        fail(res, err, 'Falha ao criar lançamento');
      }
    });

    app.patch('/api/expenses/:id', async (req, res) => {
      const id = intParam(req, 'id');
      const parsed = ExpensePatchBody.safeParse(req.body);
      if (id === null || !parsed.success) {
        res.status(400).json({ error: 'Dados inválidos' });
        return;
      }
      try {
        const { rows: found } = await q('SELECT created_by FROM app.expenses WHERE id = $1', [id]);
        if (found.length === 0) {
          res.status(404).json({ error: 'Lançamento não encontrado' });
          return;
        }
        if (!parsed.data.isAdmin && found[0].created_by !== parsed.data.actor) {
          res.status(403).json({ error: 'Apenas o autor ou o admin podem editar este lançamento' });
          return;
        }
        const { rows } = await q(
          `UPDATE app.expenses SET
             expense_date = COALESCE($2, expense_date),
             description = COALESCE($3, description),
             amount = COALESCE($4, amount)
           WHERE id = $1
           RETURNING id, budget_line_id, expense_date, description, amount::float8 AS amount, created_by`,
          [id, parsed.data.date ?? null, parsed.data.description ?? null, parsed.data.amount ?? null],
        );
        res.json(rows[0]);
      } catch (err) {
        fail(res, err, 'Falha ao atualizar lançamento');
      }
    });

    app.delete('/api/expenses/:id', async (req, res) => {
      const id = intParam(req, 'id');
      const actor = qstr(req.query.actor);
      const isAdmin = qstr(req.query.isAdmin) === 'true';
      if (id === null || !actor) {
        res.status(400).json({ error: 'Dados inválidos' });
        return;
      }
      try {
        const { rows: found } = await q('SELECT created_by FROM app.expenses WHERE id = $1', [id]);
        if (found.length === 0) {
          res.status(404).json({ error: 'Lançamento não encontrado' });
          return;
        }
        if (!isAdmin && found[0].created_by !== actor) {
          res.status(403).json({ error: 'Apenas o autor ou o admin podem excluir este lançamento' });
          return;
        }
        await q('DELETE FROM app.expenses WHERE id = $1', [id]);
        res.status(204).send();
      } catch (err) {
        fail(res, err, 'Falha ao excluir lançamento');
      }
    });

    // ── Dashboard consolidado ────────────────────────────────────────────────
    app.get('/api/dashboard', async (req, res) => {
      const year = parseInt(qstr(req.query.year), 10);
      if (Number.isNaN(year)) {
        res.status(400).json({ error: 'Informe o exercício (?year=)' });
        return;
      }
      const costCenterId = parseInt(qstr(req.query.costCenterId), 10);
      const centerFilter = Number.isNaN(costCenterId) ? null : costCenterId;
      try {
        const { rows: centers } = await q(
          `SELECT cc.id, cc.code, cc.name, cc.manager, b.id AS budget_id,
                  COALESCE(SUM(bl.annual_amount), 0)::float8 AS planned,
                  COALESCE((SELECT SUM(e.amount) FROM app.expenses e
                            JOIN app.budget_lines bl2 ON bl2.id = e.budget_line_id
                            WHERE bl2.budget_id = b.id), 0)::float8 AS actual
           FROM app.cost_centers cc
           JOIN app.budgets b ON b.cost_center_id = cc.id
             AND b.fiscal_year = $1 AND b.status = 'aprovado'
           LEFT JOIN app.budget_lines bl ON bl.budget_id = b.id
           GROUP BY cc.id, b.id
           ORDER BY cc.name`,
          [year],
        );

        const { rows: monthlyRows } = await q(
          `WITH planned AS (
             SELECT m.ord::int AS month, SUM(m.val)::float8 AS planned
             FROM app.budgets b
             JOIN app.budget_lines bl ON bl.budget_id = b.id,
             LATERAL unnest(bl.monthly_amounts) WITH ORDINALITY AS m(val, ord)
             WHERE b.fiscal_year = $1 AND b.status = 'aprovado'
               AND ($2::int IS NULL OR b.cost_center_id = $2)
             GROUP BY m.ord
           ),
           actual AS (
             SELECT EXTRACT(MONTH FROM e.expense_date)::int AS month, SUM(e.amount)::float8 AS actual
             FROM app.expenses e
             JOIN app.budget_lines bl ON bl.id = e.budget_line_id
             JOIN app.budgets b ON b.id = bl.budget_id
             WHERE b.fiscal_year = $1 AND b.status = 'aprovado'
               AND ($2::int IS NULL OR b.cost_center_id = $2)
             GROUP BY 1
           )
           SELECT gs.m AS month, COALESCE(p.planned, 0) AS planned, COALESCE(a.actual, 0) AS actual
           FROM generate_series(1, 12) AS gs(m)
           LEFT JOIN planned p ON p.month = gs.m
           LEFT JOIN actual a ON a.month = gs.m
           ORDER BY gs.m`,
          [year, centerFilter],
        );

        const recentParams: unknown[] = [year];
        let recentCenterClause = '';
        if (centerFilter !== null) {
          recentParams.push(centerFilter);
          recentCenterClause = 'AND cc.id = $2';
        }
        const { rows: recent } = await q(
          `SELECT e.id, e.expense_date, e.description, e.amount::float8 AS amount,
                  e.created_by, bl.category, cc.name AS cost_center_name
           FROM app.expenses e
           JOIN app.budget_lines bl ON bl.id = e.budget_line_id
           JOIN app.budgets b ON b.id = bl.budget_id
           JOIN app.cost_centers cc ON cc.id = b.cost_center_id
           WHERE b.fiscal_year = $1 ${recentCenterClause}
           ORDER BY e.expense_date DESC, e.id DESC
           LIMIT 5`,
          recentParams,
        );

        const visibleCenters = centerFilter === null
          ? centers
          : centers.filter((c) => c.id === centerFilter);
        const planned = visibleCenters.reduce((s, c) => s + (c.planned as number), 0);
        const actual = visibleCenters.reduce((s, c) => s + (c.actual as number), 0);

        res.json({
          year,
          totals: { planned, actual, balance: planned - actual },
          centers,
          monthly: monthlyRows,
          recent,
        });
      } catch (err) {
        fail(res, err, 'Falha ao montar o dashboard');
      }
    });
  });
}
