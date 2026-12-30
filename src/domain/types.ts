export type SemestreCodigo = `${number}.${1 | 2}`;

export type TurnoType = 'Tarde' | 'Noite';

export type DiaSemana = 'Seg' | 'Ter' | 'Qua' | 'Qui' | 'Sex' | 'Sáb';

export type ModuloHubId =
  | 'overview'
  | 'planejamento'
  | 'mapa-form'
  | 'sei-scdp'
  | 'dts'
  | 'plenarias'
  | 'concursos'
  | 'gedoc'
  | 'patrimonio'
  | 'colegiado'
  | 'sistemas-uff'
  | 'workspace';

export type RouteMode = 'hub' | 'form' | 'gestao-manual';

export interface DocenteRegistro {
  id: string;
  nome: string;
  vinculo: 'efetivo' | 'substituto';
  depto: string;
  siape?: string;
  codigosTurma?: string[];
  cargoGestao?: 'nenhum' | 'chefia' | 'direcao' | 'coordenacao';
  cargoDescricao?: string;
  chMaximaCustom?: number;
  qtdDisciplinas?: number;
  ativo: boolean;
  inativoEm?: string;
  motivoInativacao?: string;
}

export interface DisciplinaCatalogo {
  codigo: string;
  nome: string;
  chSemanal: 2 | 4;
  tipo: 'obrigatoria' | 'optativa' | 'estagio' | 'tcc' | 'externa' | 'evento';
  periodoSugerido?: number;
  enfase?: string;
}

export interface SalaRegistro {
  id: string;
  codigo: string;
  nome: string;
  bloco: string;
  capacidade: number;
  arCondicionado: boolean;
  ventilador?: boolean;
  datashowSom: boolean;
  datashowSemHdmi?: boolean;
  caixaSom?: boolean;
  microfone?: 'sim' | 'nao' | 'nao_confirmado';
  somenteTerca?: boolean;
  naoContingencial?: boolean;
  maxAbsoluto?: number;
  foraEnsalamento20271?: boolean;
  infraResumo?: string;
  modulacaoEspacoAvancado?: 20 | 60 | 80;
  observacao?: string;
}

export type SugestaoEnsalamentoStatus =
  | 'ok'
  | 'extras'
  | 'aperto'
  | 'bloqueado'
  | 'sem_sala';

export interface AlocacaoGrade {
  id: string;
  semestre: string;
  docenteId: string;
  docenteNome: string;
  disciplinaCodigo: string;
  disciplinaNome: string;
  turma: string;
  dia: DiaSemana;
  horario: string;
  turno: TurnoType;
  chSemanal: 2 | 4;
  salaId: string;
  alunosPrevistos: number;
  alunosInscritosReais?: number;
  isOptativa: boolean;
  periodoCodigo?: string;
  isEvento?: boolean;
  enfase?: string;
  isSugestao?: boolean;
  sugestaoStatus?: SugestaoEnsalamentoStatus;
  sugestaoOrigem?: '2027_1_oficial' | 'motor_auto';
  previsaoBase?: number;
  previsaoComFolga?: number;
  cadeirasExtrasNecessarias?: number;
  motivoSemSala?: string;
  observacaoEnsalamento?: string;
  alertasValidacao?: string[];
  alivioSugerido?: {
    tipo: 'mover' | 'trocar';
    salaDestinoCodigo: string;
    salaDestinoId: string;
    trocarComCodigo?: string;
    trocarComDocente?: string;
    descricao: string;
  };
}

export interface EnsalamentoParams {
  folgaPercentual: number; // 10..15, default 15
  limiteOfertaCheia: number; // default 65
  limiteExtrasPercentual: number; // default 10
  sizingMode?: 'folga' | 'comparecimento';
  comparecimentoPercentual?: number; // default 85
  extrasPosComparecimentoPercentual?: number; // 5..10, default 10
  ingressantesSemestreAnterior?: number;
  overridesPrevisao?: Record<string, number>;
}

export interface ProjecaoTurma {
  id: string;
  semestre: string;
  disciplinaCodigo: string;
  disciplinaNome: string;
  turno: TurnoType;
  alunosEstimados: number;
  turmasPlanejadas: number;
}

export interface FilaOptativaItem {
  id: string;
  ordem: number;
  docenteId: string;
  docenteNome: string;
  disciplinaCodigo: string;
  disciplinaNome: string;
  turnoPreferencial: TurnoType;
  semestreAlvo: string;
  turmaCodigo?: string;
  historicoPrioridade?: string;
  observacao?: string;
  status: 'na_fila' | 'ofertada' | 'adiada';
}

