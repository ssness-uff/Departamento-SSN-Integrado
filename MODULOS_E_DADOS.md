# MODULOS_E_DADOS.md — Mapa dos 12 Módulos, Apps Script e Banco de Dados

Este documento inventaria todos os **12 módulos do Hub** (`ModuloHubId`), os **2 modos isolados de URL** (`?mode=form` e `?mode=gestao-manual`), os **13 projetos Google Apps Script (`/exec`) internalizados**, as **17 referências de recursos Google Workspace (`sheetIds`)**, a **arquitetura Cloud Firestore (7 coleções / 10 domínios)** e a **localização exata (arquivo e linha)** de chaves, IDs e credenciais.

---

## 1. Visão Geral da Persistência em Camadas

1. **Camada Local Imediata (`localStorage`)**:
   - Estado completo (`UnifiedOperationsState`) salvo sob a chave `ssn_operacoes_state_v2` (`src/App.tsx:150`).
   - Preferência de tema salva em `ssn_theme`.
   - Rascunhos pontuais de módulos (ex.: `ssn_dts_draft_v1` em `src/components/DtsView.tsx:54`, rascunho GEDOC).
2. **Camada Nuvem Compartilhada (Firebase Auth + Cloud Firestore)**:
   - Projeto `gen-lang-client-0680924997` · Banco nomeado `ai-studio-departamentossni-d25a6bb1-eb9a-435e-b66e-be6c2dd8d4f3` (`firebase-applet-config.json:2,6`).
   - Particionamento de `UnifiedOperationsState` em **10 documentos de domínio** em `/ssn_domains/{domainId}` (`src/services/firestoreSync.ts:73-143`), com limite de `750.000` bytes por documento e controle de versão monotônico.
3. **Camada Corporativa (Google Workspace REST APIs & Apps Script)**:
   - OAuth 2.0 100% client-side via `GoogleAuthProvider` (`src/services/googleAuth.ts:9-26`), escopos: `spreadsheets`, `drive`, `drive.file`, `drive.readonly`, `documents`, `documents.readonly`, `userinfo.email`, `userinfo.profile`.
   - Leitura/escrita direta nas planilhas, Google Docs e pastas Drive via `src/services/googleWorkspaceSync.ts`.

---

## 2. Mapa Detalhado dos 12 Módulos do Hub (+ Modos Standalone)

Ordem oficial de navegação (`src/App.tsx:1733-1750`): `overview` no topo + 11 módulos em ordem alfabética.

