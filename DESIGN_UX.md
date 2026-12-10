# DESIGN_UX.md — Mapa Visual, Fluxos e Auditoria de Usabilidade

Este documento mapeia **tela por tela** como os 12 módulos do Hub e os 2 modos isolados organizam, filtram e exibem informações ao usuário, além de catalogar todos os estados de interface e diagnosticar os principais gargalos de usabilidade e densidade atuais para a próxima etapa de evolução no Antigravity.

---

## 1. Arquitetura Global de Navegação e Shell (`src/App.tsx`)

### 1.1 Estrutura do Hub Principal (`/?mode=hub` ou `/`)
- **Rail Lateral Esquerda (`.botanical-rail`, `w-64`)**:
  - Identidade no topo (`SSN · ESS · UFF / Departamento SSN Integrado`).
  - Seletor global de **Semestre Ativo** (`#semestre-ativo-select`).
  - **12 itens de navegação** filtrados dinamicamente pelo RBAC (`roleCapabilities.allowedModules`): `Painel & Fluxos` no topo, seguido por 11 módulos em ordem alfabética (`Concursos & Seleções` até `Google Workspace`).
  - Rodapé fixo com 2 atalhos destacados: **Link do Formulário** (translúcido) e **Dashboard Gestores** (ouro `#D4A017`).
- **Topbar Sticky (`z-30`)**:
  - Botão de gaveta mobile (`< lg`), título editorial `<h1>` do módulo ativo, botão **Buscar (`Ctrl+K`)**, **Testar Protótipo**, **Perfil / Chave de Acesso**, toggle **Tema Claro/Escuro** e **`GoogleSignInButton` compacto**.
- **Barra Contextual Global de Filtros**:
  - Selects globais de **Docente** (`docenteFilter`) e **Turno** (`turnoFilter: Todos | Vespertino | Noturno`), botão *Limpar filtros* e atalho condicional **Desfazer (`Ctrl+Z`)** quando `pastStates.length > 0`.
  - *(Nota: apenas os módulos que consomem `docenteFilter`/`turnoFilter` respondem a esses selects; módulos como `concursos`, `gedoc`, `patrimonio`, `sistemas-uff` e `workspace` mantêm escopo próprio).*
- **Modais Globais**:
  - `CommandPaletteModal` (`Ctrl+K` — busca transversal em processos, docentes, disciplinas, checklists e links).
  - `UnificacaoCadastrosModal` (resolução de aliases de docentes/salas/disciplinas sem perder a grade).
  - `PrototypeTestLabModal` (inspeção de perfis, carga de testes e reset controlado para `INITIAL_STATE`).
  - `ConfirmMutationDialog` (revisão de itens afetados antes de qualquer gravação no Google Workspace).
  - Modal de **Governança de Perfis & Chaves de Acesso** (autenticação/criação de chaves SHA-256 + salt).

---

## 2. Mapa Tela a Tela dos 12 Módulos + Modos Isolados

### 2.1 Painel & Fluxos (`OverviewDashboardView.tsx`)
- **Organização**: Faixa superior com 4 cards KPI clicáveis (Corpo Docente Ativo, Processos SEI & SCDP em Curso, Controle de Ementas, Conformidade dos Manuais) → Gráfico comparativo semestral/anual com seletor de horizonte → Card donut de conclusão de checklists → Lista de 6 tarefas prioritárias (`urgentTasks`) + painel de automações + atalhos para `?mode=form` e `?mode=gestao-manual` + botão de impressão A4 (`#ssn-overview-print`).
- **Filtros**: Apenas toggle `semestral | anual` no gráfico.