export interface OptativaCriterio {
  id: string;
  codigo: string;
  categoria: 'Vigente' | 'Gestão' | 'Pontuação' | 'SSN/Comissão' | 'Minuta';
  titulo: string;
  descricao: string;
  ativo: boolean;
}

export interface DocenteRegraCH {
  id: string;
  cargo: string;
  chMaxima: number;
  descricao: string;
}

export interface AfastamentoRegistro {
  id: string;
  docenteNome: string;
  ano: number;
  tipo:
    | 'Pós-Doutorado'
    | 'Doutorado'
    | 'Capacitação'
    | 'Licença Capacitação'
    | 'Licença Prêmio'
    | 'Licença Saúde'
    | 'Licença Médica'
    | 'Licença Cônjuge'
    | 'Aposentadoria'
    | 'Missão / Evento';
  inicio: string;
  termino: string;
  plenaria?: string;
  instituicao: string;
  status: 'Ativo' | 'Programado' | 'Concluído' | 'Cancelado';
}

export interface ScdpRegistro {
  id: string;
  docenteNome: string;
  tipo: 'afastamento' | 'prorrogacao' | 'ferias' | 'diaria';
  inicio: string;
  termino: string;
  pcdp: string;
  numeroSei: string;
  local: string;
  instituicao: string;
  pendencia: string;
  status: 'Em análise' | 'Pendente' | 'Concluído' | 'Cancelado';
  enviarDoc: boolean;
  usufruida: boolean;
  observacoes: string;
  prazo: string;
  prazoProrrogacao?: string;
  docForaPadrao: boolean;
  docForaPadraoMotivo?: string;
}

export interface SeiHistoricoEvento {
  data: string;
  desc: string;
  autor: string;
}

export interface SeiProcesso {
  id: number;
  numero: string;
  assunto: string;
  interessado: string;
  dataEntrada: string;
  unidade: string;
  descricao: string;
  situacao: 'Para encaminhar' | 'Concluir após ciência do Interessado' | 'Em andamento' | 'Concluído';
  pendencia: string;
  unidadeEncaminhar: string;
  unidadeOrigem: string;
  vistoSSN: boolean;
  cienciaChefia: boolean;
  cienciaInteressado: boolean;
  encaminhado: boolean;
  dataEncaminhamento: string;
  observacoes: string;
  historico: SeiHistoricoEvento[];
  arquivado?: boolean;
  dataArquivamento?: string;
}

export interface PlenariaDocentePresenca {
  nome: string;
  substituto: boolean;
  inativoEm?: string;
  inativoDesdeData?: string;
  motivoInativacao?: string;
  presencas: Record<string, string>;
}

export interface PlenariaAno {
  ano: string;
  datas: string[];
  docentes: PlenariaDocentePresenca[];
}

export interface EmentaRegistro {
  id: string;
  semestre: string;
  turma: string;
  docente: string;
  coddisc: string;
  nomedisc: string;
  enviou: 'Sim' | 'Não';
  modelo: 'Sim' | 'Não';
}

export interface FuncionalRegistro {
  id: string;
  nome: string;
  nivelAtual: string;
  proximoNivel: string;
  ultimaProgr: string;
  proximaProgr: string;
  vencimento: 'EM ANDAMENTO' | 'VENCIDA' | 'TETO';
  alertaEditavel?: string;
}

export interface PesquisaRegistro {
  modalidade: 'Grupo / Núcleo' | 'Projeto Isolado';
  titulo: string;
  bolsistasQtd: '0' | '1' | '2' | '3+';
  bolsistasNomes: string;
  naoBolsistasQtd: '0' | '1' | '2' | '3+';
}