| # | `ModuloHubId` | Título na Sidebar | Componentes Principais | Domínio Firestore | Planilhas / Docs / Drive & Apps Script | Operações Suportadas |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `overview` | Painel & Fluxos | `OverviewDashboardView.tsx` | Leitura agregada (`sei_scdp`, `config_cadastros`, `planejamento_grade`, `colegiado_links`) | — (Resumo executivo + atalhos `?mode=form` e `?mode=gestao-manual`) | Leitura de KPIs, toggle de checklists/automações, gráfico (série estática), impressão A4 (`#ssn-overview-print`) |
| 2 | `concursos` | Concursos & Seleções | `ConcursosView.tsx`, `ConcursosPanel.tsx` | `concursos_selecoes` | `AS-10` (módulo local; **sem `sheetIdKey`** no Workspace) + ponte Cross-Draft para `gedoc` | CRUD de certames, 8 fases/55 etapas, matriz de 27 docs *(estado React local)*, importação em lote de candidatos, edição inline de inscrição, calculadora ponderada + barema G1–G4, ocorrências, impressão A4 |
| 3 | `dts` | DTS & Comissões | `DtsView.tsx`, `EntityPickers.tsx` | `dts_comissoes` | Planilha `dtsId` (`1yNzfSDt...`), `AS-04`, ponte bidirecional Cross-Draft `dts <-> gedoc` | CRUD de DTSs (`EM CONSTRUÇÃO`, `ENVIADA`, `PUBLICADA`), cadastro de membros não docentes, ordenação por ordem da planilha/data/número, filtros, pull/push Google Sheets (`writeSheetMatrix`), impressão |
| 4 | `colegiado` | Ementas & Funcional | `ColegiadoView.tsx`, `EntityPickers.tsx` | `colegiado_links` | Planilhas `ementasId` e `funcionalId` *(IDs iniciais vazios em `seedData.ts`)*, `AS-05`, `AS-07` | Controle semestral de envio e modelo de ementas (auto-sincronizado da Grade via `syncEmentasFromGrade`), replicação de semestre, progressão funcional (`EM ANDAMENTO`, `VENCIDA`, `TETO`), exportação CSV segura, impressão A4 |
| 5 | `gedoc` | Gerador de Documentos | `GedocView.tsx`, `EntityPickers.tsx` | `gedoc_patrimonio` | Pasta `gedocFolderId` (`1HUBL85o...`), Planilha `gedocDocentesId` (`16X6rd6Z...`), `AS-09`, Brasão `/assets/aistudio/image_15215570.png` | Emissão de 18 espécies (`GEDOC_ESPECIES`), auditoria IN 26/2022, formatação oficial UFF/DTS, exportação HTML com Brasão Base64, exportação para Google Docs (`createGoogleDocument`), recebimento de rascunhos de `dts`/`plenarias`/`concursos`, impressão A4 |
| 6 | `mapa-form` | Mapa & Formulário | `MapaProducaoView.tsx`, `mapa/MapaProducaoTables.tsx`, `mapa/MapaMonitoramentoTabs.tsx`, `mapa/MapaRelatorios6Section.tsx`, `mapa/MapaModals.tsx`, `StandaloneFormView.tsx` | `mapa_producao` + `/ssn_public_catalog/form_active` + `/mapa_submissoes` | Planilha `mapaId` (`1-ULd2Td...`), `AS-08` (Formulário) e `AS-13` (`?page=dashboard`) | Coleta via `?mode=form`, pull multi-aba do Mapa (`fetchMapaProducaoRawTabs`), push de `Validações` manuais, edição inline agrupada por docente, colagem em lote, detecção de alertas e Jaccard `>= 0.45`, 6 relatórios executivos + impressão A4 |
| 7 | `patrimonio` | Patrimônio & Compras | `PatrimonioView.tsx` | `gedoc_patrimonio` | Planilha `patrimonioId` (`1DqvNgN4...`), `AS-11`, Cross-Draft `patrimonio-to-plenaria` | Inventário restrito a salas oficiais (`Sala 516`, `Sala da Chefia SSN` via `sanitizePatrimonioBens`), pedidos anuais de compras com catálogo de 33 itens padrão, replicação anual, pull/push Google Sheets, impressão A4 |
| 8 | `planejamento` | Planejamento & Salas | `PlanejamentoView.tsx`, `planejamento/GradeUnificadaTab.tsx`, `planejamento/EnsalamentoInfraTab.tsx`, `planejamento/CadastrosMestresTab.tsx`, `planejamento/PlanejamentoOperationalTabs.tsx`, `planejamento/PlanejamentoModals.tsx` | `planejamento_grade` + `config_cadastros` | Planilhas `baseId` (criável via `createConsolidatedOperationsSheet`), `filaId` (`1L_toe7u...`), `afastId` (`1w8u73hR...`), `cadId` (`1kCtdWZ0...`), Docs `quadroDocId` (`1u9WE2eJ...`) e `ensalamentoDocId` (`1SMjLKIB...`), `AS-01` | Grade semestral com conflitos, sugestão preditiva local, modulação Espaço Avançado (`20/60/80`) + tolerância `+8`, co-docência `/`, Fila de Optativas rotativa + `Validar Grade & Girar Fila`, Afastamentos (bloqueado p/ comissão), Cadastros Mestres c/ listas de exclusão, pull/push 4 abas Base + Fila |
| 9 | `plenarias` | Plenárias SSN | `PlenariasView.tsx`, `ConfirmMutationDialog.tsx` | `plenarias_ssn` | Planilha `plenariasId` *(vazio)*, Pasta Drive `plenariasFolderId` (`1QI5wzFx...`), `AS-06`, `AS-12`, Cross-Draft `patrimonio-to-plenaria` e `plenaria-to-gedoc` | Matriz anual de presenças (efetivos/substitutos), chamada rápida, desligamento por Remoção/Aposentadoria/Fim de Contrato, replicação para próximo ano ignorando inativos, preparação de pauta/pasta Drive, criação de Ata no Google Docs, export CSV/impressão |
| 10 | `sei-scdp` | Processos SEI & SCDP | `SeiScdpView.tsx` | `sei_scdp` | Planilha `seiId` (`1ZkVB2lG...`), `scdpId` *(vazio)*, `AS-02`, `AS-03` | Tramitação SEI (6 sub-abas: ativos, encaminhados, arquivados, interessado, movimentações, histórico), fluxo Visto SSN → Ciência Chefia → Encaminhado, comparador de caixa SEI via colagem, arquivamento/reativação, controle PCDP/SCDP e prazos, pull/push Google Sheets |
| 11 | `sistemas-uff` | Sistemas UFF | `SistemasUffView.tsx` (`src/domain/sistemasUffData.ts`) | `colegiado_links` | Links externos oficiais UFF (Drive SSN, Webmail, Boletim, CITSmart, Id.UFF, SEI, SCDP, Portal Acadêmico, ESS, PROGEPE) | Diretório pesquisável por categoria com CRUD completo de links e validação `sanitizeHttpUrl` |
| 12 | `workspace` | Google Workspace | `WorkspaceIntegracaoView.tsx`, `ManuaisVivosView.tsx` | Todos os 10 domínios (`/ssn_domains/*`) + `atividades_acesso` | Todos os 17 recursos (`SHEET_FIELDS`), 13 Apps Script (`APPS_SCRIPT_REGISTRY`), código `Code.gs` + ZIP, Google Sites HTML embed | OAuth Google Sign-In, Pull Global (`syncLinkedSpreadsheets`), Push seletivo com confirmação, listagem Drive v3 (`listDriveWorkspaceFiles`), leitura/criação/edição Google Docs v1, Push/Pull manual Firestore, Manuais Vivos + Checklist |

