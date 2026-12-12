# PROMPT MESTRE DE TRANSPOSIÇÃO E INTEGRAÇÃO — DEPARTAMENTO SSN INTEGRADO (GEMINI HYDROGEN / GEMINI DESKTOP)

> **Instrução de uso no Gemini Hydrogen / Gemini Desktop**: Cole este documento integralmente como **Prompt Mestre + Especificação Arquitetural** junto ao pacote mestre ZIP (`pacote_mestre_transposicao_hydrogen_ssn.zip`) ao integrar os 12 módulos, os 13 Web Apps Google Apps Script, as 18 fontes do Google Workspace, os 10 Manuais Vivos, o roteador `Code.gs` / `MasterCode.gs` e a nuvem Cloud Firestore do **Departamento SSN Integrado (ESS/UFF)** em um projeto maior de dados.

---

## 1. DIRETIVA DE MISSÃO PARA GEMINI HYDROGEN

Você está atuando como Arquiteto Sênior de Sistemas de Dados integrando a plataforma **Departamento SSN Integrado (Departamento de Serviço Social de Niterói — ESS/UFF)** a um ecossistema maior de dados no **Gemini Desktop (modelo Gemini Hydrogen)**.

### Regras Invioláveis de Transposição
1. **Zero perda funcional e Zero regressão**: Todas as abas principais (12 módulos + 2 rotas isoladas), todas as abas internas (sub-abas), pontes *Cross-Module* (`SsnCrossModuleDraft`), motores de auditoria/validação, impressão A4/PDF real e integrações Firestore/Google Workspace devem ser preservadas integralmente.
2. **Política Zero-PII Estrita**: Nunca importar, gravar no Firestore aberto, exportar para Google Sheets ou expor em endpoints públicos os campos `SIAPE`, `CPF`, `CRESS` ou `emailPessoal`. Apenas nome canônico, e-mail institucional (`@id.uff.br`) e IDs internos transitam; no módulo `dts`, o SIAPE só é exibido nos seletores internos de edição quando `canViewSiapeInDts === true`.
3. **Deduplicação, Aliases e Exclusões Definitivas**: Preservar `docenteAliasMap` (ex.: `Carol Vazquez` → `Ana Carolina Brandão Vazquez`), `docentesExcluidos` / inativação persistente (ex.: `Ivan Ducatti`), `salasExcluidas` e `disciplinasExcluidas` em qualquer sincronização vinda do Google Sheets, Drive ou Docs.
4. **Regras Acadêmicas Críticas**:
   - **Sem Turno Manhã**: apenas `Tarde` (`Vespertino 14h–18h`) e `Noite` (`Noturno 18h–22h`).
   - **Ocultação de TCC (`SSN00303`, `SSN00304`, `SSN00305`)**: ocultar do catálogo de ofertas, formulário e busca global, **preservando intacta a Sala física `303` (55 lugares, Bloco E)**.
   - **Regra do Semestre `.2`**: quando `semestreAtivo` termina em `.2`, ocultar e limpar automaticamente a etapa de *Programação de Licenças* no Formulário Docente (`?mode=form`).
   - **Modulação Espaço Avançado (`20 | 60 | 80`) & Tolerância `+8` / Alerta `>65`**: nunca bloquear a alocação por capacidade, apenas emitir alerta não-bloqueante.
5. **Custo Zero ($0) de IA**: Todas as inteligências do sistema (sugestão de grade, similaridade Jaccard `>= 0.45`, auditoria IN 26/2022 e comparador de caixa SEI) rodam 100% determinísticas no cliente sem exigir chave de API paga.
6. **Tokens OAuth 2.0 apenas em memória JS**: `cachedAccessToken` jamais pode ser persistido em `localStorage`, `sessionStorage` ou Firestore. Toda escrita em planilhas/Docs externos exige confirmação explícita do usuário.

---

## 2. INVENTÁRIO COMPLETO POR ABA / APLICAÇÃO (APPS SCRIPT + PLANILHAS + DOCS + PASTAS + ABAS INTERNAS)

> **Nota de integração**: Os links completos abaixo incluem todos os endpoints Google Apps Script (`APPS_SCRIPT_REGISTRY`: `AS-01` a `AS-13`), todos os Google Sheets, Google Docs e Pastas do Google Drive (`seedData.ts :: sheetIds`) e os 10 portais institucionais (`sistemasUffData.ts`). IDs marcados como *(vazio por padrão)* são configuráveis em runtime via `01_SYS_Config_Global` / `state.sheetIds` / variáveis `VITE_*`.

### Módulo 01 · `overview` — **Painel & Fluxos**
- **Apps Script vinculados**: Nenhum específico (agregador executivo dos 12 módulos e atalhos para `?mode=form` e `?mode=gestao-manual`).
- **Planilhas / Docs / Pastas**: Consome estado unificado dos domínios `sei_scdp`, `config_cadastros`, `planejamento_grade`, `colegiado_links` e `atividades_acesso`.
- **Abas internas**: Visão única executiva com seletor de horizonte no gráfico (`semestral` | `anual`).
- **Funcionalidades & Fluxo**:
  - 4 cards KPI clicáveis (Corpo Docente Ativo, Processos SEI & SCDP em Curso, Controle de Ementas, Conformidade dos Manuais).
  - Gráfico comparativo semestral/anual + card donut de conclusão dos checklists.
  - Lista de 6 tarefas prioritárias (`urgentTasks`) com marcação direta e navegação para o módulo de origem.
  - Painel de automações (`AUTO-FORM-GRADE`, `AUTO-SEI-CHECKLIST`, `AUTO-PROJECAO-ALERTA`, `AUTO-WORKSPACE-SHEETS`) com toggle ativo/inativo.
  - Atalhos rápidos para **Formulário Docente (`?mode=form`)** e **Dashboard Gestores (`?mode=gestao-manual`)**.
  - Impressão A4 real (`#ssn-overview-print` via `executeElementPrint`).

