# AGENTS.md — Estado Técnico da Plataforma para Continuidade no Antigravity

Este arquivo resume o status real do código-fonte inspecionado linha a linha, separando o que está **pronto em produção**, o que está **incompleto/local/estático** e o que **demanda refatoração** na etapa seguinte de evolução no **Google Antigravity Desktop**.

---

## 1. O Que Está Pronto e Validado

1. **Núcleo de Domínio, Deduplicação & Segurança**:
   - Contratos completos em `src/domain/types.ts` (861 linhas).
   - Normalização Zero-PII (`stripPiiFields`, bloqueio de `SIAPE`/`Email`/`CPF`/`CRESS` em parsers), canonicalização de nomes/aliases e listas persistentes de exclusão (`docentesExcluidos`, `salasExcluidas`, `disciplinasExcluidas`) em `src/domain/normalization.ts`, `src/domain/unification.ts` e `src/App.tsx:198-232`.
   - Regras de negócio cobertas por **33 testes automatizados** (`src/domain/integration.test.ts`).
2. **Persistência Multi-Camada (Local + Cloud Firestore)**:
   - `localStorage` (`ssn_operacoes_state_v2`) + histórico de Desfazer (`Ctrl+Z`).
   - Cloud Firestore particionado em **10 domínios** (`/ssn_domains/{domainId}`) com versão monotônica, limite de `750.000` bytes/doc, debounce de `1400ms`, catálogo público Zero-PII (`/ssn_public_catalog/form_active`) e fila de submissões (`/mapa_submissoes`) (`src/services/firestoreSync.ts`, `src/services/firestoreSchemaConstants.ts`).
   - Regras rigorosas de RBAC e validação de payload em `firestore.rules` + suíte de ataque em `firestore.rules.test.ts`.
3. **Integração Client-Side Google Workspace (OAuth + APIs v4/v3/v1)**:
   - Autenticação `GoogleAuthProvider` com token restrito à memória JS (`src/services/googleAuth.ts`).
   - Pull completo e Push seletivo (com `ConfirmMutationDialog`) para Google Sheets (`Sheets v4`), listagem de arquivos no Google Drive (`Drive v3`) e leitura/criação/anexação em Google Docs (`Docs v1`) em `src/services/googleWorkspaceSync.ts`.
4. **Sistema de Impressão A4 / PDF Real**:
   - Engine dedicada `executeElementPrint` + `downloadPrintableHtml` (`src/utils/printSheet.ts`) funcionando para todos os relatórios A4, GEDOC (com Brasão da República em `/assets/aistudio/image_15215570.png`) e comprovante do Formulário.
5. **Design System Institucional & Acessibilidade Básica**:
   - Tema claro/escuro por tokens CSS em `src/index.css`, tipografia editorial (`Source Serif 4` + `Plus Jakarta Sans` + `JetBrains Mono`), proteção contra XSS/CSV Injection (`src/utils/security.ts`) e `CommandPaletteModal` (`Ctrl+K`).

---

## 2. O Que Está Incompleto, Hardcoded ou Apenas Local