### Modos Isolados por Query String (`src/App.tsx:158-170`)
- **`?mode=form` ou `?perfil=respondente`** (`StandaloneFormView.tsx`): Formulário docente semestral em 7 etapas (`.2`) ou 8 etapas (`.1`, exibe *Programação de Licença*). Envia respostas locais ou diretamente para `/mapa_submissoes` no Firestore quando conectado.
- **`?mode=gestao-manual`** (`ManagerManualDashboardView.tsx`): Painel restrito por e-mail institucional (`isAuthorizedManagerEmail`), exibindo KPIs gerenciais, progresso por setor, aderência aos Manuais Vivos, criação de itens de checklist, botão *Exportar Checklists p/ Sheets* e toggle embutido do `ConcursosPanel`.

---

## 3. Os 13 Web Apps Google Apps Script (`APPS_SCRIPT_REGISTRY`)

Definidos em `src/domain/legacyModules.ts:1483-1598` e renderizados em `src/components/WorkspaceIntegracaoView.tsx:946-1060`:

| ID | Projeto | Módulo | Recurso(s) Vinculado(s) (`sheetIds`) | Endpoint `/exec` (Linha em `src/domain/legacyModules.ts`) |
| --- | --- | --- | --- | --- |
| `AS-01` | Planejamento Acadêmico, Grade & Salas ESS (v2.9) | `planejamento` | `filaId`, `baseId`, `afastId`, `cadId`, `quadroDocId`, `ensalamentoDocId` | `...macros/s/AKfycbz480BkE8YNXIRKhUxm0VmKl7Rf5mtpxrZxgKCeR4U8_pNd-DyQRxSSbG9-CesxMHA/exec` (`L.1489`) |
| `AS-02` | Acompanhamento de Processos SEI (Domínio UFF) | `sei-scdp` | `seiId` | `...a/macros/id.uff.br/s/AKfycbyDJFk9hfyC7jpjhzvYgZH53a7DhB46oU7gFu3yo3PyRsvdEeG1yerLJ88U9u0Ey0Tc/exec` (`L.1499`) |
| `AS-03` | SCDP & Afastamentos Docentes (Domínio UFF) | `sei-scdp` | `scdpId` | `...a/macros/id.uff.br/s/AKfycby-VIr76aDGJhnvKyGLqvQrTcA-nwLrJHCREwcHybuI-uto2XEI0NOrm7YN14ddgyA/exec` (`L.1508`) |
| `AS-04` | DTSs, Portarias & Comissões Departamentais | `dts` | `dtsId` | `...macros/s/AKfycbwTTWizk4SbZvzvsW3gsxb_-AkU1GGgmaVIgGrvcJ_peDOf7L0nsEF3mLVQ0UBXzA4/exec` (`L.1516`) |
| `AS-05` | Controle de Ementas & Modelo Padrão | `colegiado` | `ementasId` | `...macros/s/AKfycbxhf9zwpyozMSjp7g2S6rK3s1N3rzAhBaZYnPCHVvpBuWANMMcKdn7TlUfpuG8D9to/exec` (`L.1525`) |
| `AS-06` | Presença em Plenárias & Chamada Rápida | `plenarias` | `plenariasId` | `...macros/s/AKfycbz1D8Mnath8Wm7Vcz__thArFCmn3X3BtuwxmKOo9Rf0hQ42Hb-XuDtGN_mEvZOebk0/exec` (`L.1533`) |
| `AS-07` | Acompanhamento Funcional & Progressões (Domínio UFF) | `colegiado` | `funcionalId` | `...a/macros/id.uff.br/s/AKfycbzWrJpNp0e2QtSLN6UI-Ckg_nTNcmpTrErDLVozKv2gBK662AMRxs7nBGnbfsE2cE1N/exec` (`L.1541`) |
| `AS-08` | Mapa de Produção Docente · Formulário Público | `mapa-form` | `mapaId` | `...macros/s/AKfycbzjlIP-6zA95m1himIWUD-W1KZ8y3ZIr_P40Xg4IHxvl7Q4086JQMaxt0f9R9A4bfs/exec` (`L.1549`) |
| `AS-09` | Gerador de Documentos Oficiais SSN/ESS | `gedoc` | `gedocFolderId`, `gedocDocentesId` | `...macros/s/AKfycbyCOk-xYLGXGnl0q-3amyGBhLhv7gDxKv9hm08sUnLVOTmHeCr8cqqy5tlMJtP9gmk/exec` (`L.1558`) |
| `AS-10` | Concursos & Seleções Docentes (8 Fases · v3.2) | `concursos` | *(nenhum — módulo local)* | `...a/macros/id.uff.br/s/AKfycbwWWph7k-YFvtm_f2XK7_IOwXm7QsFHsiREQtABOBSprTsUbYe4neLsgekLmlZvSHA/exec` (`L.1568`) |
| `AS-11` | Patrimônio & Compras SSN/ESS (Domínio UFF) | `patrimonio` | `patrimonioId` | `...a/macros/id.uff.br/s/AKfycbwHdaQ5iXTI6ty717XfILHQAd46l96bqrIR5-v9tu5KxBRko-cU26pp-OhT9h-aOEQ_/exec` (`L.1575`) |
| `AS-12` | Preparação para Reuniões Plenárias (Drive & Pauta) | `plenarias` | `plenariasFolderId`, `plenariasId` | `...a/macros/id.uff.br/s/AKfycbyazuoYa6eDacIIAhxhrxvH0c9HbrXyZJJ3btB6oIQqXGE9q42JdOMLj8KSuOZG6G0/exec` (`L.1584`) |
| `AS-13` | Painel de Gestão & Relatórios do Mapa (`?page=dashboard`) | `mapa-form` | `mapaId` | `...a/macros/id.uff.br/s/AKfycbzjlIP-6zA95m1himIWUD-W1KZ8y3ZIr_P40Xg4IHxvl7Q4086JQMaxt0f9R9A4bfs/exec?page=dashboard` (`L.1594`) |