---

### Módulo 02 · `concursos` — **Concursos & Seleções**
- **Apps Script vinculado**:
  - **`AS-10` — Concursos & Seleções Docentes (8 Fases · v3.2)**
    `https://script.google.com/a/macros/id.uff.br/s/AKfycbwWWph7k-YFvtm_f2XK7_IOwXm7QsFHsiREQtABOBSprTsUbYe4neLsgekLmlZvSHA/exec`
- **Planilhas / Docs / Pastas**:
  - Módulo operacional local + Firestore (`concursos_selecoes`) + abas `32_CONC_Certames`, `33_CONC_Fases_Checklist` e `34_CONC_Candidatos_Barema` na Planilha Google Mestre (`masterId`).
  - Pontes diretas para `gedoc` (Lista LA-1, DTS de Banca, Ata Final) e `gedocFolderId`.
- **Abas internas (`ConcursoSectionId`, 15 seções)**:
  1. `dashboard` — Visão Geral & Cronograma das 8 Fases
  2. `papeis` — Papéis (Chefia, Secretaria, Banca, Fiscal)
  3. `precertame` — Fase 1: Pré-Certame & Instalação da Banca (5 tarefas)
  4. `dia0` — Fase 2: Preparação Logística · Dia 0 (21 tarefas)
  5. `dia1` — Fase 3: Prova Escrita, Sorteio & Desidentificação (7 tarefas)
  6. `recursos` — Fase 4: Vista de Prova, Reconsideração & Recursos (6 tarefas)
  7. `titulos` — Fase 5: Avaliação de Títulos & Barema (4 tarefas)
  8. `didatica` — Fase 6: Prova Didática 24h & Arguição (5 tarefas)
  9. `resultado` — Fase 7: Resultado Final & Classificação (3 tarefas)
  10. `encerramento` — Fase 8: Encerramento, SEI & CPD (4 tarefas)
  11. `cpdsei` — Fluxo CPD / Árvore SEI / Homologação DOU
  12. `documentos` — Matriz Oficial de 27 Documentos (6 estágios: `produzido`, `conferido`, `assinado`, `digitalizado`, `sei`, `arquivo`)
  13. `candidatos` — Candidatos, Edição Inline de Inscrição, Importação em Lote, Calculadora Ponderada & Barema Grupos I–IV (`4/3/2/1`)
  14. `ocorrencias` — Registro Cronológico de Ocorrências
  15. `consolidados` — Relatórios Consolidados & Exportação / Impressão A4
- **Funcionalidades**: Gestão multi-certame (criar/excluir certame com confirmação), explicadores normativos por fase, total de **55 etapas** sincronizadas com o manual `MV-06`, filtro por papel (`Todos | Chefia | Secretaria | Banca | Fiscal`) e impressão A4.

---

### Módulo 03 · `dts` — **DTS & Comissões**
- **Apps Script vinculado**:
  - **`AS-04` — DTSs, Portarias & Comissões Departamentais**
    `https://script.google.com/macros/s/AKfycbwTTWizk4SbZvzvsW3gsxb_-AkU1GGgmaVIgGrvcJ_peDOf7L0nsEF3mLVQ0UBXzA4/exec`
- **Planilhas / Docs / Pastas**:
  - **Planilha DTSs & Comissões (`dtsId`)** — ID: `1yNzfSDtzsNpm_nbnROa1Fh2EGlbrzop-Pu_z78PFK0M`
    URL: `https://docs.google.com/spreadsheets/d/1yNzfSDtzsNpm_nbnROa1Fh2EGlbrzop-Pu_z78PFK0M/edit`
    Aba `DTS` (5 colunas R/W): `DTS-SSN | ASSUNTO | INTERESSADO | MEMBROS | CONTROLE`.
- **Abas internas**: Tela unificada com barra de filtros por status (`TODOS`, `EM CONSTRUÇÃO`, `ENVIADA`, `PUBLICADA`), seletor de ordenação (`planilha`, `data_numero`, `data`, `numero` com `desc | asc`), modo de impressão (`todas`, `ano`, `docente`) e modais de Criação/Edição + Membros Não Docentes.
- **Funcionalidades**: Epígrafe automática, presidente no topo da comissão, presets oficiais de assunto, nome de arquivo padronizado (`formatDtsArchiveFilename`), ponte bidirecional Cross-Draft `dts <-> gedoc`, ocultação de SIAPE nas visões públicas, Pull/Push Google Sheets com confirmação e impressão A4.

---

### Módulo 04 · `colegiado` — **Ementas & Funcional**
- **Apps Script vinculados**:
  - **`AS-05` — Controle de Ementas & Modelo Padrão**
    `https://script.google.com/macros/s/AKfycbxhf9zwpyozMSjp7g2S6rK3s1N3rzAhBaZYnPCHVvpBuWANMMcKdn7TlUfpuG8D9to/exec`
  - **`AS-07` — Acompanhamento Funcional & Progressões (Domínio UFF)**
    `https://script.google.com/a/macros/id.uff.br/s/AKfycbzWrJpNp0e2QtSLN6UI-Ckg_nTNcmpTrErDLVozKv2gBK662AMRxs7nBGnbfsE2cE1N/exec`
- **Planilhas / Docs / Pastas**:
  - **Planilha Controle de Ementas (`ementasId`)**: `''` *(vazio por padrão — configurável em Workspace; espelhada em `30_COL_Ementas`)*. Colunas esperadas: `Semestre | Turma | Docente | (SIAPE ignorado) | CodDisc | NomeDisc | Enviou | Modelo`.
  - **Planilha Acompanhamento Funcional (`funcionalId`)**: `''` *(vazio por padrão — configurável em Workspace; espelhada em `31_COL_Funcional`)*. Colunas esperadas: `Docente | Nível Atual | Próximo Nível | Última Progressão | Próxima Progressão | Vencimento`.