### 2.2 Planejamento & Salas (`PlanejamentoView.tsx` + `src/components/planejamento/*`)
- **Sub-abas (8)**:
  1. `grade` (`GradeUnificadaTab`): grade semanal por turno/dia, cards de conflito, painel expansível de sugestões preditivas (`computeSugestoesAlocacaoGrade`), modal `AlocacaoEditModal` (com co-docência via `/` e botão *Puxar Demanda do Mapa*).
  2. `ensalamento` (`EnsalamentoInfraTab`): matriz das 18 salas ESS com ocupação por turno/dia, modulação interativa do **Espaço Avançado (20/60/80)**, regra de tolerância `+8` cadeiras e popover azul `Atenção` por sala.
  3. `docentes` (`DocentesCargaTab`): tabela de carga horária semanal por docente com regras por cargo de gestão (`chefia/direcao/coordenacao`).
  4. `lista` (`ListaEditavelTab`): tabela editável direta das alocações do semestre.
  5. `afastamentos` (`AfastamentosTab`): tabela histórica de licenças/afastamentos com cadeado read-only quando `canEditAfastamentos === false` (Comissão de Planejamento).
  6. `fila` (`FilaOptativasTab`): fila rotativa de optativas ordenável + modal `CriteriosFilaModal` + ação **Validar Grade & Girar Fila** (cruza fila com Grade do semestre).
  7. `projecao` (`ProjecaoPendenciasTab`): projeções de demanda por turma com alerta não-bloqueante acima de `65` alunos/turma e pendências/lacunas.
  8. `cadastros` (`CadastrosMestresTab`): CRUD mestre de Docentes, Disciplinas e Salas, com exclusões persistentes e botão para `UnificacaoNomesModal`.
- **Modais auxiliares**: `PlanejamentoPrintModal` (relatórios A4 com impressão real) e `AlocacaoEditModal`.

### 2.3 Mapa & Formulário (`MapaProducaoView.tsx` + `src/components/mapa/*`)
- **Cabeçalho & Toolbar**: Troca de semestre, seletor de comparação (`compareSemestre`), filtro local por docente, busca textual, botões *Abrir Formulário*, *Copiar Link*, *Sincronizar Mapa (Sheets)*, *Salvar Validações no Sheets*, *Colar Linhas*, *Base Docentes* e *Imprimir*.
- **Sub-abas (12)**: `disciplinas` (tabela com `rowSpan` por docente), `optativas`, `orientacao`, `pesquisa`, `extensao`, `licencas`, `sugestoes`, `pendencias`, `entregas`, `alertas` (códigos ausentes, docentes não cadastrados e agrupamento por similaridade de Jaccard >= 0.45), `relatorios` (6 relatórios executivos: 1 Carga, 2 Demanda, 3a/3b Orientação, 4a/4b Pesquisa & Extensão Dossiê, 5 Licenças/Sugestões, 6 Entregas) e `historico` (`auditoriaMapa`).
- **Modais**: `ColarLinhasMapaModal`, `BaseDocentesMapaModal`, `MapaPrintPreviewModal`, `UnificacaoNomesModal`.

### 2.4 Processos SEI & SCDP (`SeiScdpView.tsx`)
- **Organização**: Barra de conexão Sheets (Pull/Push SEI), KPIs de processos e prazos SCDP, troca entre visão **SEI** e **SCDP**, 6 sub-abas no SEI (`ativos`, `encaminhados`, `arquivados`, `interessado`, `movimentacoes`, `historico`).
- **Fluxos Específicos**: Avanço rápido em fila (Visto SSN → Ciência Chefia → Ciência Interessado → Encaminhar), **Comparador de Caixa SEI** via colagem de bloco da caixa do SEI-UFF, gerador de rascunho semanal, arquivamento/reativação e controle PCDP com contagem regressiva de prazo de prestação de contas.

### 2.5 DTS & Comissões (`DtsView.tsx`)
- **Organização**: Filtro por status (`TODOS`, `EM CONSTRUÇÃO`, `ENVIADA`, `PUBLICADA`), busca textual, seletor de ordenação (`planilha`, `data_numero`, `data`, `numero` com `desc/asc`), pull/push Sheets e prévia de impressão (`todas`, `ano`, `docente`).
- **Fluxos**: Modal de criação/edição com epígrafe automática, presets de assunto, presidente no topo, cadastro auxiliar de **Membros Não Docentes** e envio de rascunho direto para o **Gerador de Documentos (`gedoc`)** mantendo proteção Zero-PII (oculta SIAPE se `canViewSiapeInDts === false`).

### 2.6 Plenárias SSN (`PlenariasView.tsx`)
- **Organização**: Seletor de exercício anual (`2024`, `2025`, `2026`...), duas grandes áreas: **Presença em Plenárias** e **Preparação para Reuniões (Drive & Pauta)**.
- **Fluxos**: Matriz nominal separando Efetivos e Substitutos, **Chamada Rápida**, renomeação de coluna de data, modal de desligamento (**Remoção / Aposentadoria / Fim de Contrato** que inativa a partir de determinada plenária), **Replicar Lista para Próximo Ano** (exclui inativos), exportação de Ata para Google Docs, CSV e impressão A4.