| Item | Situação Atual | Evidência no Código | Impacto |
| --- | --- | --- | --- |
| **Matriz de 27 Docs de Concursos** | Estado efêmero em `useState` local (`docMatrixChecks`); não é salvo em `UnifiedOperationsState` nem no Firestore. | `src/components/ConcursosPanel.tsx:1504-1518` | Checkboxes são perdidos ao recarregar a página ou trocar de aba. |
| **Série do Gráfico no Painel Inicial** | Valores de `barData` (`Jul–Dez` e `2024.1–2026.2`) estão hardcoded no componente, sem derivação real de `state`. | `src/components/OverviewDashboardView.tsx:51-68` | Gráfico executivo não reflete mudanças reais do semestre ativo. |
| **5 IDs de Planilhas em `INITIAL_STATE`** | `baseId`, `scdpId`, `plenariasId`, `ementasId` e `funcionalId` vêm vazios (`''`) no seed inicial; dependem de preenchimento manual na aba Workspace. | `src/domain/seedData.ts:810, 812-815` e `src/domain/appsScriptTemplates.ts:10, 22-25` | Módulos `SCDP`, `Plenárias`, `Ementas` e `Funcional` não sincronizam automaticamente no 1º acesso sem vínculo manual. |
| **Push Unidirecional em Parte dos Módulos** | Há `Push` implementado apenas para **Planejamento/Fila**, **Patrimônio**, **SEI**, **DTS**, **Mapa (Validações)** e **Checklists**. `SCDP`, `Plenárias`, `Ementas`, `Funcional` e `Concursos` não gravam de volta no Google Sheets. | `src/services/googleWorkspaceSync.ts:400-544` | Alterações feitas na UI desses módulos ficam apenas no Firestore / `localStorage`. |
| **Concursos & Seleções (`AS-10`) sem Planilha** | Marcado explicitamente como `'Módulo local'` na tabela Workspace; sem `sheetIdKey` nem parser/serializer para Google Sheets. | `src/domain/legacyModules.ts:1564-1569`, `src/components/WorkspaceIntegracaoView.tsx:1014` | Dados de certames dependem exclusivamente do Firestore/ZIP JSON. |
| **Endpoints `/exec` dos 13 Apps Script** | Listados como catálogo de links externos (`APPS_SCRIPT_REGISTRY`) e template exportável `Code.gs`; o frontend não faz `fetch()` direto aos endpoints `/exec`. | `src/domain/legacyModules.ts:1483-1598`, `src/domain/appsScriptTemplates.ts:1-103` | Integração direta com Google Sites/Workspace ocorre via APIs REST v4/v3/v1 no cliente, não via RPC nos `/exec`. |
| **Pacote `@google/genai` e `GEMINI_API_KEY`** | Listados em `package.json:14`, `metadata.json:5` e `.env.example:4`, porém com **0 imports em `src/`**. | `package.json:14`, grep em `src/` | Nenhuma dependência de API paga em runtime; manter assim ou usar fallback/mock gratuito no Antigravity. |
| **Dependência `motion` não utilizada** | `motion@^12.23.24` está instalada em `package.json:22`, mas todas as animações usam CSS nativo (`src/index.css:113-150`). | `package.json:22` | Peso morto no `package.json` caso não seja adotada na refatoração visual. |
| **Lista de Admins Hardcoded** | 5 e-mails da chefia/secretaria repetidos em código cliente e regras Firestore (`ssn.ess@id.uff.br` etc.). | `src/services/googleAuth.ts:77-83`, `firestore.rules:38-44` | Mudança de chefia exige edição em dois arquivos + deploy das rules. |

---

## 3. O Que Precisa de Refatoração (Prioridades para o Antigravity)

### Prioridade Alta (Confiabilidade e UX Direta)
1. **Persistir `docMatrixChecks` no domínio `concursos_selecoes`**: mover a matriz de 27 documentos de `ConcursosPanel.tsx:1504-1518` para `ConcursoCertame` em `src/domain/types.ts` e salvar via `onCommitState`.
2. **Roteamento por URL / Query Params para Módulos e Sub-abas**: sincronizar `?modulo=<ModuloHubId>&tab=<subTab>` com o histórico do navegador para evitar perda de contexto ao recarregar.
3. **Derivação Real dos Dados do Gráfico no `OverviewDashboardView.tsx`**: substituir `barData` estático (`L.51-68`) por agregação real de `alocacoesGrade`, `checklists`, `ementas` e `respostasFormulario`.
4. **Centralizar Login Rápido Google sem Sequestrar Navegação**: ao clicar em *Exportar Google Docs* em `GedocView` ou `PlenariasView` sem `hasToken`, abrir o popup de login (`onGoogleSignIn`) ou modal contextual em vez de redirecionar à força para `activeModule = 'workspace'`.

### Prioridade Média (Arquitetura de Componentes e Ergonomia)
5. **Decompor Arquivos Monolíticos (> 1.000 linhas)**:
   - `src/App.tsx` (2.747 linhas) → extrair hooks dedicados (`useFirestoreSync`, `useWorkspaceActions`, `useAccessControl`).
   - `src/components/StandaloneFormView.tsx` (3.152 linhas) → quebrar as 7–8 etapas em subcomponentes independentes.
   - `src/components/ConcursosPanel.tsx` (2.288 linhas), `SeiScdpView.tsx` (2.009 linhas), `PlenariasView.tsx` (2.012 linhas) e `src/domain/integration.ts` (2.338 linhas).
6. **Externalizar Configurações e IDs via Variáveis de Ambiente (`VITE_*`)**: ler os IDs iniciais de `sheetIds`, endpoints `AS-01..AS-13` e configuração Firebase de `import.meta.env` com fallback para os valores atuais em `seedData.ts` / `firebase-applet-config.json`.
7. **Consolidar Barra de Filtros Globais vs Locais**: exibir o filtro global de Docente/Turno apenas nos módulos que o consomem e remover o filtro duplicado de `MapaProducaoView.tsx`.
8. **Padronizar Skeletons de Carregamento e Estados Vazios**: substituir textos simples de carregamento/vazio por componentes padronizados no Design System (`--paper-1` + `--hairline`).