- **Abas internas (2)**:
  1. `ementas` — Controle Semestral de Ementas (filtro semestre/status `todos | pendente | enviada | fora`, toggle rápido `Enviou` / `Modelo`, regra `Enviou=Não` força `Modelo=Não`, auto-sync com a Grade via `syncEmentasFromGrade` preservando ementas já entregues, replicação entre semestres).
  2. `funcional` — Carreira Funcional & Progressões (filtro por classe `Assistente | Adjunto | Associado | Titular` e vencimento `TODOS | VENCIDA | EM ANDAMENTO | TETO`, validação `MM/AAAA`).
- **Funcionalidades**: Exportação CSV segura (`escapeCsvCell`) e impressão A4.

---

### Módulo 05 · `gedoc` — **Gerador de Documentos**
- **Apps Script vinculado**:
  - **`AS-09` — Gerador de Documentos Oficiais SSN/ESS**
    `https://script.google.com/macros/s/AKfycbyCOk-xYLGXGnl0q-3amyGBhLhv7gDxKv9hm08sUnLVOTmHeCr8cqqy5tlMJtP9gmk/exec`
- **Planilhas / Docs / Pastas**:
  - **Pasta Drive GEDOC (`gedocFolderId`)** — ID: `1HUBL85oFy42xMG6bPIOtekTgBevlgtde`
    URL: `https://drive.google.com/drive/folders/1HUBL85oFy42xMG6bPIOtekTgBevlgtde`
  - **Planilha Cadastro Docentes GEDOC (`gedocDocentesId`)** — ID: `16X6rd6ZfNasrMYj654-me_AuUHR52jKGp1JPZjyAxqo`
    URL: `https://docs.google.com/spreadsheets/d/16X6rd6ZfNasrMYj654-me_AuUHR52jKGp1JPZjyAxqo/edit`
  - Asset local: `/assets/aistudio/image_15215570.png` (Brasão da República para prévia e exportação HTML Base64).
- **Abas internas**: Workspace dividido em Seletor das **18 Espécies Documentais** (`GEDOC_ESPECIES`: `oficio`, `carta`, `ata`, `atestado`, `autorizacao`, `comunicado`, `declaracao`, `despacho`, `dts`, `edital`, `parecer`, `processo`, `regimento`, `regulamento`, `relatorio`, `lista_presenca` [LA-1], `lista_notas` [LA-2], `lista_plenaria` [LA-3]) + Editor Estruturado + Prévia Fiel em Tempo Real (`portrait | landscape`) + Auditoria IN 26/2022.
- **Funcionalidades**: Recepção de rascunhos Cross-Module (de `dts`, `plenarias`, `concursos`), timbre condicional (DTS apenas MEC/UFF; demais incluem ESS/SSN), epígrafe centralizada e ementa recuada 9cm, assinatura sem traço horizontal e sem títulos acadêmicos, cálculo automático de conformidade IN 26/2022 (`avaliarConformidadeGedoc`), envio direto para Google Docs (`createGoogleDocument`), download HTML standalone e impressão A4.

---

### Módulo 06 · `mapa-form` — **Mapa & Formulário** (+ Rota Isolada `?mode=form`)
- **Apps Script vinculados**:
  - **`AS-08` — Mapa de Produção Docente · Formulário Público**
    `https://script.google.com/macros/s/AKfycbzjlIP-6zA95m1himIWUD-W1KZ8y3ZIr_P40Xg4IHxvl7Q4086JQMaxt0f9R9A4bfs/exec`
  - **`AS-13` — Painel de Gestão & Relatórios do Mapa (`?page=dashboard`)**
    `https://script.google.com/a/macros/id.uff.br/s/AKfycbzjlIP-6zA95m1himIWUD-W1KZ8y3ZIr_P40Xg4IHxvl7Q4086JQMaxt0f9R9A4bfs/exec?page=dashboard`
- **Planilhas / Docs / Pastas**:
  - **Planilha Mapa de Produção Docente (`mapaId`)** — ID: `1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE`
    URL: `https://docs.google.com/spreadsheets/d/1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE/edit`
    Abas lidas (com aliases): `Identificacao`/`03_IDENTIFICACAO`, `Disciplinas`/`04_DISCIPLINAS`, `Optativas`/`05_OPTATIVAS`, `Orientacao`/`06_ORIENTACAO`, `Pesquisa`/`08_PESQUISA`, `Extensao`/`09_EXTENSAO`, `Licencas`/`11_LICENCAS`, `Sugestoes`/`10_SUGESTOES`, `Validacoes`/`13_VALIDACOES` *(única aba escrita em push manual)*, `Docentes`/`01_CADASTRO_DOCENTES`, `DisciplinasCatalogo`, `Semestres`/`00_CONFIG`, `AlertasConferidos`.
- **Abas internas (`MapaSectionId`, 12 seções)**:
  1. `disciplinas` — Disciplinas Ofertadas (tabela agrupada com `rowSpan` por docente e edição inline)
  2. `optativas` — Propostas de Optativas
  3. `orientacao` — Orientações (vagas, justificativas, atuais grad/pós e temas em 1 linha separados por `; `)
  4. `pesquisa` — Pesquisa (Grupo/Núcleo acima de Projeto Isolado, bolsistas até 20)
  5. `extensao` — Extensão
  6. `licencas` — Programação de Licenças
  7. `sugestoes` — Sugestões ao Planejamento
  8. `pendencias` — Cruzamento Efetivos Elegíveis vs Entregas (ex.: 46 entregues / 6 pendentes em 2027.1)
  9. `entregas` — Histórico de Entregas & Validações Manuais
  10. `alertas` — Códigos ausentes, docentes não cadastrados e agrupamento por similaridade Jaccard `>= 0.45`
  11. `relatorios` — **6 Relatórios Executivos** (1 Carga, 2 Demanda, 3a/3b Orientação com filtros `com_vagas`/`sem_vagas`, 4a/4b Dossiê Pesquisa & Extensão, 5 Licenças/Sugestões, 6 Entregas)
  12. `historico` — Trilha de Auditoria (`auditoriaMapa`)
