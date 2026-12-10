# GEMINI.md — Regras Obrigatórias para Desenvolvimento no Google Antigravity Desktop

Este repositório contém a plataforma **Departamento SSN Integrado — Plataforma Integrada SSN/UFF** (Escola de Serviço Social de Niterói — Universidade Federal Fluminense). Este documento define as **regras invioláveis** para continuidade do desenvolvimento local em **Google Antigravity Desktop**, com **foco em evolução de design, arquitetura da informação e usabilidade (UX)**, mantendo **custo zero ($0)** e **preservação integral das integrações e regras de negócio**.

---

## 1. Regra Rígida de Imutabilidade e Preservação

1. **Proibição de alteração silenciosa**: **NENHUM** componente visual, token de cor, tipografia, fluxo de tela, regra de negócio, contrato de dados (`src/domain/types.ts`), parser/serializer (`src/domain/mapaSheetsParser.ts`, `src/domain/workspaceSheetsParsers.ts`), regra de segurança (`firestore.rules`) ou integração com os **12 módulos** e os **13 projetos Google Apps Script** pode ser alterado, removido ou simplificado sem autorização explícita do usuário.
2. **Proibição de regressão nas regras críticas do Departamento SSN**:
   - **Deduplicação e inativação persistente** (`src/App.tsx:207-232`, `src/domain/unification.ts`, `src/domain/mapaSheetsParser.ts:295-345`): docentes inativados manualmente (ex.: Ivan Ducatti por aposentadoria/remoção/fim de contrato) e aliases unificados (ex.: `Carol Vazquez` → `Ana Carolina Brandão Vazquez`) nunca devem retornar duplicados ou reativados após sincronização com Google Sheets.
   - **Semestre `.2` vs `.1` no Formulário** (`src/components/StandaloneFormView.tsx`, `src/domain/integration.ts`): disciplinas de TCC (`SSN00303`) permanecem ocultas na oferta regular; a etapa *Programação de Licença* é ocultada automaticamente quando o semestre termina em `.2`.
   - **Zero-PII no navegador e no Firestore aberto** (`src/domain/normalization.ts`, `src/domain/mapaSheetsParser.ts:124-132`, `src/domain/workspaceSheetsParsers.ts:1088`): colunas `SIAPE`, `Email`, `CRESS`, `CPF` nunca são importadas para o estado operacional compartilhado nem expostas em `/ssn_public_catalog/form_active` ou DTS públicas.
   - **Token OAuth apenas em memória JS** (`src/services/googleAuth.ts:28-30`): `cachedAccessToken` jamais deve ser gravado em `localStorage`, `sessionStorage` ou Firestore.
   - **Escritas no Workspace com confirmação explícita**: toda sobrescrita em Google Sheets / Google Docs deve passar por `ConfirmMutationDialog` (`src/components/ConfirmMutationDialog.tsx`).
   - **Impressão A4 / PDF real**: toda impressão deve utilizar `executeElementPrint` (`src/utils/printSheet.ts:332-461`) preservando `UserActivation` síncrono e isolamento `#ssn-print-stage`.
3. **Proibição de mudanças de escopo lateral**: melhorias visuais/UX devem ser **incrementais e aprovadas por tela/módulo**, mantendo 100% da paridade funcional com a versão atual.

---

## 2. Design System Oficial (Extraído Verbatim do Repositório)

### 2.1 Stack Visual e Bibliotecas de UI
- **Framework CSS**: Tailwind CSS v4 (`@tailwindcss/vite@^4.3.3`, `tailwindcss@^4.3.3`) carregado via `@import "tailwindcss";` em `src/index.css:1`.
- **Variante Dark Mode**: `@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *, .dark, .dark *));` (`src/index.css:2`), alternado por `data-theme="light" | "dark"` no root (`localStorage` chave `ssn_theme`).
- **Ícones**: `lucide-react@^0.546.0` (importação exclusiva de ícones vetoriais limpos; ícones legados do módulo `SistemasUffView.tsx:31-56` são mapeados de strings `fa-*` para componentes Lucide).
- **Animações**: CSS nativo (`--ease-out: cubic-bezier(0.22, 1, 0.36, 1)` e `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`, `@keyframes modalSettle` e `toastEnter`, com `@media (prefers-reduced-motion: reduce)` em `src/index.css:113-150`). *(Obs.: `motion@^12.23.24` está no `package.json`, porém não é importada em `src/`.)*
- **Gráficos**: SVG / HTML tabular nativo em Tailwind (sem Recharts/Chart.js).
- **Empacotamento / Exportação**: `jszip@^3.10.2` (`WorkspaceIntegracaoView.tsx:20` para pacote ZIP `Code.gs` + JSON).

### 2.2 Paleta de Cores & Variáveis CSS (`src/index.css:4-34`)

