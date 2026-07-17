# Especificação Funcional — DEX Budget: Controle Orçamentário Empresarial

> **Propósito deste documento:** especificação funcional para construção via vibe coding (AppKit + Lakebase) durante demonstração ao vivo. Descreve **o que** a aplicação faz e **como ela se parece** — não prescreve código, schema SQL ou implementação. O agente de código tem liberdade total sobre o "como", desde que respeite os comportamentos e a identidade visual aqui descritos.

---

## 1. Visão geral

**Nome:** DEX Budget

**O que é:** ferramenta de controle orçamentário para empresas de pequeno e médio porte. Permite que gestores de área registrem orçamentos anuais por centro de custo, lancem despesas realizadas ao longo do ano, e acompanhem em tempo real o consumo do orçamento (planejado vs. realizado), com alertas visuais quando o consumo se aproxima ou ultrapassa o limite.

**Problema que resolve:** o controle orçamentário na maioria das empresas médias vive em planilhas desconectadas — cada gestor tem a sua, o financeiro consolida manualmente, e ninguém sabe a posição real do orçamento até o fechamento do mês.

**Por que é uma boa demo:** é um caso transacional legítimo (criar, editar, aprovar, lançar — operações de escrita frequentes e concorrentes), que justifica o Lakebase como backend, e tem apelo universal — todo mundo na audiência já sofreu com orçamento em planilha.

---

## 2. Papéis de usuário

| Papel | O que faz |
|---|---|
| **Gestor de área** | Cria e edita o orçamento do seu centro de custo; lança despesas realizadas; acompanha o consumo da sua área |
| **Financeiro (admin)** | Vê todas as áreas; aprova ou rejeita orçamentos propostos; define o exercício fiscal ativo |

Para a demo, a troca de papel pode ser um simples seletor na interface (não é necessário fluxo real de autenticação por papel — a autenticação do usuário já vem do SSO da plataforma Databricks Apps).

---

## 3. Entidades (nível funcional, sem schema)

- **Centro de custo** — nome, código, gestor responsável, status (ativo/inativo)
- **Orçamento** — pertence a um centro de custo e a um exercício (ano); composto por linhas orçamentárias; tem status: `rascunho` → `em aprovação` → `aprovado` / `rejeitado`
- **Linha orçamentária** — categoria de despesa (ex: Pessoal, Software, Viagens, Marketing, Infraestrutura), valor planejado anual, distribuição mensal (pode ser uniforme por padrão)
- **Lançamento (despesa realizada)** — pertence a uma linha orçamentária; data, descrição, valor, quem lançou
- **Exercício fiscal** — ano de referência; apenas um ativo por vez

Todos os dados transacionais (criação, edição, aprovação, lançamentos) vivem no **Lakebase**. Não é necessário integração com Lakehouse nesta versão — mas a arquitetura deve deixar natural, no futuro, expor esses dados para consultas analíticas no Lakehouse.

---

## 4. Funcionalidades

### 4.1 Dashboard (tela inicial)
- Visão consolidada do exercício ativo: total planejado, total realizado, % consumido, saldo disponível
- Cartões por centro de custo com barra de progresso de consumo
- Código visual de alerta por consumo: **normal** (< 75%), **atenção** (75–90%), **crítico** (> 90%), **estourado** (> 100%)
- Gráfico de consumo mensal: planejado vs. realizado ao longo dos meses do ano
- Lista dos 5 lançamentos mais recentes (todas as áreas para o admin; só a própria área para o gestor)

### 4.2 Gestão de orçamento
- Criar orçamento para um centro de custo no exercício ativo
- Adicionar/editar/remover linhas orçamentárias (categoria + valor anual)
- Distribuição mensal automática (valor anual ÷ 12) com possibilidade de ajuste manual por mês
- Enviar para aprovação (status `rascunho` → `em aprovação`)
- Admin aprova ou rejeita, com campo de comentário na rejeição
- Orçamento aprovado fica somente-leitura nas linhas (só admite lançamentos); alterações exigem novo ciclo de aprovação

### 4.3 Lançamento de despesas
- Formulário rápido: centro de custo → linha orçamentária → data, descrição, valor
- Lista de lançamentos com filtros: período, centro de custo, categoria
- Edição e exclusão de lançamento (apenas pelo autor ou admin)
- Ao salvar, o consumo da linha e do centro de custo atualiza imediatamente no dashboard

### 4.4 Acompanhamento por centro de custo
- Tela de detalhe: linhas orçamentárias com planejado, realizado, % e saldo por linha
- Visão mensal em tabela: linhas × meses, com realizado sobreposto ao planejado
- Destaque visual nas linhas em estado `atenção`, `crítico` ou `estourado`

### 4.5 Administração
- CRUD de centros de custo
- Definição do exercício fiscal ativo
- Visão de aprovações pendentes com ação direta (aprovar/rejeitar)

---

## 5. Identidade visual — DEX | Datasource Expert

A aplicação tem **dois temas**, com alternância pelo usuário (toggle no cabeçalho) e persistência da escolha:

### Tema Light (padrão) — "DEX White"
| Uso | Cor |
|---|---|
| Fundo principal | `#FFFFFF` |
| Fundo de cards/superfícies | `#F4F5F8` |
| Texto principal | `#051A35` (navy DEX) |
| Texto secundário | `#2A2F3D` |
| Texto terciário/legendas | `#6B7080` |
| Bordas sutis | `#E8EAF0` |
| Ação primária / links / destaques | `#0D4A8B` (azul DEX) |
| Acento de marca (uso pontual: indicadores, barra de título ativa) | `#ED1C24` (vermelho DEX) |

