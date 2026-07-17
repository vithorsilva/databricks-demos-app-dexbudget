/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../lib/api';
import type { CostCenter, FiscalYear } from '../lib/api';

export type Role = 'gestor' | 'admin';

interface AppContextValue {
  role: Role;
  setRole: (r: Role) => void;
  /** Centro de custo do gestor logado (simulado, spec §2). */
  centerId: number | null;
  setCenterId: (id: number | null) => void;
  userEmail: string;
  activeYear: number | null;
  costCenters: CostCenter[];
  fiscalYears: FiscalYear[];
  loading: boolean;
  refresh: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<Role>(() =>
    localStorage.getItem('dex-budget-role') === 'gestor' ? 'gestor' : 'admin',
  );
  const [centerId, setCenterIdState] = useState<number | null>(() => {
    const v = localStorage.getItem('dex-budget-center');
    return v ? parseInt(v, 10) : null;
  });
  const [userEmail, setUserEmail] = useState('');
  const [activeYear, setActiveYear] = useState<number | null>(null);
  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [loading, setLoading] = useState(true);

  const setRole = useCallback((r: Role) => {
    setRoleState(r);
    localStorage.setItem('dex-budget-role', r);
  }, []);

  const setCenterId = useCallback((id: number | null) => {
    setCenterIdState(id);
    if (id === null) localStorage.removeItem('dex-budget-center');
    else localStorage.setItem('dex-budget-center', String(id));
  }, []);

  const refresh = useCallback(async () => {
    const [years, centers] = await Promise.all([
      api.get<FiscalYear[]>('/api/fiscal-years'),
      api.get<CostCenter[]>('/api/cost-centers'),
    ]);
    setFiscalYears(years);
    setCostCenters(centers);
    setActiveYear(years.find((y) => y.active)?.year ?? years[0]?.year ?? null);
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const [who] = await Promise.all([api.get<{ email: string }>('/api/whoami'), refresh()]);
        setUserEmail(who.email);
      } catch (err) {
        console.error('Falha ao carregar contexto inicial', err);
      } finally {
        setLoading(false);
      }
    })();
  }, [refresh]);

  // Gestor sempre tem um centro selecionado quando a lista carrega
  useEffect(() => {
    if (costCenters.length > 0 && (centerId === null || !costCenters.some((c) => c.id === centerId))) {
      setCenterId(costCenters[0].id);
    }
  }, [costCenters, centerId, setCenterId]);

  const value = useMemo(
    () => ({
      role, setRole, centerId, setCenterId, userEmail,
      activeYear, costCenters, fiscalYears, loading, refresh,
    }),
    [role, setRole, centerId, setCenterId, userEmail, activeYear, costCenters, fiscalYears, loading, refresh],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp deve ser usado dentro de <AppProvider>');
  return ctx;
}