### 2.7 Concursos & Seleções (`ConcursosView.tsx` + `ConcursosPanel.tsx`)
- **Organização**: Barra superior de certames + 3 pontes diretas para o GEDOC (*Lista LA-1*, *DTS de Banca*, *Ata Final*). Abaixo, o `ConcursosPanel` com seletor/criador de certame, barra de progresso das 8 fases e menu lateral/horizontal com seções: Visão Geral, 8 Fases Cronológicas (55 etapas com badges Chefia/Secretaria/Banca/Fiscal), Matriz de 27 Documentos, **Calculadora, Candidatos & Barema (4/3/2/1)** (com modal **Adicionar candidato em lista** e edição inline do número de inscrição), Ocorrências e Exportação/Impressão A4.

### 2.8 Gerador de Documentos (`GedocView.tsx`)
- **Organização**: Seletor das 18 espécies (`GEDOC_ESPECIES`), alerta de recebimento de rascunho Cross-Module (ex.: de DTS, Plenária ou Concurso), editor estruturado à esquerda + prévia documental fiel em tempo real à direita (com Brasão da República, epígrafe/ementa 9cm para DTS, recuo 2,5cm, assinatura limpa sem linha horizontal ou títulos acadêmicos), painel automático de conformidade **IN 26/2022**, exportação HTML standalone (com Brasão Base64 embutido), exportação para Google Docs e impressão A4.

### 2.9 Patrimônio & Compras (`PatrimonioView.tsx`)
- **Organização**: 2 sub-abas (`bens` | `compras`), filtros por sala (`Sala 516`, `Sala da Chefia SSN`) e ano, catálogo padronizado de 33 materiais de consumo, replicação anual de inventário e pedidos, envio de resumo para pauta de Plenária, pull/push Sheets e impressão A4.

### 2.10 Ementas & Funcional (`ColegiadoView.tsx`)
- **Organização**: 2 sub-abas (`ementas` | `funcional`). Em Ementas: filtro por semestre e status (`todos`, `pendente`, `enviada`, `fora`), toggle rápido de `Enviou` / `Modelo`, replicação entre semestres e sincronização com a Grade. Em Funcional: tabela de interstícios MM/AAAA e progressões com badges (`EM ANDAMENTO`, `VENCIDA`, `TETO`), exportação CSV e impressão A4.

### 2.11 Sistemas UFF (`SistemasUffView.tsx`)
- **Organização**: Busca textual + filtro por categoria + grade de cards com status (`on`, `breve`, `off`), frequência de uso, abertura segura de URL externa e CRUD completo de atalhos.

### 2.12 Google Workspace & Manuais Vivos (`WorkspaceIntegracaoView.tsx` + `ManuaisVivosView.tsx`)
- **Sub-abas (2)**: `workspace` (OAuth Google, status Firestore c/ Push/Pull manual, mapa editável dos 17 recursos `SHEET_FIELDS`, navegador Drive v3, leitor/criador Google Docs v1, gerador HTML p/ Google Sites, tabela dos 13 Apps Script `/exec`, visualizador `Code.gs` + Export ZIP) e `manuais` (Manuais Vivos filtráveis por categoria, checklists e exportação para Google Docs/Impressão).

### 2.13 Modos Isolados
- **Formulário Docente (`StandaloneFormView.tsx`, `?mode=form`)**: Barra sticky de progresso + menu lateral de etapas (7 etapas em `.2`, 8 em `.1`), validação dual de e-mails (`validateDualFormEmails`), detecção de submissão tardia (`isFormSubmissionLate`), ocultação de TCC, modal de Fila de Optativas + `.txt`, modal de revisão (*Confira suas respostas*) e comprovante imprimível (`#ssn-form-print-area`).
- **Dashboard Gestores (`ManagerManualDashboardView.tsx`, `?mode=gestao-manual`)**: Gate de autenticação por e-mail autorizado → KPIs executivos, barras de progresso por setor, aderência aos Manuais Vivos, criação de itens no master checklist, sync p/ Sheets e toggle para gerenciar Concursos.

---

## 3. Matriz de Estados de Interface