- **Modos & Modais**: `ColarLinhasMapaModal`, `BaseDocentesMapaModal`, `MapaPrintPreviewModal` (impressão aba por aba, por docente ou geral), `UnificacaoNomesModal` e Formulário Isolado (`StandaloneFormView.tsx` em `?mode=form`: 7 etapas em `.2` / 8 etapas em `.1`, validação de e-mail duplo, ocultação de TCC, fila de optativas + `.txt`, envio para `/mapa_submissoes` no Firestore e comprovante imprimível).

---

### Módulo 07 · `patrimonio` — **Patrimônio & Compras**
- **Apps Script vinculado**:
  - **`AS-11` — Patrimônio & Compras SSN/ESS (Domínio UFF)**
    `https://script.google.com/a/macros/id.uff.br/s/AKfycbwHdaQ5iXTI6ty717XfILHQAd46l96bqrIR5-v9tu5KxBRko-cU26pp-OhT9h-aOEQ_/exec`
- **Planilhas / Docs / Pastas**:
  - **Planilha Patrimônio & Compras (`patrimonioId`)** — ID: `1DqvNgN4SHF_abwd2ETOemfVorjDrcRaC57nz5knPj_Q`
    URL: `https://docs.google.com/spreadsheets/d/1DqvNgN4SHF_abwd2ETOemfVorjDrcRaC57nz5knPj_Q/edit`
    Colunas R/W: `Tipo | Tombamento | Descrição | Local | Estado de Conservação | Ano | Quantidade | Quantidade Recebida | Status Entrega | Observação`.
- **Abas internas (2)**:
  1. `bens` — Inventário Patrimonial (restrito estritamente às unidades `Sala 516` e `Sala da Chefia SSN` via `sanitizePatrimonioBens`)
  2. `compras` — Lista Anual de Compras (catálogo padronizado de 33 itens, controle `Pendente | Parcial | Completo`, replicação anual)
- **Funcionalidades**: Ponte `patrimonio-to-plenaria` para enviar compras pendentes à pauta da próxima Plenária, Pull/Push Google Sheets e impressão A4.

---

### Módulo 08 · `planejamento` — **Planejamento & Salas**
- **Apps Script vinculado**:
  - **`AS-01` — Planejamento Acadêmico, Grade & Salas ESS (v2.9)**
    `https://script.google.com/macros/s/AKfycbz480BkE8YNXIRKhUxm0VmKl7Rf5mtpxrZxgKCeR4U8_pNd-DyQRxSSbG9-CesxMHA/exec`
- **Planilhas / Docs / Pastas (6 recursos)**:
  - **Planilha Base Integrada (`baseId`)**: `''` *(criável automaticamente no Drive via `createConsolidatedOperationsSheet`; abas: `Aulas`, `Semestres`, `Salas`, `ChecklistOperacional`)*
  - **Planilha Fila de Optativas (`filaId`)** — ID: `1L_toe7u8uQ0WOJdlBlW0a7rjc1Z-WFXhlG0T5X3ABOo`
    URL: `https://docs.google.com/spreadsheets/d/1L_toe7u8uQ0WOJdlBlW0a7rjc1Z-WFXhlG0T5X3ABOo/edit`
  - **Planilha Afastamentos Docentes (`afastId`)** — ID: `1w8u73hRY5AENtAqACp_PnP95goT8CTQYhBE5EHKQ9aE`
    URL: `https://docs.google.com/spreadsheets/d/1w8u73hRY5AENtAqACp_PnP95goT8CTQYhBE5EHKQ9aE/edit`
  - **Planilha Cadastro Docentes (`cadId`)** — ID: `1kCtdWZ0TG22nUibUUbbmuCD9oxcfu_fPf2k841ud2B0`
    URL: `https://docs.google.com/spreadsheets/d/1kCtdWZ0TG22nUibUUbbmuCD9oxcfu_fPf2k841ud2B0/edit`
  - **Google Doc Quadro de Horários (`quadroDocId`)** — ID: `1u9WE2eJOXorIvyGOjn7sNAleFo1im7GS7T2wJVj_JDY`
    URL: `https://docs.google.com/document/d/1u9WE2eJOXorIvyGOjn7sNAleFo1im7GS7T2wJVj_JDY/edit`
  - **Google Doc Ensalamento & Infraestrutura (`ensalamentoDocId`)** — ID: `1SMjLKIB2fyMA5LedgMjz0h2ArW_gR_ILy5jagmiKaJM`
    URL: `https://docs.google.com/document/d/1SMjLKIB2fyMA5LedgMjz0h2ArW_gR_ILy5jagmiKaJM/edit`
- **Abas internas (`PlanTabId`, 8 sub-abas + 4 sub-níveis em Cadastros)**:
  1. `grade` — Grade Unificada (`Sala × 2ª a 6ª`, turnos `Vespertino` e `Noturno`, detector de choques de sala/docente/período, co-docência `/`, sugestões preditivas locais e modal `AlocacaoEditModal` com *Puxar Demanda do Mapa*)
  2. `ensalamento` — Infraestrutura das 18 Salas ESS, modulação dinâmica do **Espaço Avançado (`20 | 60 | 80`)**, tolerância `+8` e popover `Atenção`
  3. `docentes` — Carga Horária Docente Semanal (`12h` efetivo, `8h` coordenação/PROEX, `4h` chefia/direção, `chMaximaCustom`)
  4. `lista` — Lista Editável Ordenada (catálogo dropdown exclusivo para optativas)
  5. `afastamentos` — Afastamentos & Licenças (ordenação decrescente por ano; read-only para `comissao_planejamento`)
  6. `fila` — Fila Rotativa de Optativas (meta 5–12, critérios + ação **Validar Grade & Girar Fila**)
  7. `projecao` — Projeção de Demanda & Pendências (alerta `>65` alunos/turma para 2ª turma)
  8. `cadastros` — Cadastros Mestres com **4 sub-abas internas** (`docentes` | `salas` | `disciplinas` | `regras`), listas persistentes de exclusão e botão de Unificação de Nomes.
