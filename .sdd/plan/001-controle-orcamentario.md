# Plano Técnico — 001: Controle Orçamentário (DEX Budget)

> Par da spec [.sdd/spec/001-controle-orcamentario.md](../spec/001-controle-orcamentario.md). Descreve **como** construir. Toda decisão relevante está registrada com justificativa.

## 1. Stack e arquitetura

| Camada | Escolha | Justificativa |
|---|---|---|
| Plataforma | Databricks Apps + AppKit 0.38.1 (`databricks apps init --features lakebase`) | Padrão recomendado; scaffolding oficial já resolve auth, build e deploy |
| Backend | Node/Express via plugin `server()` do AppKit; dados via plugin `lakebase()` | Caso transacional (CRUD concorrente) → Lakebase Postgres, conforme spec §3 |
| Frontend | React 19 + react-router 7 + `@databricks/appkit-ui` (shadcn primitives) + Recharts via `ChartContainer` | Componentes já embarcados no template; nenhuma dependência nova de UI |
| Banco | Lakebase `projects/dex-demo-budget` / branch `production` / db `databricks-postgres` | Projeto já criado pelo usuário (README do repo) |
| Tema | Tokens CSS (`:root` / `.dark`) sobrescritos com a paleta DEX + `next-themes` (attribute="class") | `next-themes` já é dependência do template e persiste a escolha em localStorage |

**Decisão:** sem plugin `analytics` (SQL warehouse). A spec §3 declara que todos os dados vivem no Lakebase e dispensa Lakehouse nesta versão. A evolução futura fica natural via Lakebase → Lakehouse sync.

## 2. Modelo de dados (schema Postgres `app`)

Schema `app` criado pelo Service Principal do app no `onPluginsReady` (modelo deploy-first do Lakebase).

- `app.fiscal_years` — `year INT PK`, `active BOOLEAN` (único ativo, garantido por transação na ativação)
- `app.cost_centers` — `id SERIAL PK`, `code TEXT UNIQUE`, `name`, `manager`, `active BOOLEAN`
- `app.budgets` — `id SERIAL PK`, `cost_center_id FK`, `fiscal_year FK`, `status TEXT CHECK (rascunho|em_aprovacao|aprovado|rejeitado)`, `rejection_comment`, `UNIQUE(cost_center_id, fiscal_year)`
- `app.budget_lines` — `id SERIAL PK`, `budget_id FK ON DELETE CASCADE`, `category TEXT`, `annual_amount NUMERIC(14,2)`, `monthly_amounts NUMERIC(14,2)[12]`
- `app.expenses` — `id SERIAL PK`, `budget_line_id FK ON DELETE CASCADE`, `expense_date DATE`, `description TEXT`, `amount NUMERIC(14,2)`, `created_by TEXT`, `created_at TIMESTAMPTZ`

**Decisões:**
- Distribuição mensal como **array `NUMERIC[12]`** em vez de tabela filha: leitura/escrita atômica com a linha, sem joins extras; a UI edita os 12 valores juntos. Default = anual/12 calculado no backend (com ajuste de arredondamento no 12º mês para fechar a soma).
- Consumo (realizado, %, status de alerta) é **calculado por query agregada**, nunca materializado — elimina risco de inconsistência em escrita concorrente (argumento central da demo).
- Valores monetários em `NUMERIC(14,2)`; serializados como string pelo driver pg e convertidos com `Number()` no backend antes de responder JSON.

## 3. API (Express em `server/routes/budget-routes.ts`)

Prefixo `/api`. Validação de corpo com Zod; erros `{ error }` com status apropriado.

- `GET /whoami` — email via header `x-forwarded-email` (fallback "dev@local" em dev)
- `GET /fiscal-years` · `POST /fiscal-years` · `POST /fiscal-years/:year/activate`
- `GET|POST /cost-centers` · `PATCH|DELETE /cost-centers/:id`
- `GET /budgets?year=` (lista com totais) · `POST /budgets` · `GET /budgets/:id` (linhas + realizado por linha e por mês)
- `POST /budgets/:id/lines` · `PATCH /lines/:lineId` · `DELETE /lines/:lineId` — recusados (409) se orçamento `aprovado` ou `em_aprovacao`
- `POST /budgets/:id/submit` · `/approve` · `/reject` (comentário obrigatório no reject) · `/reopen` (aprovado→rascunho para novo ciclo)
- `GET /expenses?year&costCenterId&category&from&to` · `POST /expenses` · `PATCH|DELETE /expenses/:id` (autor ou admin — o cliente envia o papel ativo; sem auth real por papel, conforme spec §2)
- `GET /dashboard?year=` — uma chamada única: totais do exercício, cartões por centro (planejado/realizado/%), série mensal planejado×realizado, 5 lançamentos recentes