> **Nota técnica**: No código atual, os 13 URLs `/exec` são exibidos como links e copiáveis no painel Workspace; a comunicação programática de dados da plataforma com o Google Workspace ocorre diretamente via REST APIs (`sheets.googleapis.com/v4`, `docs.googleapis.com/v1`, `googleapis.com/drive/v3` em `src/services/googleWorkspaceSync.ts`). Além disso, `src/domain/appsScriptTemplates.ts:1-103` fornece o template `UNIFIED_APPS_SCRIPT_CODE` (`Code.gs`) com `doGet` (`?action=status`), `doPost` (`submitFormularioDocente`, `syncChecklist`) e `criarBackupDiarioWorkspace`.

---

## 4. Estrutura de Planilhas, Abas e Colunas Esperadas

### 4.1 Mapa de Produção Docente (`mapaId`, `src/domain/mapaSheetsParser.ts`)
- **Abas lidas (com resolução de aliases `MAPA_ABAS_ALIASES`, linhas 17–31)**:
  - `Identificacao` (`03_IDENTIFICACAO`, `Identificação`): `Semestre`, `Docente`, `Nivel`, `Substituto - Nome`, `Cargo/Função`, `Cargo (Outro)`, `Entrará em licença no próximo semestre?`, `Timestamp`. *(Colunas `SIAPE`, `Email`, `CRESS-RJ`, `CPF` são descartadas em `PII_BLOCKED_HEADERS` linhas 124–132).*
  - `Disciplinas` (`04_DISCIPLINAS`): `Semestre`, `Docente`, `Codigo`, `Disciplina`, `Turno`, `Timestamp`.
  - `Optativas` (`05_OPTATIVAS`): `Semestre`, `Docente`, `Nucleo`, `Outro`, `Disciplina Optativa`, `Turno`, `Confirmado`.
  - `Orientacao` (`06_ORIENTACAO`): `Semestre`, `Docente`, `Possibilidades de Orientação`, `Orientandos Graduação`, `Orientandos Pós-Graduação`, `Temas`, `Justificativa`.
  - `Pesquisa` (`08_PESQUISA`, `08 - PESQUISA`): `Semestre`, `Docente`, `Nucleo/Grupo`, `Pesquisadores`, `Docentes Externos`, `Linhas de Pesquisa`, `Possui Bolsistas`, `Tipo de Bolsa`.
  - `Extensao` (`09_EXTENSAO`, `09 - EXTENSAO`): `Semestre`, `Docente`, `Tipo`, `Título da Ação`, `Coordenação / Equipe`, `Docentes Externos`, `Período da Ação`, `Possui Bolsistas`, `Tipo de Bolsa`.
  - `Licencas` (`11_LICENCAS`): `Semestre`, `Docente`, `Modalidade`, `Ano`, `Especificação`.
  - `Sugestoes` (`10_SUGESTOES`, `10 - SUGESTOES`): `Semestre`, `Docente`, `Sugestão`.
  - `Validacoes` (`Validações`, `13_VALIDACOES`) — **Única aba escrita pelo Push do Mapa** (`pushMapaValidacoesToSheet`, `googleWorkspaceSync.ts:489-515`): `['Semestre', 'SIAPE', 'Docente', 'DataValidação', 'Cargo', 'Cargo (Outro)', 'Cargo/Função']`.
  - `Docentes` (`01_CADASTRO_DOCENTES`), `DisciplinasCatalogo`, `Semestres` (`00_CONFIG`), `AlertasConferidos`.