- **Impressão**: `PlanejamentoPrintModal` A4 Paisagem (`matriz` | `lista` | `ensalamento`).

---

### Módulo 09 · `plenarias` — **Plenárias SSN**
- **Apps Script vinculados**:
  - **`AS-06` — Presença em Plenárias & Chamada Rápida**
    `https://script.google.com/macros/s/AKfycbz1D8Mnath8Wm7Vcz__thArFCmn3X3BtuwxmKOo9Rf0hQ42Hb-XuDtGN_mEvZOebk0/exec`
  - **`AS-12` — Preparação para Reuniões Plenárias (Drive & Pauta)**
    `https://script.google.com/a/macros/id.uff.br/s/AKfycbyazuoYa6eDacIIAhxhrxvH0c9HbrXyZJJ3btB6oIQqXGE9q42JdOMLj8KSuOZG6G0/exec`
- **Planilhas / Docs / Pastas**:
  - **Pasta Drive Plenárias (`plenariasFolderId`)** — ID: `1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB`
    URL: `https://drive.google.com/drive/folders/1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB`
  - **Planilha Presença em Plenárias (`plenariasId`)**: `''` *(vazio por padrão — configurável; espelhada em `28_COL_Plenarias_Presencas`)*
- **Abas internas (2)**:
  1. `presenca` — Matriz Anual (Efetivos & Substitutos), Chamada Rápida, edição inline de data, criação de Plenária Extraordinária (`linked | manual`), desligamento por **Remoção / Aposentadoria / Fim de Contrato** a partir de determinada plenária, e **Replicar Lista para Próximo Ano** (ignorando inativos).
  2. `preparacao` — Preparação para Reuniões (`Ordinária | Extraordinária`, 1ª/2ª chamada, cadastro de itens de pauta `Documento | Parecer`, geração de Ata no Google Docs e ponte `plenaria-to-gedoc`).
- **Funcionalidades**: Export CSV e impressão A4 (`presenca` | `pauta`).

---

### Módulo 10 · `sei-scdp` — **Processos SEI & SCDP**
- **Apps Script vinculados**:
  - **`AS-02` — Acompanhamento de Processos SEI (Domínio UFF)**
    `https://script.google.com/a/macros/id.uff.br/s/AKfycbyDJFk9hfyC7jpjhzvYgZH53a7DhB46oU7gFu3yo3PyRsvdEeG1yerLJ88U9u0Ey0Tc/exec`
  - **`AS-03` — SCDP & Afastamentos Docentes (Domínio UFF)**
    `https://script.google.com/a/macros/id.uff.br/s/AKfycby-VIr76aDGJhnvKyGLqvQrTcA-nwLrJHCREwcHybuI-uto2XEI0NOrm7YN14ddgyA/exec`
- **Planilhas / Docs / Pastas**:
  - **Planilha Base SEI (`seiId`)** — ID: `1ZkVB2lGLsLEbOmERer8ip3nD2lKIKAph6663fzHErao`
    URL: `https://docs.google.com/spreadsheets/d/1ZkVB2lGLsLEbOmERer8ip3nD2lKIKAph6663fzHErao/edit`
    Aba `Página1` / `Processos` (18 colunas R/W): `Nº Processo | Tipo de Processo | Interessados | Data | Unidade | Usuário | Encaminhamento/Descrição | Situação | Pendência | UnidadeEncaminhar | VistoSSN | CienciaChefia | CienciaInteressado | Encaminhado | DataEncaminhamento | LinkDocumento | UnidadeOrigem | HistoricoJSON`.
  - **Planilha Controle SCDP (`scdpId`)**: `''` *(vazio por padrão — configurável; espelhada em `19_PLAN_SCDP`)*.
- **Abas internas (3 principais + 6 sub-abas no SEI)**:
  - Visão `sei` com **6 sub-abas (`SeiSubView`)**: `ativos`, `encaminhados`, `arquivados`, `interessado`, `movimentacoes`, `historico` + máscara automática `23069.xxxxxx/20xx-xx`, avanço rápido (Visto SSN → Ciência Chefia → Ciência Interessado → Encaminhar), **Comparador de Caixa SEI**, importação em lote e rascunho semanal.
  - Visão `scdp` — Controle de PCDPs (`create | edit | prorrogar`), trava `docForaPadrao` com alerta cruzado, contagem regressiva de prazos de prestação de contas.
  - Visão `afastamentos` — Espelho integrado de afastamentos docentes.

---

