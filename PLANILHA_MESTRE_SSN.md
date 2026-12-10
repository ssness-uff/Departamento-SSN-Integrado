# Planilha Google Mestre Única — Departamento SSN Integrado (UFF / ESS)

Especificação relacional completa da **Planilha Google Mestre (38 Abas)** concebida para consolidar **todos os módulos, regras de negócio, políticas de segurança, trilha de auditoria, backups e API Apps Script** em um único banco de dados departamental.

---

## 1. Arquitetura Relacional (38 Abas · 1 Entidade por Aba)

| Bloco | Abas | Domínio Firestore Equivalente | Papel na Planilha |
| :--- | :--- | :--- | :--- |
| **Dashboard & Governança** | `00_DASHBOARD_MESTRE`, `01_SYS_Config_Global`, `02_SYS_Regras_Decisoes`, `03_SYS_Dicionario_Schema` | `config_cadastros`, governança | KPIs vivos por fórmulas (`COUNTA`, `COUNTIF`, `COUNTIFS`), parâmetros globais (`semestreAtivo` em `B2`), 20 decisões de sistema e dicionário de colunas/FKs. |
| **Segurança, Logs & Manuais** | `04_SYS_Aliases_Exclusoes`, `05_SYS_Acessos_Chaves`, `06_SYS_Auditoria_Logs`, `07_SYS_Automacoes_Links`, `08_SYS_Manuais_Vivos`, `09_SYS_Checklists` | `config_cadastros`, `atividades_acesso`, `sei_scdp`, `colegiado_links` | Unificação definitiva (`docenteAliasMap`), exclusões permanentes, chaves RBAC em SHA-256 + salt (sem segredos em texto claro), logs, 13 Apps Script `/exec`, Sistemas UFF em ordem alfabética e Checklists. |
| **Cadastros Mestres (Zero-PII)** | `10_CAD_Docentes`, `11_CAD_RegrasCH_Membros`, `12_CAD_Disciplinas`, `13_CAD_Salas` | `config_cadastros`, `dts_comissoes` | Docentes efetivos/substitutos (SIAPE sempre omitido), regras de CH (12h/8h/4h), catálogo curricular (incl. TCC oculto `SSN00303/304/305`) e 18 salas físicas (incl. Sala `303` e Espaço Avançado `20/60/80`). |
| **Planejamento & SCDP** | `14_PLAN_Grade_Aulas`, `15_PLAN_Projecoes`, `16_PLAN_Fila_Optativas`, `17_PLAN_Criterios_Optativas`, `18_PLAN_Afastamentos`, `19_PLAN_SCDP` | `planejamento_grade`, `sei_scdp` | Grade horária (apenas `Tarde` e `Noite`), projeções com fórmulas automáticas `>60` / `>65`, fila rotativa de optativas, afastamentos e controle SCDP. |
| **Mapa & Formulário Público** | `20_MAPA_Respostas_Form`, `21_MAPA_Entregas_Validacoes`, `22_MAPA_Optativas`, `23_MAPA_Orientacoes`, `24_MAPA_Pesquisa_Extensao`, `25_MAPA_Licencas_Sugestoes` | `mapa_producao` | Submissões sem `emailPessoal` (regra Zero-PII e regra `.2`), entregas vs pendentes, optativas, orientações TCC, grupos/projetos de pesquisa, ações de extensão, licenças e sugestões. |
| **SEI & DTSs** | `26_ADM_Processos_SEI`, `27_ADM_DTS_Comissoes` | `sei_scdp`, `dts_comissoes` | Tramitação SEI completa com vistos/ciências, histórico JSON e arquivamento lógico; DTSs (`EM CONSTRUÇÃO`, `ENVIADA`, `PUBLICADA`). |
| **Colegiado & Plenárias** | `28_COL_Plenarias_Presencas`, `29_COL_Plenarias_Preparacao`, `30_COL_Ementas`, `31_COL_Funcional` | `plenarias_ssn`, `colegiado_links` | Presenças anuais com corte de aposentadoria/remoção/fim de contrato, preparação de pautas/pareceres, entrega de ementas e progressões funcionais. |
| **Concursos & Seleções** | `32_CONC_Certames`, `33_CONC_Fases_Checklist`, `34_CONC_Candidatos_Barema` | `concursos_selecoes` | Certames, pesos, 8 fases & 55 tarefas detalhadas com normativos, candidatos, Barema I–IV (`4/3/2/1`), fórmula `VLOOKUP` de Média Ponderada e ocorrências. |
| **GEDOC & Patrimônio** | `35_DOC_Gedoc_Documentos`, `36_PAT_Bens_Patrimoniais`, `37_PAT_Lista_Compras` | `gedoc_patrimonio` | 18 espécies documentais salvas com campos/listas JSON, bens restritos à `Sala 516` e `Sala da Chefia SSN` e planejamento anual de compras. |

---

## 2. Como Gerar & Sincronizar pela Plataforma

1. Acesse a aba **Google Workspace** no aplicativo (`Departamento SSN Integrado`).
2. Autentique-se com sua conta Google (`@id.uff.br`).
3. No bloco **Planilha Google Mestre do Projeto (38 Abas)**:
   - Clique em **Criar Planilha Mestre no Drive (38 Abas)** para provisionar automaticamente a planilha formatada, com cabeçalhos protegidos, dropdowns de validação e fórmulas vivas.
   - Use **Atualizar Planilha Mestre** para enviar o espelho completo atual (com confirmação explícita).
   - Use **Restaurar da Planilha Mestre** para hidratar qualquer nova instância ou recuperar backup integral.
   - Use **Exportar Pacote Mestre (.zip)** para baixar offline `MasterCode.gs`, `schema_planilha_mestre.json`, `departamento_ssn_estado.json` e todas as 38 abas em `.csv` (UTF-8 com BOM e proteção anti-CSV Formula Injection).

---

## 3. Como Rodar Standalone no Google Apps Script (`MasterCode.gs`)

1. Abra a Planilha Google Mestre gerada (ou uma planilha vazia no Google Drive).
2. Vá em **Extensões → Apps Script**, cole o conteúdo de `MasterCode.gs` (copiado pelo botão **Copiar MasterCode.gs** na aba Google Workspace) e salve.
3. Recarregue a planilha e execute **🏛️ Departamento SSN Mestre → 1. Inicializar / Reparar 38 Abas Mestras**.
4. Para expor a Planilha Mestre como API REST para novos aplicativos ou formulários:
   - Clique em **Implantar → Nova implantação → App da Web** (`Executar como: Você` / `Quem pode acessar: Usuários da UFF` ou conforme política da chefia).
   - Endpoints disponíveis:
     - `GET ?action=status` — diagnóstico de saúde e contagem de abas
     - `GET ?action=dashboard` — KPIs ao vivo de `00_DASHBOARD_MESTRE`
     - `GET ?action=tab&name=<Aba>` — matriz de dados de qualquer aba
     - `GET ?action=snapshot` — backup integral JSON de todas as 38 abas
     - `POST` (`submitFormularioDocente`, `upsertRow`, `toggleChecklist`, `syncTabMatrix`, `backupDrive`) — escrita protegida por `LockService` e validação Zero-PII / `.2` / TCC oculto.