- **Escrita adicional**: `appendFormSubmissionToSheet` (`googleWorkspaceSync.ts:546-591`) anexa linha na aba `Identificação`/`Respostas`.

### 4.2 Planejamento & Base Integrada (`baseId`, `filaId`, `afastId`, `cadId`)
- **Base Integrada (`baseId` — `parsePlanejamentoBaseTabs` / `serializePlanejamentoBaseTabs`, `workspaceSheetsParsers.ts:480-716`)**:
  - `Aulas`: `Semestre | Código | Turma | Sala | Dia (1..6) | Horário | Docentes | Período | Ênfase | Vagas | ModuloSala`
  - `Semestres`: `Semestre | Status (rascunho/confirmado)`
  - `Salas`: `Sala | Bloco | Capacidade | Infraestrutura | SemArCondicionado | Ventiladores | ArCondicionado | Datashow | CaixaSom | ContingencialPos`
  - `ChecklistOperacional`: `ID | Manual | Título | Setor | Responsável | Prazo | Prioridade | Status | Concluído Em`
- **Fila de Optativas (`filaId` — `workspaceSheetsParsers.ts:292-357`)**: 3 colunas (`Docente | Histórico / Prioridade | Observação / Optativa`), leitura e escrita bidirecional preservando cabeçalhos institucionais acima da linha `Docente`.
- **Afastamentos (`afastId` — `workspaceSheetsParsers.ts:359-448`)**: leitura multi-aba por cabeçalhos flexíveis (`Docente/Professor/Servidor`, `Tipo/Afastamento`, `Início`, `Término`, `Instituição/Destino`, `Status`, `Plenária/SEI`, `Ano`).
- **Cadastro Planejamento (`cadId` — `workspaceSheetsParsers.ts:450-478`)**: `Docente | Tipo/Vínculo | Ativo` (alimenta `unifyCadastrosFromWorkspace`).