### Módulo 11 · `sistemas-uff` — **Sistemas UFF**
- **Apps Script / Planilhas**: Sem Apps Script dedicado; persistido em `colegiado_links` e na aba `07_SYS_Automacoes_Links` da Planilha Mestre.
- **Diretório Completo dos 10 Portais Oficiais (`INITIAL_SISTEMAS_UFF_LINKS`)**:
  1. Área de Trabalho Interno SSN (`Sistemas UFF`): `https://drive.google.com/drive/home`
  2. Caixa de Mensagens do Departamento (`Sistemas UFF`): `https://mail.google.com/a/id.uff.br/`
  3. Boletim de Serviços UFF (`Sistemas UFF`): `https://boletimdeservico.uff.br/`
  4. CITSmart (`Sistemas UFF`): `https://citsmart.uff.br/citsmart/webmvc/login`
  5. STI-Id.UFF (`Sistemas UFF`): `https://app.uff.br/iduff`
  6. SEI-UFF (`Processos & Viagens`): `https://sei.uff.br/`
  7. SCDP (`Processos & Viagens`): `https://www2.scdp.gov.br/`
  8. Portal Acadêmico UFF / Quadro de Horários (`Acadêmico & Ensino`): `https://app.uff.br/graduacao`
  9. Escola de Serviço Social ESS/UFF (`Acadêmico & Ensino`): `https://ess.uff.br/`
  10. Portal do Servidor / PROGEPE UFF (`Gestão de Pessoas`): `https://www.uff.br/progepe`
- **Abas internas & Funcionalidades**: Busca textual, filtro por categoria, CRUD de portais e validação `sanitizeHttpUrl`.

---

### Módulo 12 · `workspace` — **Google Workspace & Manuais Vivos** (+ Rota Isolada `?mode=gestao-manual`)
- **Apps Script vinculados**: Catálogo completo **`AS-01` a `AS-13`** + gerador de **`Code.gs`** (`UNIFIED_APPS_SCRIPT_CODE`) + gerador de **`MasterCode.gs`** (`buildMasterAppsScriptCode`).
- **Planilha Google Mestre Única (`masterId`, 38 Abas)**: Criável no Drive via `createMasterSpreadsheetInDrive` (`googleWorkspaceSync.ts`) e sincronizável bidirecionalmente com os 17 recursos vinculados (`Integrar Todas → Mestre` e `Propagar Mestre → Planilhas do Projeto`).
- **Abas internas (2)**:
  1. `workspace` — Conexão Google OAuth, Cloud Firestore Push/Pull manual, Cartão da **Planilha Google Mestre Única (38 Abas)** + Dicionário Relacional + **Docs Antigravity (.zip)** + **Pacote Mestre (.zip)**, Lista editável dos **18 recursos `SHEET_FIELDS`**, Explorador Drive v3, Leitor/Criador/Anexador Google Docs v1, Gerador HTML Google Sites, Tabela dos 13 Apps Script `/exec` e Código `Code.gs`.
  2. `manuais` — **`ManuaisVivosView.tsx`** com os 10 Manuais Vivos (`MV-01`..`MV-10`), filtro por categoria (`Todas | formulario | planejamento | processos | dts | colegiado | concursos | gedoc | patrimonio | workspace`), checklists vinculados e exportação para Google Docs / Impressão A4.
- **Rota Isolada `?mode=gestao-manual` (`ManagerManualDashboardView.tsx`)**: Gate de autenticação por e-mail autorizado (`isAuthorizedManagerEmail`), KPIs executivos, barras de progresso por setor, aderência por manual, criação de novos itens no Checklist Mestre, botão *Exportar Checklists p/ Sheets* e painel embutido de `ConcursosPanel`.

---

## 3. NUVEM COMPARTILHADA CLOUD FIRESTORE (RBAC, SCHEMA & SYNC)

### Configuração Oficial (`firebase-applet-config.json`)
- **Project ID**: `gen-lang-client-0680924997`
- **Firestore Named Database ID** *(obrigatório usar explicitamente `getFirestore(app, databaseId)`)**: `ai-studio-departamentossni-d25a6bb1-eb9a-435e-b66e-be6c2dd8d4f3`
- **Auth Domain**: `gen-lang-client-0680924997.firebaseapp.com`
- **Storage Bucket**: `gen-lang-client-0680924997.firebasestorage.app`
- **App ID / Sender ID**: `1:696371016342:web:1765bfda2db2f7325d48b7` / `696371016342`
- **OAuth Client ID (Web)**: `696371016342-7kuejaro999js3j9b48iu92he2lbks1n.apps.googleusercontent.com`
- **E-mails Admin Bootstrap (`firestore.rules` + `googleAuth.ts`)**: `ssn.ess@id.uff.br`, `fabio.simas@id.uff.br`, `andrea.vale@id.uff.br`, `robson.silva@id.uff.br`, `larissa.pereira@id.uff.br`.

### Estrutura das 6 Coleções & 10 Partições (`firestore.rules` & `firebase-blueprint.json`)
1. `/test/connection` — Probe inicial (`getDocFromServer`), somente `get`.
2. `/users/{uid}` (`uid, role ['docente'|'comissao'|'banca'|'departamento'|'admin'], status ['ativo'|'inativo'], displayName, createdAt, updatedAt`) + `/users/{uid}/private/profile` (PII `email` isolado para titular/admin).
3. `/admins/{uid}` (`uid, role, grantedByUid, createdAt, updatedAt`).
4. `/ssn_domains/{domainId}` (`allow list: if false`, máx `750_000` bytes/doc, versão monotônica `version`, serialização de escrita por domínio + `getDocFromServer` em conflito + auto-reparo admin para docs legados):
   - `config_cadastros`: `semestreAtivo, semestreStatus, sheetIds, docentes, salas, disciplinasCatalogo, regrasCH, criteriosOptativas, docentesOcultosSemestre, docenteAliasMap, docentesExcluidos, salasExcluidas, disciplinasExcluidas`
   - `planejamento_grade`: `alocacoesGrade, projecoes, filaOptativas, qtdOptativasPlanejada, afastamentos`
   - `mapa_producao`: `respostasFormulario, mapaOptativas, mapaOrientacoes, mapaPesquisas, mapaExtensoes, mapaLicencas, mapaSugestoes, mapaEntregas, alertasConferidos, auditoriaMapa[:60]`
   - `sei_scdp`: `sei, scdp, automacoes, checklists`
   - `dts_comissoes`: `dtsPublicacoes, membrosNaoDocentes`
   - `plenarias_ssn`: `plenarias, plenariaPreparacoes`
   - `concursos_selecoes`: `concursosCertames`
   - `gedoc_patrimonio`: `gedocDocumentos, patrimonioBens, patrimonioCompras`
   - `colegiado_links`: `ementas, funcional, sistemasUffLinks`
   - `atividades_acesso`: `atividadesRecentes[:30], accessControl`
   - **Matriz RBAC**: `admin`/`departamento` = R/W nos 10 domínios; `comissao` = lê `config_cadastros, planejamento_grade, mapa_producao, colegiado_links` e escreve `planejamento_grade, mapa_producao`; `banca` = lê `concursos_selecoes, gedoc_patrimonio, config_cadastros` e escreve `concursos_selecoes, gedoc_patrimonio`.
