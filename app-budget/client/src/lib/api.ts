export interface FiscalYear {
  year: number;
  active: boolean;
}

export interface CostCenter {
  id: number;
  code: string;
  name: string;
  manager: string;
  active: boolean;
}

export interface BudgetSummary {
  id: number;
  status: string;
  rejection_comment: string | null;
  fiscal_year: number;
  cost_center_id: number;
  cost_center_code: string;
  cost_center_name: string;
  manager: string;
  planned: number;
  actual: number;
  line_count: number;
}

export interface BudgetLine {
  id: number;
  category: string;
  annual_amount: number;
  monthly_amounts: number[];
  actual: number;
  monthly_actuals: number[];
}

export interface BudgetDetail {
  id: number;
  status: string;
  fiscal_year: number;
  rejection_comment: string | null;
  cost_center_id: number;
  cost_center_code: string;
  cost_center_name: string;
  manager: string;
  lines: BudgetLine[];
}

export interface Expense {
  id: number;
  budget_line_id: number;
  expense_date: string;
  description: string;
  amount: number;
  created_by: string;
  category: string;
  cost_center_id: number;
  cost_center_name: string;
  cost_center_code: string;
}

export interface DashboardData {
  year: number;
  totals: { planned: number; actual: number; balance: number };
  centers: {
    id: number;
    code: string;
    name: string;
    manager: string;
    budget_id: number;
    planned: number;
    actual: number;
  }[];
  monthly: { month: number; planned: number; actual: number }[];
  recent: {
    id: number;
    expense_date: string;
    description: string;
    amount: number;
    created_by: string;
    category: string;
    cost_center_name: string;
  }[];
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    let message = `Erro ${res.status}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // corpo não-JSON — mantém a mensagem genérica
    }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(url: string) => request<T>(url),
  post: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(url: string, body: unknown) =>
    request<T>(url, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T>(url: string) => request<T>(url, { method: 'DELETE' }),
};