### Tema Dark — "DEX Navy"
| Uso | Cor |
|---|---|
| Fundo principal | `#051A35` (navy DEX) |
| Fundo de cards/superfícies | `#08305A` (navy elevado) |
| Texto principal | `#FFFFFF` |
| Texto secundário | `#B8BCC8` |
| Bordas sutis | `#0D4A8B` com baixa opacidade |
| Ação primária / links / destaques | tom mais claro do azul DEX (ex: `#4A90D9`) para garantir contraste sobre navy |
| Acento de marca | `#ED1C24` (mesmo vermelho nos dois temas) |

### Cores semânticas de status (iguais nos dois temas, ajustar luminosidade se necessário para contraste)
| Status | Cor base |
|---|---|
| Normal (< 75%) | verde `#1E9E6A` |
| Atenção (75–90%) | âmbar `#EF9F27` |
| Crítico (> 90%) | laranja-avermelhado `#E05B2B` |
| Estourado (> 100%) | vermelho DEX `#ED1C24` |

### Regras de marca (não-negociáveis)
- **Redline**: barra vermelha curta antes dos títulos de seção/página
- **Vermelho DEX nunca como fundo de grandes áreas** — é acento, não superfície
- Cantos de card: radius 6–8px
- Tipografia: **Ciutadella** para títulos, **TT Firs Neue** para corpo (com fallback para sans-serif de sistema se as fontes não estiverem disponíveis no ambiente)
- Sem emojis decorativos na interface; ícones de linha simples são bem-vindos
- Valores monetários em Real (R$), formato pt-BR (`R$ 1.234,56`)

---

## 6. Comportamentos e qualidade

- **Idioma:** toda a interface em português do Brasil
- **Responsivo:** funcional em desktop (prioridade) e utilizável em tablet
- **Estados vazios:** toda lista/tela tem estado vazio bem desenhado com call-to-action (ex: "Nenhum orçamento neste exercício — criar o primeiro")
- **Feedback imediato:** toda ação de escrita dá confirmação visual (toast/inline); erros aparecem próximos ao campo, nunca só no console
- **Dados de exemplo (seed):** a aplicação deve nascer com dados de demonstração plausíveis — 4 centros de custo (ex: Tecnologia, Marketing, Comercial, Operações), orçamentos aprovados para o exercício 2026 e ~30 lançamentos distribuídos ao longo dos meses, incluindo pelo menos uma linha em estado `atenção`, uma `crítico` e uma `estourada`, para que o dashboard já nasça visualmente interessante na demo

---

## 7. Padrão de desenvolvimento — Spec-Driven Development (SDD)

Este projeto segue **Spec-Driven Development**: a especificação é a fonte única da verdade e o código é artefato gerado a partir dela. Toda evolução do sistema começa por um documento — nunca por código direto. Referência conceitual: [Spec-Driven Development: AI-Native Engineering (Microsoft)](https://developer.microsoft.com/blog/spec-driven-development-ai-native-engineering).

### Estrutura obrigatória no repositório

```
.sdd/
├── spec/     # O QUE construir — especificações funcionais
│   └── 001-controle-orcamentario.md   (este documento é a spec inicial)
└── plan/     # COMO construir — planos técnicos de implementação
    └── 001-controle-orcamentario.md
```

### Regras de trabalho para o agente de código

1. **Antes de implementar qualquer funcionalidade**, o agente deve gravar este documento (ou a parte relevante dele) em `.sdd/spec/` e produzir o plano técnico correspondente em `.sdd/plan/` — arquitetura escolhida, entidades e seus relacionamentos, telas/rotas, decisões e trade-offs. Só então implementa.
2. **Numeração sequencial pareada**: cada evolução ganha um novo par `NNN-nome-descritivo.md` em `spec/` e em `plan/` (ex: `002-anexos-em-lancamentos.md`). Spec e plan de mesmo número referem-se à mesma mudança.
3. **Mudanças passam pela spec primeiro**: se durante a demo (ou depois) for pedida uma alteração, o agente atualiza/cria a spec correspondente, ajusta o plan, e só então altera o código. Nunca o inverso.
4. **O plan registra decisões, não só intenções**: quando o agente fizer uma escolha de implementação relevante (ex: como modelar a distribuição mensal, como estruturar o estado do frontend), essa decisão fica documentada no plan com uma linha de justificativa — é o registro auditável do "porquê".
5. **Specs descrevem comportamento, plans descrevem construção**: nenhum código nos arquivos de `spec/`; detalhes de stack, bibliotecas e estrutura de pastas vivem em `plan/`.

> **Valor para a demo:** ao final, a pasta `.sdd/` é a evidência concreta de que vibe coding pode ser governado — todo o histórico de intenção e decisão fica versionado junto com o código, legível por humanos e por agentes.

## 8. Fora de escopo (nesta versão)

- Integração com ERP ou importação de arquivos
- Fluxo de aprovação multi-nível
- Anexos em lançamentos
- Notificações por e-mail
- Multi-moeda
- Relatórios exportáveis (PDF/Excel)

Esses itens podem ser mencionados na demo como evoluções naturais — inclusive como novos prompts ao agente, reforçando o argumento do vibe coding iterativo.