5. `/ssn_public_catalog/form_active` — Catálogo Zero-PII (`semestreAtivo`, até `150` docentes elegíveis, até `250` disciplinas visíveis).
6. `/mapa_submissoes/{submissionId}` — Fila de submissões do Formulário (`status: 'enviada' | 'integrada'`, imutável para autor após `'integrada'`).

### Planilha Google Mestre (38 Abas Relacionais)
`00_DASHBOARD_MESTRE`, `01_SYS_Config_Global`, `02_SYS_Regras_Decisoes` (`DEC-01`..`DEC-20`), `03_SYS_Dicionario_Schema`, `04_SYS_Aliases_Exclusoes`, `05_SYS_Acessos_Chaves`, `06_SYS_Auditoria_Logs`, `07_SYS_Automacoes_Links`, `08_SYS_Manuais_Vivos`, `09_SYS_Checklists`, `10_CAD_Docentes`, `11_CAD_RegrasCH_Membros`, `12_CAD_Disciplinas`, `13_CAD_Salas`, `14_PLAN_Grade_Aulas`, `15_PLAN_Projecoes`, `16_PLAN_Fila_Optativas`, `17_PLAN_Criterios_Optativas`, `18_PLAN_Afastamentos`, `19_PLAN_SCDP`, `20_MAPA_Respostas_Form`, `21_MAPA_Entregas_Validacoes`, `22_MAPA_Optativas`, `23_MAPA_Orientacoes`, `24_MAPA_Pesquisa_Extensao`, `25_MAPA_Licencas_Sugestoes`, `26_ADM_Processos_SEI`, `27_ADM_DTS_Comissoes`, `28_COL_Plenarias_Presencas`, `29_COL_Plenarias_Preparacao`, `30_COL_Ementas`, `31_COL_Funcional`, `32_CONC_Certames`, `33_CONC_Fases_Checklist`, `34_CONC_Candidatos_Barema`, `35_DOC_Gedoc_Documentos`, `36_PAT_Bens_Patrimoniais`, `37_PAT_Lista_Compras`.

---

## 4. OS 10 MANUAIS VIVOS (`MV-01` a `MV-10` · `buildLivingManualSections`)

| Código | ID | Título | Categoria | Público-Alvo | Destino |
| --- | --- | --- | --- | --- | --- |
| `MV-01` | `man-form-docente` | Mapa de Produção & Formulário Docente | `formulario` | Docentes e Gestão | `mapa-form` |
| `MV-02` | `man-ensalamento` | Planejamento, Grade Unificada & Ensalamento | `planejamento` | Docentes e Gestão | `planejamento` |
| `MV-03` | `man-sei-scdp` | Processos SEI & SCDP (Afastamentos) | `processos` | Apenas Gestores | `sei-scdp` |
| `MV-04` | `man-dts` | DTSs & Comissões Departamentais | `dts` | Apenas Gestores | `dts` |
| `MV-05` | `man-colegiado` | Plenárias SSN & Preparação de Pauta | `colegiado` | Apenas Gestores | `plenarias` |
| `MV-06` | `man-concursos` | Concursos & Seleções Docentes (8 Fases · 55 tarefas) | `concursos` | Apenas Gestores | `concursos` |
| `MV-07` | `man-gedoc` | Gerador de Documentos · 18 Espécies & Manual UFF | `gedoc` | Apenas Gestores | `gedoc` |
| `MV-08` | `man-patrimonio` | Patrimônio & Compras (Salas 516 e Chefia SSN) | `patrimonio` | Apenas Gestores | `patrimonio` |
| `MV-09` | `man-ementas-funcional` | Controle de Ementas & Carreira Funcional | `colegiado` | Apenas Gestores | `colegiado` |
| `MV-10` | `man-sistemas-workspace` | Sistemas UFF, Google Workspace & Manuais Vivos | `workspace` | Docentes e Gestão | `workspace` |

Checklists vinculados: `CHK-01` a `CHK-11` distribuídos entre `Secretaria SSN`, `Coordenação de Curso`, `Chefia Departamental`, `Colegiado & Plenárias` e `Comissão de Ementas & Estágio`, com estatísticas dinâmicas via `computeChecklistDashboardStats`.

---

## 5. DESIGN SYSTEM & ARQUITETURA DE INTERFACE (`src/index.css` & `index.html`)

- **Paleta Institucional Botanical UFF/ESS**:
  - Marca: `--deep-moss: #0F2E12`, `--hunter-green: #245A1F`, `--forest-green: #3F7A2E`, `--leaf-green: #6E9A47`, `--tea-green: #A9C78B`, `--gold: #D4A017`, `--gold-soft: #F7ECC8` (dark: `rgba(212, 160, 23, 0.18)`).
  - Light (`:root`): `--paper-0: #F3F6F1`, `--paper-1: #FFFFFF`, `--paper-2: #EBF0E8`, `--ink-0: #111D13`, `--ink-1: #2F4032`, `--ink-2: #586A5B`, `--hairline: rgba(15, 46, 18, 0.09)`.
  - Dark (`[data-theme="dark"]`): `--paper-0: #0D1510`, `--paper-1: #142018`, `--paper-2: #1A291F`, `--ink-0: #EEF4EE`, `--ink-1: #C7D7C9`, `--ink-2: #92A896`, `--hairline: rgba(169, 199, 139, 0.14)`.
  - Impressão A4 (`.ssn-pp`): `<th>` `#173D2B`, bordas `#CFD8CC`, coluna docente `#FAFBF9` + `#DFC67A`, totais `.ssn-pp-tot` `#F5DF95` + `#D4A017`.