**Decisão:** dashboard em endpoint único agregado para reduzir round-trips e manter o painel consistente num snapshot.

**Decisão:** máquina de estados do orçamento validada no backend (transições permitidas apenas: rascunho→em_aprovacao→aprovado|rejeitado; rejeitado→rascunho na edição; aprovado→rascunho via `reopen`). Linhas de orçamento aprovado são somente-leitura no backend, não só na UI.

## 4. Seed

Executado no `onPluginsReady` apenas quando `app.cost_centers` está vazia (idempotente). Conteúdo: exercício 2026 ativo; 4 centros (Tecnologia TEC, Marketing MKT, Comercial COM, Operações OPS); orçamentos **aprovados** com 4–5 linhas cada; ~32 lançamentos jan–jul/2026 calibrados para produzir pelo menos uma linha `atenção` (75–90%), uma `crítico` (>90%) e uma `estourada` (>100%) — proporcional a jul/2026 (7/12 do ano decorrido).

## 5. Frontend — rotas e telas

| Rota | Tela | Conteúdo |
|---|---|---|
| `/` | Dashboard | 4 KPIs (planejado, realizado, % consumido, saldo), cartões por centro com `Progress` + badge de status, gráfico mensal (Recharts `ComposedChart`: barras realizado × linha planejado acumulável simples — barras agrupadas), 5 lançamentos recentes |
| `/orcamentos` | Gestão de orçamento | Lista por exercício com status; criar orçamento; ações de fluxo |
| `/orcamentos/:id` | Edição do orçamento | Linhas (categoria + anual + distribuição mensal editável), enviar p/ aprovação; somente-leitura quando aprovado |
| `/lancamentos` | Despesas | Formulário rápido (centro→linha→data/descrição/valor), lista com filtros, editar/excluir |
| `/centros/:id` | Acompanhamento | Tabela linhas × (planejado, realizado, %, saldo) + matriz linhas × meses com realizado/planejado e destaque de status |
| `/admin` | Administração | CRUD centros, exercício ativo, aprovações pendentes com aprovar/rejeitar |

Papel de usuário: seletor no cabeçalho (`Gestor de área` + escolha do centro / `Financeiro (admin)`) mantido em contexto React + localStorage — spec §2 dispensa autenticação real por papel.

**Decisão:** filtragem por papel aplicada no cliente (gestor vê a própria área) e reforçada por parâmetros de query; adequado ao escopo de demo declarado na spec.

## 6. Identidade visual

- Tokens em `client/src/index.css`: `:root` = DEX White, `.dark` = DEX Navy, exatamente com as cores da spec §5 (convertidas para o formato dos tokens shadcn). Cores semânticas de status: verde `#1E9E6A`, âmbar `#EF9F27`, laranja `#E05B2B`, vermelho `#ED1C24` expostas como `--status-normal|attention|critical|overrun`.
- Redline: componente `SectionTitle` com barra `4px × 18px` vermelha antes do título.
- Fontes: `Ciutadella` (títulos) e `TT Firs Neue` (corpo) declaradas com fallback de sistema; não embarcamos arquivos de fonte (licenciadas), só o stack CSS — conforme fallback previsto na spec.
- Radius 8px (`--radius: 0.5rem`). Vermelho DEX apenas como acento (redline, badge estourado, indicadores).
- Moeda: helper `formatBRL` com `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`.
- Toasts: `Toaster`/`sonner` (já em appkit-ui) para feedback de escrita; erros de formulário inline.

## 7. Qualidade

- Estados vazios com `Empty` + CTA em toda lista.
- Loading com `Skeleton`; erros com `Alert` inline.
- Smoke tests (`tests/smoke.spec.ts`) reescritos para o DEX Budget (headings "DEX Budget", "Dashboard", navegação).
- `databricks apps validate --profile dex-producao` antes do deploy.

## 8. Trade-offs assumidos

- Sem paginação server-side nos lançamentos (volume de demo ~30 registros); filtro roda no servidor via WHERE.
- Papéis simulados no cliente (spec §2) — a autorização de edição/exclusão de lançamento confia no papel informado pelo cliente; suficiente para demo, documentado como evolução (auth por grupo do workspace).
- Fontes proprietárias não embarcadas (licença) — fallback sans-serif.