export interface FormRespostaMapa {
  id: string;
  semestre: string;
  docenteId: string;
  docenteNome: string;
  emailInstitucional?: string;
  emailPessoal?: string;
  irregularidadeEmail?: string;
  submissaoTardia?: boolean;
  isSubstituto: boolean;
  substitutoNome?: string;
  cargoTipo?: string;
  cargoFuncao?: string;
  cargoOutro?: string;
  licencaProxSem?: 'Sim' | 'Não';
  dispensaMotivo?: '' | 'chefia' | 'licenca';
  diasPreferenciais?: DiaSemana[];
  disciplinasSelecionadas: {
    codigo: string;
    nome: string;
    turno: TurnoType | 'A critério da Comissão de Planejamento' | 'Ambas';
    diaPreferido: DiaSemana;
    horarioPreferido: string;
  }[];
  interesseOptativa: boolean;
  optativaNucleo?: string;
  optativaOutro?: string;
  optativaTema?: string;
  optativaTurno?: 'Vespertino' | 'Noturno' | 'A critério da Comissão de Planejamento' | 'Ambas';
  orientacaoVagas?: string;
  orientacaoJustificativa?: string;
  orientacaoAtuaisGrad?: number;
  orientacaoAtuaisPos?: number;
  orientacaoTemas?: string;
  programacaoLicenca?: string;
  licencaModalidade?: string;
  licencaAno?: string;
  licencaEspecificacao?: string;
  pesquisa?: PesquisaRegistro & {
    pesquisadores?: string[];
    docentesExternos?: string[];
    linhasPesquisa?: string;
  };
  extensaoTitulo?: string;
  extensaoTipo?: 'Curso' | 'Programa' | 'Projeto';
  extensaoCoordenacao?: string[];
  extensaoPeriodo?: string;
  extensaoExternos?: string[];
  extensaoBolsistasQtd?: '0' | '1' | '2' | '3+';
  extensaoBolsistasNomes?: string;
  sugestaoTexto?: string;
  observacoes: string;
  enviadoEm: string;
  origem: 'formulario-publico' | 'simulador-interno';
}

export interface MapaOptativaRegistro {
  id: string;
  semestre: string;
  docente: string;
  nucleo: string;
  outro?: string;
  disciplinaOptativa: string;
  turno: 'Vespertino' | 'Noturno' | 'A critério da Comissão de Planejamento' | 'Ambas';
  confirmado: 'Sim' | 'Não';
}

export interface MapaOrientacaoRegistro {
  id: string;
  semestre: string;
  docente: string;
  vagasProximoPeriodo: string; // '0'..'5' ou 'Nenhum'
  orientandosGraduacao: number;
  orientandosPos: number;
  temas: string;
  justificativa: string;
}

export interface MapaPesquisaProjeto {
  id: string;
  semestre: string;
  modalidade?: 'Grupo / Núcleo' | 'Projeto Isolado';
  nucleoGrupo: string;
  pesquisadores: string[];
  docentesExternos: string[];
  linhasPesquisa: string;
  possuiBolsistas: 'Sim' | 'Não';
  tipoBolsa: string;
  grupoVisualId?: string;
}

export interface MapaExtensaoAcao {
  id: string;
  semestre: string;
  tipo: 'Curso' | 'Programa' | 'Projeto';
  tituloAcao: string;
  coordenacao: string[];
  docentesExternos: string[];
  periodoAcao: string;
  possuiBolsistas: 'Sim' | 'Não';
  tipoBolsa: string;
  grupoVisualId?: string;
}

export interface MapaLicencaRegistro {
  id: string;
  semestre: string;
  docente: string;
  modalidade: string;
  ano: string;
  especificacao: string;
}

export interface MapaSugestaoRegistro {
  id: string;
  semestre: string;
  docente: string;
  sugestao: string;
}

export interface MapaEntregaValidacao {
  id: string;
  semestre: string;
  docenteNome: string;
  origem: 'Formulario' | 'Validacao Manual';
  cargo: string;
  cargoFuncao?: string;
  cargoOutro?: string;
  licencaProxSemestre?: string;
  dataRegistro: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  usuario: string;
  aba: string;
  linha: string;
  campo: string;
  valorAntigo: string;
  valorNovo: string;
  operacao: 'UPDATE' | 'INSERT' | 'INSERT_LOTE' | 'DELETE' | 'CONFIRM_DOCENTE' | 'VALIDATE_ALERT' | 'UNIFICAR_CADASTROS';
}

export type ChecklistSetor = 'Secretaria SSN' | 'Chefia Departamental';

export type ChecklistPrioridade = 'critica' | 'alta' | 'media';

export interface ChecklistItem {
  id: string;
  manualId: string;
  titulo: string;
  descricao: string;
  setor: ChecklistSetor;
  responsavel: string;
  prazo: string;
  prioridade: ChecklistPrioridade;
  concluido: boolean;
  concluidoEm?: string;
  concluidoPor?: string;
  moduloDestino: ModuloHubId;
  automacaoVinculada?: string;
}