#### Tokens Institucionais da Marca (Botanical UFF / ESS)
| Token CSS | Hexadecimal | Uso Principal |
| --- | --- | --- |
| `--deep-moss` | `#0F2E12` | Rail lateral esquerda (gradiente topo), cabeçalhos de modais e barras institucionais |
| `--hunter-green` | `#245A1F` | Botões primários, links ativos, ícones em destaque e badges de confirmação |
| `--forest-green` | `#3F7A2E` | Hover de cards KPI, bordas de foco e indicadores de progresso |
| `--leaf-green` | `#6E9A47` | Acentos secundários e indicadores gráficos |
| `--tea-green` | `#A9C78B` | Ícones e microtextos sobre fundo escuro (`.botanical-rail`) e destaques em dark mode |
| `--gold` | `#D4A017` | Acento institucional ouro: CTA *Dashboard Gestores*, ícones críticos, bordas de destaque A4 |
| `--gold-soft` | `#F7ECC8` (light) / `rgba(212, 160, 23, 0.18)` (dark) | Fundo de alertas suaves, eventos em grade (`.ev-card`) e botões secundários em destaque |

#### Superfícies e Tipografia — Tema Claro (`:root`)
| Token CSS | Valor | Papel |
| --- | --- | --- |
| `--paper-0` | `#F3F6F1` | Fundo base do viewport e recorte ativo da `.nav-item.on` |
| `--paper-1` | `#FFFFFF` | Cards, tabelas, modais e topbar (`bg-[var(--paper-1)]/95`) |
| `--paper-2` | `#EBF0E8` | Hover neutro, chips de filtro e superfícies secundárias |
| `--ink-0` | `#111D13` | Texto primário e títulos |
| `--ink-1` | `#2F4032` | Texto secundário / corpo de leitura |
| `--ink-2` | `#586A5B` | Rótulos auxiliares, metadados e placeholders |
| `--hairline` | `rgba(15, 46, 18, 0.09)` | Bordas finas de 1px entre cartões, tabelas e painéis |

#### Superfícies e Tipografia — Tema Escuro (`[data-theme="dark"]`)
| Token CSS | Valor |
| --- | --- |
| `--paper-0` | `#0D1510` |
| `--paper-1` | `#142018` |
| `--paper-2` | `#1A291F` |
| `--ink-0` | `#EEF4EE` |
| `--ink-1` | `#C7D7C9` |
| `--ink-2` | `#92A896` |
| `--hairline` | `rgba(169, 199, 139, 0.14)` |

#### Cores Adicionais de Gradientes, Botões e Impressão A4
- **Botanical Rail** (`.botanical-rail`, `src/index.css:66-69`): `linear-gradient(180deg, #0F2E12 0%, #194219 52%, #133516 100%)`, texto `#ECF3EC`, itens inativos `#DCE9DC`.
- **Impressão A4 / `.ssn-pp`** (`src/index.css:212-347` e `src/utils/printSheet.ts:3-179`):
  - Cabeçalho/Tabelas `<th>`: `#173D2B` (texto `#FFFFFF`, borda `#122F21`), subtítulo/meta `#4A5D4D`.
  - Bordas de grade de impressão: `#CFD8CC`; coluna docente `td.dn`: `#FAFBF9` com borda direita `2px solid #DFC67A`.
  - Linha de totais `.ssn-pp-tot`: fundo `#F5DF95`, texto `#111D13`, borda superior/inferior `2px solid #D4A017`.
  - KPI de relatório `.rel-kpi`: fundo `#F9FBF9`, borda `#CFD8CC`.
  - Resumo executivo `.rel-sum`: fundo `#F8FAF7`, borda esquerda `3px solid #D4A017`.
- **Botão Oficial Google Sign-In** (`.gsi-material-button`, `src/index.css:153-199`): `#FFFFFF` + borda `#747775` + texto `#1F1F1F` (light); `#1A291F` + borda `rgba(169,199,139,0.35)` + texto `#EEF4EE` (dark).

### 2.3 Tipografia e Hierarquia (`index.html:14` e `src/index.css:37-63`)
- **Sans-serif UI / Corpo**: `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif` (pesos `400, 500, 600, 700`).
- **Editorial Serif (`h1, h2, .font-serif-editorial`)**: `'Source Serif 4', Georgia, serif` (pesos `500, 600, 700`, `text-wrap: balance`).
- **Monospace (`.font-mono-code`)**: `'JetBrains Mono', ui-monospace, monospace` (pesos `400, 500, 600`) — usada em códigos de disciplina (`SSN00xxx`), IDs de planilhas/Apps Script, atalhos (`Ctrl+K`) e blocos `<pre>`.
- **Numéricos Tabulares (`.tabular-nums`)**: obrigatório em KPIs, tabelas de carga horária, relatórios, notas de concurso e contadores.
- **Escala de Tamanhos Usual**:
  - `h1` da barra superior: `text-base sm:text-xl font-semibold` (16px–20px).
  - `h2` de cabeçalho de módulo: `text-lg font-semibold` (18px).
  - `h3` de seção/modal: `text-base font-semibold` (16px).
  - KPI numérico: `text-2xl font-semibold` (24px).
  - Controles, filtros, tabelas e abas: `text-xs` (12px) e micro-badges `text-[10px]` / `text-[11px]`.