- **Tipografia**: `Plus Jakarta Sans` (UI/corpo), `Source Serif 4` (`h1`, `h2`, `.font-serif-editorial`), `JetBrains Mono` (`.font-mono-code`) e `.tabular-nums` para todos os KPIs e tabelas numéricas.
- **Shell & Componentes**: Rail lateral `w-64` (`.botanical-rail` com recorte côncavo `.nav-item.on`), topbar sticky (`z-30`) com `Ctrl+K` (`CommandPaletteModal`), barra global de filtros (`Docente`, `Turno`, `Ctrl+Z`), `ConfirmMutationDialog`, `UnificacaoCadastrosModal`, `PrototypeTestLabModal` e toasts reversíveis.

---

## 6. ROTEADOR GOOGLE APPS SCRIPT UNIFICADO (`Code.gs`) & CONTRATO DE TESTES

Ao transpor para o projeto maior em **Gemini Hydrogen**, utilize o código abaixo como roteador HTTP base em Google Apps Script (`Code.gs`) e combine-o com o `MasterCode.gs` (incluído no ZIP mestre) para operações nas 38 abas relacionais:

```javascript
/**
 * @OnlyCurrentDoc
 * Roteador Unificado · Departamento SSN Integrado / ESS (UFF)
 */
var SSN_CONFIG = {
  MAPA_SHEET_ID: '1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE',
  PLANEJAMENTO_ID: '',
  FILA_SHEET_ID: '1L_toe7u8uQ0WOJdlBlW0a7rjc1Z-WFXhlG0T5X3ABOo',
  AFAST_SHEET_ID: '1w8u73hRY5AENtAqACp_PnP95goT8CTQYhBE5EHKQ9aE',
  CAD_SHEET_ID: '1kCtdWZ0TG22nUibUUbbmuCD9oxcfu_fPf2k841ud2B0',
  QUADRO_DOC_ID: '1u9WE2eJOXorIvyGOjn7sNAleFo1im7GS7T2wJVj_JDY',
  ENSALAMENTO_DOC_ID: '1SMjLKIB2fyMA5LedgMjz0h2ArW_gR_ILy5jagmiKaJM',
  SEI_SHEET_ID: '1ZkVB2lGLsLEbOmERer8ip3nD2lKIKAph6663fzHErao',
  DTS_SHEET_ID: '1yNzfSDtzsNpm_nbnROa1Fh2EGlbrzop-Pu_z78PFK0M',
  PATRIMONIO_SHEET_ID: '1DqvNgN4SHF_abwd2ETOemfVorjDrcRaC57nz5knPj_Q',
  GEDOC_FOLDER_ID: '1HUBL85oFy42xMG6bPIOtekTgBevlgtde',
  GEDOC_DOCENTES_ID: '16X6rd6ZfNasrMYj654-me_AuUHR52jKGp1JPZjyAxqo',
  PLENARIAS_FOLDER_ID: '1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB',
  SCDP_SHEET_ID: '',
  PLENARIAS_SHEET_ID: '',
  EMENTAS_SHEET_ID: '',
  FUNCIONAL_SHEET_ID: ''
};

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'status';
  return jsonOut({ ok: true, action: action, timestamp: new Date().toISOString() });
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = body.action || 'ping';
    if (action === 'submitFormularioDocente') return jsonOut(registrarRespostaFormulario_(body.data));
    if (action === 'syncChecklist') return jsonOut(registrarChecklistOperacional_(body.data));
    return jsonOut({ ok: true, message: 'Ação processada: ' + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
```

### Contrato de Endpoints do Backend Mestre (`MasterCode.gs`)
- **`GET`**: `?action=status` | `?action=snapshot` (retorna as 38 abas) | `?action=tab&name=<tabName>` | `?action=dashboard`
- **`POST`**: `{ action: 'ping' | 'submitFormularioDocente' | 'upsertRow' | 'toggleChecklist' | 'syncTabMatrix' | 'syncFromLinkedSheets' | 'pushToLinkedSheets' | 'backupDrive' }`

### Protocolo de Integração & Testes no Gemini Hydrogen
1. **Validação Estática e Contrato**: `npm run lint` (`tsc --noEmit`) e `npm run build`.
2. **Suíte de Domínio (36 testes)**: `npx tsx --test src/domain/integration.test.ts` (cobre parser/serializer das 38 abas, Zero-PII, alias/exclusões, regras `.2` e TCC, Barema/Concursos, SEI/SCDP, DTS e GEDOC).
3. **Auditoria & Regras Firestore**: `npx eslint firestore.rules && npx tsx --test firestore.rules.test.ts` (cobre as 6 coleções e os 12 vetores Dirty Dozen).
4. **Smoke Tests do Roteador Apps Script**:
   - `GET <WEBAPP_URL>?action=status` → deve retornar `{ ok: true, totalAbasConfiguradas: 38 }`.
   - `POST <WEBAPP_URL>` com `{ "action": "ping" }` → deve retornar `{ ok: true, pong: "..." }`.
   - Em Planilha Mestre vinculada, executar no menu **🏛️ Departamento SSN Mestre**: `1. Inicializar / Reparar 38 Abas Mestras` → `2. Auditar Integridade Relacional & Zero-PII` (confirmando `duplicidadesPk: []` e `alertasPii: []`).