export interface LivingManualSection {
  id: string;
  codigo: string;
  titulo: string;
  categoria:
    | 'planejamento'
    | 'processos'
    | 'colegiado'
    | 'formulario'
    | 'dts'
    | 'concursos'
    | 'gedoc'
    | 'patrimonio'
    | 'sistemas'
    | 'workspace';
  publicoAlvo: 'Docentes e Gestão' | 'Apenas Gestores' | 'Docentes (Formulário)';
  versao: string;
  atualizadoEm: string;
  resumo: string;
  passos: string[];
  regrasSemestre2?: string;
  indicadorVivo?: string;
  moduloDestino: ModuloHubId;
}

export interface WorkflowAutomationRule {
  id: string;
  nome: string;
  gatilho: string;
  acaoAutomatica: string;
  moduloOrigem: string;
  moduloDestino: string;
  ativa: boolean;
  execucoes: number;
  ultimaExecucao?: string;
}

export interface WorkflowActivityLog {
  id: string;
  timestamp: string;
  regra: string;
  detalhe: string;
  ator: string;
  modulo: ModuloHubId;
}

export interface SheetIdsConfig {
  masterId?: string;
  mapaId: string;
  filaId: string;
  afastId: string;
  cadId: string;
  baseId: string;
  seiId: string;
  scdpId: string;
  plenariasId: string;
  ementasId: string;
  funcionalId: string;
  quadroDocId?: string;
  ensalamentoDocId?: string;
  dtsId?: string;
  patrimonioId?: string;
  gedocFolderId?: string;
  gedocDocentesId?: string;
  plenariasFolderId?: string;
}

export interface DtsPublicacaoRegistro {
  id: string;
  dts: string;
  assunto: string;
  interessado: string;
  membros: string;
  controle: 'EM CONSTRUÇÃO' | 'ENVIADA' | 'PUBLICADA';
  tipo?: 'docente' | 'comissao';
  numero?: string;
  data?: string;
  ordemRegistro?: number;
}

export interface MembroNaoDocente {
  id: string;
  nome: string;
  categoria: 'Aluno' | 'Servidor' | 'Externo';
  siape?: string;
  matricula?: string;
  orgao?: string;
  funcaoPadrao?: string;
}

export interface PlenariaReuniaoPreparacao {
  id: string;
  ano: string;
  tipo: 'Ordinária' | 'Extraordinária';
  numero: string;
  dataIso: string;
  pastaDrive?: string;
  pautaTexto: string;
  chamadaTipo: '1a_chamada' | '2a_chamada' | 'pauta_final';
  documentosAnexos: { nome: string; categoria: 'Documento' | 'Parecer'; enviadoEm: string }[];
}

export type GedocEspecieId =
  | 'oficio'
  | 'carta'
  | 'ata'
  | 'atestado'
  | 'autorizacao'
  | 'comunicado'
  | 'declaracao'
  | 'despacho'
  | 'dts'
  | 'edital'
  | 'parecer'
  | 'processo'
  | 'regimento'
  | 'regulamento'
  | 'relatorio'
  | 'lista_presenca'
  | 'lista_notas'
  | 'lista_plenaria';

export interface GedocListItem {
  nome: string;
  siape?: string;
  cargo?: string;
  ausente?: boolean;
  motivoAusencia?: string;
  nota?: string;
}

export interface GedocDocumentoSalvo {
  id: string;
  especie: GedocEspecieId;
  numero: string;
  data: string;
  assunto: string;
  finalidade: string;
  orientacao: 'portrait' | 'landscape';
  campos: Record<string, string>;
  itensLista: GedocListItem[];
  colunasNotas?: string[];
  duasColunas?: boolean;
  atualizadoEm: string;
}

export interface ConcursoCandidato {
  id: string;
  nome: string;
  inscricao: string;
  nPe?: number;
  nDi?: number;
  nTi?: number;
  situacao: 'Inscrito' | 'Presente' | 'Ausente' | 'Eliminado';
  recursoPe?: boolean;
  obs?: string;
}

export interface ConcursoBaremaRow {
  candidatoId: string;
  g1: number; // Formação Acadêmica (até 4,0)
  g2: number; // Produção Científica (até 3,0)
  g3: number; // Atuação Docente (até 2,0)
  g4: number; // Outras Atividades (até 1,0)
}