### 4.3 Processos SEI (`seiId` — `workspaceSheetsParsers.ts:722-839`)
- Leitura e escrita completa em 18 colunas na aba `Página1` / `Processos`:
  `Nº Processo | Tipo de Processo | Interessados | Data | Unidade | Usuário | Encaminhamento/Descrição | Situação | Pendência | UnidadeEncaminhar | VistoSSN | CienciaChefia | CienciaInteressado | Encaminhado | DataEncaminhamento | LinkDocumento | UnidadeOrigem | HistoricoJSON`.

### 4.4 DTSs & Comissões (`dtsId` — `workspaceSheetsParsers.ts:877-933`)
- Leitura e escrita na aba `DTS` em 5 colunas: `DTS-SSN | ASSUNTO | INTERESSADO | MEMBROS | CONTROLE`. Preserva `ordemRegistro` para replicar exatamente a ordenação da planilha original.

### 4.5 Patrimônio & Compras (`patrimonioId` — `workspaceSheetsParsers.ts:140-286`)
- Leitura e escrita na primeira aba em 10 colunas unificadas (`Patrimônio` e `Compras`):
  `Tipo | Tombamento | Descrição | Local | Estado de Conservação | Ano | Quantidade | Quantidade Recebida | Status Entrega | Observação`. Filtra apenas `Sala 516` e `Sala da Chefia SSN`.

### 4.6 SCDP, Plenárias, Ementas e Funcional (`scdpId`, `plenariasId`, `ementasId`, `funcionalId`)
- **SCDP (`workspaceSheetsParsers.ts:939-1011`)**: prioriza abas `ATG1`, `Processos`, `Afastamentos`; busca coluna `PCDP` + `Servidor/Nome`, `Processo`, `Pendência`, `Prazo`, `Local`, `Instituição`, `Início`, `Término`. (Somente leitura no sync atual.)
- **Plenárias (`workspaceSheetsParsers.ts:1013-1062`)**: lê abas anuais `^\d{4}$`, cabeçalho `Docente` + datas até `PRESENÇAS/FALTAS/JUSTIFICADA`, detectando seção `SUBSTITUTO`. Preserva desativações locais ao sincronizar (`src/App.tsx:1088-1124`).
- **Ementas (`workspaceSheetsParsers.ts:1064-1110`)**: `Semestre | Turma | Docente | (Col 3 SIAPE ignorada) | CodDisc | NomeDisc | Enviou | Modelo`.
- **Funcional (`workspaceSheetsParsers.ts:1112-1140`)**: `Docente | Nível Atual | Próximo Nível | Última Progressão | Próxima Progressão | Vencimento`.

