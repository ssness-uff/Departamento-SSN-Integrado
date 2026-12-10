import {
  AccessControlState,
  AccessKeyRecord,
  AccessRole,
  AfastamentoRegistro,
  AlocacaoGrade,
  AuditLogEntry,
  ChecklistItem,
  ChecklistPrioridade,
  ChecklistSetor,
  ConcursoBaremaRow,
  ConcursoCandidato,
  ConcursoCertame,
  ConcursoFaseData,
  ConcursoFaseExplainer,
  ConcursoOcorrencia,
  ConcursoPapel,
  DiaSemana,
  DisciplinaCatalogo,
  DocenteRegraCH,
  DocenteRegistro,
  DtsPublicacaoRegistro,
  EmentaRegistro,
  FilaOptativaItem,
  FormRespostaMapa,
  FuncionalRegistro,
  GedocDocumentoSalvo,
  GedocEspecieId,
  GedocListItem,
  LivingManualSection,
  MapaEntregaValidacao,
  MapaExtensaoAcao,
  MapaLicencaRegistro,
  MapaOptativaRegistro,
  MapaOrientacaoRegistro,
  MapaPesquisaProjeto,
  MapaSugestaoRegistro,
  MembroNaoDocente,
  ModuloHubId,
  OptativaCriterio,
  PatrimonioBem,
  PatrimonioCompra,
  PlenariaAno,
  PlenariaDocentePresenca,
  PlenariaReuniaoPreparacao,
  ProjecaoTurma,
  SalaRegistro,
  ScdpRegistro,
  SeiHistoricoEvento,
  SeiProcesso,
  SheetIdsConfig,
  SistemasUffLink,
  TurnoType,
  UnifiedOperationsState,
  WorkflowActivityLog,
  WorkflowAutomationRule,
} from './types';
import { APPS_SCRIPT_REGISTRY, sanitizePatrimonioBens } from './legacyModules';
import { DEFAULT_ACCESS_CONTROL_STATE } from './accessControl';
import { ensureUniqueDocentes } from './unification';
import { safeJsonParse } from '../utils/security';

export const MASTER_SHEET_TABS = [
  '00_DASHBOARD_MESTRE',
  '01_SYS_Config_Global',
  '02_SYS_Regras_Decisoes',
  '03_SYS_Dicionario_Schema',
  '04_SYS_Aliases_Exclusoes',
  '05_SYS_Acessos_Chaves',
  '06_SYS_Auditoria_Logs',
  '07_SYS_Automacoes_Links',
  '08_SYS_Manuais_Vivos',
  '09_SYS_Checklists',
  '10_CAD_Docentes',
  '11_CAD_RegrasCH_Membros',
  '12_CAD_Disciplinas',
  '13_CAD_Salas',
  '14_PLAN_Grade_Aulas',
  '15_PLAN_Projecoes',
  '16_PLAN_Fila_Optativas',
  '17_PLAN_Criterios_Optativas',
  '18_PLAN_Afastamentos',
  '19_PLAN_SCDP',
  '20_MAPA_Respostas_Form',
  '21_MAPA_Entregas_Validacoes',
  '22_MAPA_Optativas',
  '23_MAPA_Orientacoes',
  '24_MAPA_Pesquisa_Extensao',
  '25_MAPA_Licencas_Sugestoes',
  '26_ADM_Processos_SEI',
  '27_ADM_DTS_Comissoes',
  '28_COL_Plenarias_Presencas',
  '29_COL_Plenarias_Preparacao',
  '30_COL_Ementas',
  '31_COL_Funcional',
  '32_CONC_Certames',
  '33_CONC_Fases_Checklist',
  '34_CONC_Candidatos_Barema',
  '35_DOC_Gedoc_Documentos',
  '36_PAT_Bens_Patrimoniais',
  '37_PAT_Lista_Compras',
] as const;

export type MasterSheetTabName = (typeof MASTER_SHEET_TABS)[number];

export interface MasterTabSchemaSpec {
  tabName: MasterSheetTabName;
  dominioFirestore: string;
  entidadeTs: string;
  chavePrimaria: string;
  chavesEstrangeiras: string;
  protegidaAviso: boolean;
  descricao: string;
  colunas: string[];
  enumValidations?: Array<{ colIndex: number; values: string[] }>;
}

export interface SystemDecisionSpec {
  id: string;
  categoria:
    | 'Arquitetura & Abas'
    | 'Persistência & Sincronização'
    | 'Segurança & Zero-PII'
    | 'Planejamento & Ensalamento'
    | 'Mapa & Formulário'
    | 'SEI, SCDP & DTS'
    | 'Colegiado & Plenárias'
    | 'Concursos & Seleções'
    | 'GEDOC, Patrimônio & Impressão';
  regra: string;
  decisaoAplicada: string;
  modulosAfetados: string;
  implementacaoCodigo: string;
  imutavel: 'SIM' | 'CONFIGURAVEL';
}

export const SYSTEM_DECISIONS_CATALOG: SystemDecisionSpec[] = [
  {
    id: 'DEC-01',
    categoria: 'Arquitetura & Abas',
    regra: 'Ordem Alfabética em Painéis & Fluxos e Sistemas UFF',
    decisaoAplicada: 'Os links e fluxos internos em Painéis & Fluxos e na aba Sistemas UFF são mantidos em ordenação alfabética para rápida localização pela secretaria e chefia.',
    modulosAfetados: 'AppShell, SistemasUffView, WorkspaceIntegracaoView',
    implementacaoCodigo: 'sistemasUffData.ts / App.tsx nav ordering',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-02',
    categoria: 'Arquitetura & Abas',
    regra: 'Matriz RBAC — 4 Perfis Institucionais',
    decisaoAplicada: 'departamento (acesso integral); comissao_planejamento (apenas Planejamento e Mapa, sem editar cadastros mestres nem Base Docentes); banca_temporaria (Concursos e GEDOC com janela de datas do certame); docente_respondente (somente Formulário Público).',
    modulosAfetados: 'Todos os módulos + Formulário Público',
    implementacaoCodigo: 'src/domain/accessControl.ts :: evaluateRoleCapabilities',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-03',
    categoria: 'Arquitetura & Abas',
    regra: 'Botão de Retorno ao Hub no Formulário',
    decisaoAplicada: 'O botão da plataforma central no Formulário Docente aparece exclusivamente para Departamento e Comissão de Planejamento, permanecendo oculto para docentes respondentes.',
    modulosAfetados: 'StandaloneFormView',
    implementacaoCodigo: 'roleCapabilities.canAccessHubFromForm',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-04',
    categoria: 'Persistência & Sincronização',
    regra: 'Persistência Tripla (Local + Firestore 10 Domínios + Google Sheets Mestre)',
    decisaoAplicada: 'Estado local salvo com debounce em localStorage (ssn_unified_ops_v2); nuvem multiusuário particionada em 10 documentos em /departments/ssn/domains/{domainId} (<750KB/doc); Planilha Mestre única (38 abas) atua como espelho relacional, backup integral e backend Apps Script.',
    modulosAfetados: 'App.tsx, firestoreSync.ts, googleWorkspaceSync.ts, masterSpreadsheet.ts',
    implementacaoCodigo: 'splitStateToDomainPayloads / serializeMasterDatabaseTabs',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-05',
    categoria: 'Persistência & Sincronização',
    regra: 'Confirmação Explícita em Escritas Workspace',
    decisaoAplicada: 'Nenhuma escrita no Google Sheets/Drive ou restauração de estado local ocorre silenciosamente; exige confirmação via ConfirmMutationDialog detalhando abas e registros afetados.',
    modulosAfetados: 'WorkspaceIntegracaoView, App.tsx',
    implementacaoCodigo: 'ConfirmMutationDialog + handleConfirmedWorkspaceWrite',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-06',
    categoria: 'Persistência & Sincronização',
    regra: 'Consolidação dos 13 Apps Script (/exec) e Links Drive',
    decisaoAplicada: 'Todos os 13 Web Apps Apps Script legados do SSN e seus IDs de planilhas/pastas/Docs são registrados no registry único, corrigindo mapeamentos cruzados (Mapa 1-ULd2..., Fila 1L_toe..., Base, SEI, DTS, Patrimônio, GEDOC, Plenárias).',
    modulosAfetados: 'WorkspaceIntegracaoView, APPS_SCRIPT_REGISTRY',
    implementacaoCodigo: 'src/domain/legacyModules.ts :: APPS_SCRIPT_REGISTRY',
    imutavel: 'CONFIGURAVEL',
  },
  {
    id: 'DEC-07',
    categoria: 'Segurança & Zero-PII',
    regra: 'Política Zero-PII em Planilhas, Exportações e Catálogo Público',
    decisaoAplicada: 'Campos sensíveis (siape, cpf, emailPessoal) são removidos/omitidos nas matrizes do Google Sheets, catálogo público do Firestore e auditorias; apenas e-mail institucional (@id.uff.br) e IDs internos circulam.',
    modulosAfetados: 'Mapa, Planejamento, Docentes, Workspace, Firestore Rules',
    implementacaoCodigo: 'src/domain/normalization.ts :: stripPiiFields',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-08',
    categoria: 'Segurança & Zero-PII',
    regra: 'Chaves de Acesso com SHA-256 + Salt & Proteção XSS/CSV',
    decisaoAplicada: 'Chaves de perfil armazenam apenas salt hexadecimal (16 bytes) + digest SHA-256 com comparação timing-safe; impressão HTML usa sanitizeHtmlFragment e CSV usa escapeCsvCell contra Formula Injection (=,+,-,@).',
    modulosAfetados: 'AccessControl, GEDOC, Exportações CSV/Sheets',
    implementacaoCodigo: 'accessControl.ts :: hashAccessSecret / security.ts',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-09',
    categoria: 'Planejamento & Ensalamento',
    regra: 'Turnos Permitidos (Sem Turno Manhã)',
    decisaoAplicada: 'O curso SSN opera exclusivamente nos turnos Tarde (14-18) e Noite (18-22). Não existe turno Manhã na grade, projeções ou formulário docente.',
    modulosAfetados: 'PlanejamentoView, StandaloneFormView, MapaProducaoView',
    implementacaoCodigo: "TurnoType = 'Tarde' | 'Noite'",
    imutavel: 'SIM',
  },
  {
    id: 'DEC-10',
    categoria: 'Planejamento & Ensalamento',
    regra: 'Ocultação de TCC (SSN00303/304/305) Preservando Sala 303',
    decisaoAplicada: 'Códigos SSN00303, SSN00304 e SSN00305 são ocultados do catálogo de ofertas, busca global e formulário docente; a Sala física 303 (55 lugares, Bloco E) permanece integralmente preservada.',
    modulosAfetados: 'Catálogo, Grade, CommandSearch, Formulário',
    implementacaoCodigo: 'isDisciplinaOcultaTcc() vs salas[SALA-303]',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-11',
    categoria: 'Planejamento & Ensalamento',
    regra: 'Modulação Espaço Avançado (20/60/80) & Alertas >60/>65 Alunos',
    decisaoAplicada: 'Espaço Avançado suporta modulação dinâmica de 20, 60 ou 80 lugares; projeções ou turmas acima de 60 (atenção) ou 65 alunos/turma (crítico) disparam alerta não-bloqueante para avaliação de 2ª turma.',
    modulosAfetados: 'PlanejamentoView, Projecoes, Checklist Operacional',
    implementacaoCodigo: 'avaliarCapacidadeAlocacao / computeProjecaoStatus',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-12',
    categoria: 'Planejamento & Ensalamento',
    regra: 'Regra de Carga Horária Docente Esperada',
    decisaoAplicada: 'Efetivos padrão: 12h; Coordenação/PROEX: 8h; Chefia/Direção ESS: 4h; Substitutos: 4h/8h conforme vínculo, respeitando chMaximaCustom quando informado.',
    modulosAfetados: 'PlanejamentoView, MapaProducaoView',
    implementacaoCodigo: 'integration.ts :: getCargaHorariaEsperada',
    imutavel: 'CONFIGURAVEL',
  },
  {
    id: 'DEC-13',
    categoria: 'Mapa & Formulário',
    regra: 'Regra do Segundo Semestre (.2)',
    decisaoAplicada: 'Quando semestreAtivo termina em .2 (ex.: 2026.2), o bloco de programação de licenças/afastamentos futuros é ocultado e limpo no Formulário Público, evitando registros fora de janela.',
    modulosAfetados: 'StandaloneFormView, MapaProducaoView, ManuaisVivos',
    implementacaoCodigo: 'isSemestreSegundo() + applyFormularioSubmission',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-14',
    categoria: 'Mapa & Formulário',
    regra: 'Persistência de Unificação de Nomes e Exclusões Definitivas',
    decisaoAplicada: 'docenteAliasMap, docentesExcluidos, salasExcluidas e disciplinasExcluidas impedem o retorno de duplicidades (ex.: Carol Vazquez vs Ana Carolina Brandao Vazquez) e docentes inativados (ex.: Ivan Ducatti) ao reabrir o app ou re-sincronizar planilhas.',
    modulosAfetados: 'Planejamento, Mapa, Unificação de Cadastros, Sheets Sync',
    implementacaoCodigo: 'src/domain/unification.ts',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-15',
    categoria: 'Mapa & Formulário',
    regra: 'Acompanhamento Real de Entregas (Entregues vs Pendentes)',
    decisaoAplicada: 'Painel de pendências cruza docentes efetivos elegíveis (excluindo substitutos do dropdown fixo) contra respostasFormulario e mapaEntregas (46 entregues / 6 pendentes em 2027.1), diferenciando envio por formulário e validação manual.',
    modulosAfetados: 'MapaProducaoView, StandaloneFormView',
    implementacaoCodigo: 'computeMapaMetricas / getDocentesElegiveisFormulario',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-16',
    categoria: 'SEI, SCDP & DTS',
    regra: 'Tramitação SEI, Comparador de Caixa & Arquivamento Lógico',
    decisaoAplicada: 'Máscara SEI 23069.xxxxxx/20xx-xx; situação consolidada automaticamente por vistoSSN, cienciaChefia, cienciaInteressado e encaminhado; arquivamento preserva histórico sem apagar registro.',
    modulosAfetados: 'SeiScdpView',
    implementacaoCodigo: 'legacyModules.ts :: consolidarSituacaoSei / compararCaixaSei',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-17',
    categoria: 'SEI, SCDP & DTS',
    regra: 'Ordenação DTS (Apps Script Original) & Controle de Publicação',
    decisaoAplicada: 'DTSs aceitam status EM CONSTRUÇÃO, ENVIADA e PUBLICADA, ordenadas conforme painel original (ordemRegistro/número mais recente) e integradas bidirecionalmente ao GEDOC via SsnCrossModuleDraft.',
    modulosAfetados: 'DtsComissoesView, GedocView',
    implementacaoCodigo: 'legacyModules.ts :: sortDtsRegistros',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-18',
    categoria: 'Colegiado & Plenárias',
    regra: 'Replicação Anual & Desligamento em Plenárias',
    decisaoAplicada: 'Botão Remoção/Aposentadoria/Fim de Contrato marca data de corte do docente, desativa sua participação nas plenárias subsequentes e impede que inativos sejam levados na replicação para o próximo ano.',
    modulosAfetados: 'PlenariasView',
    implementacaoCodigo: 'legacyModules.ts :: desativarDocentePlenaria / replicarPlenariaProximoAno',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-19',
    categoria: 'Concursos & Seleções',
    regra: 'Fluxo Completo de 8 Fases (55 Itens) + Lote de Candidatos + Exclusão Segura',
    decisaoAplicada: 'Cada certame possui 8 fases com cartões normativos (objetivo, responsáveis, cronograma, como funciona, documentos, alerta), 55 tarefas detalhadas, importação em lote de candidatos, edição inline de inscrição, Barema Grupos I-IV (4/3/2/1) e exclusão de certames de teste.',
    modulosAfetados: 'ConcursosView',
    implementacaoCodigo: 'legacyModules.ts :: createConcursoFasesTemplate / parseCandidatosEmLista',
    imutavel: 'SIM',
  },
  {
    id: 'DEC-20',
    categoria: 'GEDOC, Patrimônio & Impressão',
    regra: 'GEDOC 18 Espécies, Patrimônio Restrito & Motor de Impressão A4/PDF',
    decisaoAplicada: 'GEDOC gera 18 espécies documentais com verificação IN 26/2022; Patrimônio restringe estritamente bens às unidades Sala 516 e Sala da Chefia SSN; impressão usa iframe isolado com CSS @page A4/paisagem compatível com PDF/impressora.',
    modulosAfetados: 'GedocView, PatrimonioView, PrintEngine',
    implementacaoCodigo: 'sanitizePatrimonioBens / src/utils/printEngine.ts',
    imutavel: 'SIM',
  },
];