export interface ConcursoOcorrencia {
  id: string;
  fase: string;
  dataHora: string;
  descricao: string;
  responsavel: string;
}

export type ConcursoPapel = 'Chefia' | 'Secretaria' | 'Banca' | 'Fiscal';

export interface ConcursoFaseItem {
  id: string;
  titulo: string;
  detalhe: string;
  papel: ConcursoPapel;
  concluido: boolean;
  prazo?: string;
  obs?: string;
}

export interface ConcursoFaseExplainer {
  objetivo: string;
  responsavel: string;
  cronograma: string;
  comoFunciona: string;
  documentos: string;
  alerta: string;
}

export interface ConcursoFaseData {
  id:
    | 'precertame'
    | 'dia0'
    | 'dia1'
    | 'recursos'
    | 'titulos'
    | 'didatica'
    | 'resultado'
    | 'encerramento';
  ordem: number;
  titulo: string;
  subtitulo?: string;
  descricao: string;
  explainer?: ConcursoFaseExplainer;
  waived?: boolean;
  itens: ConcursoFaseItem[];
}

export interface ConcursoCertame {
  id: string;
  edital: string;
  processoSei: string;
  modalidade: 'substituto' | 'efetivo';
  area: string;
  unidade?: string;
  datasPeriodo?: string;
  dataInicio?: string;
  dataFim?: string;
  localGeral?: string;
  salaEscrita?: string;
  salaDidatica?: string;
  salaBanca?: string;
  emailSsn?: string;
  emailCpd?: string;
  vagas: number;
  pesoPe: number;
  pesoDi: number;
  pesoTi: number;
  pesoTiG1?: number;
  pesoTiG2?: number;
  pesoTiG3?: number;
  pesoTiG4?: number;
  parametersConfirmed: boolean;
  noOccurrences: boolean;
  fases: ConcursoFaseData[];
  candidatos: ConcursoCandidato[];
  barema: ConcursoBaremaRow[];
  ocorrencias: ConcursoOcorrencia[];
  docMatrixChecks?: Record<string, boolean>;
  status?: 'em_andamento' | 'finalizado';
  finalizadoEm?: string;
  driveFolderId?: string;
  driveFolderUrl?: string;
  atualizadoEm: string;
}

export interface PatrimonioBem {
  id: string;
  tombamento: string;
  descricao: string;
  local: string;
  estadoConservacao:
    | 'Em Uso'
    | 'Para Manutenção'
    | 'Obsoleto'
    | 'Inutilizado'
    | 'Normal'
    | 'Atenção'
    | 'Quebrado';
  observacao: string;
}

export interface PatrimonioCompra {
  id: string;
  ano: string;
  item: string;
  unidade: string;
  qtdSolicitada: number;
  qtdRecebida: number;
  statusEntrega: 'Pendente' | 'Parcial' | 'Completo';
  observacao: string;
}

export interface AppsScriptEndpointRegistro {
  id: string;
  nome: string;
  modulo: ModuloHubId;
  escopo: string;
  execUrl: string;
  sheetIdKey?: keyof SheetIdsConfig;
  sheetIdValor?: string;
  relatedSheetKeys?: Array<keyof SheetIdsConfig>;
}

export interface DriveWorkspaceFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  webViewLink?: string;
  kindLabel: string;
}

export interface GoogleDocPreview {
  documentId: string;
  title: string;
  revisionId?: string;
  contentText: string;
  headings: string[];
  wordCount: number;
  loadedAt: string;
  documentUrl: string;
}

export interface SistemasUffLink {
  id: string;
  cat: string;
  fa: string;
  titulo: string;
  freq: string;
  desc: string;
  status: 'on' | 'breve' | 'off';
  link: string;
}

export interface SsnCrossModuleDraft {
  id: string;
  sourceModule: ModuloHubId;
  targetModule: ModuloHubId;
  operation:
    | 'dts-to-gedoc'
    | 'gedoc-to-dts'
    | 'plenaria-to-gedoc'
    | 'concurso-to-gedoc'
    | 'patrimonio-to-plenaria';
  createdAt: string;
  summary: string;
  payload: {
    dtsNumero?: string;
    dtsData?: string;
    dtsEpigrafe?: string;
    dtsControle?: 'EM CONSTRUÇÃO' | 'ENVIADA' | 'PUBLICADA';
    gedocEspecie?: GedocEspecieId;
    assunto?: string;
    numero?: string;
    data?: string;
    interessado?: string;
    membros?: string;
    seiRef?: string;
    corpo?: string;
    itensLista?: GedocListItem[];
    pautaAddendum?: string;
    anexoNome?: string;
  };
}

