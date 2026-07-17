import { createBrowserRouter, RouterProvider, NavLink, Navigate, Outlet } from 'react-router';
import { useState } from 'react';
import { ThemeProvider, useTheme } from 'next-themes';
import {
  Badge,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Toaster,
  useIsMobile,
} from '@databricks/appkit-ui/react';
import { Menu, Moon, Sun } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { DashboardPage } from './pages/DashboardPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { BudgetDetailPage } from './pages/BudgetDetailPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { CostCenterPage } from './pages/CostCenterPage';
import { AdminPage } from './pages/AdminPage';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
    isActive
      ? 'bg-primary text-primary-foreground'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
  }`;

const mobileNavLinkClass = ({ isActive }: { isActive: boolean }) =>
  `block px-3 py-2 rounded-md text-sm font-medium transition-colors ${
    isActive
      ? 'bg-primary text-primary-foreground'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
  }`;

type NavLinkClassFn = (props: { isActive: boolean }) => string;

function NavLinks({ className, linkClass, onClick }: { className?: string; linkClass: NavLinkClassFn; onClick?: () => void }) {
  const { role } = useApp();
  return (
    <nav className={className}>
      <NavLink to="/" end className={linkClass} onClick={onClick}>Dashboard</NavLink>
      <NavLink to="/orcamentos" className={linkClass} onClick={onClick}>Orçamentos</NavLink>
      <NavLink to="/lancamentos" className={linkClass} onClick={onClick}>Lançamentos</NavLink>
      {role === 'admin' && (
        <NavLink to="/admin" className={linkClass} onClick={onClick}>Administração</NavLink>
      )}
    </nav>
  );
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={dark ? 'Usar tema claro (DEX White)' : 'Usar tema escuro (DEX Navy)'}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}

/** Seletor de papel para a demo (spec §2) — sem autenticação real por papel. */
function RoleSelector() {
  const { role, setRole, centerId, setCenterId, costCenters } = useApp();
  return (
    <div className="flex items-center gap-2">
      <Select value={role} onValueChange={(v) => setRole(v === 'gestor' ? 'gestor' : 'admin')}>
        <SelectTrigger className="h-8 w-40 text-xs" aria-label="Papel de usuário">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="admin">Financeiro (admin)</SelectItem>
          <SelectItem value="gestor">Gestor de área</SelectItem>
        </SelectContent>
      </Select>
      {role === 'gestor' && (
        <Select value={centerId !== null ? String(centerId) : ''} onValueChange={(v) => setCenterId(parseInt(v, 10))}>
          <SelectTrigger className="h-8 w-40 text-xs" aria-label="Centro de custo do gestor">
            <SelectValue placeholder="Centro de custo" />
          </SelectTrigger>
          <SelectContent>
            {costCenters.map((c) => (
              <SelectItem key={c.id} value={String(c.id)}>{c.code} — {c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

function Layout() {
  const isMobile = useIsMobile();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { userEmail, activeYear } = useApp();

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b border-border px-4 md:px-6 py-3 flex items-center gap-4">
        <h1 className="flex items-center gap-2 text-lg font-bold text-foreground">
          <span aria-hidden className="inline-block h-5 w-1.5 rounded-sm bg-brand-red" />
          DEX Budget
        </h1>
        <NavLinks className="hidden lg:flex gap-1" linkClass={navLinkClass} />
        <div className="ml-auto hidden items-center gap-3 md:flex">
          {activeYear !== null && (
            <Badge variant="outline" className="tabular-nums">Exercício {activeYear}</Badge>
          )}
          <RoleSelector />
          <span className="hidden xl:inline text-xs text-muted-foreground">{userEmail}</span>
          <ThemeToggle />
        </div>
        <div className="ml-auto flex items-center gap-1 md:hidden">
          <ThemeToggle />
          <Sheet open={mobileNavOpen && isMobile} onOpenChange={setMobileNavOpen}>
            <Button variant="ghost" size="icon" onClick={() => setMobileNavOpen(true)}>
              <Menu className="h-5 w-5" />
              <span className="sr-only">Abrir navegação</span>
            </Button>
            <SheetContent side="left">
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <span aria-hidden className="inline-block h-4 w-1 rounded-sm bg-brand-red" />
                  DEX Budget
                </SheetTitle>
              </SheetHeader>
              <div className="space-y-4 px-4">
                <NavLinks className="flex flex-col gap-1" linkClass={mobileNavLinkClass} onClick={() => setMobileNavOpen(false)} />
                <RoleSelector />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-6 max-w-[1400px] w-full mx-auto">
        <Outlet />
      </main>
    </div>
  );
}

function AdminGuard() {
  const { role } = useApp();
  if (role !== 'admin') return <Navigate to="/" replace />;
  return <AdminPage />;
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <DashboardPage /> },
      { path: '/orcamentos', element: <BudgetsPage /> },
      { path: '/orcamentos/:id', element: <BudgetDetailPage /> },
      { path: '/lancamentos', element: <ExpensesPage /> },
      { path: '/centros/:id', element: <CostCenterPage /> },
      { path: '/admin', element: <AdminGuard /> },
    ],
  },
]);

export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" storageKey="dex-budget-theme">
      <AppProvider>
        <RouterProvider router={router} />
        <Toaster richColors position="bottom-right" />
      </AppProvider>
    </ThemeProvider>
  );
}