| Estado | Comportamento Atual no Código |
| --- | --- |
| **Carregando (Auth / Sheets / Docs / Firestore)** | Spinners e estados desabilitados em `GoogleSignInButton`, botões de sync (`isSyncingSheets`, `isDriveLoading`, `isDocLoading`, `isCloudSyncing`) com rótulos temporários e mensagem textual `syncStatusMessage`. Não há skeletons estruturais nas tabelas. |
| **Listas Vazias** | Mensagens textuais simples dentro dos containers (ex.: *"Nenhum processo encontrado"*, *"Nenhum bem cadastrado"*) ou fallback para template padrão (`ConcursosView` cria certame default em memória se array vazio). |
| **Desconectado do Google / Token Expirado** | Banners inline nos módulos (`Planejamento`, `Mapa`, `SEI`, `DTS`, `Patrimônio`) e redirecionamento para a aba `Google Workspace` ao tentar gerar Google Docs sem `hasToken` (`src/App.tsx:2197, 2215, 2265`). |
| **Erro ou Limite de Cota Firestore** | `FirebaseErrorBoundary.tsx` captura exceções JSON lançadas por `handleFirestoreError` (`src/firebase.ts:38-62`) exibindo cartão amigável com opção de recarregar e detalhes recolhíveis. |
| **Validação e Alertas Não-Bloqueantes** | Alertas visuais amarelos/azuis (ex.: `+8` cadeiras na sala, `>65` alunos na projeção, similaridade Jaccard no Mapa, conformidade IN 26/2022 no GEDOC, detecção de atraso no Formulário) que orientam sem travar a operação. |
| **Confirmação Destrutiva / Escrita Externa** | `ConfirmMutationDialog` lista explicitamente a planilha alvo e contagem de registros antes de qualquer sobrescrita no Google Sheets/Docs. |
| **Pré-Visualização & Impressão A4** | Modais dedicados (`.ssn-pp`) em `Planejamento`, `Mapa`, `DTS`, `Colegiado`, `Patrimônio`, `Concursos`, `GEDOC` e `StandaloneForm` invocando `executeElementPrint` para gerar impressão/PDF nativo limpo. |

---

## 4. Diagnóstico de Usabilidade, Densidade e Fluxo de Navegação

1. **Repetição Excessiva de Controles de Integração nas Abas**:
   - Os botões *Conectar Google*, *Receber das Planilhas*, *Enviar para Planilhas* e badges de `lastSyncAt` aparecem duplicados dentro de múltiplos módulos (`PlanejamentoView`, `MapaProducaoView`, `SeiScdpView`, `DtsView`, `PatrimonioView`) além de existirem na aba `Google Workspace`, aumentando ruído visual nos cabeçalhos internos.
2. **Alta Densidade Cognitiva e Scroll Horizontal em Tabelas**:
   - Módulos como `MapaProducaoTables`, `PlanejamentoView` (8 sub-abas + 3 sub-níveis de Cadastros Mestres), `ConcursosPanel` (2.288 linhas com formulário + 8 fases + 27 docs + barema + ocorrências) e `PlenariasView` concentram formulários longos e tabelas largas (`min-w-[820px]`–`min-w-[980px]`) que exigem rolagem horizontal frequente em notebooks de 13"/14".
3. **Navegação Profunda Sem Estado na URL**:
   - A URL só persiste `?mode=hub|form|gestao-manual`. Trocas de módulo ativo (`activeModule`), sub-abas internas (`PlanTabId`, `MapaSectionId`, `SeiSubView`) e certame selecionado perdem-se ao recarregar a página e não suportam botão *Voltar* do navegador.
4. **Inconsistência do Filtro Global vs Filtros Locais**:
   - A barra superior global exibe *Docente* e *Turno* em todos os 12 módulos, mesmo nos 5 módulos que os ignoram (`concursos`, `gedoc`, `patrimonio`, `sistemas-uff`, `workspace`), enquanto `MapaProducaoView` duplica localmente um `localDocFilter` próprio (`MapaProducaoView.tsx:91`).
5. **Ausência de Persistência Unificada em Controles Auxiliares**:
   - O estado de checkboxes da matriz de 27 documentos em `ConcursosPanel.tsx:1504-1518` usa `useState` local em vez de `onCommitState`, criando divergência silenciosa para o usuário (parece salvo, mas desaparece ao trocar de aba ou recarregar).
6. **Redirecionamento Brusco ao Exportar Google Docs Sem Token**:
   - Em `PlenariasView` e `GedocView` (`src/App.tsx:2197, 2265`), clicar em exportar para Google Docs sem estar conectado troca abruptamente `activeModule` para `'workspace'`, fazendo o usuário perder o contexto do documento que estava editando em vez de acionar um modal rápido de login Google.