export type AccessRole =
  | 'departamento'
  | 'comissao_planejamento'
  | 'banca_temporaria'
  | 'docente_respondente';

export interface AccessKeyRecord {
  id: string;
  label: string;
  role: AccessRole;
  docenteNome?: string;
  email?: string;
  salt: string;
  hashHex: string;
  certameId?: string;
  validFrom?: string;
  validTo?: string;
  createdAt: string;
  revoked?: boolean;
}

export interface AccessControlState {
  activeRole: AccessRole;
  activeKeyId?: string;
  activeLabel?: string;
  keys: AccessKeyRecord[];
}

export interface RoleCapabilities {
  role: AccessRole;
  canEditAfastamentos: boolean;
  canViewSiapeInDts: boolean;
  canRotateOptativas: boolean;
  canManageAccessKeys: boolean;
  canEditCadastrosMestres: boolean;
  canEditBaseDocentes: boolean;
  canAccessHubFromForm: boolean;
  canAccessCentralHub: boolean;
  allowedModules: ModuloHubId[];
  windowExpired?: boolean;
  activeCertameId?: string;
}

export interface PredictiveGradeSuggestion {
  id: string;
  docenteNome: string;
  disciplinaCodigo: string;
  disciplinaNome: string;
  turmaSugerida: string;
  turno: TurnoType;
  dia: DiaSemana;
  horario: string;
  salaId: string;
  salaLabel: string;
  chSemanal: 2 | 4;
  alunosPrevistos: number;
  motivo: string;
}

export interface UnifiedOperationsState {
  semestreAtivo: string;
  semestreStatus?: Record<string, 'rascunho' | 'confirmado'>;
  docentesOcultosSemestre?: Record<string, string[]>;
  docenteAliasMap?: Record<string, string>;
  docentesExcluidos?: string[];
  salasExcluidas?: string[];
  disciplinasExcluidas?: string[];
  docentes: DocenteRegistro[];
  disciplinasCatalogo: DisciplinaCatalogo[];
  salas: SalaRegistro[];
  regrasCH?: DocenteRegraCH[];
  alocacoesGrade: AlocacaoGrade[];
  projecoes: ProjecaoTurma[];
  filaOptativas: FilaOptativaItem[];
  qtdOptativasPlanejada?: number;
  criteriosOptativas?: OptativaCriterio[];
  afastamentos: AfastamentoRegistro[];
  scdp: ScdpRegistro[];
  sei: SeiProcesso[];
  plenarias: Record<string, PlenariaAno>;
  ementas: EmentaRegistro[];
  funcional: FuncionalRegistro[];
  respostasFormulario: FormRespostaMapa[];
  mapaOptativas?: MapaOptativaRegistro[];
  mapaOrientacoes?: MapaOrientacaoRegistro[];
  mapaPesquisas?: MapaPesquisaProjeto[];
  mapaExtensoes?: MapaExtensaoAcao[];
  mapaLicencas?: MapaLicencaRegistro[];
  mapaSugestoes?: MapaSugestaoRegistro[];
  mapaEntregas?: MapaEntregaValidacao[];
  auditoriaMapa?: AuditLogEntry[];
  dtsPublicacoes?: DtsPublicacaoRegistro[];
  membrosNaoDocentes?: MembroNaoDocente[];
  plenariaPreparacoes?: PlenariaReuniaoPreparacao[];
  gedocDocumentos?: GedocDocumentoSalvo[];
  concursosCertames?: ConcursoCertame[];
  patrimonioBens?: PatrimonioBem[];
  patrimonioCompras?: PatrimonioCompra[];
  sistemasUffLinks?: SistemasUffLink[];
  checklists: ChecklistItem[];
  manuaisVivos: LivingManualSection[];
  automacoes: WorkflowAutomationRule[];
  atividadesRecentes: WorkflowActivityLog[];
  sheetIds: SheetIdsConfig;
  alertasConferidos: string[];
  accessControl?: AccessControlState;
  ensalamentoParams?: EnsalamentoParams;
}

export interface CrossAlert {
  id: string;
  severidade: 'critica' | 'atencao' | 'info';
  categoria: string;
  titulo: string;
  detalhe: string;
  modulo: ModuloHubId;
  naoBloqueante?: boolean;
}