---

## 5. Arquitetura Cloud Firestore (`firebase-blueprint.json` & `firestore.rules`)

- **Regras globais**: *default-deny* (`firestore.rules:8-10`); exige `request.auth != null && request.auth.token.email_verified == true` (`isSignedIn()`, linhas 27–29).
- **6 Coleções (7 Entidades no Blueprint)**:
  1. `/test/connection` (`allow get: if true`, `list/write: false`, `firestore.rules:272`).
  2. `/users/{uid}` (`UserAccount`: `uid, role ['docente'|'comissao'|'banca'|'departamento'|'admin'], status ['ativo'|'inativo'], displayName, createdAt, updatedAt`) e subcoleção `/users/{uid}/private/profile` (`UserPrivateProfile`: isola `email`, leitura somente titular ou admin, `firestore.rules:278-329`).
  3. `/admins/{uid}` (`AdminMembership`, `firestore.rules:332-350`).
  4. `/ssn_domains/{domainId}` (`SsnDomainSnapshot`, máx `750_000` bytes/doc, versão monotônica, `allow list: if false`, `firestore.rules:353-399`) — **10 documentos**:
     - `config_cadastros`, `planejamento_grade`, `mapa_producao`, `sei_scdp`, `dts_comissoes`, `plenarias_ssn`, `concursos_selecoes`, `gedoc_patrimonio`, `colegiado_links`, `atividades_acesso`.
     - **Matriz RBAC nas Rules** (`firestore.rules:80-110` e `src/services/firestoreSync.ts:161-185`):
       - `admin`/`departamento`: R/W nos 10 domínios.
       - `comissao`: lê `config_cadastros`, `planejamento_grade`, `mapa_producao`, `colegiado_links`; escreve apenas `planejamento_grade`, `mapa_producao`.
       - `banca`: lê `concursos_selecoes`, `gedoc_patrimonio`, `config_cadastros`; escreve apenas `concursos_selecoes`, `gedoc_patrimonio`.
  5. `/ssn_public_catalog/{catalogId}` (doc `form_active`, máx 150 docentes e 250 disciplinas, Zero-PII, leitura por qualquer autenticado verificado, escrita apenas admin, `firestore.rules:402-425`).
  6. `/mapa_submissoes/{submissionId}` (`MapaSubmissionRecord`: `status: 'enviada' | 'integrada'`, criação por titular, imutável após `'integrada'`, listagem apenas por admin, `firestore.rules:428-465`).

---

## 6. Inventário Exato de Credenciais, Chaves, IDs e E-mails no Código