export const MASTER_SCHEMA_DICTIONARY: MasterTabSchemaSpec[] = [
  {
    tabName: '00_DASHBOARD_MESTRE',
    dominioFirestore: 'todos_os_10_dominios',
    entidadeTs: 'KPIs & Resumo Executivo (Fórmulas Vivas)',
    chavePrimaria: 'indicador_id',
    chavesEstrangeiras: 'Referências cruzadas para 01, 09, 10, 14, 15, 16, 18, 19, 20, 26, 27, 30, 31, 32, 33, 35, 36, 37',
    protegidaAviso: true,
    descricao: 'Painel executivo central calculado por fórmulas nativas Google Sheets (COUNTA, COUNTIF, COUNTIFS). Não sobrescrever colunas de fórmula.',
    colunas: ['indicador_id', 'modulo', 'indicador', 'valor_formula', 'meta_ou_alerta', 'aba_origem'],
  },
  {
    tabName: '01_SYS_Config_Global',
    dominioFirestore: 'config_cadastros / atividades_acesso',
    entidadeTs: 'semestreAtivo, qtdOptativasPlanejada, semestreStatus, docentesOcultosSemestre, alertasConferidos, accessControl.active*, sheetIds.*',
    chavePrimaria: 'chave',
    chavesEstrangeiras: 'sheetIds.* -> Google Drive/Sheets IDs',
    protegidaAviso: true,
    descricao: 'Parâmetros globais do sistema, semestre ativo (linha 2 sempre semestreAtivo), status de semestres, perfil ativo e todos os 18 IDs do Google Workspace.',
    colunas: ['chave', 'valor', 'tipo', 'dominio_firestore', 'descricao'],
  },
  {
    tabName: '02_SYS_Regras_Decisoes',
    dominioFirestore: 'governanca_sistema',
    entidadeTs: 'SystemDecisionSpec[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: '—',
    protegidaAviso: true,
    descricao: 'Catálogo exaustivo de decisões arquiteturais, regras de negócio, segurança Zero-PII, salvamento, impressão e usabilidade das abas.',
    colunas: ['id', 'categoria', 'regra', 'decisaoAplicada', 'modulosAfetados', 'implementacaoCodigo', 'imutavel'],
  },
  {
    tabName: '03_SYS_Dicionario_Schema',
    dominioFirestore: 'governanca_sistema',
    entidadeTs: 'MasterTabSchemaSpec[]',
    chavePrimaria: 'tabName',
    chavesEstrangeiras: 'dominioFirestore',
    protegidaAviso: true,
    descricao: 'Dicionário relacional completo das 38 abas desta Planilha Mestre para reconstrução, auditoria de migração ou criação de novos sistemas.',
    colunas: ['tabName', 'dominioFirestore', 'entidadeTs', 'chavePrimaria', 'chavesEstrangeiras', 'protegidaAviso', 'descricao', 'colunas_json'],
  },
  {
    tabName: '04_SYS_Aliases_Exclusoes',
    dominioFirestore: 'config_cadastros',
    entidadeTs: 'docenteAliasMap, docentesExcluidos, salasExcluidas, disciplinasExcluidas',
    chavePrimaria: 'registro_id',
    chavesEstrangeiras: 'valor_canonico -> 10_CAD_Docentes.nome | 12_CAD_Disciplinas.codigo | 13_CAD_Salas.id',
    protegidaAviso: false,
    descricao: 'Regras definitivas de unificação de nomes duplicados e exclusões permanentes que impedem retorno na re-sincronização.',
    colunas: ['registro_id', 'tipo', 'chave_origem', 'valor_canonico'],
    enumValidations: [{ colIndex: 1, values: ['ALIAS_DOCENTE', 'DOCENTE_EXCLUIDO', 'SALA_EXCLUIDA', 'DISCIPLINA_EXCLUIDA'] }],
  },
  {
    tabName: '05_SYS_Acessos_Chaves',
    dominioFirestore: 'atividades_acesso',
    entidadeTs: 'AccessKeyRecord[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'certameId -> 32_CONC_Certames.id',
    protegidaAviso: true,
    descricao: 'Chaves de acesso RBAC (apenas salt + hashHex SHA-256, zero segredo em texto claro) e janelas de validade por perfil.',
    colunas: ['id', 'label', 'role', 'salt', 'hashHex', 'certameId', 'validFrom', 'validTo', 'createdAt', 'revoked'],
    enumValidations: [{ colIndex: 2, values: ['departamento', 'comissao_planejamento', 'banca_temporaria', 'docente_respondente'] }],
  },
  {
    tabName: '06_SYS_Auditoria_Logs',
    dominioFirestore: 'mapa_producao / atividades_acesso',
    entidadeTs: 'AuditLogEntry[] + WorkflowActivityLog[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'modulo -> ModuloHubId',
    protegidaAviso: false,
    descricao: 'Trilha unificada de auditoria do Mapa de Produção e log de atividades operacionais da plataforma.',
    colunas: ['id', 'origem_log', 'timestamp', 'ator_ou_usuario', 'aba_ou_regra', 'operacao_ou_modulo', 'linha', 'campo', 'valorAntigo', 'valorNovo_ou_detalhe'],
  },
  {
    tabName: '07_SYS_Automacoes_Links',
    dominioFirestore: 'sei_scdp / colegiado_links',
    entidadeTs: 'WorkflowAutomationRule[] + APPS_SCRIPT_REGISTRY + SistemasUffLink[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'sheetIdKey -> 01_SYS_Config_Global.chave',
    protegidaAviso: false,
    descricao: 'Regras de automação interna, registro oficial dos 13 Web Apps Google Apps Script (/exec) e catálogo alfabético de Sistemas UFF.',
    colunas: ['id', 'categoria', 'nome_ou_titulo', 'modulo_ou_cat', 'gatilho_ou_freq', 'acao_ou_desc', 'url_ou_origem', 'destino_ou_sheetKey', 'ativa_ou_status', 'execucoes', 'ultimaExecucao', 'extra_json'],
  },
  {
    tabName: '08_SYS_Manuais_Vivos',
    dominioFirestore: 'colegiado_links',
    entidadeTs: 'LivingManualSection[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'moduloDestino -> ModuloHubId',
    protegidaAviso: false,
    descricao: 'Manuais operacionais vivos gerados/mantidos por módulo com passos, público-alvo, regras de semestre .2 e indicador vivo.',
    colunas: ['id', 'codigo', 'titulo', 'categoria', 'publicoAlvo', 'versao', 'atualizadoEm', 'moduloDestino', 'resumo', 'regrasSemestre2', 'indicadorVivo', 'passos_json'],
  },
  {
    tabName: '09_SYS_Checklists',
    dominioFirestore: 'sei_scdp',
    entidadeTs: 'ChecklistItem[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'manualId -> 08_SYS_Manuais_Vivos.id; automacaoVinculada -> 07_SYS_Automacoes_Links.id',
    protegidaAviso: false,
    descricao: 'Checklist operacional interdepartamental com prioridade, setor, responsável, prazo e status de conclusão.',
    colunas: ['id', 'manualId', 'titulo', 'descricao', 'setor', 'responsavel', 'prazo', 'prioridade', 'concluido', 'concluidoEm', 'concluidoPor', 'moduloDestino', 'automacaoVinculada'],
    enumValidations: [{ colIndex: 7, values: ['critica', 'alta', 'media'] }],
  },
  {
    tabName: '10_CAD_Docentes',
    dominioFirestore: 'config_cadastros',
    entidadeTs: 'DocenteRegistro[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: '—',
    protegidaAviso: false,
    descricao: 'Cadastro mestre único de docentes efetivos e substitutos (Política Zero-PII: SIAPE omitido).',
    colunas: ['id', 'nome', 'vinculo', 'depto', 'cargoGestao', 'cargoDescricao', 'ativo', 'inativoEm', 'motivoInativacao', 'chMaximaCustom', 'siape_zeropii'],
    enumValidations: [
      { colIndex: 2, values: ['efetivo', 'substituto'] },
      { colIndex: 4, values: ['nenhum', 'chefia', 'direcao', 'coordenacao'] },
      { colIndex: 6, values: ['SIM', 'NAO'] },
    ],
  },
  {
    tabName: '11_CAD_RegrasCH_Membros',
    dominioFirestore: 'config_cadastros / dts_comissoes',
    entidadeTs: 'DocenteRegraCH[] + MembroNaoDocente[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: '—',
    protegidaAviso: false,
    descricao: 'Regras de carga horária máxima semanal por cargo administrativo e cadastro de membros não docentes (Zero-PII).',
    colunas: ['id', 'tipo_registro', 'nome_ou_cargo', 'categoria_ou_chMax', 'orgao_ou_descricao', 'funcaoPadrao', 'matricula_nao_sensivel'],
  },
  {
    tabName: '12_CAD_Disciplinas',
    dominioFirestore: 'config_cadastros',
    entidadeTs: 'DisciplinaCatalogo[]',
    chavePrimaria: 'codigo',
    chavesEstrangeiras: '—',
    protegidaAviso: false,
    descricao: 'Catálogo completo de disciplinas obrigatórias, optativas, estágio, externas, eventos e códigos TCC ocultos.',
    colunas: ['codigo', 'nome', 'chSemanal', 'tipo', 'periodoSugerido', 'enfase'],
    enumValidations: [{ colIndex: 3, values: ['obrigatoria', 'optativa', 'estagio', 'tcc', 'externa', 'evento'] }],
  },
  {
    tabName: '13_CAD_Salas',
    dominioFirestore: 'config_cadastros',
    entidadeTs: 'SalaRegistro[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: '—',
    protegidaAviso: false,
    descricao: 'Inventário de salas físicas do Bloco E/ESS (incl. Sala 303 com 55 lugares e Espaço Avançado modulável 20/60/80).',
    colunas: ['id', 'codigo', 'nome', 'bloco', 'capacidade', 'arCondicionado', 'ventilador', 'datashowSom', 'datashowSemHdmi', 'caixaSom', 'modulacaoEspacoAvancado', 'infraResumo', 'observacao'],
  },
  {
    tabName: '14_PLAN_Grade_Aulas',
    dominioFirestore: 'planejamento_grade',
    entidadeTs: 'AlocacaoGrade[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'docenteId -> 10_CAD_Docentes.id; disciplinaCodigo -> 12_CAD_Disciplinas.codigo; salaId -> 13_CAD_Salas.id',
    protegidaAviso: false,
    descricao: 'Grade horária unificada por semestre (apenas Tarde e Noite), vinculando docente, disciplina, turma, dia, horário, sala e previsão de alunos.',
    colunas: ['id', 'semestre', 'docenteId', 'docenteNome', 'disciplinaCodigo', 'disciplinaNome', 'turma', 'dia', 'horario', 'turno', 'chSemanal', 'salaId', 'alunosPrevistos', 'isOptativa', 'periodoCodigo', 'isEvento', 'enfase'],
    enumValidations: [
      { colIndex: 7, values: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] },
      { colIndex: 9, values: ['Tarde', 'Noite'] },
    ],
  },
  {
    tabName: '15_PLAN_Projecoes',
    dominioFirestore: 'planejamento_grade',
    entidadeTs: 'ProjecaoTurma[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'disciplinaCodigo -> 12_CAD_Disciplinas.codigo',
    protegidaAviso: false,
    descricao: 'Projeções de demanda por disciplina/turno com fórmulas automáticas de razão alunos/turma e alerta para >60/>65 alunos.',
    colunas: ['id', 'semestre', 'disciplinaCodigo', 'disciplinaNome', 'turno', 'alunosEstimados', 'turmasPlanejadas', 'media_por_turma_formula', 'alerta_capacidade_formula'],
  },
  {
    tabName: '16_PLAN_Fila_Optativas',
    dominioFirestore: 'planejamento_grade',
    entidadeTs: 'FilaOptativaItem[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'docenteId -> 10_CAD_Docentes.id; disciplinaCodigo -> 12_CAD_Disciplinas.codigo',
    protegidaAviso: false,
    descricao: 'Ordem da fila rotativa de oferta de disciplinas optativas (códigos por inicial do docente).',
    colunas: ['id', 'ordem', 'docenteId', 'docenteNome', 'disciplinaCodigo', 'disciplinaNome', 'turnoPreferencial', 'semestreAlvo', 'turmaCodigo', 'historicoPrioridade', 'status', 'observacao'],
    enumValidations: [{ colIndex: 10, values: ['na_fila', 'ofertada', 'adiada'] }],
  },
  {
    tabName: '17_PLAN_Criterios_Optativas',
    dominioFirestore: 'config_cadastros',
    entidadeTs: 'OptativaCriterio[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: '—',
    protegidaAviso: false,
    descricao: 'Critérios normativos vigentes e minutas de gestão da Fila de Optativas do SSN.',
    colunas: ['id', 'codigo', 'categoria', 'titulo', 'descricao', 'ativo'],
  },
  {
    tabName: '18_PLAN_Afastamentos',
    dominioFirestore: 'planejamento_grade',
    entidadeTs: 'AfastamentoRegistro[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'docenteNome -> 10_CAD_Docentes.nome',
    protegidaAviso: false,
    descricao: 'Registro de afastamentos e licenças docentes integrados ao planejamento acadêmico e formulário.',
    colunas: ['id', 'docenteNome', 'ano', 'tipo', 'inicio', 'termino', 'plenaria', 'instituicao', 'status'],
    enumValidations: [{ colIndex: 8, values: ['Ativo', 'Programado', 'Concluído', 'Cancelado'] }],
  },
  {
    tabName: '19_PLAN_SCDP',
    dominioFirestore: 'sei_scdp',
    entidadeTs: 'ScdpRegistro[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'docenteNome -> 10_CAD_Docentes.nome; numeroSei -> 26_ADM_Processos_SEI.numero',
    protegidaAviso: false,
    descricao: 'Controle de PCDPs, prorrogações, diárias/passagens e prazos de prestação de contas (ordenado decrescente por PCDP).',
    colunas: ['id', 'docenteNome', 'tipo', 'inicio', 'termino', 'pcdp', 'numeroSei', 'local', 'instituicao', 'pendencia', 'status', 'enviarDoc', 'usufruida', 'observacoes', 'prazo', 'prazoProrrogacao', 'docForaPadrao', 'docForaPadraoMotivo'],
    enumValidations: [{ colIndex: 10, values: ['Em análise', 'Pendente', 'Concluído', 'Cancelado'] }],
  },
  {
    tabName: '20_MAPA_Respostas_Form',
    dominioFirestore: 'mapa_producao',
    entidadeTs: 'FormRespostaMapa[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'docenteId -> 10_CAD_Docentes.id',
    protegidaAviso: false,
    descricao: 'Respostas completas enviadas pelo Formulário Público de Planejamento Docente (Zero-PII: emailPessoal omitido; arrays estruturados em JSON).',
    colunas: [
      'id', 'semestre', 'docenteId', 'docenteNome', 'emailInstitucional', 'irregularidadeEmail', 'submissaoTardia',
      'isSubstituto', 'substitutoNome', 'cargoTipo', 'cargoFuncao', 'cargoOutro', 'licencaProxSem', 'dispensaMotivo',
      'diasPreferenciais_json', 'disciplinasSelecionadas_json', 'interesseOptativa', 'optativaNucleo', 'optativaOutro',
      'optativaTema', 'optativaTurno', 'orientacaoVagas', 'orientacaoJustificativa', 'orientacaoAtuaisGrad', 'orientacaoAtuaisPos',
      'orientacaoTemas', 'programacaoLicenca', 'licencaModalidade', 'licencaAno', 'licencaEspecificacao',
      'pesquisa_json', 'extensaoTitulo', 'extensaoTipo', 'extensaoCoordenacao_json', 'extensaoPeriodo', 'extensaoExternos_json',
      'extensaoBolsistasQtd', 'extensaoBolsistasNomes', 'sugestaoTexto', 'observacoes', 'enviadoEm', 'origem',
    ],
  },
  {
    tabName: '21_MAPA_Entregas_Validacoes',
    dominioFirestore: 'mapa_producao',
    entidadeTs: 'MapaEntregaValidacao[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'docenteNome -> 10_CAD_Docentes.nome',
    protegidaAviso: false,
    descricao: 'Log consolidado de entregas (Formulário vs Validação Manual) para apuração de entregues vs pendentes por semestre.',
    colunas: ['id', 'semestre', 'docenteNome', 'origem', 'cargo', 'cargoFuncao', 'cargoOutro', 'licencaProxSemestre', 'dataRegistro'],
  },
  {
    tabName: '22_MAPA_Optativas',
    dominioFirestore: 'mapa_producao',
    entidadeTs: 'MapaOptativaRegistro[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'docente -> 10_CAD_Docentes.nome',
    protegidaAviso: false,
    descricao: 'Intenções e confirmações de oferta de disciplinas optativas coletadas no Mapa de Produção.',
    colunas: ['id', 'semestre', 'docente', 'nucleo', 'outro', 'disciplinaOptativa', 'turno', 'confirmado'],
  },
  {
    tabName: '23_MAPA_Orientacoes',
    dominioFirestore: 'mapa_producao',
    entidadeTs: 'MapaOrientacaoRegistro[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'docente -> 10_CAD_Docentes.nome',
    protegidaAviso: false,
    descricao: 'Disponibilidade de vagas de orientação TCC, quantitativos atuais Graduação/Pós e temas.',
    colunas: ['id', 'semestre', 'docente', 'vagasProximoPeriodo', 'orientandosGraduacao', 'orientandosPos', 'temas', 'justificativa'],
  },
  {
    tabName: '24_MAPA_Pesquisa_Extensao',
    dominioFirestore: 'mapa_producao',
    entidadeTs: 'MapaPesquisaProjeto[] + MapaExtensaoAcao[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: '—',
    protegidaAviso: false,
    descricao: 'Base relacional unificada de projetos/grupos de Pesquisa e ações de Extensão declarados pelos docentes.',
    colunas: ['id', 'categoria_pe', 'semestre', 'subtipo_ou_modalidade', 'titulo_ou_nucleo', 'membros_ou_coord_json', 'docentesExternos_json', 'linhas_ou_periodo', 'possuiBolsistas', 'tipoBolsa', 'grupoVisualId'],
    enumValidations: [{ colIndex: 1, values: ['PESQUISA', 'EXTENSAO'] }],
  },
  {
    tabName: '25_MAPA_Licencas_Sugestoes',
    dominioFirestore: 'mapa_producao',
    entidadeTs: 'MapaLicencaRegistro[] + MapaSugestaoRegistro[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'docente -> 10_CAD_Docentes.nome',
    protegidaAviso: false,
    descricao: 'Registro de intenções de licença (exceto semestres .2) e sugestões pedagógicas/administrativas.',
    colunas: ['id', 'tipo_ls', 'semestre', 'docente', 'modalidade', 'ano', 'especificacao_ou_sugestao'],
    enumValidations: [{ colIndex: 1, values: ['LICENCA', 'SUGESTAO'] }],
  },
  {
    tabName: '26_ADM_Processos_SEI',
    dominioFirestore: 'sei_scdp',
    entidadeTs: 'SeiProcesso[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: '—',
    protegidaAviso: false,
    descricao: 'Controle integral de processos SEI do SSN, vistos, ciências, despachos, histórico de tramitação e arquivamento lógico.',
    colunas: ['id', 'numero', 'assunto', 'interessado', 'dataEntrada', 'unidade', 'descricao', 'situacao', 'pendencia', 'unidadeEncaminhar', 'unidadeOrigem', 'vistoSSN', 'cienciaChefia', 'cienciaInteressado', 'encaminhado', 'dataEncaminhamento', 'arquivado', 'dataArquivamento', 'observacoes', 'historico_json'],
    enumValidations: [{ colIndex: 7, values: ['Para encaminhar', 'Concluir após ciência do Interessado', 'Em andamento', 'Concluído'] }],
  },
  {
    tabName: '27_ADM_DTS_Comissoes',
    dominioFirestore: 'dts_comissoes',
    entidadeTs: 'DtsPublicacaoRegistro[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: '—',
    protegidaAviso: false,
    descricao: 'Determinações de Serviço (DTSs) e comissões com controle EM CONSTRUÇÃO / ENVIADA / PUBLICADA e ordenação original.',
    colunas: ['id', 'dts', 'assunto', 'interessado', 'membros', 'controle', 'tipo', 'numero', 'data', 'ordemRegistro'],
    enumValidations: [{ colIndex: 5, values: ['EM CONSTRUÇÃO', 'ENVIADA', 'PUBLICADA'] }],
  },
  {
    tabName: '28_COL_Plenarias_Presencas',
    dominioFirestore: 'plenarias_ssn',
    entidadeTs: 'Record<string, PlenariaAno>',
    chavePrimaria: 'registro_ano_docente',
    chavesEstrangeiras: 'nome -> 10_CAD_Docentes.nome',
    protegidaAviso: false,
    descricao: 'Controle anual de presença em Plenárias SSN com datas por exercício, justificativas e metadados de desligamento/inativação.',
    colunas: ['registro_ano_docente', 'ano', 'datas_ano_json', 'nome', 'substituto', 'inativoEm', 'inativoDesdeData', 'motivoInativacao', 'presencas_json', 'resumo_presencas'],
  },
  {
    tabName: '29_COL_Plenarias_Preparacao',
    dominioFirestore: 'plenarias_ssn',
    entidadeTs: 'PlenariaReuniaoPreparacao[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'ano -> 28_COL_Plenarias_Presencas.ano',
    protegidaAviso: false,
    descricao: 'Preparação de reuniões plenárias ordinárias e extraordinárias (pauta, chamada, pasta Drive e anexos/pareceres).',
    colunas: ['id', 'ano', 'tipo', 'numero', 'dataIso', 'pastaDrive', 'chamadaTipo', 'pautaTexto', 'documentosAnexos_json'],
  },
  {
    tabName: '30_COL_Ementas',
    dominioFirestore: 'colegiado_links',
    entidadeTs: 'EmentaRegistro[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'coddisc -> 12_CAD_Disciplinas.codigo; docente -> 10_CAD_Docentes.nome',
    protegidaAviso: false,
    descricao: 'Controle semestral de entrega de ementas por turma e aderência ao modelo padrão SSN.',
    colunas: ['id', 'semestre', 'turma', 'docente', 'coddisc', 'nomedisc', 'enviou', 'modelo'],
    enumValidations: [
      { colIndex: 6, values: ['Sim', 'Não'] },
      { colIndex: 7, values: ['Sim', 'Não'] },
    ],
  },
  {
    tabName: '31_COL_Funcional',
    dominioFirestore: 'colegiado_links',
    entidadeTs: 'FuncionalRegistro[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'nome -> 10_CAD_Docentes.nome',
    protegidaAviso: false,
    descricao: 'Acompanhamento funcional de progressões e promoções dos docentes efetivos (nível, interstício MM/AAAA e vencimento).',
    colunas: ['id', 'nome', 'nivelAtual', 'proximoNivel', 'ultimaProgr', 'proximaProgr', 'vencimento'],
    enumValidations: [{ colIndex: 6, values: ['EM ANDAMENTO', 'VENCIDA', 'TETO'] }],
  },
  {
    tabName: '32_CONC_Certames',
    dominioFirestore: 'concursos_selecoes',
    entidadeTs: 'ConcursoCertame (Metadados & Pesos)',
    chavePrimaria: 'id',
    chavesEstrangeiras: 'processoSei -> 26_ADM_Processos_SEI.numero',
    protegidaAviso: false,
    descricao: 'Cadastro mestre dos certames (efetivo/substituto), locais de prova, e-mails, vagas e pesos da prova escrita, didática e barema.',
    colunas: ['id', 'edital', 'processoSei', 'modalidade', 'area', 'unidade', 'datasPeriodo', 'dataInicio', 'dataFim', 'localGeral', 'salaEscrita', 'salaDidatica', 'salaBanca', 'emailSsn', 'emailCpd', 'vagas', 'pesoPe', 'pesoDi', 'pesoTi', 'pesoTiG1', 'pesoTiG2', 'pesoTiG3', 'pesoTiG4', 'parametersConfirmed', 'noOccurrences', 'atualizadoEm'],
  },
  {
    tabName: '33_CONC_Fases_Checklist',
    dominioFirestore: 'concursos_selecoes',
    entidadeTs: 'ConcursoFaseData[] & ConcursoFaseItem[]',
    chavePrimaria: 'certame_fase_item_id',
    chavesEstrangeiras: 'certame_id -> 32_CONC_Certames.id',
    protegidaAviso: false,
    descricao: 'Cronograma integral das 8 fases e 55 tarefas operacionais dos concursos/seleções com papéis (Chefia/Secretaria/Banca/Fiscal) e textos explicativos.',
    colunas: ['certame_fase_item_id', 'certame_id', 'fase_id', 'fase_ordem', 'fase_titulo', 'fase_subtitulo', 'fase_descricao', 'fase_waived', 'item_id', 'item_titulo', 'item_detalhe', 'item_papel', 'item_concluido', 'item_prazo', 'item_obs', 'fase_explainer_json'],
  },
  {
    tabName: '34_CONC_Candidatos_Barema',
    dominioFirestore: 'concursos_selecoes',
    entidadeTs: 'ConcursoCandidato[] + ConcursoBaremaRow[] + ConcursoOcorrencia[]',
    chavePrimaria: 'chave_unica',
    chavesEstrangeiras: 'certame_id -> 32_CONC_Certames.id',
    protegidaAviso: false,
    descricao: 'Candidatos inscritos, notas de prova escrita/didática/títulos, pontuação Barema Grupos I-IV, fórmula ao vivo de Média Ponderada e ocorrências do certame.',
    colunas: ['certame_id', 'tipo_registro', 'registro_id', 'nome_ou_fase', 'inscricao_ou_datahora', 'situacao_ou_resp', 'nPe', 'nDi', 'nTi', 'barema_g1', 'barema_g2', 'barema_g3', 'barema_g4', 'media_ponderada_formula', 'recursoPe', 'obs_ou_descricao'],
    enumValidations: [{ colIndex: 1, values: ['CANDIDATO_BAREMA', 'OCORRENCIA'] }],
  },
  {
    tabName: '35_DOC_Gedoc_Documentos',
    dominioFirestore: 'gedoc_patrimonio',
    entidadeTs: 'GedocDocumentoSalvo[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: '—',
    protegidaAviso: false,
    descricao: 'Acervo de documentos oficiais gerados no GEDOC (18 espécies documentais, campos customizados e listas em JSON).',
    colunas: ['id', 'especie', 'numero', 'data', 'assunto', 'finalidade', 'orientacao', 'duasColunas', 'atualizadoEm', 'campos_json', 'itensLista_json', 'colunasNotas_json'],
  },
  {
    tabName: '36_PAT_Bens_Patrimoniais',
    dominioFirestore: 'gedoc_patrimonio',
    entidadeTs: 'PatrimonioBem[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: '—',
    protegidaAviso: false,
    descricao: 'Inventário patrimonial permanente restrito estritamente às salas oficiais Sala 516 e Sala da Chefia SSN.',
    colunas: ['id', 'tombamento', 'descricao', 'local', 'estadoConservacao', 'observacao'],
    enumValidations: [
      { colIndex: 3, values: ['Sala 516', 'Sala da Chefia SSN'] },
      { colIndex: 4, values: ['Normal', 'Atenção', 'Quebrado'] },
    ],
  },
  {
    tabName: '37_PAT_Lista_Compras',
    dominioFirestore: 'gedoc_patrimonio',
    entidadeTs: 'PatrimonioCompra[]',
    chavePrimaria: 'id',
    chavesEstrangeiras: '—',
    protegidaAviso: false,
    descricao: 'Planejamento anual de compras e controle de entregas de materiais para o SSN.',
    colunas: ['id', 'ano', 'item', 'unidade', 'qtdSolicitada', 'qtdRecebida', 'statusEntrega', 'observacao'],
    enumValidations: [{ colIndex: 6, values: ['Pendente', 'Parcial', 'Completo'] }],
  },
];