### 2.4 Layout, Grid, Bordas, Sombras e Responsividade
- **Estrutura Master**: Flexbox horizontal (`min-h-screen flex`):
  - **Sidebar fixa/desktop** (`aside.botanical-rail`): largura `w-64` (`256px`), oculta off-canvas em `< lg` (`1024px`) via `-translate-x-full` + backdrop `bg-black/45`. Em `>= lg`, a aba ativa (`.nav-item.on`) possui recorte côncavo invertido em `radial-gradient` (`18px`) fundindo-se com `--paper-0` (`src/index.css:80-110`).
  - **Área Principal**: `flex-1 min-w-0 flex flex-col`, header `sticky top-0 z-30`, barra de filtros globais (Docente + Turno + Desfazer `Ctrl+Z`), e `<main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">`.
- **Raios de Borda & Sombras**:
  - Cartões e containers: `rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)]` (sem sombras pesadas nos cartões em repouso — estética plana editorial).
  - Botões, inputs e selects: `rounded-lg` (`8px`).
  - Modais (`animate-modal-settle`): `rounded-2xl` (`16px`) com `shadow-2xl` e overlay `bg-black/55`.
  - Toasts (`animate-toast-enter`): empilhados no canto inferior direito com opção *Desfazer*.
- **Breakpoints**: Mobile-first com `sm:` (`640px`), `md:` (`768px`), `lg:` (`1024px` — alternância sidebar drawer vs rail permanente) e `xl:` (`1280px` — grid de 4 KPIs).

---

## 3. Regra de Custo Zero ($0) — IA, APIs e Execução Local

1. **Nenhuma API Key Paga Obrigatória**:
   - Embora `@google/genai` (`^2.4.0`) conste em `package.json:14`, `metadata.json:5` declare `"MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API"` e `.env.example` possua `GEMINI_API_KEY`, **uma auditoria completa em `src/` confirmou 0 chamadas a Gemini / LLMs e nenhum servidor Node em runtime**.
   - Todos os recursos "inteligentes" já existentes no sistema são **100% locais e determinísticos em TypeScript** (custo zero):
     - Sugestão preditiva de alocação na Grade (`computeSugestoesAlocacaoGrade`, `src/domain/integration.ts:2232`).
     - Detecção de duplicidades e agrupamento visual por similaridade de Jaccard >= `0.45` (`detectMapaAlertas`, `src/domain/integration.ts:1341-1463`; `detectarDuplicidadesDocentes`, `src/domain/unification.ts`).
     - Auditoria de conformidade documental IN 26/2022 (`avaliarConformidadeGedoc`, `src/domain/legacyModules.ts`).
     - Comparador de caixa SEI (`compararCaixaSei`, `src/domain/legacyModules.ts`).
2. **Política para Qualquer Nova Funcionalidade com IA**:
   - Antes de integrar qualquer chamada paga à API Gemini ou criar proxy `/api/*`, o agente **DEVE** implementar ou priorizar:
     1. **Heurística local determinística** (regras TypeScript, regex, similaridade textual, validações estáticas); e/ou
     2. **Provedor gratuito / mock local** controlado por flag opcional (`VITE_AI_MODE=mock` ou ausência de `GEMINI_API_KEY`), mantendo o aplicativo 100% operacional offline/local sem faturamento ativo.
3. **Preservação das Integrações Gratuitas do Ecossistema Google**:
   - **Google Workspace REST APIs** (`Sheets v4`, `Drive v3`, `Docs v1` em `src/services/googleWorkspaceSync.ts`) rodam 100% client-side com OAuth do usuário (`@id.uff.br`) sem custo adicional de servidor.
   - **Google Apps Script (`/exec`)**: os 13 Web Apps legados (`AS-01`–`AS-13`) e o roteador `Code.gs` operam na cota gratuita padrão do Google Workspace.
   - **Firebase Auth & Firestore**: respeite sempre a política anti-cota já configurada (sem auto-seeding ao abrir; debounced writes de `1400ms` apenas nos domínios alterados; limite de `750.000` bytes por documento em `/ssn_domains/{domainId}`).

---

## 4. Fluxo de Trabalho Recomendado no Antigravity

1. Ao trabalhar em um módulo, consulte primeiro `MODULOS_E_DADOS.md` para não quebrar contratos de leitura/escrita com planilhas e Firestore.
2. Consulte `DESIGN_UX.md` para identificar os gargalos de densidade, navegação e estados de interface já mapeados antes de propor mudanças visuais.
3. Antes de finalizar qualquer tarefa local, execute a suíte completa de validação sem custo:
   ```bash
   npm run lint
   npm run build
   npx tsx --test src/domain/integration.test.ts
   npx tsx --test firestore.rules.test.ts
   ```