| Tipo | Valor / Identificador | Arquivo | Linha(s) |
| --- | --- | --- | --- |
| Firebase API Key (Pública Browser) | `AIzaSyA-4gw979-_kC-4evk37w1PQJEBqq2GSkg` | `firebase-applet-config.json` | `4` |
| Firebase Project ID & Auth Domain | `gen-lang-client-0680924997` / `.firebaseapp.com` | `firebase-applet-config.json` | `2, 5, 7` |
| Firestore Named Database ID | `ai-studio-departamentossni-d25a6bb1-eb9a-435e-b66e-be6c2dd8d4f3` | `firebase-applet-config.json` | `6` |
| Firebase App ID & Sender ID | `1:696371016342:web:1765bfda2db2f7325d48b7` / `696371016342` | `firebase-applet-config.json` | `3, 8` |
| Google OAuth Client ID (Web) | `696371016342-7kuejaro999js3j9b48iu92he2lbks1n.apps.googleusercontent.com` | `firebase-applet-config.json` | `10` |
| Placeholder `GEMINI_API_KEY` | `MY_GEMINI_API_KEY` *(não utilizada em `src/`)* | `.env.example` | `4` |
| Admins / Gestores Bootstrap | `ssn.ess@id.uff.br`, `fabio.simas@id.uff.br`, `andrea.vale@id.uff.br`, `robson.silva@id.uff.br`, `larissa.pereira@id.uff.br` | `src/services/googleAuth.ts` / `firestore.rules` | `77-83` / `38-44` |
| `mapaId` (Mapa de Produção) | `1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE` | `src/domain/seedData.ts` / `appsScriptTemplates.ts` / `legacyModules.ts` | `806` / `9` / `1551, 1596` |
| `filaId` (Fila de Optativas) | `1L_toe7u8uQ0WOJdlBlW0a7rjc1Z-WFXhlG0T5X3ABOo` | `src/domain/seedData.ts` / `appsScriptTemplates.ts` / `legacyModules.ts` | `807` / `11` / `1491` |
| `afastId` (Afastamentos Docentes) | `1w8u73hRY5AENtAqACp_PnP95goT8CTQYhBE5EHKQ9aE` | `src/domain/seedData.ts` / `appsScriptTemplates.ts` | `808` / `12` |
| `cadId` (Cadastro Docentes Plan.) | `1kCtdWZ0TG22nUibUUbbmuCD9oxcfu_fPf2k841ud2B0` | `src/domain/seedData.ts` / `appsScriptTemplates.ts` | `809` / `13` |
| `seiId` (Acompanhamento SEI) | `1ZkVB2lGLsLEbOmERer8ip3nD2lKIKAph6663fzHErao` | `src/domain/seedData.ts` / `appsScriptTemplates.ts` / `legacyModules.ts` | `811` / `16` / `1501` |
| `quadroDocId` (Doc Quadro Horários) | `1u9WE2eJOXorIvyGOjn7sNAleFo1im7GS7T2wJVj_JDY` | `src/domain/seedData.ts` / `appsScriptTemplates.ts` | `816` / `14` |
| `ensalamentoDocId` (Doc Ensalamento) | `1SMjLKIB2fyMA5LedgMjz0h2ArW_gR_ILy5jagmiKaJM` | `src/domain/seedData.ts` / `appsScriptTemplates.ts` | `817` / `15` |
| `dtsId` (Planilha DTSs & Comissões) | `1yNzfSDtzsNpm_nbnROa1Fh2EGlbrzop-Pu_z78PFK0M` | `src/domain/seedData.ts` / `appsScriptTemplates.ts` / `legacyModules.ts` | `818` / `17` / `1518` |
| `patrimonioId` (Patrimônio & Compras) | `1DqvNgN4SHF_abwd2ETOemfVorjDrcRaC57nz5knPj_Q` | `src/domain/seedData.ts` / `appsScriptTemplates.ts` / `legacyModules.ts` | `819` / `18` / `1577` |
| `gedocFolderId` (Pasta Drive GEDOC) | `1HUBL85oFy42xMG6bPIOtekTgBevlgtde` | `src/domain/seedData.ts` / `appsScriptTemplates.ts` / `legacyModules.ts` | `820` / `19` / `1560` |
| `gedocDocentesId` (Docentes GEDOC) | `16X6rd6ZfNasrMYj654-me_AuUHR52jKGp1JPZjyAxqo` | `src/domain/seedData.ts` / `appsScriptTemplates.ts` | `821` / `20` |
| `plenariasFolderId` (Pasta Plenárias) | `1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB` | `src/domain/seedData.ts` / `appsScriptTemplates.ts` / `legacyModules.ts` | `822` / `21` / `1586` |
| IDs Pendentes (`''` por padrão) | `baseId`, `scdpId`, `plenariasId`, `ementasId`, `funcionalId` | `src/domain/seedData.ts` / `appsScriptTemplates.ts` | `810, 812-815` / `10, 22-25` |
| Endpoints `/exec` (`AS-01` a `AS-13`) | 13 URLs `script.google.com/.../exec` | `src/domain/legacyModules.ts` | `1483-1598` |
| Asset Brasão da República | `/assets/aistudio/image_15215570.png` | `src/components/GedocView.tsx` | `90` |