function boolPt(v: boolean | undefined): 'SIM' | 'NAO' {
  return v ? 'SIM' : 'NAO';
}

function parseBoolPt(raw: string | undefined, fallback = false): boolean {
  const clean = String(raw ?? '').trim().toUpperCase();
  if (!clean) return fallback;
  return clean === 'SIM' || clean === 'TRUE' || clean === '1' || clean === 'S';
}

function numOrUndefined(raw: string | undefined): number | undefined {
  const clean = String(raw ?? '').trim().replace(',', '.');
  if (!clean) return undefined;
  const n = Number(clean);
  return Number.isFinite(n) ? n : undefined;
}

function numOrZero(raw: string | undefined): number {
  const n = numOrUndefined(raw);
  return n !== undefined ? n : 0;
}

function str(raw: unknown): string {
  return raw === null || raw === undefined ? '' : String(raw);
}

const SEMICOLON_FORMULA_LOCALE_RE =
  /^(pt|es|fr|de|it|nl|pl|ru|cs|da|fi|hu|nb|no|sv|tr|uk|el)/i;

/**
 * Converte separadores de argumento `,` para `;` fora de strings literais ("...")
 * e nomes de abas ('...') quando a planilha no Google Sheets usa locale pt_BR ou similar.
 */
export function localizeFormulaForSpreadsheetLocale(
  formula: string,
  locale = 'en_US'
): string {
  const text = String(formula ?? '');
  if (!text.startsWith('=')) return text;
  if (!SEMICOLON_FORMULA_LOCALE_RE.test(String(locale || '').trim())) {
    return text;
  }

  let out = '';
  let inDoubleQuote = false;
  let inSingleQuote = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
      out += ch;
    } else if (ch === "'" && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === ',' && !inDoubleQuote && !inSingleQuote) {
      out += ';';
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Escapa valores de texto do usuário quando enviados com `valueInputOption=USER_ENTERED`
 * para que strings que comecem por `=`, `+`, `@` ou `-` não-numérico não virem fórmulas acidentais,
 * respeita o limite de 50.000 chars do Google Sheets e adapta separadores de fórmula ao locale.
 */
export function sanitizeCellForSheetsUserEntered(
  cell: string | number | boolean,
  isIntentionalFormula = false,
  locale = 'en_US'
): string | number | boolean {
  if (typeof cell === 'number' || typeof cell === 'boolean') return cell;
  let text = String(cell ?? '');
  if (text.length > 49500) {
    text = `${text.slice(0, 49485)}…[truncado]`;
  }
  if (isIntentionalFormula && text.startsWith('=')) {
    return localizeFormulaForSpreadsheetLocale(text, locale);
  }
  if (/^[=+@]/.test(text)) {
    return `'${text}`;
  }
  if (text.startsWith('-') && Number.isNaN(Number(text))) {
    return `'${text}`;
  }
  return text;
}

/**
 * Gera todas as 38 abas relacionais da Planilha Google Mestre a partir de UnifiedOperationsState.
 * Garante conformidade Zero-PII (remove siape e emailPessoal) e inclui fórmulas nativas EN-US no Dashboard,
 * Projeções e Concursos.
 */
export function serializeMasterDatabaseTabs(
  state: UnifiedOperationsState
): Record<MasterSheetTabName, string[][]> {
  const nowIso = new Date().toISOString();

  // 00_DASHBOARD_MESTRE (fórmulas EN-US apontando para as abas exatas)
  const dashboardRows: string[][] = [
    ['indicador_id', 'modulo', 'indicador', 'valor_formula', 'meta_ou_alerta', 'aba_origem'],
    ['KPI-01', 'Configuração Global', 'Semestre Letivo Ativo', "='01_SYS_Config_Global'!B2", 'Referência de toda a Grade e Mapa', '01_SYS_Config_Global'],
    ['KPI-02', 'Docentes (Zero-PII)', 'Total de Docentes Cadastrados', "=COUNTA('10_CAD_Docentes'!A2:A)", 'Efetivos + Substitutos (sem SIAPE em nuvem)', '10_CAD_Docentes'],
    ['KPI-03', 'Docentes (Zero-PII)', 'Docentes Ativos', "=COUNTIF('10_CAD_Docentes'!G2:G,\"SIM\")", 'Elegíveis em operação no departamento', '10_CAD_Docentes'],
    ['KPI-04', 'Docentes (Zero-PII)', 'Efetivos Ativos', "=COUNTIFS('10_CAD_Docentes'!C2:C,\"efetivo\",'10_CAD_Docentes'!G2:G,\"SIM\")", 'Base de respondentes fixos do Formulário', '10_CAD_Docentes'],
    ['KPI-05', 'Docentes (Zero-PII)', 'Substitutos Ativos', "=COUNTIFS('10_CAD_Docentes'!C2:C,\"substituto\",'10_CAD_Docentes'!G2:G,\"SIM\")", 'Excluídos do dropdown fixo de efetivos', '10_CAD_Docentes'],
    ['KPI-06', 'Catálogo & Infra', 'Disciplinas no Catálogo', "=COUNTA('12_CAD_Disciplinas'!A2:A)", 'Inclui TCC oculto (SSN00303/304/305)', '12_CAD_Disciplinas'],
    ['KPI-07', 'Catálogo & Infra', 'Salas Físicas Cadastradas (Bloco E / ESS)', "=COUNTA('13_CAD_Salas'!A2:A)", 'Inclui Sala 303 (55 lug.) e Espaço Avançado', '13_CAD_Salas'],
    ['KPI-08', 'Planejamento & Grade', 'Alocações Totais na Grade (Histórico)', "=COUNTA('14_PLAN_Grade_Aulas'!A2:A)", 'Turnos exclusivos Tarde (14-18) e Noite (18-22)', '14_PLAN_Grade_Aulas'],
    ['KPI-09', 'Planejamento & Grade', 'Alocações no Semestre Ativo', "=COUNTIF('14_PLAN_Grade_Aulas'!B2:B,'01_SYS_Config_Global'!B2)", 'Turmas vinculadas ao semestre vigente', '14_PLAN_Grade_Aulas'],
    ['KPI-10', 'Planejamento & Grade', 'Projeções Críticas (>65 alunos/turma)', "=COUNTIF('15_PLAN_Projecoes'!I2:I,\"CRITICO*\")", 'Avaliar abertura de 2ª turma na Coordenação', '15_PLAN_Projecoes'],
    ['KPI-11', 'Planejamento & Grade', 'Docentes na Fila de Optativas (na_fila)', "=COUNTIF('16_PLAN_Fila_Optativas'!K2:K,\"na_fila\")", 'Prioridade rotativa por participação anterior', '16_PLAN_Fila_Optativas'],
    ['KPI-12', 'Afastamentos & SCDP', 'Afastamentos Ativos', "=COUNTIF('18_PLAN_Afastamentos'!I2:I,\"Ativo\")", 'Cruzado automaticamente com Mapa e Grade', '18_PLAN_Afastamentos'],
    ['KPI-13', 'Afastamentos & SCDP', 'Processos SCDP Pendentes', "=COUNTIF('19_PLAN_SCDP'!K2:K,\"Pendente\")", 'Monitoramento de prestação de contas e prazos', '19_PLAN_SCDP'],
    ['KPI-14', 'Mapa & Formulário', 'Respostas de Formulário (Total Geral)', "=COUNTA('20_MAPA_Respostas_Form'!A2:A)", 'Submissões persistidas sem e-mail pessoal', '20_MAPA_Respostas_Form'],
    ['KPI-15', 'Mapa & Formulário', 'Respostas no Semestre Ativo', "=COUNTIF('20_MAPA_Respostas_Form'!B2:B,'01_SYS_Config_Global'!B2)", 'Comparar com total de efetivos ativos', '20_MAPA_Respostas_Form'],
    ['KPI-16', 'Processos SEI', 'Processos SEI em Aberto (Não Arquivados)', "=COUNTIFS('26_ADM_Processos_SEI'!H2:H,\"<>Concluído\",'26_ADM_Processos_SEI'!Q2:Q,\"NAO\")", 'Demanda ativa na Secretaria e Chefia', '26_ADM_Processos_SEI'],
    ['KPI-17', 'DTS & Comissões', 'DTSs EM CONSTRUÇÃO', "=COUNTIF('27_ADM_DTS_Comissoes'!F2:F,\"EM CONSTRUÇÃO\")", 'Aguardando envio/publicação oficial', '27_ADM_DTS_Comissoes'],
    ['KPI-18', 'DTS & Comissões', 'DTSs PUBLICADAS', "=COUNTIF('27_ADM_DTS_Comissoes'!F2:F,\"PUBLICADA\")", 'Histórico consolidado de portarias/DTS', '27_ADM_DTS_Comissoes'],
    ['KPI-19', 'Colegiado SSN', 'Ementas Pendentes (Envio = Não)', "=COUNTIF('30_COL_Ementas'!G2:G,\"Não\")", 'Cobrança semestral junto aos docentes', '30_COL_Ementas'],
    ['KPI-20', 'Colegiado SSN', 'Progressões Funcionais VENCIDAS', "=COUNTIF('31_COL_Funcional'!G2:G,\"VENCIDA\")", 'Alerta prioritário para abertura de processo', '31_COL_Funcional'],
    ['KPI-21', 'Concursos & Seleções', 'Certames Cadastrados', "=COUNTA('32_CONC_Certames'!A2:A)", 'Multi-certame (Efetivos e Substitutos)', '32_CONC_Certames'],
    ['KPI-22', 'Concursos & Seleções', 'Tarefas de Fases Concluídas (8 Fases)', "=COUNTIF('33_CONC_Fases_Checklist'!M2:M,\"SIM\")&\"/\"&COUNTA('33_CONC_Fases_Checklist'!A2:A)", 'Checklist completo de 55 itens/certame', '33_CONC_Fases_Checklist'],
    ['KPI-23', 'GEDOC & Patrimônio', 'Documentos Oficiais Salvos (GEDOC)', "=COUNTA('35_DOC_Gedoc_Documentos'!A2:A)", '18 espécies documentais com auditoria IN 26/2022', '35_DOC_Gedoc_Documentos'],
    ['KPI-24', 'GEDOC & Patrimônio', 'Bens Patrimoniais Inventariados', "=COUNTA('36_PAT_Bens_Patrimoniais'!A2:A)", 'Restrito a Sala 516 e Sala da Chefia SSN', '36_PAT_Bens_Patrimoniais'],
    ['KPI-25', 'GEDOC & Patrimônio', 'Pedidos de Compra Pendentes', "=COUNTIF('37_PAT_Lista_Compras'!G2:G,\"Pendente\")", 'Aquisições anuais aguardando entrega', '37_PAT_Lista_Compras'],
    ['KPI-26', 'Governança & Rotinas', 'Checklists Vivos Concluídos', "=COUNTIF('09_SYS_Checklists'!I2:I,\"SIM\")&\"/\"&COUNTA('09_SYS_Checklists'!A2:A)", 'Sincronizado com Manuais Vivos e SEI', '09_SYS_Checklists'],
    ['KPI-27', 'Governança & Backup', 'Última Exportação desta Planilha Mestre', nowIso, 'Backup relacional integral (38 abas)', '01_SYS_Config_Global'],
  ];

  // 01_SYS_Config_Global (linha 2 MUST be semestreAtivo para fórmulas '01_SYS_Config_Global'!B2)
  const ac = state.accessControl || DEFAULT_ACCESS_CONTROL_STATE;
  const configRows: string[][] = [
    ['chave', 'valor', 'tipo', 'dominio_firestore', 'descricao'],
    ['semestreAtivo', str(state.semestreAtivo || '2026.2'), 'string', 'config_cadastros', 'Semestre letivo ativo na plataforma (âncora para Dashboard e Grade)'],
    ['qtdOptativasPlanejada', String(state.qtdOptativasPlanejada ?? 7), 'number', 'planejamento_grade', 'Meta semestral de disciplinas optativas ofertadas'],
    ['semestreStatus_json', JSON.stringify(state.semestreStatus || {}), 'json', 'config_cadastros', 'Status de cada semestre (confirmado | rascunho)'],
    ['docentesOcultosSemestre_json', JSON.stringify(state.docentesOcultosSemestre || {}), 'json', 'config_cadastros', 'Lista de docentes ocultos por semestre específico'],
    ['alertasConferidos_json', JSON.stringify(state.alertasConferidos || []), 'json', 'mapa_producao', 'IDs de alertas cruzados marcados como conferidos'],
    ['accessControl_activeRole', str(ac.activeRole || 'departamento'), 'string', 'atividades_acesso', 'Perfil RBAC ativo por padrão'],
    ['accessControl_activeKeyId', str(ac.activeKeyId || ''), 'string', 'atividades_acesso', 'ID da chave de acesso ativa (se houver)'],
    ['accessControl_activeLabel', str(ac.activeLabel || 'Perfil Padrão (Departamento SSN)'), 'string', 'atividades_acesso', 'Rótulo amigável da sessão de acesso'],
    ['masterSchemaVersion', '2026.2-v1', 'string', 'config_cadastros', 'Versão estrutural da Planilha Mestre Única (38 abas)'],
  ];
  const sheetIdEntries: Array<[keyof SheetIdsConfig, string]> = [
    ['masterId', 'ID desta Planilha Google Mestre Única (38 abas)'],
    ['mapaId', 'Planilha Google do Mapa de Produção Docente'],
    ['baseId', 'Planilha Base Integrada do Planejamento'],
    ['filaId', 'Planilha Fila de Optativas'],
    ['afastId', 'Planilha Afastamentos Docentes'],
    ['cadId', 'Planilha Cadastro Auxiliar de Docentes'],
    ['seiId', 'Planilha Controle de Processos SEI'],
    ['scdpId', 'Planilha Controle SCDP'],
    ['dtsId', 'Planilha DTSs & Comissões'],
    ['plenariasId', 'Planilha Presença em Plenárias'],
    ['ementasId', 'Planilha Controle de Ementas'],
    ['funcionalId', 'Planilha Acompanhamento Funcional'],
    ['patrimonioId', 'Planilha Patrimônio & Compras'],
    ['gedocDocentesId', 'Planilha Docentes para GEDOC'],
    ['quadroDocId', 'Google Docs Quadro de Horários'],
    ['ensalamentoDocId', 'Google Docs Ensalamento & Infraestrutura'],
    ['gedocFolderId', 'Pasta Google Drive Gerador de Documentos'],
    ['plenariasFolderId', 'Pasta Google Drive Plenárias SSN'],
  ];
  for (const [k, desc] of sheetIdEntries) {
    configRows.push([`sheetIds.${k}`, str(state.sheetIds?.[k] || ''), 'string', 'config_cadastros', desc]);
  }

  // 02_SYS_Regras_Decisoes
  const decisionsRows: string[][] = [
    ['id', 'categoria', 'regra', 'decisaoAplicada', 'modulosAfetados', 'implementacaoCodigo', 'imutavel'],
    ...SYSTEM_DECISIONS_CATALOG.map((d) => [
      d.id,
      d.categoria,
      d.regra,
      d.decisaoAplicada,
      d.modulosAfetados,
      d.implementacaoCodigo,
      d.imutavel,
    ]),
  ];

  // 03_SYS_Dicionario_Schema
  const schemaRows: string[][] = [
    ['tabName', 'dominioFirestore', 'entidadeTs', 'chavePrimaria', 'chavesEstrangeiras', 'protegidaAviso', 'descricao', 'colunas_json'],
    ...MASTER_SCHEMA_DICTIONARY.map((s) => [
      s.tabName,
      s.dominioFirestore,
      s.entidadeTs,
      s.chavePrimaria,
      s.chavesEstrangeiras,
      boolPt(s.protegidaAviso),
      s.descricao,
      JSON.stringify(s.colunas),
    ]),
  ];

  // 04_SYS_Aliases_Exclusoes
  const aliasesRows: string[][] = [['registro_id', 'tipo', 'chave_origem', 'valor_canonico']];
  let aliasSeq = 1;
  for (const [orig, canonical] of Object.entries(state.docenteAliasMap || {})) {
    aliasesRows.push([`AL-${aliasSeq++}`, 'ALIAS_DOCENTE', orig, canonical]);
  }
  for (const d of state.docentesExcluidos || []) {
    aliasesRows.push([`DE-${aliasSeq++}`, 'DOCENTE_EXCLUIDO', d, '']);
  }
  for (const s of state.salasExcluidas || []) {
    aliasesRows.push([`SE-${aliasSeq++}`, 'SALA_EXCLUIDA', s, '']);
  }
  for (const disc of state.disciplinasExcluidas || []) {
    aliasesRows.push([`CE-${aliasSeq++}`, 'DISCIPLINA_EXCLUIDA', disc, '']);
  }

  // 05_SYS_Acessos_Chaves (zero segredo plano; apenas salt + hashHex SHA-256)
  const keysRows: string[][] = [
    ['id', 'label', 'role', 'salt', 'hashHex', 'certameId', 'validFrom', 'validTo', 'createdAt', 'revoked'],
    ...(ac.keys || []).map((k) => [
      k.id,
      k.label,
      k.role,
      k.salt,
      k.hashHex,
      str(k.certameId),
      str(k.validFrom),
      str(k.validTo),
      k.createdAt,
      boolPt(k.revoked),
    ]),
  ];

  // 06_SYS_Auditoria_Logs
  const auditRows: string[][] = [
    ['id', 'origem_log', 'timestamp', 'ator_ou_usuario', 'aba_ou_regra', 'operacao_ou_modulo', 'linha', 'campo', 'valorAntigo', 'valorNovo_ou_detalhe'],
    ...(state.auditoriaMapa || []).map((a) => [
      a.id,
      'MAPA',
      a.timestamp,
      a.usuario,
      a.aba,
      a.operacao,
      a.linha,
      a.campo,
      a.valorAntigo,
      a.valorNovo,
    ]),
    ...(state.atividadesRecentes || []).map((act) => [
      act.id,
      'PLATAFORMA',
      act.timestamp,
      act.ator,
      act.regra,
      act.modulo,
      '',
      '',
      '',
      act.detalhe,
    ]),
  ];

  // 07_SYS_Automacoes_Links
  const autoLinksRows: string[][] = [
    ['id', 'categoria', 'nome_ou_titulo', 'modulo_ou_cat', 'gatilho_ou_freq', 'acao_ou_desc', 'url_ou_origem', 'destino_ou_sheetKey', 'ativa_ou_status', 'execucoes', 'ultimaExecucao', 'extra_json'],
    ...(state.automacoes || []).map((au) => [
      au.id,
      'AUTOMACAO',
      au.nome,
      'workflow',
      au.gatilho,
      au.acaoAutomatica,
      au.moduloOrigem,
      au.moduloDestino,
      boolPt(au.ativa),
      String(au.execucoes ?? 0),
      str(au.ultimaExecucao),
      '',
    ]),
    ...APPS_SCRIPT_REGISTRY.map((ep) => [
      ep.id,
      'APPS_SCRIPT',
      ep.nome,
      ep.modulo,
      ep.sheetIdValor || '',
      ep.escopo,
      ep.execUrl,
      str(ep.sheetIdKey),
      'ATIVO',
      '0',
      '',
      JSON.stringify({ relatedSheetKeys: ep.relatedSheetKeys || [] }),
    ]),
    ...(state.sistemasUffLinks || []).map((lnk) => [
      lnk.id,
      'SISTEMA_UFF',
      lnk.titulo,
      lnk.cat,
      lnk.freq,
      lnk.desc,
      lnk.link,
      lnk.fa,
      lnk.status,
      '0',
      '',
      '',
    ]),
  ];

  // 08_SYS_Manuais_Vivos
  const manuaisRows: string[][] = [
    ['id', 'codigo', 'titulo', 'categoria', 'publicoAlvo', 'versao', 'atualizadoEm', 'moduloDestino', 'resumo', 'regrasSemestre2', 'indicadorVivo', 'passos_json'],
    ...(state.manuaisVivos || []).map((m) => [
      m.id,
      m.codigo,
      m.titulo,
      m.categoria,
      m.publicoAlvo,
      m.versao,
      m.atualizadoEm,
      m.moduloDestino,
      m.resumo,
      str(m.regrasSemestre2),
      str(m.indicadorVivo),
      JSON.stringify(m.passos || []),
    ]),
  ];

  // 09_SYS_Checklists
  const checklistRows: string[][] = [
    ['id', 'manualId', 'titulo', 'descricao', 'setor', 'responsavel', 'prazo', 'prioridade', 'concluido', 'concluidoEm', 'concluidoPor', 'moduloDestino', 'automacaoVinculada'],
    ...(state.checklists || []).map((c) => [
      c.id,
      c.manualId,
      c.titulo,
      c.descricao,
      c.setor,
      c.responsavel,
      c.prazo,
      c.prioridade,
      boolPt(c.concluido),
      str(c.concluidoEm),
      str(c.concluidoPor),
      c.moduloDestino,
      str(c.automacaoVinculada),
    ]),
  ];

  // 10_CAD_Docentes (Zero-PII: siape sempre omitido)
  const docentesRows: string[][] = [
    ['id', 'nome', 'vinculo', 'depto', 'cargoGestao', 'cargoDescricao', 'ativo', 'inativoEm', 'motivoInativacao', 'chMaximaCustom', 'siape_zeropii'],
    ...(state.docentes || []).map((d) => [
      d.id,
      d.nome,
      d.vinculo,
      d.depto,
      str(d.cargoGestao || 'nenhum'),
      str(d.cargoDescricao),
      boolPt(d.ativo),
      str(d.inativoEm),
      str(d.motivoInativacao),
      d.chMaximaCustom !== undefined ? String(d.chMaximaCustom) : '',
      '',
    ]),
  ];

  // 11_CAD_RegrasCH_Membros (Zero-PII: siape omitido)
  const regrasMembrosRows: string[][] = [
    ['id', 'tipo_registro', 'nome_ou_cargo', 'categoria_ou_chMax', 'orgao_ou_descricao', 'funcaoPadrao', 'matricula_nao_sensivel'],
    ...(state.regrasCH || []).map((r) => [
      r.id,
      'REGRA_CH',
      r.cargo,
      String(r.chMaxima),
      r.descricao,
      '',
      '',
    ]),
    ...(state.membrosNaoDocentes || []).map((m) => [
      m.id,
      'MEMBRO_NAO_DOCENTE',
      m.nome,
      m.categoria,
      str(m.orgao),
      str(m.funcaoPadrao),
      str(m.matricula),
    ]),
  ];

  // 12_CAD_Disciplinas
  const discRows: string[][] = [
    ['codigo', 'nome', 'chSemanal', 'tipo', 'periodoSugerido', 'enfase'],
    ...(state.disciplinasCatalogo || []).map((d) => [
      d.codigo,
      d.nome,
      String(d.chSemanal),
      d.tipo,
      d.periodoSugerido !== undefined ? String(d.periodoSugerido) : '',
      str(d.enfase),
    ]),
  ];

  // 13_CAD_Salas
  const salasRows: string[][] = [
    ['id', 'codigo', 'nome', 'bloco', 'capacidade', 'arCondicionado', 'ventilador', 'datashowSom', 'datashowSemHdmi', 'caixaSom', 'modulacaoEspacoAvancado', 'infraResumo', 'observacao'],
    ...(state.salas || []).map((s) => [
      s.id,
      s.codigo,
      s.nome,
      s.bloco,
      String(s.capacidade),
      boolPt(s.arCondicionado),
      boolPt(s.ventilador),
      boolPt(s.datashowSom),
      boolPt(s.datashowSemHdmi),
      boolPt(s.caixaSom),
      s.modulacaoEspacoAvancado !== undefined ? String(s.modulacaoEspacoAvancado) : '',
      str(s.infraResumo),
      str(s.observacao),
    ]),
  ];

  // 14_PLAN_Grade_Aulas
  const gradeRows: string[][] = [
    ['id', 'semestre', 'docenteId', 'docenteNome', 'disciplinaCodigo', 'disciplinaNome', 'turma', 'dia', 'horario', 'turno', 'chSemanal', 'salaId', 'alunosPrevistos', 'isOptativa', 'periodoCodigo', 'isEvento', 'enfase'],
    ...(state.alocacoesGrade || []).map((a) => [
      a.id,
      a.semestre,
      a.docenteId,
      a.docenteNome,
      a.disciplinaCodigo,
      a.disciplinaNome,
      a.turma,
      a.dia,
      a.horario,
      a.turno,
      String(a.chSemanal),
      a.salaId,
      String(a.alunosPrevistos ?? 0),
      boolPt(a.isOptativa),
      str(a.periodoCodigo),
      boolPt(a.isEvento),
      str(a.enfase),
    ]),
  ];

  // 15_PLAN_Projecoes (com fórmulas EN-US de razão e alerta >60 / >65)
  const projRows: string[][] = [
    ['id', 'semestre', 'disciplinaCodigo', 'disciplinaNome', 'turno', 'alunosEstimados', 'turmasPlanejadas', 'media_por_turma_formula', 'alerta_capacidade_formula'],
    ...(state.projecoes || []).map((p, idx) => {
      const r = idx + 2;
      return [
        p.id,
        p.semestre,
        p.disciplinaCodigo,
        p.disciplinaNome,
        p.turno,
        String(p.alunosEstimados),
        String(p.turmasPlanejadas),
        `=IFERROR(F${r}/MAX(G${r},1),0)`,
        `=IF(H${r}>65,"CRITICO >65/TURMA",IF(H${r}>=60,"ATENCAO >=60/TURMA","OK"))`,
      ];
    }),
  ];

  // 16_PLAN_Fila_Optativas
  const filaRows: string[][] = [
    ['id', 'ordem', 'docenteId', 'docenteNome', 'disciplinaCodigo', 'disciplinaNome', 'turnoPreferencial', 'semestreAlvo', 'turmaCodigo', 'historicoPrioridade', 'status', 'observacao'],
    ...(state.filaOptativas || []).map((f) => [
      f.id,
      String(f.ordem),
      f.docenteId,
      f.docenteNome,
      f.disciplinaCodigo,
      f.disciplinaNome,
      f.turnoPreferencial,
      f.semestreAlvo,
      str(f.turmaCodigo),
      str(f.historicoPrioridade),
      f.status,
      str(f.observacao),
    ]),
  ];

  // 17_PLAN_Criterios_Optativas
  const critRows: string[][] = [
    ['id', 'codigo', 'categoria', 'titulo', 'descricao', 'ativo'],
    ...(state.criteriosOptativas || []).map((c) => [
      c.id,
      c.codigo,
      c.categoria,
      c.titulo,
      c.descricao,
      boolPt(c.ativo),
    ]),
  ];

  // 18_PLAN_Afastamentos
  const afastRows: string[][] = [
    ['id', 'docenteNome', 'ano', 'tipo', 'inicio', 'termino', 'plenaria', 'instituicao', 'status'],
    ...(state.afastamentos || []).map((af) => [
      af.id,
      af.docenteNome,
      String(af.ano),
      af.tipo,
      af.inicio,
      af.termino,
      str(af.plenaria),
      af.instituicao,
      af.status,
    ]),
  ];

  // 19_PLAN_SCDP
  const scdpRows: string[][] = [
    ['id', 'docenteNome', 'tipo', 'inicio', 'termino', 'pcdp', 'numeroSei', 'local', 'instituicao', 'pendencia', 'status', 'enviarDoc', 'usufruida', 'observacoes', 'prazo', 'prazoProrrogacao', 'docForaPadrao', 'docForaPadraoMotivo'],
    ...(state.scdp || []).map((s) => [
      s.id,
      s.docenteNome,
      s.tipo,
      s.inicio,
      s.termino,
      s.pcdp,
      s.numeroSei,
      s.local,
      s.instituicao,
      s.pendencia,
      s.status,
      boolPt(s.enviarDoc),
      boolPt(s.usufruida),
      s.observacoes,
      s.prazo,
      str(s.prazoProrrogacao),
      boolPt(s.docForaPadrao),
      str(s.docForaPadraoMotivo),
    ]),
  ];

  // 20_MAPA_Respostas_Form (Zero-PII: emailPessoal sempre omitido)
  const formRows: string[][] = [
    [
      'id', 'semestre', 'docenteId', 'docenteNome', 'emailInstitucional', 'irregularidadeEmail', 'submissaoTardia',
      'isSubstituto', 'substitutoNome', 'cargoTipo', 'cargoFuncao', 'cargoOutro', 'licencaProxSem', 'dispensaMotivo',
      'diasPreferenciais_json', 'disciplinasSelecionadas_json', 'interesseOptativa', 'optativaNucleo', 'optativaOutro',
      'optativaTema', 'optativaTurno', 'orientacaoVagas', 'orientacaoJustificativa', 'orientacaoAtuaisGrad', 'orientacaoAtuaisPos',
      'orientacaoTemas', 'programacaoLicenca', 'licencaModalidade', 'licencaAno', 'licencaEspecificacao',
      'pesquisa_json', 'extensaoTitulo', 'extensaoTipo', 'extensaoCoordenacao_json', 'extensaoPeriodo', 'extensaoExternos_json',
      'extensaoBolsistasQtd', 'extensaoBolsistasNomes', 'sugestaoTexto', 'observacoes', 'enviadoEm', 'origem',
    ],
    ...(state.respostasFormulario || []).map((r) => [
      r.id,
      r.semestre,
      r.docenteId,
      r.docenteNome,
      str(r.emailInstitucional),
      str(r.irregularidadeEmail),
      boolPt(r.submissaoTardia),
      boolPt(r.isSubstituto),
      str(r.substitutoNome),
      str(r.cargoTipo),
      str(r.cargoFuncao),
      str(r.cargoOutro),
      str(r.licencaProxSem),
      str(r.dispensaMotivo),
      JSON.stringify(r.diasPreferenciais || []),
      JSON.stringify(r.disciplinasSelecionadas || []),
      boolPt(r.interesseOptativa),
      str(r.optativaNucleo),
      str(r.optativaOutro),
      str(r.optativaTema),
      str(r.optativaTurno),
      str(r.orientacaoVagas),
      str(r.orientacaoJustificativa),
      r.orientacaoAtuaisGrad !== undefined ? String(r.orientacaoAtuaisGrad) : '',
      r.orientacaoAtuaisPos !== undefined ? String(r.orientacaoAtuaisPos) : '',
      str(r.orientacaoTemas),
      str(r.programacaoLicenca),
      str(r.licencaModalidade),
      str(r.licencaAno),
      str(r.licencaEspecificacao),
      r.pesquisa ? JSON.stringify(r.pesquisa) : '',
      str(r.extensaoTitulo),
      str(r.extensaoTipo),
      JSON.stringify(r.extensaoCoordenacao || []),
      str(r.extensaoPeriodo),
      JSON.stringify(r.extensaoExternos || []),
      str(r.extensaoBolsistasQtd),
      str(r.extensaoBolsistasNomes),
      str(r.sugestaoTexto),
      str(r.observacoes),
      r.enviadoEm,
      r.origem,
    ]),
  ];

  // 21_MAPA_Entregas_Validacoes
  const entregasRows: string[][] = [
    ['id', 'semestre', 'docenteNome', 'origem', 'cargo', 'cargoFuncao', 'cargoOutro', 'licencaProxSemestre', 'dataRegistro'],
    ...(state.mapaEntregas || []).map((e) => [
      e.id,
      e.semestre,
      e.docenteNome,
      e.origem,
      e.cargo,
      str(e.cargoFuncao),
      str(e.cargoOutro),
      str(e.licencaProxSemestre),
      e.dataRegistro,
    ]),
  ];

  // 22_MAPA_Optativas
  const mapaOptRows: string[][] = [
    ['id', 'semestre', 'docente', 'nucleo', 'outro', 'disciplinaOptativa', 'turno', 'confirmado'],
    ...(state.mapaOptativas || []).map((o) => [
      o.id,
      o.semestre,
      o.docente,
      o.nucleo,
      str(o.outro),
      o.disciplinaOptativa,
      o.turno,
      o.confirmado,
    ]),
  ];

  // 23_MAPA_Orientacoes
  const orientRows: string[][] = [
    ['id', 'semestre', 'docente', 'vagasProximoPeriodo', 'orientandosGraduacao', 'orientandosPos', 'temas', 'justificativa'],
    ...(state.mapaOrientacoes || []).map((o) => [
      o.id,
      o.semestre,
      o.docente,
      o.vagasProximoPeriodo,
      String(o.orientandosGraduacao ?? 0),
      String(o.orientandosPos ?? 0),
      o.temas,
      o.justificativa,
    ]),
  ];

  // 24_MAPA_Pesquisa_Extensao
  const peRows: string[][] = [
    ['id', 'categoria_pe', 'semestre', 'subtipo_ou_modalidade', 'titulo_ou_nucleo', 'membros_ou_coord_json', 'docentesExternos_json', 'linhas_ou_periodo', 'possuiBolsistas', 'tipoBolsa', 'grupoVisualId'],
    ...(state.mapaPesquisas || []).map((p) => [
      p.id,
      'PESQUISA',
      p.semestre,
      str(p.modalidade || 'Grupo / Núcleo'),
      p.nucleoGrupo,
      JSON.stringify(p.pesquisadores || []),
      JSON.stringify(p.docentesExternos || []),
      p.linhasPesquisa,
      p.possuiBolsistas,
      p.tipoBolsa,
      str(p.grupoVisualId),
    ]),
    ...(state.mapaExtensoes || []).map((ex) => [
      ex.id,
      'EXTENSAO',
      ex.semestre,
      ex.tipo,
      ex.tituloAcao,
      JSON.stringify(ex.coordenacao || []),
      JSON.stringify(ex.docentesExternos || []),
      ex.periodoAcao,
      ex.possuiBolsistas,
      ex.tipoBolsa,
      str(ex.grupoVisualId),
    ]),
  ];

  // 25_MAPA_Licencas_Sugestoes
  const lsRows: string[][] = [
    ['id', 'tipo_ls', 'semestre', 'docente', 'modalidade', 'ano', 'especificacao_ou_sugestao'],
    ...(state.mapaLicencas || []).map((l) => [
      l.id,
      'LICENCA',
      l.semestre,
      l.docente,
      l.modalidade,
      l.ano,
      l.especificacao,
    ]),
    ...(state.mapaSugestoes || []).map((s) => [
      s.id,
      'SUGESTAO',
      s.semestre,
      s.docente,
      '',
      '',
      s.sugestao,
    ]),
  ];

  // 26_ADM_Processos_SEI
  const seiRows: string[][] = [
    ['id', 'numero', 'assunto', 'interessado', 'dataEntrada', 'unidade', 'descricao', 'situacao', 'pendencia', 'unidadeEncaminhar', 'unidadeOrigem', 'vistoSSN', 'cienciaChefia', 'cienciaInteressado', 'encaminhado', 'dataEncaminhamento', 'arquivado', 'dataArquivamento', 'observacoes', 'historico_json'],
    ...(state.sei || []).map((p) => [
      String(p.id),
      p.numero,
      p.assunto,
      p.interessado,
      p.dataEntrada,
      p.unidade,
      p.descricao,
      p.situacao,
      p.pendencia,
      p.unidadeEncaminhar,
      p.unidadeOrigem,
      boolPt(p.vistoSSN),
      boolPt(p.cienciaChefia),
      boolPt(p.cienciaInteressado),
      boolPt(p.encaminhado),
      p.dataEncaminhamento,
      boolPt(p.arquivado),
      str(p.dataArquivamento),
      p.observacoes,
      JSON.stringify(p.historico || []),
    ]),
  ];

  // 27_ADM_DTS_Comissoes
  const dtsRows: string[][] = [
    ['id', 'dts', 'assunto', 'interessado', 'membros', 'controle', 'tipo', 'numero', 'data', 'ordemRegistro'],
    ...(state.dtsPublicacoes || []).map((d) => [
      d.id,
      d.dts,
      d.assunto,
      d.interessado,
      d.membros,
      d.controle,
      str(d.tipo),
      str(d.numero),
      str(d.data),
      d.ordemRegistro !== undefined ? String(d.ordemRegistro) : '',
    ]),
  ];

  // 28_COL_Plenarias_Presencas
  const plenRows: string[][] = [
    ['registro_ano_docente', 'ano', 'datas_ano_json', 'nome', 'substituto', 'inativoEm', 'inativoDesdeData', 'motivoInativacao', 'presencas_json', 'resumo_presencas'],
  ];
  for (const [anoKey, plen] of Object.entries(state.plenarias || {})) {
    const datas = plen.datas || [];
    const datasJson = JSON.stringify(datas);
    if (!plen.docentes || plen.docentes.length === 0) {
      plenRows.push([`${anoKey}::__EMPTY_YEAR__`, plen.ano || anoKey, datasJson, '', 'NAO', '', '', '', '{}', '']);
      continue;
    }
    plen.docentes.forEach((docItem, idx) => {
      const presSummary = datas.map((dt) => `${dt}:${docItem.presencas?.[dt] || '-'}`).join(' | ');
      plenRows.push([
        `${anoKey}::${idx + 1}::${docItem.nome}`,
        plen.ano || anoKey,
        datasJson,
        docItem.nome,
        boolPt(docItem.substituto),
        str(docItem.inativoEm),
        str(docItem.inativoDesdeData),
        str(docItem.motivoInativacao),
        JSON.stringify(docItem.presencas || {}),
        presSummary,
      ]);
    });
  }

  // 29_COL_Plenarias_Preparacao
  const prepRows: string[][] = [
    ['id', 'ano', 'tipo', 'numero', 'dataIso', 'pastaDrive', 'chamadaTipo', 'pautaTexto', 'documentosAnexos_json'],
    ...(state.plenariaPreparacoes || []).map((pr) => [
      pr.id,
      pr.ano,
      pr.tipo,
      pr.numero,
      pr.dataIso,
      str(pr.pastaDrive),
      pr.chamadaTipo,
      pr.pautaTexto,
      JSON.stringify(pr.documentosAnexos || []),
    ]),
  ];

  // 30_COL_Ementas
  const emRows: string[][] = [
    ['id', 'semestre', 'turma', 'docente', 'coddisc', 'nomedisc', 'enviou', 'modelo'],
    ...(state.ementas || []).map((em) => [
      em.id,
      em.semestre,
      em.turma,
      em.docente,
      em.coddisc,
      em.nomedisc,
      em.enviou,
      em.modelo,
    ]),
  ];

  // 31_COL_Funcional
  const funcRows: string[][] = [
    ['id', 'nome', 'nivelAtual', 'proximoNivel', 'ultimaProgr', 'proximaProgr', 'vencimento'],
    ...(state.funcional || []).map((f) => [
      f.id,
      f.nome,
      f.nivelAtual,
      f.proximoNivel,
      f.ultimaProgr,
      f.proximaProgr,
      f.vencimento,
    ]),
  ];

  // 32_CONC_Certames, 33_CONC_Fases_Checklist, 34_CONC_Candidatos_Barema
  const certRows: string[][] = [
    ['id', 'edital', 'processoSei', 'modalidade', 'area', 'unidade', 'datasPeriodo', 'dataInicio', 'dataFim', 'localGeral', 'salaEscrita', 'salaDidatica', 'salaBanca', 'emailSsn', 'emailCpd', 'vagas', 'pesoPe', 'pesoDi', 'pesoTi', 'pesoTiG1', 'pesoTiG2', 'pesoTiG3', 'pesoTiG4', 'parametersConfirmed', 'noOccurrences', 'atualizadoEm'],
  ];
  const faseRows: string[][] = [
    ['certame_fase_item_id', 'certame_id', 'fase_id', 'fase_ordem', 'fase_titulo', 'fase_subtitulo', 'fase_descricao', 'fase_waived', 'item_id', 'item_titulo', 'item_detalhe', 'item_papel', 'item_concluido', 'item_prazo', 'item_obs', 'fase_explainer_json'],
  ];
  const candRows: string[][] = [
    ['certame_id', 'tipo_registro', 'registro_id', 'nome_ou_fase', 'inscricao_ou_datahora', 'situacao_ou_resp', 'nPe', 'nDi', 'nTi', 'barema_g1', 'barema_g2', 'barema_g3', 'barema_g4', 'media_ponderada_formula', 'recursoPe', 'obs_ou_descricao'],
  ];

  for (const c of state.concursosCertames || []) {
    certRows.push([
      c.id,
      c.edital,
      c.processoSei,
      c.modalidade,
      c.area,
      str(c.unidade),
      str(c.datasPeriodo),
      str(c.dataInicio),
      str(c.dataFim),
      str(c.localGeral),
      str(c.salaEscrita),
      str(c.salaDidatica),
      str(c.salaBanca),
      str(c.emailSsn),
      str(c.emailCpd),
      String(c.vagas ?? 1),
      String(c.pesoPe ?? 4),
      String(c.pesoDi ?? 3),
      String(c.pesoTi ?? 3),
      c.pesoTiG1 !== undefined ? String(c.pesoTiG1) : '4',
      c.pesoTiG2 !== undefined ? String(c.pesoTiG2) : '3',
      c.pesoTiG3 !== undefined ? String(c.pesoTiG3) : '2',
      c.pesoTiG4 !== undefined ? String(c.pesoTiG4) : '1',
      boolPt(c.parametersConfirmed),
      boolPt(c.noOccurrences),
      c.atualizadoEm,
    ]);

    for (const fase of c.fases || []) {
      const expJson = fase.explainer ? JSON.stringify(fase.explainer) : '';
      if (!fase.itens || fase.itens.length === 0) {
        faseRows.push([
          `${c.id}::${fase.id}::__EMPTY__`,
          c.id,
          fase.id,
          String(fase.ordem),
          fase.titulo,
          str(fase.subtitulo),
          fase.descricao,
          boolPt(fase.waived),
          '',
          '',
          '',
          'Secretaria',
          'NAO',
          '',
          '',
          expJson,
        ]);
      } else {
        for (const it of fase.itens) {
          faseRows.push([
            `${c.id}::${fase.id}::${it.id}`,
            c.id,
            fase.id,
            String(fase.ordem),
            fase.titulo,
            str(fase.subtitulo),
            fase.descricao,
            boolPt(fase.waived),
            it.id,
            it.titulo,
            it.detalhe,
            it.papel,
            boolPt(it.concluido),
            str(it.prazo),
            str(it.obs),
            expJson,
          ]);
        }
      }
    }

    const baremaMap = new Map((c.barema || []).map((b) => [b.candidatoId, b]));
    const handledBarema = new Set<string>();
    for (const cand of c.candidatos || []) {
      const b = baremaMap.get(cand.id);
      if (b) handledBarema.add(cand.id);
      const rowNum = candRows.length + 1;
      candRows.push([
        c.id,
        'CANDIDATO_BAREMA',
        cand.id,
        cand.nome,
        cand.inscricao,
        cand.situacao,
        cand.nPe !== undefined ? String(cand.nPe) : '',
        cand.nDi !== undefined ? String(cand.nDi) : '',
        cand.nTi !== undefined ? String(cand.nTi) : '',
        b ? String(b.g1) : '',
        b ? String(b.g2) : '',
        b ? String(b.g3) : '',
        b ? String(b.g4) : '',
        `=IF(B${rowNum}="CANDIDATO_BAREMA",ROUND((N(G${rowNum})*IFERROR(VLOOKUP(A${rowNum},'32_CONC_Certames'!$A$2:$S$100,17,FALSE),4)+N(H${rowNum})*IFERROR(VLOOKUP(A${rowNum},'32_CONC_Certames'!$A$2:$S$100,18,FALSE),3)+N(I${rowNum})*IFERROR(VLOOKUP(A${rowNum},'32_CONC_Certames'!$A$2:$S$100,19,FALSE),3))/MAX(IFERROR(VLOOKUP(A${rowNum},'32_CONC_Certames'!$A$2:$S$100,17,FALSE)+VLOOKUP(A${rowNum},'32_CONC_Certames'!$A$2:$S$100,18,FALSE)+VLOOKUP(A${rowNum},'32_CONC_Certames'!$A$2:$S$100,19,FALSE),10),1),2),"")`,
        boolPt(cand.recursoPe),
        str(cand.obs),
      ]);
    }
    // Preserva barema órfão caso exista sem candidato correspondente
    for (const b of c.barema || []) {
      if (handledBarema.has(b.candidatoId)) continue;
      candRows.push([
        c.id,
        'CANDIDATO_BAREMA',
        b.candidatoId,
        b.candidatoId,
        '',
        'Inscrito',
        '',
        '',
        '',
        String(b.g1),
        String(b.g2),
        String(b.g3),
        String(b.g4),
        '',
        'NAO',
        'Barema sem registro prévio na lista nominal',
      ]);
    }
    for (const oc of c.ocorrencias || []) {
      candRows.push([
        c.id,
        'OCORRENCIA',
        oc.id,
        oc.fase,
        oc.dataHora,
        oc.responsavel,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        oc.descricao,
      ]);
    }
  }

  // 35_DOC_Gedoc_Documentos
  const gedocRows: string[][] = [
    ['id', 'especie', 'numero', 'data', 'assunto', 'finalidade', 'orientacao', 'duasColunas', 'atualizadoEm', 'campos_json', 'itensLista_json', 'colunasNotas_json'],
    ...(state.gedocDocumentos || []).map((g) => [
      g.id,
      g.especie,
      g.numero,
      g.data,
      g.assunto,
      g.finalidade,
      g.orientacao,
      boolPt(g.duasColunas),
      g.atualizadoEm,
      JSON.stringify(g.campos || {}),
      JSON.stringify(g.itensLista || []),
      g.colunasNotas ? JSON.stringify(g.colunasNotas) : '',
    ]),
  ];

  // 36_PAT_Bens_Patrimoniais
  const bensRows: string[][] = [
    ['id', 'tombamento', 'descricao', 'local', 'estadoConservacao', 'observacao'],
    ...sanitizePatrimonioBens(state.patrimonioBens || []).map((b) => [
      b.id,
      b.tombamento,
      b.descricao,
      b.local,
      b.estadoConservacao,
      b.observacao,
    ]),
  ];

  // 37_PAT_Lista_Compras
  const comprasRows: string[][] = [
    ['id', 'ano', 'item', 'unidade', 'qtdSolicitada', 'qtdRecebida', 'statusEntrega', 'observacao'],
    ...(state.patrimonioCompras || []).map((c) => [
      c.id,
      c.ano,
      c.item,
      c.unidade,
      String(c.qtdSolicitada ?? 0),
      String(c.qtdRecebida ?? 0),
      c.statusEntrega,
      c.observacao,
    ]),
  ];

  return {
    '00_DASHBOARD_MESTRE': dashboardRows,
    '01_SYS_Config_Global': configRows,
    '02_SYS_Regras_Decisoes': decisionsRows,
    '03_SYS_Dicionario_Schema': schemaRows,
    '04_SYS_Aliases_Exclusoes': aliasesRows,
    '05_SYS_Acessos_Chaves': keysRows,
    '06_SYS_Auditoria_Logs': auditRows,
    '07_SYS_Automacoes_Links': autoLinksRows,
    '08_SYS_Manuais_Vivos': manuaisRows,
    '09_SYS_Checklists': checklistRows,
    '10_CAD_Docentes': docentesRows,
    '11_CAD_RegrasCH_Membros': regrasMembrosRows,
    '12_CAD_Disciplinas': discRows,
    '13_CAD_Salas': salasRows,
    '14_PLAN_Grade_Aulas': gradeRows,
    '15_PLAN_Projecoes': projRows,
    '16_PLAN_Fila_Optativas': filaRows,
    '17_PLAN_Criterios_Optativas': critRows,
    '18_PLAN_Afastamentos': afastRows,
    '19_PLAN_SCDP': scdpRows,
    '20_MAPA_Respostas_Form': formRows,
    '21_MAPA_Entregas_Validacoes': entregasRows,
    '22_MAPA_Optativas': mapaOptRows,
    '23_MAPA_Orientacoes': orientRows,
    '24_MAPA_Pesquisa_Extensao': peRows,
    '25_MAPA_Licencas_Sugestoes': lsRows,
    '26_ADM_Processos_SEI': seiRows,
    '27_ADM_DTS_Comissoes': dtsRows,
    '28_COL_Plenarias_Presencas': plenRows,
    '29_COL_Plenarias_Preparacao': prepRows,
    '30_COL_Ementas': emRows,
    '31_COL_Funcional': funcRows,
    '32_CONC_Certames': certRows,
    '33_CONC_Fases_Checklist': faseRows,
    '34_CONC_Candidatos_Barema': candRows,
    '35_DOC_Gedoc_Documentos': gedocRows,
    '36_PAT_Bens_Patrimoniais': bensRows,
    '37_PAT_Lista_Compras': comprasRows,
  };
}

/**
 * Reconstrói integralmente UnifiedOperationsState a partir das matrizes da Planilha Google Mestre.
 * Abas ausentes preservam o valor de fallbackState; abas presentes substituem fielmente a coleção.
 */
export function parseMasterDatabaseTabs(
  rawTabs: Partial<Record<string, string[][]>>,
  fallbackState: UnifiedOperationsState
): UnifiedOperationsState {
  const next: UnifiedOperationsState = {
    ...fallbackState,
    sheetIds: { ...fallbackState.sheetIds },
    accessControl: fallbackState.accessControl
      ? { ...fallbackState.accessControl, keys: [...(fallbackState.accessControl.keys || [])] }
      : { ...DEFAULT_ACCESS_CONTROL_STATE },
  };

  // 01_SYS_Config_Global
  const cfgRows = rawTabs['01_SYS_Config_Global'];
  if (cfgRows && cfgRows.length > 1) {
    const sheetIdsNext: SheetIdsConfig = { ...next.sheetIds };
    const acNext: AccessControlState = {
      activeRole: next.accessControl?.activeRole || 'departamento',
      activeKeyId: next.accessControl?.activeKeyId,
      activeLabel: next.accessControl?.activeLabel,
      keys: next.accessControl?.keys || [],
    };
    for (const row of cfgRows.slice(1)) {
      const k = str(row[0]).trim();
      const v = str(row[1]);
      if (!k) continue;
      if (k === 'semestreAtivo' && v.trim()) next.semestreAtivo = v.trim();
      else if (k === 'qtdOptativasPlanejada') {
        const parsed = numOrUndefined(v);
        if (parsed !== undefined) next.qtdOptativasPlanejada = parsed;
      } else if (k === 'semestreStatus_json') {
        next.semestreStatus = safeJsonParse<Record<string, 'rascunho' | 'confirmado'>>(v, next.semestreStatus || {});
      } else if (k === 'docentesOcultosSemestre_json') {
        next.docentesOcultosSemestre = safeJsonParse<Record<string, string[]>>(v, next.docentesOcultosSemestre || {});
      } else if (k === 'alertasConferidos_json') {
        next.alertasConferidos = safeJsonParse<string[]>(v, next.alertasConferidos || []);
      } else if (k === 'accessControl_activeRole' && v.trim()) {
        acNext.activeRole = v.trim() as AccessRole;
      } else if (k === 'accessControl_activeKeyId') {
        acNext.activeKeyId = v.trim() || undefined;
      } else if (k === 'accessControl_activeLabel') {
        acNext.activeLabel = v.trim() || undefined;
      } else if (k.startsWith('sheetIds.')) {
        const sKey = k.slice('sheetIds.'.length) as keyof SheetIdsConfig;
        sheetIdsNext[sKey] = v.trim();
      }
    }
    next.sheetIds = sheetIdsNext;
    next.accessControl = acNext;
  }

  // 04_SYS_Aliases_Exclusoes
  const aliasRows = rawTabs['04_SYS_Aliases_Exclusoes'];
  if (aliasRows && aliasRows.length >= 1) {
    const aliasMap: Record<string, string> = {};
    const docExc: string[] = [];
    const salaExc: string[] = [];
    const discExc: string[] = [];
    for (const row of aliasRows.slice(1)) {
      const tipo = str(row[1]).trim();
      const chave = str(row[2]).trim();
      const val = str(row[3]).trim();
      if (!tipo || !chave) continue;
      if (tipo === 'ALIAS_DOCENTE' && val) aliasMap[chave] = val;
      else if (tipo === 'DOCENTE_EXCLUIDO') docExc.push(chave);
      else if (tipo === 'SALA_EXCLUIDA') salaExc.push(chave);
      else if (tipo === 'DISCIPLINA_EXCLUIDA') discExc.push(chave);
    }
    next.docenteAliasMap = aliasMap;
    next.docentesExcluidos = docExc;
    next.salasExcluidas = salaExc;
    next.disciplinasExcluidas = discExc;
  }

  // 05_SYS_Acessos_Chaves
  const keysRows = rawTabs['05_SYS_Acessos_Chaves'];
  if (keysRows && keysRows.length >= 1) {
    const keys: AccessKeyRecord[] = [];
    for (const row of keysRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      keys.push({
        id,
        label: str(row[1]),
        role: (str(row[2]).trim() || 'docente_respondente') as AccessRole,
        salt: str(row[3]),
        hashHex: str(row[4]),
        certameId: str(row[5]).trim() || undefined,
        validFrom: str(row[6]).trim() || undefined,
        validTo: str(row[7]).trim() || undefined,
        createdAt: str(row[8]),
        revoked: parseBoolPt(row[9], false),
      });
    }
    next.accessControl = {
      ...(next.accessControl || DEFAULT_ACCESS_CONTROL_STATE),
      keys,
    };
  }

  // 06_SYS_Auditoria_Logs
  const auditRows = rawTabs['06_SYS_Auditoria_Logs'];
  if (auditRows && auditRows.length >= 1) {
    const auditMapa: AuditLogEntry[] = [];
    const acts: WorkflowActivityLog[] = [];
    for (const row of auditRows.slice(1)) {
      const id = str(row[0]).trim();
      const orig = str(row[1]).trim();
      if (!id) continue;
      if (orig === 'MAPA') {
        auditMapa.push({
          id,
          timestamp: str(row[2]),
          usuario: str(row[3]),
          aba: str(row[4]),
          operacao: (str(row[5]).trim() || 'UPDATE') as AuditLogEntry['operacao'],
          linha: str(row[6]),
          campo: str(row[7]),
          valorAntigo: str(row[8]),
          valorNovo: str(row[9]),
        });
      } else if (orig === 'PLATAFORMA') {
        acts.push({
          id,
          timestamp: str(row[2]),
          ator: str(row[3]),
          regra: str(row[4]),
          modulo: (str(row[5]).trim() || 'workspace') as ModuloHubId,
          detalhe: str(row[9]),
        });
      }
    }
    next.auditoriaMapa = auditMapa;
    next.atividadesRecentes = acts;
  }

  // 07_SYS_Automacoes_Links
  const autoRows = rawTabs['07_SYS_Automacoes_Links'];
  if (autoRows && autoRows.length >= 1) {
    const autos: WorkflowAutomationRule[] = [];
    const links: SistemasUffLink[] = [];
    for (const row of autoRows.slice(1)) {
      const id = str(row[0]).trim();
      const cat = str(row[1]).trim();
      if (!id) continue;
      if (cat === 'AUTOMACAO') {
        autos.push({
          id,
          nome: str(row[2]),
          gatilho: str(row[4]),
          acaoAutomatica: str(row[5]),
          moduloOrigem: str(row[6]),
          moduloDestino: str(row[7]),
          ativa: parseBoolPt(row[8], true),
          execucoes: numOrZero(row[9]),
          ultimaExecucao: str(row[10]).trim() || undefined,
        });
      } else if (cat === 'SISTEMA_UFF') {
        links.push({
          id,
          titulo: str(row[2]),
          cat: str(row[3]),
          freq: str(row[4]),
          desc: str(row[5]),
          link: str(row[6]),
          fa: str(row[7]),
          status: (str(row[8]).trim() || 'on') as SistemasUffLink['status'],
        });
      }
    }
    next.automacoes = autos;
    next.sistemasUffLinks = links;
  }

  // 08_SYS_Manuais_Vivos
  const manRows = rawTabs['08_SYS_Manuais_Vivos'];
  if (manRows && manRows.length >= 1) {
    const manuais: LivingManualSection[] = [];
    for (const row of manRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      manuais.push({
        id,
        codigo: str(row[1]),
        titulo: str(row[2]),
        categoria: (str(row[3]).trim() || 'planejamento') as LivingManualSection['categoria'],
        publicoAlvo: (str(row[4]).trim() || 'Docentes e Gestão') as LivingManualSection['publicoAlvo'],
        versao: str(row[5]),
        atualizadoEm: str(row[6]),
        moduloDestino: (str(row[7]).trim() || 'workspace') as ModuloHubId,
        resumo: str(row[8]),
        regrasSemestre2: str(row[9]).trim() || undefined,
        indicadorVivo: str(row[10]).trim() || undefined,
        passos: safeJsonParse<string[]>(row[11], []),
      });
    }
    next.manuaisVivos = manuais;
  }

  // 09_SYS_Checklists
  const chkRows = rawTabs['09_SYS_Checklists'];
  if (chkRows && chkRows.length >= 1) {
    const items: ChecklistItem[] = [];
    for (const row of chkRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      items.push({
        id,
        manualId: str(row[1]),
        titulo: str(row[2]),
        descricao: str(row[3]),
        setor: (str(row[4]).trim() || 'Secretaria SSN') as ChecklistSetor,
        responsavel: str(row[5]),
        prazo: str(row[6]),
        prioridade: (str(row[7]).trim() || 'media') as ChecklistPrioridade,
        concluido: parseBoolPt(row[8], false),
        concluidoEm: str(row[9]).trim() || undefined,
        concluidoPor: str(row[10]).trim() || undefined,
        moduloDestino: (str(row[11]).trim() || 'workspace') as ModuloHubId,
        automacaoVinculada: str(row[12]).trim() || undefined,
      });
    }
    next.checklists = items;
  }

  // 10_CAD_Docentes
  const docRows = rawTabs['10_CAD_Docentes'];
  if (docRows && docRows.length >= 1) {
    const docs: DocenteRegistro[] = [];
    for (const row of docRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      docs.push({
        id,
        nome: str(row[1]),
        vinculo: (str(row[2]).trim() === 'substituto' ? 'substituto' : 'efetivo'),
        depto: str(row[3]) || 'Serviço Social - SSN',
        cargoGestao: (str(row[4]).trim() || 'nenhum') as DocenteRegistro['cargoGestao'],
        cargoDescricao: str(row[5]).trim() || undefined,
        ativo: parseBoolPt(row[6], true),
        inativoEm: str(row[7]).trim() || undefined,
        motivoInativacao: str(row[8]).trim() || undefined,
        chMaximaCustom: numOrUndefined(row[9]),
      });
    }
    next.docentes = ensureUniqueDocentes(docs, next.docenteAliasMap, next.docentesExcluidos);
  }

  // 11_CAD_RegrasCH_Membros
  const rmRows = rawTabs['11_CAD_RegrasCH_Membros'];
  if (rmRows && rmRows.length >= 1) {
    const regras: DocenteRegraCH[] = [];
    const membros: MembroNaoDocente[] = [];
    for (const row of rmRows.slice(1)) {
      const id = str(row[0]).trim();
      const tipo = str(row[1]).trim();
      if (!id) continue;
      if (tipo === 'REGRA_CH') {
        regras.push({
          id,
          cargo: str(row[2]),
          chMaxima: numOrZero(row[3]),
          descricao: str(row[4]),
        });
      } else if (tipo === 'MEMBRO_NAO_DOCENTE') {
        membros.push({
          id,
          nome: str(row[2]),
          categoria: (str(row[3]).trim() || 'Servidor') as MembroNaoDocente['categoria'],
          orgao: str(row[4]).trim() || undefined,
          funcaoPadrao: str(row[5]).trim() || undefined,
          matricula: str(row[6]).trim() || undefined,
        });
      }
    }
    next.regrasCH = regras;
    next.membrosNaoDocentes = membros;
  }

  // 12_CAD_Disciplinas
  const discRows = rawTabs['12_CAD_Disciplinas'];
  if (discRows && discRows.length >= 1) {
    const discs: DisciplinaCatalogo[] = [];
    for (const row of discRows.slice(1)) {
      const codigo = str(row[0]).trim();
      if (!codigo) continue;
      discs.push({
        codigo,
        nome: str(row[1]),
        chSemanal: numOrZero(row[2]) === 2 ? 2 : 4,
        tipo: (str(row[3]).trim() || 'obrigatoria') as DisciplinaCatalogo['tipo'],
        periodoSugerido: numOrUndefined(row[4]),
        enfase: str(row[5]).trim() || undefined,
      });
    }
    next.disciplinasCatalogo = discs;
  }

  // 13_CAD_Salas
  const salaRows = rawTabs['13_CAD_Salas'];
  if (salaRows && salaRows.length >= 1) {
    const salas: SalaRegistro[] = [];
    for (const row of salaRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      const modRaw = numOrUndefined(row[10]);
      salas.push({
        id,
        codigo: str(row[1]),
        nome: str(row[2]),
        bloco: str(row[3]),
        capacidade: numOrZero(row[4]),
        arCondicionado: parseBoolPt(row[5], false),
        ventilador: parseBoolPt(row[6], false),
        datashowSom: parseBoolPt(row[7], false),
        datashowSemHdmi: parseBoolPt(row[8], false),
        caixaSom: parseBoolPt(row[9], false),
        modulacaoEspacoAvancado: modRaw === 20 || modRaw === 60 || modRaw === 80 ? modRaw : undefined,
        infraResumo: str(row[11]).trim() || undefined,
        observacao: str(row[12]).trim() || undefined,
      });
    }
    next.salas = salas;
  }

  // 14_PLAN_Grade_Aulas
  const gradeRows = rawTabs['14_PLAN_Grade_Aulas'];
  if (gradeRows && gradeRows.length >= 1) {
    const alocacoes: AlocacaoGrade[] = [];
    for (const row of gradeRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      alocacoes.push({
        id,
        semestre: str(row[1]),
        docenteId: str(row[2]),
        docenteNome: str(row[3]),
        disciplinaCodigo: str(row[4]),
        disciplinaNome: str(row[5]),
        turma: str(row[6]),
        dia: (str(row[7]).trim() || 'Seg') as DiaSemana,
        horario: str(row[8]),
        turno: (str(row[9]).trim() === 'Noite' ? 'Noite' : 'Tarde') as TurnoType,
        chSemanal: numOrZero(row[10]) === 2 ? 2 : 4,
        salaId: str(row[11]),
        alunosPrevistos: numOrZero(row[12]),
        isOptativa: parseBoolPt(row[13], false),
        periodoCodigo: str(row[14]).trim() || undefined,
        isEvento: parseBoolPt(row[15], false) || undefined,
        enfase: str(row[16]).trim() || undefined,
      });
    }
    next.alocacoesGrade = alocacoes;
  }

  // 15_PLAN_Projecoes
  const projRows = rawTabs['15_PLAN_Projecoes'];
  if (projRows && projRows.length >= 1) {
    const projs: ProjecaoTurma[] = [];
    for (const row of projRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      projs.push({
        id,
        semestre: str(row[1]),
        disciplinaCodigo: str(row[2]),
        disciplinaNome: str(row[3]),
        turno: (str(row[4]).trim() === 'Noite' ? 'Noite' : 'Tarde') as TurnoType,
        alunosEstimados: numOrZero(row[5]),
        turmasPlanejadas: numOrZero(row[6]),
      });
    }
    next.projecoes = projs;
  }

  // 16_PLAN_Fila_Optativas
  const filaRows = rawTabs['16_PLAN_Fila_Optativas'];
  if (filaRows && filaRows.length >= 1) {
    const fila: FilaOptativaItem[] = [];
    for (const row of filaRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      fila.push({
        id,
        ordem: numOrZero(row[1]),
        docenteId: str(row[2]),
        docenteNome: str(row[3]),
        disciplinaCodigo: str(row[4]),
        disciplinaNome: str(row[5]),
        turnoPreferencial: (str(row[6]).trim() === 'Noite' ? 'Noite' : 'Tarde') as TurnoType,
        semestreAlvo: str(row[7]),
        turmaCodigo: str(row[8]).trim() || undefined,
        historicoPrioridade: str(row[9]).trim() || undefined,
        status: (str(row[10]).trim() || 'na_fila') as FilaOptativaItem['status'],
        observacao: str(row[11]).trim() || undefined,
      });
    }
    next.filaOptativas = fila;
  }

  // 17_PLAN_Criterios_Optativas
  const critRows = rawTabs['17_PLAN_Criterios_Optativas'];
  if (critRows && critRows.length >= 1) {
    const crits: OptativaCriterio[] = [];
    for (const row of critRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      crits.push({
        id,
        codigo: str(row[1]),
        categoria: (str(row[2]).trim() || 'Vigente') as OptativaCriterio['categoria'],
        titulo: str(row[3]),
        descricao: str(row[4]),
        ativo: parseBoolPt(row[5], true),
      });
    }
    next.criteriosOptativas = crits;
  }

  // 18_PLAN_Afastamentos
  const afastRows = rawTabs['18_PLAN_Afastamentos'];
  if (afastRows && afastRows.length >= 1) {
    const afast: AfastamentoRegistro[] = [];
    for (const row of afastRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      afast.push({
        id,
        docenteNome: str(row[1]),
        ano: numOrZero(row[2]),
        tipo: (str(row[3]).trim() || 'Capacitação') as AfastamentoRegistro['tipo'],
        inicio: str(row[4]),
        termino: str(row[5]),
        plenaria: str(row[6]).trim() || undefined,
        instituicao: str(row[7]),
        status: (str(row[8]).trim() || 'Ativo') as AfastamentoRegistro['status'],
      });
    }
    next.afastamentos = afast;
  }

  // 19_PLAN_SCDP
  const scdpRows = rawTabs['19_PLAN_SCDP'];
  if (scdpRows && scdpRows.length >= 1) {
    const scdpList: ScdpRegistro[] = [];
    for (const row of scdpRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      scdpList.push({
        id,
        docenteNome: str(row[1]),
        tipo: (str(row[2]).trim() || 'afastamento') as ScdpRegistro['tipo'],
        inicio: str(row[3]),
        termino: str(row[4]),
        pcdp: str(row[5]),
        numeroSei: str(row[6]),
        local: str(row[7]),
        instituicao: str(row[8]),
        pendencia: str(row[9]),
        status: (str(row[10]).trim() || 'Em análise') as ScdpRegistro['status'],
        enviarDoc: parseBoolPt(row[11], false),
        usufruida: parseBoolPt(row[12], false),
        observacoes: str(row[13]),
        prazo: str(row[14]),
        prazoProrrogacao: str(row[15]).trim() || undefined,
        docForaPadrao: parseBoolPt(row[16], false),
        docForaPadraoMotivo: str(row[17]).trim() || undefined,
      });
    }
    next.scdp = scdpList;
  }

  // 20_MAPA_Respostas_Form
  const formRows = rawTabs['20_MAPA_Respostas_Form'];
  if (formRows && formRows.length >= 1) {
    const resps: FormRespostaMapa[] = [];
    for (const row of formRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      const pesq = str(row[30]).trim()
        ? safeJsonParse<FormRespostaMapa['pesquisa']>(row[30], undefined)
        : undefined;
      resps.push({
        id,
        semestre: str(row[1]),
        docenteId: str(row[2]),
        docenteNome: str(row[3]),
        emailInstitucional: str(row[4]).trim() || undefined,
        irregularidadeEmail: str(row[5]).trim() || undefined,
        submissaoTardia: parseBoolPt(row[6], false) || undefined,
        isSubstituto: parseBoolPt(row[7], false),
        substitutoNome: str(row[8]).trim() || undefined,
        cargoTipo: str(row[9]).trim() || undefined,
        cargoFuncao: str(row[10]).trim() || undefined,
        cargoOutro: str(row[11]).trim() || undefined,
        licencaProxSem: (str(row[12]).trim() as 'Sim' | 'Não') || undefined,
        dispensaMotivo: (str(row[13]).trim() as '' | 'chefia' | 'licenca') || undefined,
        diasPreferenciais: safeJsonParse<DiaSemana[]>(row[14], []),
        disciplinasSelecionadas: safeJsonParse<FormRespostaMapa['disciplinasSelecionadas']>(row[15], []),
        interesseOptativa: parseBoolPt(row[16], false),
        optativaNucleo: str(row[17]).trim() || undefined,
        optativaOutro: str(row[18]).trim() || undefined,
        optativaTema: str(row[19]).trim() || undefined,
        optativaTurno: (str(row[20]).trim() as FormRespostaMapa['optativaTurno']) || undefined,
        orientacaoVagas: str(row[21]).trim() || undefined,
        orientacaoJustificativa: str(row[22]).trim() || undefined,
        orientacaoAtuaisGrad: numOrUndefined(row[23]),
        orientacaoAtuaisPos: numOrUndefined(row[24]),
        orientacaoTemas: str(row[25]).trim() || undefined,
        programacaoLicenca: str(row[26]).trim() || undefined,
        licencaModalidade: str(row[27]).trim() || undefined,
        licencaAno: str(row[28]).trim() || undefined,
        licencaEspecificacao: str(row[29]).trim() || undefined,
        pesquisa: pesq,
        extensaoTitulo: str(row[31]).trim() || undefined,
        extensaoTipo: (str(row[32]).trim() as FormRespostaMapa['extensaoTipo']) || undefined,
        extensaoCoordenacao: safeJsonParse<string[]>(row[33], []),
        extensaoPeriodo: str(row[34]).trim() || undefined,
        extensaoExternos: safeJsonParse<string[]>(row[35], []),
        extensaoBolsistasQtd: (str(row[36]).trim() as FormRespostaMapa['extensaoBolsistasQtd']) || undefined,
        extensaoBolsistasNomes: str(row[37]).trim() || undefined,
        sugestaoTexto: str(row[38]).trim() || undefined,
        observacoes: str(row[39]),
        enviadoEm: str(row[40]),
        origem: str(row[41]).trim() === 'simulador-interno' ? 'simulador-interno' : 'formulario-publico',
      });
    }
    next.respostasFormulario = resps;
  }

  // 21_MAPA_Entregas_Validacoes
  const entRows = rawTabs['21_MAPA_Entregas_Validacoes'];
  if (entRows && entRows.length >= 1) {
    const ents: MapaEntregaValidacao[] = [];
    for (const row of entRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      ents.push({
        id,
        semestre: str(row[1]),
        docenteNome: str(row[2]),
        origem: str(row[3]).trim() === 'Validacao Manual' ? 'Validacao Manual' : 'Formulario',
        cargo: str(row[4]),
        cargoFuncao: str(row[5]).trim() || undefined,
        cargoOutro: str(row[6]).trim() || undefined,
        licencaProxSemestre: str(row[7]).trim() || undefined,
        dataRegistro: str(row[8]),
      });
    }
    next.mapaEntregas = ents;
  }

  // 22_MAPA_Optativas
  const moRows = rawTabs['22_MAPA_Optativas'];
  if (moRows && moRows.length >= 1) {
    const mos: MapaOptativaRegistro[] = [];
    for (const row of moRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      mos.push({
        id,
        semestre: str(row[1]),
        docente: str(row[2]),
        nucleo: str(row[3]),
        outro: str(row[4]).trim() || undefined,
        disciplinaOptativa: str(row[5]),
        turno: (str(row[6]).trim() || 'Vespertino') as MapaOptativaRegistro['turno'],
        confirmado: str(row[7]).trim() === 'Sim' ? 'Sim' : 'Não',
      });
    }
    next.mapaOptativas = mos;
  }

  // 23_MAPA_Orientacoes
  const morRows = rawTabs['23_MAPA_Orientacoes'];
  if (morRows && morRows.length >= 1) {
    const mors: MapaOrientacaoRegistro[] = [];
    for (const row of morRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      mors.push({
        id,
        semestre: str(row[1]),
        docente: str(row[2]),
        vagasProximoPeriodo: str(row[3]),
        orientandosGraduacao: numOrZero(row[4]),
        orientandosPos: numOrZero(row[5]),
        temas: str(row[6]),
        justificativa: str(row[7]),
      });
    }
    next.mapaOrientacoes = mors;
  }

  // 24_MAPA_Pesquisa_Extensao
  const peRows = rawTabs['24_MAPA_Pesquisa_Extensao'];
  if (peRows && peRows.length >= 1) {
    const pesqList: MapaPesquisaProjeto[] = [];
    const extList: MapaExtensaoAcao[] = [];
    for (const row of peRows.slice(1)) {
      const id = str(row[0]).trim();
      const cat = str(row[1]).trim();
      if (!id) continue;
      if (cat === 'PESQUISA') {
        pesqList.push({
          id,
          semestre: str(row[2]),
          modalidade: (str(row[3]).trim() as MapaPesquisaProjeto['modalidade']) || 'Grupo / Núcleo',
          nucleoGrupo: str(row[4]),
          pesquisadores: safeJsonParse<string[]>(row[5], []),
          docentesExternos: safeJsonParse<string[]>(row[6], []),
          linhasPesquisa: str(row[7]),
          possuiBolsistas: str(row[8]).trim() === 'Sim' ? 'Sim' : 'Não',
          tipoBolsa: str(row[9]),
          grupoVisualId: str(row[10]).trim() || undefined,
        });
      } else if (cat === 'EXTENSAO') {
        extList.push({
          id,
          semestre: str(row[2]),
          tipo: (str(row[3]).trim() || 'Projeto') as MapaExtensaoAcao['tipo'],
          tituloAcao: str(row[4]),
          coordenacao: safeJsonParse<string[]>(row[5], []),
          docentesExternos: safeJsonParse<string[]>(row[6], []),
          periodoAcao: str(row[7]),
          possuiBolsistas: str(row[8]).trim() === 'Sim' ? 'Sim' : 'Não',
          tipoBolsa: str(row[9]),
          grupoVisualId: str(row[10]).trim() || undefined,
        });
      }
    }
    next.mapaPesquisas = pesqList;
    next.mapaExtensoes = extList;
  }

  // 25_MAPA_Licencas_Sugestoes
  const lsRows = rawTabs['25_MAPA_Licencas_Sugestoes'];
  if (lsRows && lsRows.length >= 1) {
    const lics: MapaLicencaRegistro[] = [];
    const sugs: MapaSugestaoRegistro[] = [];
    for (const row of lsRows.slice(1)) {
      const id = str(row[0]).trim();
      const tipo = str(row[1]).trim();
      if (!id) continue;
      if (tipo === 'LICENCA') {
        lics.push({
          id,
          semestre: str(row[2]),
          docente: str(row[3]),
          modalidade: str(row[4]),
          ano: str(row[5]),
          especificacao: str(row[6]),
        });
      } else if (tipo === 'SUGESTAO') {
        sugs.push({
          id,
          semestre: str(row[2]),
          docente: str(row[3]),
          sugestao: str(row[6]),
        });
      }
    }
    next.mapaLicencas = lics;
    next.mapaSugestoes = sugs;
  }

  // 26_ADM_Processos_SEI
  const seiRows = rawTabs['26_ADM_Processos_SEI'];
  if (seiRows && seiRows.length >= 1) {
    const seiList: SeiProcesso[] = [];
    for (const row of seiRows.slice(1)) {
      const num = str(row[1]).trim();
      if (!str(row[0]).trim() && !num) continue;
      seiList.push({
        id: numOrZero(row[0]),
        numero: num,
        assunto: str(row[2]),
        interessado: str(row[3]),
        dataEntrada: str(row[4]),
        unidade: str(row[5]),
        descricao: str(row[6]),
        situacao: (str(row[7]).trim() || 'Em andamento') as SeiProcesso['situacao'],
        pendencia: str(row[8]),
        unidadeEncaminhar: str(row[9]),
        unidadeOrigem: str(row[10]),
        vistoSSN: parseBoolPt(row[11], false),
        cienciaChefia: parseBoolPt(row[12], false),
        cienciaInteressado: parseBoolPt(row[13], false),
        encaminhado: parseBoolPt(row[14], false),
        dataEncaminhamento: str(row[15]),
        arquivado: parseBoolPt(row[16], false) || undefined,
        dataArquivamento: str(row[17]).trim() || undefined,
        observacoes: str(row[18]),
        historico: safeJsonParse<SeiHistoricoEvento[]>(row[19], []),
      });
    }
    next.sei = seiList;
  }

  // 27_ADM_DTS_Comissoes
  const dtsRows = rawTabs['27_ADM_DTS_Comissoes'];
  if (dtsRows && dtsRows.length >= 1) {
    const dtsList: DtsPublicacaoRegistro[] = [];
    for (const row of dtsRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      const tipoVal = str(row[6]).trim();
      dtsList.push({
        id,
        dts: str(row[1]),
        assunto: str(row[2]),
        interessado: str(row[3]),
        membros: str(row[4]),
        controle: (str(row[5]).trim() || 'EM CONSTRUÇÃO') as DtsPublicacaoRegistro['controle'],
        tipo: tipoVal === 'docente' || tipoVal === 'comissao' ? tipoVal : undefined,
        numero: str(row[7]).trim() || undefined,
        data: str(row[8]).trim() || undefined,
        ordemRegistro: numOrUndefined(row[9]),
      });
    }
    next.dtsPublicacoes = dtsList;
  }

  // 28_COL_Plenarias_Presencas
  const plenRows = rawTabs['28_COL_Plenarias_Presencas'];
  if (plenRows && plenRows.length >= 1) {
    const plenMap: Record<string, PlenariaAno> = {};
    for (const row of plenRows.slice(1)) {
      const key = str(row[0]).trim();
      const ano = str(row[1]).trim();
      if (!key || !ano) continue;
      if (!plenMap[ano]) {
        plenMap[ano] = {
          ano,
          datas: safeJsonParse<string[]>(row[2], []),
          docentes: [],
        };
      }
      const nome = str(row[3]).trim();
      if (!nome || key.endsWith('::__EMPTY_YEAR__')) continue;
      const docPres: PlenariaDocentePresenca = {
        nome,
        substituto: parseBoolPt(row[4], false),
        inativoEm: str(row[5]).trim() || undefined,
        inativoDesdeData: str(row[6]).trim() || undefined,
        motivoInativacao: str(row[7]).trim() || undefined,
        presencas: safeJsonParse<Record<string, string>>(row[8], {}),
      };
      plenMap[ano].docentes.push(docPres);
    }
    next.plenarias = plenMap;
  }

  // 29_COL_Plenarias_Preparacao
  const prepRows = rawTabs['29_COL_Plenarias_Preparacao'];
  if (prepRows && prepRows.length >= 1) {
    const preps: PlenariaReuniaoPreparacao[] = [];
    for (const row of prepRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      preps.push({
        id,
        ano: str(row[1]),
        tipo: str(row[2]).trim() === 'Extraordinária' ? 'Extraordinária' : 'Ordinária',
        numero: str(row[3]),
        dataIso: str(row[4]),
        pastaDrive: str(row[5]).trim() || undefined,
        chamadaTipo: (str(row[6]).trim() || '1a_chamada') as PlenariaReuniaoPreparacao['chamadaTipo'],
        pautaTexto: str(row[7]),
        documentosAnexos: safeJsonParse<PlenariaReuniaoPreparacao['documentosAnexos']>(row[8], []),
      });
    }
    next.plenariaPreparacoes = preps;
  }

  // 30_COL_Ementas
  const emRows = rawTabs['30_COL_Ementas'];
  if (emRows && emRows.length >= 1) {
    const ems: EmentaRegistro[] = [];
    for (const row of emRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      ems.push({
        id,
        semestre: str(row[1]),
        turma: str(row[2]),
        docente: str(row[3]),
        coddisc: str(row[4]),
        nomedisc: str(row[5]),
        enviou: str(row[6]).trim() === 'Sim' ? 'Sim' : 'Não',
        modelo: str(row[7]).trim() === 'Sim' ? 'Sim' : 'Não',
      });
    }
    next.ementas = ems;
  }

  // 31_COL_Funcional
  const funcRows = rawTabs['31_COL_Funcional'];
  if (funcRows && funcRows.length >= 1) {
    const funcs: FuncionalRegistro[] = [];
    for (const row of funcRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      funcs.push({
        id,
        nome: str(row[1]),
        nivelAtual: str(row[2]),
        proximoNivel: str(row[3]),
        ultimaProgr: str(row[4]),
        proximaProgr: str(row[5]),
        vencimento: (str(row[6]).trim() || 'EM ANDAMENTO') as FuncionalRegistro['vencimento'],
      });
    }
    next.funcional = funcs;
  }

  // 32_CONC_Certames + 33_CONC_Fases_Checklist + 34_CONC_Candidatos_Barema
  const certRows = rawTabs['32_CONC_Certames'];
  if (certRows && certRows.length >= 1) {
    const certMap = new Map<string, ConcursoCertame>();
    const certList: ConcursoCertame[] = [];
    for (const row of certRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      const cert: ConcursoCertame = {
        id,
        edital: str(row[1]),
        processoSei: str(row[2]),
        modalidade: str(row[3]).trim() === 'efetivo' ? 'efetivo' : 'substituto',
        area: str(row[4]),
        unidade: str(row[5]).trim() || undefined,
        datasPeriodo: str(row[6]).trim() || undefined,
        dataInicio: str(row[7]).trim() || undefined,
        dataFim: str(row[8]).trim() || undefined,
        localGeral: str(row[9]).trim() || undefined,
        salaEscrita: str(row[10]).trim() || undefined,
        salaDidatica: str(row[11]).trim() || undefined,
        salaBanca: str(row[12]).trim() || undefined,
        emailSsn: str(row[13]).trim() || undefined,
        emailCpd: str(row[14]).trim() || undefined,
        vagas: numOrZero(row[15]) || 1,
        pesoPe: numOrZero(row[16]) || 4,
        pesoDi: numOrZero(row[17]) || 3,
        pesoTi: numOrZero(row[18]) || 3,
        pesoTiG1: numOrUndefined(row[19]),
        pesoTiG2: numOrUndefined(row[20]),
        pesoTiG3: numOrUndefined(row[21]),
        pesoTiG4: numOrUndefined(row[22]),
        parametersConfirmed: parseBoolPt(row[23], false),
        noOccurrences: parseBoolPt(row[24], false),
        fases: [],
        candidatos: [],
        barema: [],
        ocorrencias: [],
        atualizadoEm: str(row[25]),
      };
      certMap.set(id, cert);
      certList.push(cert);
    }

    const faseRows = rawTabs['33_CONC_Fases_Checklist'];
    if (faseRows && faseRows.length >= 1) {
      const faseTracker = new Map<string, ConcursoFaseData>();
      for (const row of faseRows.slice(1)) {
        const certId = str(row[1]).trim();
        const faseId = str(row[2]).trim() as ConcursoFaseData['id'];
        const cert = certMap.get(certId);
        if (!cert || !faseId) continue;
        const fKey = `${certId}::${faseId}`;
        let faseObj = faseTracker.get(fKey);
        if (!faseObj) {
          const expRaw = str(row[15]).trim();
          faseObj = {
            id: faseId,
            ordem: numOrZero(row[3]),
            titulo: str(row[4]),
            subtitulo: str(row[5]).trim() || undefined,
            descricao: str(row[6]),
            waived: parseBoolPt(row[7], false) || undefined,
            explainer: expRaw ? safeJsonParse<ConcursoFaseExplainer | undefined>(expRaw, undefined) : undefined,
            itens: [],
          };
          faseTracker.set(fKey, faseObj);
          cert.fases.push(faseObj);
        }
        const itemId = str(row[8]).trim();
        if (itemId) {
          faseObj.itens.push({
            id: itemId,
            titulo: str(row[9]),
            detalhe: str(row[10]),
            papel: (str(row[11]).trim() || 'Secretaria') as ConcursoPapel,
            concluido: parseBoolPt(row[12], false),
            prazo: str(row[13]).trim() || undefined,
            obs: str(row[14]).trim() || undefined,
          });
        }
      }
    }

    const candRows = rawTabs['34_CONC_Candidatos_Barema'];
    if (candRows && candRows.length >= 1) {
      for (const row of candRows.slice(1)) {
        const certId = str(row[0]).trim();
        const tipo = str(row[1]).trim();
        const regId = str(row[2]).trim();
        const cert = certMap.get(certId);
        if (!cert || !regId) continue;
        if (tipo === 'CANDIDATO_BAREMA') {
          const cand: ConcursoCandidato = {
            id: regId,
            nome: str(row[3]),
            inscricao: str(row[4]),
            situacao: (str(row[5]).trim() || 'Inscrito') as ConcursoCandidato['situacao'],
            nPe: numOrUndefined(row[6]),
            nDi: numOrUndefined(row[7]),
            nTi: numOrUndefined(row[8]),
            recursoPe: parseBoolPt(row[14], false) || undefined,
            obs: str(row[15]).trim() || undefined,
          };
          cert.candidatos.push(cand);
          const g1 = numOrUndefined(row[9]);
          const g2 = numOrUndefined(row[10]);
          const g3 = numOrUndefined(row[11]);
          const g4 = numOrUndefined(row[12]);
          if (g1 !== undefined || g2 !== undefined || g3 !== undefined || g4 !== undefined) {
            const bar: ConcursoBaremaRow = {
              candidatoId: regId,
              g1: g1 ?? 0,
              g2: g2 ?? 0,
              g3: g3 ?? 0,
              g4: g4 ?? 0,
            };
            cert.barema.push(bar);
          }
        } else if (tipo === 'OCORRENCIA') {
          const oc: ConcursoOcorrencia = {
            id: regId,
            fase: str(row[3]),
            dataHora: str(row[4]),
            responsavel: str(row[5]),
            descricao: str(row[15]),
          };
          cert.ocorrencias.push(oc);
        }
      }
    }

    next.concursosCertames = certList;
  }

  // 35_DOC_Gedoc_Documentos
  const gedocRows = rawTabs['35_DOC_Gedoc_Documentos'];
  if (gedocRows && gedocRows.length >= 1) {
    const gList: GedocDocumentoSalvo[] = [];
    for (const row of gedocRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      const colNotasRaw = str(row[11]).trim();
      gList.push({
        id,
        especie: (str(row[1]).trim() || 'oficio') as GedocEspecieId,
        numero: str(row[2]),
        data: str(row[3]),
        assunto: str(row[4]),
        finalidade: str(row[5]),
        orientacao: str(row[6]).trim() === 'landscape' ? 'landscape' : 'portrait',
        duasColunas: parseBoolPt(row[7], false) || undefined,
        atualizadoEm: str(row[8]),
        campos: safeJsonParse<Record<string, string>>(row[9], {}),
        itensLista: safeJsonParse<GedocListItem[]>(row[10], []),
        colunasNotas: colNotasRaw ? safeJsonParse<string[] | undefined>(colNotasRaw, undefined) : undefined,
      });
    }
    next.gedocDocumentos = gList;
  }

  // 36_PAT_Bens_Patrimoniais
  const bensRows = rawTabs['36_PAT_Bens_Patrimoniais'];
  if (bensRows && bensRows.length >= 1) {
    const bens: PatrimonioBem[] = [];
    for (const row of bensRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      bens.push({
        id,
        tombamento: str(row[1]),
        descricao: str(row[2]),
        local: str(row[3]),
        estadoConservacao: (str(row[4]).trim() || 'Normal') as PatrimonioBem['estadoConservacao'],
        observacao: str(row[5]),
      });
    }
    next.patrimonioBens = sanitizePatrimonioBens(bens);
  }

  // 37_PAT_Lista_Compras
  const compRows = rawTabs['37_PAT_Lista_Compras'];
  if (compRows && compRows.length >= 1) {
    const compras: PatrimonioCompra[] = [];
    for (const row of compRows.slice(1)) {
      const id = str(row[0]).trim();
      if (!id) continue;
      compras.push({
        id,
        ano: str(row[1]),
        item: str(row[2]),
        unidade: str(row[3]),
        qtdSolicitada: numOrZero(row[4]),
        qtdRecebida: numOrZero(row[5]),
        statusEntrega: (str(row[6]).trim() || 'Pendente') as PatrimonioCompra['statusEntrega'],
        observacao: str(row[7]),
      });
    }
    next.patrimonioCompras = compras;
  }

  return next;
}

export interface MasterFormattingOptions {
  existingProtectedSheetIds?: Set<number>;
  sheetGridByTitle?: Record<string, { rowCount: number; columnCount: number }>;
}

/**
 * Monta as requisições de formatação, validação de dados e proteção em lote da API Google Sheets v4,
 * respeitando estritamente os limites de grid (rowCount/columnCount) e evitando proteções duplicadas.
 */
export function buildMasterSpreadsheetFormattingRequests(
  sheetIdByTitle: Record<string, number>,
  tabMatrices: Record<MasterSheetTabName, string[][]>,
  options: MasterFormattingOptions = {}
): Array<Record<string, unknown>> {
  const requests: Array<Record<string, unknown>> = [];
  const existingProtected = options.existingProtectedSheetIds;
  const gridByTitle = options.sheetGridByTitle;

  for (const spec of MASTER_SCHEMA_DICTIONARY) {
    const sheetId = sheetIdByTitle[spec.tabName];
    if (sheetId === undefined) continue;
    const rows = tabMatrices[spec.tabName] || [spec.colunas];
    const desiredCols = Math.max(1, spec.colunas.length, rows[0]?.length || 1);
    const grid = gridByTitle?.[spec.tabName];
    const maxCols = grid ? Math.max(1, grid.columnCount) : Math.max(26, desiredCols);
    const maxRows = grid ? Math.max(2, grid.rowCount) : Math.max(100, rows.length + 50);
    const colCount = Math.min(desiredCols, maxCols);
    const isDashboard = spec.tabName === '00_DASHBOARD_MESTRE';
    const isSystem =
      spec.tabName.startsWith('01_SYS') ||
      spec.tabName.startsWith('02_SYS') ||
      spec.tabName.startsWith('03_SYS');

    // Cabeçalho institucional SSN (Verde-escuro #0F2E12 ou Dourado #D4A017 no Dashboard)
    requests.push({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: colCount,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: isDashboard
              ? { red: 0.831, green: 0.627, blue: 0.09 }
              : isSystem
              ? { red: 0.067, green: 0.114, blue: 0.075 }
              : { red: 0.059, green: 0.18, blue: 0.071 },
            textFormat: {
              foregroundColor: isDashboard
                ? { red: 0.067, green: 0.114, blue: 0.075 }
                : { red: 1, green: 1, blue: 1 },
              bold: true,
              fontSize: 10,
            },
            horizontalAlignment: 'LEFT',
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
      },
    });

    // Validações Dropdown (Enum) dentro dos limites da grade
    for (const dv of spec.enumValidations || []) {
      if (dv.colIndex >= maxCols) continue;
      requests.push({
        setDataValidation: {
          range: {
            sheetId,
            startRowIndex: 1,
            endRowIndex: Math.min(Math.max(100, rows.length + 50), maxRows),
            startColumnIndex: dv.colIndex,
            endColumnIndex: dv.colIndex + 1,
          },
          rule: {
            condition: {
              type: 'ONE_OF_LIST',
              values: dv.values.map((v) => ({ userEnteredValue: v })),
            },
            showCustomUi: true,
            strict: false,
          },
        },
      });
    }

    // Proteção com aviso em abas de governança/fórmula (apenas se ainda não existir)
    if (spec.protegidaAviso && (!existingProtected || !existingProtected.has(sheetId))) {
      requests.push({
        addProtectedRange: {
          protectedRange: {
            range: { sheetId },
            description: `Governança SSN: ${spec.tabName} (${spec.descricao.slice(0, 80)})`,
            warningOnly: true,
          },
        },
      });
    }

    // Auto-ajuste de largura das colunas
    requests.push({
      autoResizeDimensions: {
        dimensions: {
          sheetId,
          dimension: 'COLUMNS',
          startIndex: 0,
          endIndex: Math.min(colCount, 20, maxCols),
        },
      },
    });
  }

  return requests;
}

export function buildMasterSpreadsheetSchemaExport(state: UnifiedOperationsState) {
  return {
    produto: 'Departamento SSN Integrado — Planilha Google Mestre Única',
    instituicao: 'UFF · Escola de Serviço Social · Departamento de Serviço Social de Niterói (SSN)',
    geradoEm: new Date().toISOString(),
    semestreAtivo: state.semestreAtivo,
    totalAbas: MASTER_SHEET_TABS.length,
    tabs: MASTER_SCHEMA_DICTIONARY,
    decisoesArquitetura: SYSTEM_DECISIONS_CATALOG,
  };
}
