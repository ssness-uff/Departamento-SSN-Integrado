import {
  AlocacaoGrade,
  DiaSemana,
  EnsalamentoParams,
  SalaRegistro,
  SugestaoEnsalamentoStatus,
  TurnoType,
  UnifiedOperationsState,
} from './types';
import { chaveNormalizada, toCodCompleto } from './normalization';
import { canonicalizarNomeCadastro } from './unification';

export const DEFAULT_ENSALAMENTO_PARAMS: EnsalamentoParams = {
  folgaPercentual: 15,
  limiteOfertaCheia: 65,
  limiteExtrasPercentual: 10,
  sizingMode: 'folga',
  comparecimentoPercentual: 85,
  extrasPosComparecimentoPercentual: 10,
  ingressantesSemestreAnterior: 170,
  overridesPrevisao: {},
};

export const EXCLUDED_ROOM_CODES = new Set<string>([
  'SSN00303',
  'SSN00304',
  'SSN00305',
  'SSN00286',
  'SSN00287',
  'SSN00288',
  'GHT00365',
  'GSO00247',
  'GSI00253',
]);

export const OFFICIAL_2027_1_ROOM_CODES = [
  '201', '203', '205', '207', '214', '216', '218',
  '303', '310', '312', '313', '315', '317', '319',
  '401', '410', '414', 'AV',
] as const;

export const SEM_FOLGA_MAX_ALUNOS = 15;
export const SEM_FOLGA_CODES = new Set<string>([
  'SSN00317', 'SSN00318', 'SSN00319', 'SSN00322', 'SSN00323',
]);
export const OPTATIVA_CODES = new Set<string>([
  'SSN00280', 'SSN00281', 'SSN00282',
]);
export const ESPECIAL_DOCENTE_LABELS = [
  'A definir',
  'PROFA. ORIUNDA DO CONCURSO',
];

export function isSalaTerceiroAndar(codigoOuId: string): boolean {
  const clean = String(codigoOuId || '').replace(/^SALA-/i, '').trim();
  return /^3\d{2}$/.test(clean);
}

export function isEspacoAvancado(sala: SalaRegistro | string): boolean {
  const cod = typeof sala === 'string'
    ? sala.replace(/^SALA-/i, '').trim().toUpperCase()
    : String(sala.codigo || '').trim().toUpperCase();
  return cod === 'AV' || cod === 'ESPAV';
}

export function isCodigoExcluidoEnsalamento(codigo: string): boolean {
  return EXCLUDED_ROOM_CODES.has(toCodCompleto(codigo));
}

export function isDocentePlaceholder(nome: string): boolean {
  const n = chaveNormalizada(nome);
  return (
    !n ||
    n === 'a definir' ||
    n === 'a confirmar' ||
    n === 'sem docente' ||
    n === 'todos os docentes' ||
    n === 'docente a definir' ||
    n === 'equipe' ||
    n.includes('oriunda do concurso') ||
    n.includes('oriundo do concurso') ||
    n.includes('professor substituto')
  );
}

export function expandHorarioSlots(horario: string): string[] {
  const h = String(horario || '').replace(/\s+/g, '').replace(/[–—]/g, '-');
  if (h === '14-18' || h === '14:00-18:00') return ['14-16', '16-18'];
  if (h === '18-22' || h === '18:00-22:00') return ['18-20', '20-22'];
  if (h === '14-16' || h === '14:00-16:00') return ['14-16'];
  if (h === '16-18' || h === '16:00-18:00') return ['16-18'];
  if (h === '18-20' || h === '18:00-20:00') return ['18-20'];
  if (h === '20-22' || h === '20:00-22:00') return ['20-22'];
  return [h || '14-18'];
}

export function calcComFolga(
  previsaoPorTurma: number,
  codigoDisciplina: string,
  params: Partial<EnsalamentoParams> = {},
  alunosReais?: number
): { base: number; comFolga: number; semFolga: boolean; formulaLabel: string } {
  const mode = params.sizingMode || 'folga';
  const folgaPct = Math.min(15, Math.max(10, Number(params.folgaPercentual ?? 15)));
  const compPct = Math.min(100, Math.max(50, Number(params.comparecimentoPercentual ?? 85)));
  const extrasCompPct = Math.min(10, Math.max(5, Number(params.extrasPosComparecimentoPercentual ?? 10)));
  const teto = Number(params.limiteOfertaCheia ?? 65);
  const fullCode = toCodCompleto(codigoDisciplina);
  const rawBase = Math.max(0, Math.round(previsaoPorTurma));
  const base = alunosReais && alunosReais > rawBase ? Math.round(alunosReais) : rawBase;
  const semFolga = SEM_FOLGA_CODES.has(fullCode) || base <= SEM_FOLGA_MAX_ALUNOS;
  if (semFolga) {
    return { base, comFolga: base, semFolga: true, formulaLabel: 'sem folga (<=15)' };
  }
  if (mode === 'comparecimento') {
    const estimado = Math.ceil(base * (compPct / 100) * (1 + extrasCompPct / 100));
    return {
      base,
      comFolga: Math.min(teto, estimado),
      semFolga: false,
      formulaLabel: `${compPct}% comp. + ${extrasCompPct}% extras`,
    };
  }
  const comFolga = Math.min(teto, Math.ceil(base * (1 + folgaPct / 100)));
  return { base, comFolga, semFolga: false, formulaLabel: `folga +${folgaPct}%` };
}

export interface AvaliacaoEnsalamento2027 {
  status: SugestaoEnsalamentoStatus;
  capacidadeBase: number;
  capacidadeMaxExtras: number;
  previsaoBase: number;
  previsaoComFolga: number;
  cadeirasExtrasNecessarias: number;
  deficitFolga: number;
  folgaRestante: number;
  severidadeRank: number;
  semFolga: boolean;
  alerta65: boolean;
  avisos: string[];
  bloqueado: boolean;
}

export function avaliarCapacidadeEnsalamento2027(
  aloc: Pick<
    AlocacaoGrade,
    'salaId' | 'disciplinaCodigo' | 'dia' | 'alunosPrevistos' | 'alunosInscritosReais' | 'previsaoBase' | 'previsaoComFolga' | 'isEvento'
  >,
  salas: SalaRegistro[],
  params: Partial<EnsalamentoParams> = {}
): AvaliacaoEnsalamento2027 {
  const teto = Number(params.limiteOfertaCheia ?? 65);
  const extrasPct = Number(params.limiteExtrasPercentual ?? 10);
  const prevInput = aloc.previsaoBase ?? aloc.alunosPrevistos;
  const { base, comFolga, semFolga } = calcComFolga(
    prevInput,
    aloc.disciplinaCodigo,
    params,
    aloc.alunosInscritosReais
  );

  if (!aloc.salaId || aloc.salaId === 'SEM-SALA') {
    return {
      status: 'sem_sala',
      capacidadeBase: 0,
      capacidadeMaxExtras: 0,
      previsaoBase: base,
      previsaoComFolga: comFolga,
      cadeirasExtrasNecessarias: 0,
      deficitFolga: comFolga,
      folgaRestante: -comFolga,
      severidadeRank: 1,
      semFolga,
      alerta65: false,
      avisos: ['Sem sala atribuída'],
      bloqueado: true,
    };
  }

  const sala = salas.find(
    (s) => s.id === aloc.salaId || s.codigo === aloc.salaId.replace(/^SALA-/i, '')
  );
  if (!sala) {
    return {
      status: 'sem_sala',
      capacidadeBase: 0,
      capacidadeMaxExtras: 0,
      previsaoBase: base,
      previsaoComFolga: comFolga,
      cadeirasExtrasNecessarias: 0,
      deficitFolga: comFolga,
      folgaRestante: -comFolga,
      severidadeRank: 1,
      semFolga,
      alerta65: false,
      avisos: [`Sala não encontrada: ${aloc.salaId}`],
      bloqueado: true,
    };
  }

  const isAV = isEspacoAvancado(sala);
  const capBase = isAV ? 60 : sala.capacidade;
  const capMaxExtras = isAV
    ? Math.min(60, sala.maxAbsoluto ?? 60)
    : Math.floor(capBase * (1 + extrasPct / 100));

  const avisos: string[] = [];

  if (isCodigoExcluidoEnsalamento(aloc.disciplinaCodigo)) {
    avisos.push(`Disciplina excluída da alocação de sala (${aloc.disciplinaCodigo})`);
  }

  if ((sala.somenteTerca || isSalaTerceiroAndar(sala.codigo)) && aloc.dia !== 'Ter') {
    avisos.push(`Sala ${sala.codigo} (3º andar) disponível apenas na terça-feira`);
  }

  if (sala.microfone === 'nao_confirmado' || !sala.microfone) {
    if (comFolga >= 45) avisos.push('Microfone: a confirmar com a comissão');
  }
  if (!sala.arCondicionado) avisos.push('Sem ar-condicionado');

  const extrasNecessarias = Math.max(0, comFolga - capBase);
  const alerta65 = !aloc.isEvento && !semFolga && capBase < teto && comFolga >= 55;

  let status: SugestaoEnsalamentoStatus = 'ok';
  let bloqueado = false;

  if (aloc.isEvento) {
    status = 'ok';
  } else if (isAV && comFolga > 60) {
    status = base > 60 ? 'bloqueado' : 'aperto';
    bloqueado = base > 60;
    avisos.push('Espaço Avançado: limite rígido de 60, sem cadeiras extras');
  } else if (capMaxExtras < base) {
    status = 'bloqueado';
    bloqueado = true;
    avisos.push(`BLOQUEAR: cabem ${capMaxExtras} (+${extrasPct}%), abaixo da previsão ${base}`);
  } else if (capMaxExtras < comFolga) {
    status = 'aperto';
    avisos.push(`APERTO: cabem ${capMaxExtras}, sem a folga de ${comFolga}`);
  } else if (extrasNecessarias > 0) {
    status = 'extras';
    avisos.push(`+${extrasNecessarias} cadeira${extrasNecessarias > 1 ? 's' : ''}`);
  }

  if (alerta65 && status !== 'bloqueado') {
    avisos.push(`não comporta ${teto} sem extras`);
  }

  if (
    (sala.somenteTerca || isSalaTerceiroAndar(sala.codigo)) &&
    aloc.dia !== 'Ter' &&
    !aloc.isEvento
  ) {
    status = 'bloqueado';
    bloqueado = true;
  }

  const deficitFolga = status === 'aperto' || status === 'bloqueado'
    ? Math.max(0, comFolga - capMaxExtras)
    : 0;
  const folgaRestante = capMaxExtras - comFolga;
  const severidadeRank =
    status === 'bloqueado' ? 0 :
    status === 'aperto' ? 2 :
    status === 'extras' ? 3 : 4;

  return {
    status,
    capacidadeBase: capBase,
    capacidadeMaxExtras: capMaxExtras,
    previsaoBase: base,
    previsaoComFolga: comFolga,
    cadeirasExtrasNecessarias: extrasNecessarias,
    deficitFolga,
    folgaRestante,
    severidadeRank,
    semFolga,
    alerta65,
    avisos,
    bloqueado,
  };
}

export interface SugestaoSalaAlivio {
  salaId: string;
  salaCodigo: string;
  capacidadeBase: number;
  capacidadeMaxExtras: number;
  statusDestino: SugestaoEnsalamentoStatus;
  folgaRestante: number;
  deficitFolga: number;
  melhoraStatus: boolean;
  temAr: boolean;
  microfone: SalaRegistro['microfone'];
  avisos: string[];
  score: number;
  motivo: string;
}

/**
 * Ranqueia até 3 salas físicas livres no mesmo dia/horário para aliviar
 * turmas em situação de APERTO, BLOQUEADO, CHOQUE ou SEM-SALA.
 */
export function sugerirSalasAlivio(
  aloc: AlocacaoGrade,
  todasAlocacoes: AlocacaoGrade[],
  salas: SalaRegistro[],
  params: Partial<EnsalamentoParams> = {},
  limite = 3
): SugestaoSalaAlivio[] {
  const atualAval = avaliarCapacidadeEnsalamento2027(aloc, salas, params);
  const targetSlots = new Set(expandHorarioSlots(aloc.horario));
  const occupiedRoomIds = new Set<string>();

  for (const other of todasAlocacoes) {
    if (other.id === aloc.id) continue;
    if (other.semestre !== aloc.semestre) continue;
    if (other.dia !== aloc.dia) continue;
    if (!other.salaId || other.salaId === 'SEM-SALA') continue;
    const otherSlots = expandHorarioSlots(other.horario);
    if (otherSlots.some((sh) => targetSlots.has(sh))) {
      occupiedRoomIds.add(other.salaId);
    }
  }

  const out: SugestaoSalaAlivio[] = [];
  for (const sala of salas) {
    if (sala.foraEnsalamento20271) continue;
    if (sala.id === aloc.salaId) continue;
    if (occupiedRoomIds.has(sala.id)) continue;
    if ((sala.somenteTerca || isSalaTerceiroAndar(sala.codigo)) && aloc.dia !== 'Ter') continue;

    const candAval = avaliarCapacidadeEnsalamento2027(
      { ...aloc, salaId: sala.id },
      salas,
      params
    );
    if (candAval.bloqueado) continue;

    const melhoraStatus = candAval.severidadeRank > atualAval.severidadeRank;
    const reduzDeficit = candAval.deficitFolga < atualAval.deficitFolga;
    const saiDoChoque = ocupadaNoSlot(aloc, todasAlocacoes);

    if (!melhoraStatus && !reduzDeficit && !saiDoChoque) continue;

    const isAV = isEspacoAvancado(sala);
    let score = 0;
    if (candAval.status === 'ok') score += 1000;
    else if (candAval.status === 'extras') score += 700;
    else if (candAval.status === 'aperto') score += 350;
    if (isAV) score -= 220;
    if (sala.arCondicionado) score += 25;
    if (candAval.previsaoComFolga >= 45) {
      if (sala.microfone === 'sim') score += 20;
      else if (sala.microfone === 'nao') score -= 25;
    }
    // Prefere menor desperdício de lugares sem sacrificar a folga
    const desperdicio = Math.max(0, candAval.capacidadeBase - candAval.previsaoComFolga);
    score -= desperdicio;
    score -= candAval.deficitFolga * 20;

    const partes: string[] = [];
    if (candAval.status === 'ok') {
      partes.push(`Cabe com folga (${candAval.capacidadeBase}/${candAval.capacidadeMaxExtras} lug.)`);
    } else if (candAval.status === 'extras') {
      partes.push(`+${candAval.cadeirasExtrasNecessarias} cad. (máx. ${candAval.capacidadeMaxExtras})`);
    } else {
      partes.push(`Reduz aperto (faltam ${candAval.deficitFolga} lug.)`);
    }
    if (sala.arCondicionado) partes.push('AC');
    if (isAV) partes.push('Esp. Avançado');
    else if (candAval.previsaoComFolga >= 45 && sala.microfone === 'nao_confirmado') partes.push('mic. a confirmar');

    out.push({
      salaId: sala.id,
      salaCodigo: sala.codigo,
      capacidadeBase: candAval.capacidadeBase,
      capacidadeMaxExtras: candAval.capacidadeMaxExtras,
      statusDestino: candAval.status,
      folgaRestante: candAval.folgaRestante,
      deficitFolga: candAval.deficitFolga,
      melhoraStatus,
      temAr: Boolean(sala.arCondicionado),
      microfone: sala.microfone,
      avisos: candAval.avisos,
      score,
      motivo: partes.join(' · '),
    });
  }

  return out.sort((a, b) => b.score - a.score).slice(0, Math.max(1, limite));
}

function ocupadaNoSlot(aloc: AlocacaoGrade, todas: AlocacaoGrade[]): boolean {
  if (!aloc.salaId || aloc.salaId === 'SEM-SALA') return true;
  const slots = new Set(expandHorarioSlots(aloc.horario));
  return todas.some(
    (other) =>
      other.id !== aloc.id &&
      other.semestre === aloc.semestre &&
      other.dia === aloc.dia &&
      other.salaId === aloc.salaId &&
      expandHorarioSlots(other.horario).some((sh) => slots.has(sh))
  );
}

export interface ResumoCriticoGrade {
  total: number;
  bloqueado: number;
  aperto: number;
  extras: number;
  semSala: number;
  choquesTurmas: number;
  choquesSala: number;
  choquesDocente: number;
  maiorDeficitFolga: number;
  turmasComAlerta: number;
}

export function computeResumoCriticoGrade(
  validacao: ValidacaoLoteResult,
  conflictingIds: Set<string>
): ResumoCriticoGrade {
  let maiorDeficitFolga = 0;
  let turmasComAlerta = 0;
  for (const [id, av] of validacao.byIdStatus.entries()) {
    if (av.deficitFolga > maiorDeficitFolga) maiorDeficitFolga = av.deficitFolga;
    if (av.status !== 'ok' || conflictingIds.has(id)) {
      turmasComAlerta++;
    }
  }
  return {
    total: validacao.total,
    bloqueado: validacao.bloqueado,
    aperto: validacao.aperto,
    extras: validacao.extras,
    semSala: validacao.semSala,
    choquesTurmas: conflictingIds.size,
    choquesSala: validacao.roomConflicts.length,
    choquesDocente: validacao.docConflicts.length,
    maiorDeficitFolga,
    turmasComAlerta,
  };
}

export interface PrevisaoReferenciaRow {
  codigo: string;
  disciplina: string;
  v20261: number;
  v20262: number;
  previsao: number;
  turmasTabela: number;
  turmasPlano73: number;
  porTurmaTabela: number;
  comFolgaTabela: number;
  isFundamentosI?: boolean;
  nota?: string;
}

export const PREVISAO_2027_1_REFERENCE: PrevisaoReferenciaRow[] = [
  { codigo: 'SSN00298', disciplina: 'Introdução ao Serviço Social', v20261: 55, v20262: 91, previsao: 55, turmasTabela: 1, turmasPlano73: 1, porTurmaTabela: 55, comFolgaTabela: 64 },
  { codigo: 'SSN00299', disciplina: 'Estudos Filosóficos', v20261: 56, v20262: 101, previsao: 56, turmasTabela: 1, turmasPlano73: 1, porTurmaTabela: 56, comFolgaTabela: 65 },
  { codigo: 'SSN00321', disciplina: 'Universidade e Conhecimento', v20261: 55, v20262: 93, previsao: 55, turmasTabela: 1, turmasPlano73: 1, porTurmaTabela: 55, comFolgaTabela: 64 },
  { codigo: 'SSN00291', disciplina: 'Fundamentos I', v20261: 92, v20262: 52, previsao: 86, turmasTabela: 2, turmasPlano73: 2, porTurmaTabela: 43, comFolgaTabela: 50, isFundamentosI: true, nota: 'Baseada nos ingressantes do semestre anterior (.2: 260–300 vs .1: 166–170)' },
  { codigo: 'SSN00292', disciplina: 'Fundamentos II', v20261: 38, v20262: 86, previsao: 38, turmasTabela: 1, turmasPlano73: 1, porTurmaTabela: 38, comFolgaTabela: 44 },
  { codigo: 'SSN00293', disciplina: 'Fundamentos III', v20261: 59, v20262: 35, previsao: 59, turmasTabela: 1, turmasPlano73: 2, porTurmaTabela: 59, comFolgaTabela: 65, nota: 'Divergência: plano 73 linhas divide em 2 turmas (30/35)' },
  { codigo: 'SSN00294', disciplina: 'Fundamentos IV', v20261: 48, v20262: 59, previsao: 48, turmasTabela: 1, turmasPlano73: 1, porTurmaTabela: 48, comFolgaTabela: 56 },
  { codigo: 'SSN00295', disciplina: 'Ontológicos da Ética', v20261: 44, v20262: 59, previsao: 44, turmasTabela: 1, turmasPlano73: 1, porTurmaTabela: 44, comFolgaTabela: 51 },
  { codigo: 'SSN00306', disciplina: 'Pensamento Social I', v20261: 59, v20262: 65, previsao: 59, turmasTabela: 1, turmasPlano73: 1, porTurmaTabela: 59, comFolgaTabela: 65 },
  { codigo: 'SSN00311', disciplina: 'Pensamento Social II', v20261: 48, v20262: 48, previsao: 48, turmasTabela: 1, turmasPlano73: 2, porTurmaTabela: 48, comFolgaTabela: 56, nota: 'Divergência: plano 73 linhas divide em 2 turmas (24/28)' },
  { codigo: 'SSN00296', disciplina: 'Crítica da Economia Política', v20261: 65, v20262: 54, previsao: 65, turmasTabela: 2, turmasPlano73: 2, porTurmaTabela: 32, comFolgaTabela: 37, nota: '65÷2=32,5 (tabela arredonda para 32/37)' },
  { codigo: 'SSN00307', disciplina: 'Pesquisa Social', v20261: 87, v20262: 75, previsao: 87, turmasTabela: 2, turmasPlano73: 2, porTurmaTabela: 44, comFolgaTabela: 51 },
  { codigo: 'SSN00308', disciplina: 'Planejamento Social', v20261: 64, v20262: 51, previsao: 64, turmasTabela: 2, turmasPlano73: 1, porTurmaTabela: 32, comFolgaTabela: 37, nota: 'Divergência crítica: plano 73 unifica em 1 turma (64/65 na Sala 207)' },
  { codigo: 'SSN00309', disciplina: 'Política Social I', v20261: 41, v20262: 71, previsao: 41, turmasTabela: 1, turmasPlano73: 1, porTurmaTabela: 41, comFolgaTabela: 48 },
  { codigo: 'SSN00310', disciplina: 'Política Social II', v20261: 67, v20262: 48, previsao: 67, turmasTabela: 2, turmasPlano73: 2, porTurmaTabela: 34, comFolgaTabela: 40 },
  { codigo: 'SSN00284', disciplina: 'Acumulação Capitalista', v20261: 44, v20262: 92, previsao: 44, turmasTabela: 1, turmasPlano73: 1, porTurmaTabela: 44, comFolgaTabela: 51 },
  { codigo: 'SSN00285', disciplina: 'Direitos Humanos', v20261: 67, v20262: 41, previsao: 67, turmasTabela: 2, turmasPlano73: 2, porTurmaTabela: 34, comFolgaTabela: 40 },
  { codigo: 'SSN00289', disciplina: 'Famílias e Políticas', v20261: 79, v20262: 46, previsao: 79, turmasTabela: 2, turmasPlano73: 2, porTurmaTabela: 40, comFolgaTabela: 46 },
  { codigo: 'SSN00290', disciplina: 'Formação Social', v20261: 78, v20262: 72, previsao: 78, turmasTabela: 2, turmasPlano73: 2, porTurmaTabela: 39, comFolgaTabela: 45 },
  { codigo: 'SSN00313', disciplina: 'Questão Étnico-racial', v20261: 64, v20262: 51, previsao: 64, turmasTabela: 2, turmasPlano73: 2, porTurmaTabela: 32, comFolgaTabela: 37 },
  { codigo: 'SSN00314', disciplina: 'Questão Urbana', v20261: 52, v20262: 62, previsao: 52, turmasTabela: 1, turmasPlano73: 2, porTurmaTabela: 52, comFolgaTabela: 60, nota: 'Divergência: plano 73 linhas divide em 2 turmas (26/30)' },
  { codigo: 'SSN00315', disciplina: 'Gênero', v20261: 68, v20262: 56, previsao: 68, turmasTabela: 2, turmasPlano73: 2, porTurmaTabela: 34, comFolgaTabela: 40 },
  { codigo: 'SSN00316', disciplina: 'Espaços Sócio-ocupacionais', v20261: 49, v20262: 71, previsao: 49, turmasTabela: 1, turmasPlano73: 1, porTurmaTabela: 49, comFolgaTabela: 57 },
  { codigo: 'SSN00300', disciplina: 'Movimentos Sociais', v20261: 44, v20262: 76, previsao: 44, turmasTabela: 1, turmasPlano73: 2, porTurmaTabela: 44, comFolgaTabela: 51, nota: 'Divergência: plano 73 linhas divide em 2 turmas (22/26)' },
  { codigo: 'SSN00320', disciplina: 'Teoria Política', v20261: 99, v20262: 49, previsao: 99, turmasTabela: 2, turmasPlano73: 2, porTurmaTabela: 50, comFolgaTabela: 58 },
];

interface RawSugestao20271 {
  dia: DiaSemana;
  horario: string;
  sala: string;
  codigo: string;
  disciplina: string;
  docente: string;
  previsao: number;
  comFolga: number;
  obs?: string;
}

// Exatamente as 73 alocações oficiais do prompt de Planejamento 2027.1
export const SUGESTOES_2027_1_RAW: RawSugestao20271[] = [
  { dia: 'Seg', horario: '14-18', sala: '205', codigo: 'SSN00296', disciplina: 'Introdução à Crítica da Economia Política', docente: 'FRANCINE HELFREICH', previsao: 32, comFolga: 37 },
  { dia: 'Seg', horario: '14-18', sala: '214', codigo: 'SSN00315', disciplina: 'Relações Sociais de Gênero, Questão Social e Serviço Social', docente: 'ANA CRISTINA', previsao: 34, comFolga: 40 },
  { dia: 'Seg', horario: '14-18', sala: '216', codigo: 'SSN00281', disciplina: 'Tópicos variáveis em fundamentos do Serviço Social (Laicidade e liberdade religiosa)', docente: 'LUCÍLIA CARVALHO', previsao: 35, comFolga: 41, obs: 'estimativa fraca (optativa)' },
  { dia: 'Seg', horario: '14-18', sala: '218', codigo: 'SSN00301', disciplina: 'OTP I', docente: 'TATIANA REIS', previsao: 22, comFolga: 26 },
  { dia: 'Seg', horario: '14-18', sala: '414', codigo: 'SSN00300', disciplina: 'Movimentos Sociais e Serviço Social', docente: 'JULIANO ZANCANELO', previsao: 22, comFolga: 26 },
  { dia: 'Seg', horario: '18-22', sala: '201', codigo: 'SSN00313', disciplina: 'Questão étnico-racial no Brasil e Serviço Social', docente: 'JACQUELINE BOTELHO', previsao: 32, comFolga: 37 },
  { dia: 'Seg', horario: '18-22', sala: '203', codigo: 'SSN00285', disciplina: 'Direitos Humanos e Legislação Social', docente: 'A definir', previsao: 34, comFolga: 40 },
  { dia: 'Seg', horario: '18-22', sala: '205', codigo: 'SSN00302', disciplina: 'OTP II', docente: 'LUCÍLIA CARVALHO', previsao: 22, comFolga: 26 },
  { dia: 'Seg', horario: '18-22', sala: '214', codigo: 'SSN00290', disciplina: 'Formação Social Brasileira', docente: 'IVAN DUCATTI', previsao: 39, comFolga: 45 },
  { dia: 'Seg', horario: '18-22', sala: '216', codigo: 'SSN00280', disciplina: 'Tópicos variáveis da vida social e da formação social brasileira (Violência)', docente: 'FÁBIO SIMAS', previsao: 35, comFolga: 41, obs: 'estimativa fraca (optativa)' },
  { dia: 'Seg', horario: '18-22', sala: '218', codigo: 'SSN00307', disciplina: 'Pesquisa Social e Serviço Social', docente: 'ETHIENE SANTOS', previsao: 44, comFolga: 51 },
  { dia: 'Seg', horario: '18-22', sala: '401', codigo: 'SSN00296', disciplina: 'Introdução à Crítica da Economia Política', docente: 'PROFA. ORIUNDA DO CONCURSO', previsao: 32, comFolga: 37 },
  { dia: 'Seg', horario: '18-22', sala: '410', codigo: 'SSN00282', disciplina: 'Tópicos variáveis da vida social e da formação social brasileira (Florestan Fernandes)', docente: 'KÁTIA LIMA', previsao: 25, comFolga: 29, obs: 'estimativa fraca (optativa)' },
  { dia: 'Seg', horario: '18-22', sala: '414', codigo: 'SSN00307', disciplina: 'Pesquisa Social e Serviço Social*', docente: 'A definir', previsao: 44, comFolga: 51 },

  { dia: 'Ter', horario: '14-18', sala: '214', codigo: 'SSN00280', disciplina: 'Tópicos variáveis da vida social e da formação social brasileira (Capitalismo e Religião)', docente: 'LUIZ MARCOS', previsao: 35, comFolga: 41, obs: 'estimativa fraca (optativa)' },
  { dia: 'Ter', horario: '14-18', sala: '310', codigo: 'SSN00311', disciplina: 'Pensamento Social II', docente: 'JAVIER BLANK', previsao: 24, comFolga: 28 },
  { dia: 'Ter', horario: '14-18', sala: '312', codigo: 'SSN00319', disciplina: 'SAE III', docente: 'VALÉRIA BICUDO', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '14-18', sala: '315', codigo: 'SSN00318', disciplina: 'SAE II', docente: 'FÁBIO SIMAS', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '14-18', sala: '317', codigo: 'SSN00317', disciplina: 'SAE I', docente: 'LARISSA DAHMER', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '18-22', sala: '201', codigo: 'SSN00298', disciplina: 'Introdução ao Serviço Social – A', docente: 'ADRIANYCE SOUSA', previsao: 55, comFolga: 64, obs: 'APERTO: cabem 56, sem a folga de 64' },
  { dia: 'Ter', horario: '18-22', sala: '203', codigo: 'SSN00319', disciplina: 'SAE III', docente: 'ÁUREA DIAS', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '18-22', sala: '205', codigo: 'SSN00322', disciplina: 'Oficina de Supervisão de Estágio I', docente: 'PAULA KROPF', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '18-22', sala: '207', codigo: 'SSN00308', disciplina: 'Planejamento Social e Serviço Social', docente: 'ETHIENE SANTOS', previsao: 64, comFolga: 65, obs: '+3 cadeiras; alerta: não comporta 65 sem extras' },
  { dia: 'Ter', horario: '18-22', sala: '214', codigo: 'SSN00281', disciplina: 'Tópicos variáveis em Fundamentos do Serviço Social (Razão miserável)', docente: 'PRISCILA KEIKO', previsao: 35, comFolga: 41, obs: 'estimativa fraca (optativa)' },
  { dia: 'Ter', horario: '18-22', sala: '216', codigo: 'SSN00293', disciplina: 'Fundamentos Hist. e Teórico-Met. do Serviço Social III', docente: 'CAROL VAZQUEZ', previsao: 30, comFolga: 35 },
  { dia: 'Ter', horario: '18-22', sala: '218', codigo: 'SSN00284', disciplina: 'Acumulação Capitalista e Questão Social - A', docente: 'JAVIER BLANK', previsao: 44, comFolga: 51 },
  { dia: 'Ter', horario: '18-22', sala: '303', codigo: 'SSN00319', disciplina: 'SAE III', docente: 'ANGELA VASCONCELOS', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '18-22', sala: '310', codigo: 'SSN00318', disciplina: 'SAE II', docente: 'JÚLIA DE PAULA', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '18-22', sala: '312', codigo: 'SSN00317', disciplina: 'SAE I', docente: 'ELIANE GUIMARÃES', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '18-22', sala: '313', codigo: 'SSN00318', disciplina: 'SAE II', docente: 'LARISSA DAHMER', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '18-22', sala: '315', codigo: 'SSN00317', disciplina: 'SAE I', docente: 'EBE CAMPINHA', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '18-22', sala: '317', codigo: 'SSN00317', disciplina: 'SAE I', docente: 'ADRIANA RAMOS', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '18-22', sala: '319', codigo: 'SSN00318', disciplina: 'SAE II', docente: 'JULIANO ZANCANELO', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '18-22', sala: '401', codigo: 'SSN00319', disciplina: 'SAE III', docente: 'PROFA. ORIUNDA DO CONCURSO', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '18-22', sala: '410', codigo: 'SSN00319', disciplina: 'SAE III', docente: 'TATIANA DAHMER', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },
  { dia: 'Ter', horario: '18-22', sala: '414', codigo: 'SSN00323', disciplina: 'Oficina de Supervisão de Estágio II', docente: 'SULAMITA BEZERRA', previsao: 15, comFolga: 15, obs: 'sem folga (<=15)' },

  { dia: 'Qua', horario: '14-18', sala: '203', codigo: 'SSN00313', disciplina: 'Questão Étnico-racial no Brasil e Serviço Social', docente: 'A definir', previsao: 32, comFolga: 37 },
  { dia: 'Qua', horario: '14-18', sala: '410', codigo: 'SSN00302', disciplina: 'OTP II', docente: 'ELIANE GUIMARÃES', previsao: 22, comFolga: 26 },
  { dia: 'Qua', horario: '14-18', sala: '414', codigo: 'SSN00320', disciplina: 'Teoria Política', docente: 'A definir', previsao: 50, comFolga: 58, obs: '+3 cadeiras; alerta: não comporta 65' },
  { dia: 'Qua', horario: '18-22', sala: '203', codigo: 'SSN00309', disciplina: 'Política Social I', docente: 'HENRIQUE ROZENDO', previsao: 41, comFolga: 48 },
  { dia: 'Qua', horario: '18-22', sala: '205', codigo: 'SSN00289', disciplina: 'Famílias, Políticas Sociais e Serviço Social no Brasil', docente: 'ETHIENE SANTOS', previsao: 40, comFolga: 46 },
  { dia: 'Qua', horario: '18-22', sala: '216', codigo: 'SSN00280', disciplina: 'Tópicos variáveis da vida social e da formação social brasileira (Questão indígena)', docente: 'JACQUELINE BOTELHO', previsao: 35, comFolga: 41, obs: 'estimativa fraca (optativa)' },
  { dia: 'Qua', horario: '18-22', sala: '218', codigo: 'SSN00295', disciplina: 'Fundamentos Ontológicos da ética e ética profissional', docente: 'ADRIANYCE SOUSA', previsao: 44, comFolga: 51 },
  { dia: 'Qua', horario: '18-22', sala: '401', codigo: 'SSN00315', disciplina: 'Relações Sociais de Gênero, Questão Social e Serviço Social', docente: 'CAMILA CARDUZ', previsao: 34, comFolga: 40 },
  { dia: 'Qua', horario: '18-22', sala: '410', codigo: 'SSN00300', disciplina: 'Movimentos Sociais e Serviço Social', docente: 'A definir', previsao: 22, comFolga: 26 },

  { dia: 'Qui', horario: '14-18', sala: '203', codigo: 'SSN00289', disciplina: 'Famílias, Políticas Sociais e Serviço Social no Brasil', docente: 'GLEYCE LIMA', previsao: 40, comFolga: 46 },
  { dia: 'Qui', horario: '14-18', sala: '205', codigo: 'SSN00282', disciplina: 'Tópicos variáveis em políticas sociais e Serviço Social (Álcool e drogas / Saúde Mental)', docente: 'TATIANA REIS', previsao: 35, comFolga: 41, obs: 'estimativa fraca (optativa)' },
  { dia: 'Qui', horario: '14-18', sala: '214', codigo: 'SSN00282', disciplina: 'Tópicos variáveis da vida social e da formação social brasileira (Fome capitalista)', docente: 'CAMILA CARDUZ', previsao: 35, comFolga: 41, obs: 'estimativa fraca (optativa)' },
  { dia: 'Qui', horario: '14-18', sala: '216', codigo: 'SSN00293', disciplina: 'Fundamentos Históricos e Teórico-Metodológicos III', docente: 'ADRIANA RAMOS', previsao: 30, comFolga: 35 },
  { dia: 'Qui', horario: '14-18', sala: '218', codigo: 'SSN00291', disciplina: 'Fundamentos Históricos e Teórico-Metodológicos I - A', docente: 'LUZIA GALAXE', previsao: 43, comFolga: 50 },
  { dia: 'Qui', horario: '14-18', sala: '410', codigo: 'SSN00314', disciplina: 'Questão Urbana, Agrária e Ambiental*', docente: 'IVAN DUCATTI', previsao: 26, comFolga: 30 },
  { dia: 'Qui', horario: '18-22', sala: '201', codigo: 'SSN00321', disciplina: 'Universidade e produção do conhecimento', docente: 'KÁTIA LIMA', previsao: 55, comFolga: 64, obs: 'APERTO: cabem 56, sem a folga de 64' },
  { dia: 'Qui', horario: '18-22', sala: '203', codigo: 'SSN00302', disciplina: 'OTP II', docente: 'A definir', previsao: 22, comFolga: 26 },
  { dia: 'Qui', horario: '18-22', sala: '207', codigo: 'SSN00306', disciplina: 'Pensamento Social I', docente: 'A definir', previsao: 59, comFolga: 65, obs: '+3 cadeiras; alerta: não comporta 65 sem extras' },
  { dia: 'Qui', horario: '18-22', sala: '214', codigo: 'SSN00301', disciplina: 'OTP I', docente: 'CAROL VAZQUEZ', previsao: 22, comFolga: 26 },
  { dia: 'Qui', horario: '18-22', sala: '216', codigo: 'SSN00282', disciplina: 'Tópicos variáveis em políticas sociais e Serviço Social (Serviço Social e educação)', docente: 'GLEYCE FIGUEIREDO', previsao: 35, comFolga: 41, obs: 'estimativa fraca (optativa)' },
  { dia: 'Qui', horario: '18-22', sala: '218', codigo: 'SSN00291', disciplina: 'Fundamentos Históricos e Teórico-Metodológicos I - A', docente: 'PRISCILA KEIKO', previsao: 43, comFolga: 50 },
  { dia: 'Qui', horario: '18-22', sala: '410', codigo: 'SSN00311', disciplina: 'Pensamento Social II', docente: 'ANDRÉA VALE', previsao: 24, comFolga: 28 },
  { dia: 'Qui', horario: '18-22', sala: '414', codigo: 'SSN00294', disciplina: 'Fundamentos Hist. Teóricos e Metodológicos do Serviço Social – IV', docente: 'A definir', previsao: 48, comFolga: 56, obs: '+1 cadeira' },

  { dia: 'Sex', horario: '14-18', sala: '201', codigo: 'SSN00285', disciplina: 'Direitos Humanos e Legislação Social', docente: 'A definir', previsao: 34, comFolga: 40 },
  { dia: 'Sex', horario: '14-18', sala: '203', codigo: 'SSN00280', disciplina: 'Tópicos variáveis da vida social e da formação social brasileira (Mundo do trabalho)', docente: 'VALÉRIA BICUDO', previsao: 35, comFolga: 41, obs: 'estimativa fraca (optativa)' },
  { dia: 'Sex', horario: '14-18', sala: '205', codigo: 'SSN00310', disciplina: 'Política Social II - A', docente: 'A definir', previsao: 34, comFolga: 40 },
  { dia: 'Sex', horario: '14-18', sala: '216', codigo: 'SSN00290', disciplina: 'Formação Social Brasileira', docente: 'LETÍCIA BATISTA', previsao: 39, comFolga: 45 },
  { dia: 'Sex', horario: '14-16', sala: '410', codigo: 'SSN00143', disciplina: 'Cidadania, Direitos e Espaços Sócio-Políticos', docente: 'JÚLIA DE PAULA', previsao: 10, comFolga: 12, obs: 'créditos externos (Engenharias/Química)' },
  { dia: 'Sex', horario: '16-18', sala: '410', codigo: 'SSN00143', disciplina: 'Cidadania, Direitos e Espaços Sócio-Políticos', docente: 'JÚLIA DE PAULA', previsao: 10, comFolga: 12, obs: 'créditos externos (Engenharias/Química)' },
  { dia: 'Sex', horario: '18-22', sala: '201', codigo: 'SSN00301', disciplina: 'OTP I', docente: 'ÁUREA DIAS', previsao: 22, comFolga: 26 },
  { dia: 'Sex', horario: '18-22', sala: '205', codigo: 'SSN00282', disciplina: 'Tópicos variáveis em políticas sociais e Serviço Social (Previdência social)', docente: 'LUZIA GALAXE', previsao: 35, comFolga: 41, obs: 'estimativa fraca (optativa)' },
  { dia: 'Sex', horario: '18-22', sala: '207', codigo: 'SSN00299', disciplina: 'Introdução aos estudos filosóficos - A', docente: 'LUIZ MARCOS', previsao: 56, comFolga: 65, obs: '+3 cadeiras; alerta: não comporta 65 sem extras' },
  { dia: 'Sex', horario: '18-22', sala: '214', codigo: 'SSN00292', disciplina: 'Fundamentos Históricos e Teórico-Metodológicos II - A', docente: 'A definir', previsao: 38, comFolga: 44 },
  { dia: 'Sex', horario: '18-22', sala: '216', codigo: 'SSN00310', disciplina: 'Política Social II - A', docente: 'A definir', previsao: 34, comFolga: 40 },
  { dia: 'Sex', horario: '18-22', sala: '401', codigo: 'SSN00316', disciplina: 'Serviço Social e os espaços sócio-ocupacionais', docente: 'LETÍCIA BATISTA', previsao: 49, comFolga: 57, obs: '+5 cadeiras' },
  { dia: 'Sex', horario: '18-22', sala: '410', codigo: 'SSN00314', disciplina: 'Questão urbana, agrária e ambiental*', docente: 'CAROL VAZQUEZ', previsao: 26, comFolga: 30 },
  { dia: 'Sex', horario: '18-22', sala: '414', codigo: 'SSN00320', disciplina: 'Teoria Política', docente: 'ANDRÉA VALE', previsao: 50, comFolga: 58, obs: '+3 cadeiras; alerta: não comporta 65' },
];

const DIVERGENT_CODES = new Map<string, string>([
  ['SSN00308', 'Divergência: tabela sugere 2 turmas (32/37), plano unifica em 1 turma (64/65)'],
  ['SSN00293', 'Divergência: tabela sugere 1 turma (59/65), plano divide em 2 turmas (30/35)'],
  ['SSN00311', 'Divergência: tabela sugere 1 turma (48/56), plano divide em 2 turmas (24/28)'],
  ['SSN00314', 'Divergência: tabela sugere 1 turma (52/60), plano divide em 2 turmas (26/30)'],
  ['SSN00300', 'Divergência: tabela sugere 1 turma (44/51), plano divide em 2 turmas (22/26)'],
]);

export function buildSugestoes20271(
  state: Pick<UnifiedOperationsState, 'docentes' | 'salas' | 'docenteAliasMap' | 'ensalamentoParams'>,
  paramsOverride?: Partial<EnsalamentoParams>
): AlocacaoGrade[] {
  const params = {
    ...DEFAULT_ENSALAMENTO_PARAMS,
    ...(state.ensalamentoParams || {}),
    ...(paramsOverride || {}),
  };

  const docByNorm = new Map<string, (typeof state.docentes)[number]>();
  for (const d of state.docentes) {
    docByNorm.set(chaveNormalizada(d.nome), d);
  }

  return SUGESTOES_2027_1_RAW.map((row, idx) => {
    const turno: TurnoType = /^1[46]/.test(row.horario) ? 'Tarde' : 'Noite';
    const isOptativa = OPTATIVA_CODES.has(row.codigo);
    const salaId = `SALA-${row.sala}`;
    const isPlaceholder = isDocentePlaceholder(row.docente);
    const canonNome = isPlaceholder
      ? row.docente
      : canonicalizarNomeCadastro(row.docente, state.docenteAliasMap);
    const docMatch = isPlaceholder ? undefined : docByNorm.get(chaveNormalizada(canonNome));

    // Regra de ouro: nunca inventar códigos de docentes não cadastrados
    const docenteId = docMatch?.id || '';
    const displayDocente = docMatch?.nome || (isPlaceholder ? row.docente : canonNome);

    const { base, comFolga } = calcComFolga(row.previsao, row.codigo, params);
    const aval = avaliarCapacidadeEnsalamento2027(
      {
        salaId,
        disciplinaCodigo: row.codigo,
        dia: row.dia,
        alunosPrevistos: base,
        previsaoBase: base,
        previsaoComFolga: comFolga,
      },
      state.salas,
      params
    );

    const alertas = [...aval.avisos];
    if (docMatch && docMatch.ativo === false) {
      alertas.unshift(
        `Docente inativo (${docMatch.motivoInativacao || 'Desligado'}) — substituir antes de salvar`
      );
    }
    const divMsg = DIVERGENT_CODES.get(row.codigo);
    if (divMsg) alertas.push(divMsg);
    if (
      row.codigo === 'SSN00282' &&
      chaveNormalizada(row.disciplina).includes('florestan fernandes')
    ) {
      alertas.push('Conferir código: título corresponde a SSN00280 (Vida Social)');
    }
    if (row.obs && !alertas.some((a) => chaveNormalizada(a).includes(chaveNormalizada(row.obs || '')))) {
      alertas.push(row.obs);
    }

    // Sugestões de alívio 1-clique encontradas na auditoria real das 73 linhas
    let alivioSugerido: AlocacaoGrade['alivioSugerido'];
    if (row.dia === 'Qua' && row.horario === '14-18' && row.sala === '414' && row.codigo === 'SSN00320') {
      alivioSugerido = {
        tipo: 'mover',
        salaDestinoCodigo: '207',
        salaDestinoId: 'SALA-207',
        descricao: 'Mover para Sala 207 (62 lug., livre na Quarta 14–18) e eliminar alerta +3 cadeiras',
      };
    } else if (row.dia === 'Qui' && row.horario === '18-22' && row.sala === '201' && row.codigo === 'SSN00321') {
      alivioSugerido = {
        tipo: 'mover',
        salaDestinoCodigo: '401',
        salaDestinoId: 'SALA-401',
        descricao: 'Mover para Sala 401 (52/57 lug., livre na Quinta 18–22) para reduzir aperto',
      };
    } else if (row.dia === 'Ter' && row.horario === '18-22' && row.sala === '201' && row.codigo === 'SSN00298') {
      alivioSugerido = {
        tipo: 'trocar',
        salaDestinoCodigo: '303',
        salaDestinoId: 'SALA-303',
        trocarComCodigo: 'SSN00319',
        trocarComDocente: 'Angela',
        descricao: 'Trocar com Sala 303 (55/60 lug., ocupada por SAE III com 15 alunos)',
      };
    }

    const baseTurma = isPlaceholder
      ? 'AD'
      : displayDocente.replace(/[^A-Za-z]/g, '').charAt(0).toUpperCase() || 'A';

    return {
      id: `SUG-271-${String(idx + 1).padStart(2, '0')}`,
      semestre: '2027.1',
      docenteId,
      docenteNome: displayDocente,
      disciplinaCodigo: row.codigo,
      disciplinaNome: row.disciplina,
      turma: `${baseTurma}${((idx % 9) + 1)}`,
      dia: row.dia,
      horario: row.horario,
      turno,
      chSemanal: row.horario === '14-16' || row.horario === '16-18' ? 2 : 4,
      salaId,
      alunosPrevistos: base,
      isOptativa,
      periodoCodigo: isOptativa ? 'OP' : row.codigo === 'SSN00143' ? 'EX' : `${turno === 'Noite' ? 'N' : 'V'}`,
      isSugestao: true,
      sugestaoOrigem: '2027_1_oficial',
      sugestaoStatus: aval.status,
      previsaoBase: base,
      previsaoComFolga: comFolga,
      cadeirasExtrasNecessarias: aval.cadeirasExtrasNecessarias,
      observacaoEnsalamento: row.obs || '',
      alertasValidacao: alertas,
      alivioSugerido,
    };
  });
}

export interface ValidacaoLoteResult {
  total: number;
  ok: number;
  extras: number;
  aperto: number;
  bloqueado: number;
  semSala: number;
  docentesInativos: number;
  roomConflicts: Array<{ slot: string; sala: string; ids: string[]; label: string }>;
  docConflicts: Array<{ slot: string; docente: string; ids: string[]; label: string }>;
  nonTuesday3xx: string[];
  excludedCodes: string[];
  byIdStatus: Map<string, AvaliacaoEnsalamento2027>;
}

export function validarLoteEnsalamento(
  alocacoes: AlocacaoGrade[],
  state: Pick<UnifiedOperationsState, 'docentes' | 'salas' | 'docenteAliasMap' | 'ensalamentoParams'>,
  paramsOverride?: Partial<EnsalamentoParams>
): ValidacaoLoteResult {
  const params = {
    ...DEFAULT_ENSALAMENTO_PARAMS,
    ...(state.ensalamentoParams || {}),
    ...(paramsOverride || {}),
  };

  const docInactiveSet = new Set(
    state.docentes
      .filter((d) => d.ativo === false)
      .map((d) => chaveNormalizada(d.nome))
  );

  const bySlotRoom = new Map<string, AlocacaoGrade[]>();
  const bySlotDoc = new Map<string, AlocacaoGrade[]>();
  const byIdStatus = new Map<string, AvaliacaoEnsalamento2027>();
  const nonTuesday3xx: string[] = [];
  const excludedCodes: string[] = [];

  let ok = 0;
  let extras = 0;
  let aperto = 0;
  let bloqueado = 0;
  let semSala = 0;
  let docentesInativos = 0;

  for (const a of alocacoes) {
    const aval = avaliarCapacidadeEnsalamento2027(a, state.salas, params);
    byIdStatus.set(a.id, aval);

    if (aval.status === 'ok') ok++;
    else if (aval.status === 'extras') extras++;
    else if (aval.status === 'aperto') aperto++;
    else if (aval.status === 'bloqueado') bloqueado++;
    else if (aval.status === 'sem_sala') semSala++;

    if (isCodigoExcluidoEnsalamento(a.disciplinaCodigo)) excludedCodes.push(a.id);
    if (a.salaId && isSalaTerceiroAndar(a.salaId) && a.dia !== 'Ter' && !a.isEvento) {
      nonTuesday3xx.push(a.id);
    }

    const canonDoc = isDocentePlaceholder(a.docenteNome)
      ? ''
      : canonicalizarNomeCadastro(a.docenteNome, state.docenteAliasMap);
    const docKey = chaveNormalizada(canonDoc);
    if (docKey && docInactiveSet.has(docKey)) docentesInativos++;

    const subSlots = expandHorarioSlots(a.horario);
    for (const sh of subSlots) {
      if (a.salaId && a.salaId !== 'SEM-SALA') {
        const rk = `${a.dia}|${sh}|${a.salaId}`;
        const listR = bySlotRoom.get(rk) || [];
        listR.push(a);
        bySlotRoom.set(rk, listR);
      }
      if (docKey && !a.isEvento) {
        const dk = `${a.dia}|${sh}|${docKey}`;
        const listD = bySlotDoc.get(dk) || [];
        listD.push(a);
        bySlotDoc.set(dk, listD);
      }
    }
  }

  const roomConflicts: ValidacaoLoteResult['roomConflicts'] = [];
  for (const [key, list] of bySlotRoom.entries()) {
    if (list.length > 1) {
      const [dia, sh, sala] = key.split('|');
      roomConflicts.push({
        slot: `${dia} ${sh}`,
        sala,
        ids: list.map((x) => x.id),
        label: `Choque na ${sala} (${dia} ${sh}): ${list.map((x) => x.disciplinaCodigo).join(' × ')}`,
      });
    }
  }

  const docConflicts: ValidacaoLoteResult['docConflicts'] = [];
  for (const [key, list] of bySlotDoc.entries()) {
    if (list.length > 1) {
      const [dia, sh, doc] = key.split('|');
      docConflicts.push({
        slot: `${dia} ${sh}`,
        docente: doc,
        ids: list.map((x) => x.id),
        label: `Choque docente (${list[0].docenteNome}, ${dia} ${sh}): ${list.map((x) => x.disciplinaCodigo).join(' × ')}`,
      });
    }
  }

  return {
    total: alocacoes.length,
    ok,
    extras,
    aperto,
    bloqueado,
    semSala,
    docentesInativos,
    roomConflicts,
    docConflicts,
    nonTuesday3xx,
    excludedCodes,
    byIdStatus,
  };
}

export interface DemandaDistribuicao {
  disciplinaCodigo: string;
  disciplinaNome: string;
  docenteNome: string;
  dia: DiaSemana;
  horario: string;
  alunosPrevistos: number;
  alunosInscritosReais?: number;
  isOptativa?: boolean;
  salaPreferida?: string;
}

/**
 * Motor determinístico de distribuição automática de salas.
 * Prioridade: obrigatórias antes de optativas; maiores turmas primeiro.
 * Respeita eventos bloqueantes, regra 3xx só terça, AV <= 60 (evitar), +10% extras,
 * e nunca sobrescreve alocações manuais já existentes.
 */
export function distribuirTurmasAutomaticamente(
  demandas: DemandaDistribuicao[],
  alocacoesFixas: AlocacaoGrade[],
  state: Pick<UnifiedOperationsState, 'docentes' | 'salas' | 'docenteAliasMap' | 'ensalamentoParams'>,
  semestre = '2027.1',
  paramsOverride?: Partial<EnsalamentoParams>
): AlocacaoGrade[] {
  const params = {
    ...DEFAULT_ENSALAMENTO_PARAMS,
    ...(state.ensalamentoParams || {}),
    ...(paramsOverride || {}),
  };

  const salasValidas = state.salas
    .filter((s) => !s.foraEnsalamento20271)
    .sort((a, b) => {
      if (isEspacoAvancado(a) !== isEspacoAvancado(b)) return isEspacoAvancado(a) ? 1 : -1;
      const acDiff = Number(Boolean(b.arCondicionado)) - Number(Boolean(a.arCondicionado));
      if (acDiff !== 0) return acDiff;
      const micScore = (s: SalaRegistro) => (s.microfone === 'sim' ? 2 : s.microfone === 'nao_confirmado' ? 1 : 0);
      const micDiff = micScore(b) - micScore(a);
      if (micDiff !== 0 && Math.abs(a.capacidade - b.capacidade) <= 6) return micDiff;
      return a.capacidade - b.capacidade;
    });

  const occRoom = new Set<string>();
  const occDoc = new Set<string>();
  for (const fx of alocacoesFixas) {
    if (fx.semestre !== semestre) continue;
    for (const sh of expandHorarioSlots(fx.horario)) {
      if (fx.salaId && fx.salaId !== 'SEM-SALA') occRoom.add(`${fx.dia}|${sh}|${fx.salaId}`);
      if (!isDocentePlaceholder(fx.docenteNome) && !fx.isEvento) {
        const ck = chaveNormalizada(canonicalizarNomeCadastro(fx.docenteNome, state.docenteAliasMap));
        occDoc.add(`${fx.dia}|${sh}|${ck}`);
      }
    }
  }

  const ordered = [...demandas]
    .filter((d) => !isCodigoExcluidoEnsalamento(d.disciplinaCodigo))
    .sort((a, b) => {
      const optA = a.isOptativa || OPTATIVA_CODES.has(toCodCompleto(a.disciplinaCodigo)) ? 1 : 0;
      const optB = b.isOptativa || OPTATIVA_CODES.has(toCodCompleto(b.disciplinaCodigo)) ? 1 : 0;
      if (optA !== optB) return optA - optB;
      return b.alunosPrevistos - a.alunosPrevistos;
    });

  const docByNorm = new Map(state.docentes.map((d) => [chaveNormalizada(d.nome), d]));
  const result: AlocacaoGrade[] = [];

  ordered.forEach((dem, idx) => {
    const cod = toCodCompleto(dem.disciplinaCodigo);
    const isOpt = Boolean(dem.isOptativa || OPTATIVA_CODES.has(cod));
    const turno: TurnoType = /^1[46]/.test(dem.horario) ? 'Tarde' : 'Noite';
    const slots = expandHorarioSlots(dem.horario);
    const { base, comFolga } = calcComFolga(dem.alunosPrevistos, cod, params, dem.alunosInscritosReais);
    const isPlaceholder = isDocentePlaceholder(dem.docenteNome);
    const canonDoc = isPlaceholder ? dem.docenteNome : canonicalizarNomeCadastro(dem.docenteNome, state.docenteAliasMap);
    const docKey = isPlaceholder ? '' : chaveNormalizada(canonDoc);
    const docObj = docKey ? docByNorm.get(docKey) : undefined;

    if (docKey && slots.some((sh) => occDoc.has(`${dem.dia}|${sh}|${docKey}`))) {
      result.push({
        id: `AUTO-${semestre.replace('.', '')}-${idx + 1}`,
        semestre,
        docenteId: docObj?.id || '',
        docenteNome: docObj?.nome || canonDoc,
        disciplinaCodigo: cod,
        disciplinaNome: dem.disciplinaNome,
        turma: 'A1',
        dia: dem.dia,
        horario: dem.horario,
        turno,
        chSemanal: slots.length === 1 ? 2 : 4,
        salaId: 'SEM-SALA',
        alunosPrevistos: base,
        isOptativa: isOpt,
        isSugestao: true,
        sugestaoOrigem: 'motor_auto',
        sugestaoStatus: 'sem_sala',
        previsaoBase: base,
        previsaoComFolga: comFolga,
        motivoSemSala: `Choque de horário do docente (${canonDoc}) em ${dem.dia} ${dem.horario}`,
      });
      return;
    }

    const candidates = salasValidas.filter((s) => {
      if ((s.somenteTerca || isSalaTerceiroAndar(s.codigo)) && dem.dia !== 'Ter') return false;
      return slots.every((sh) => !occRoom.has(`${dem.dia}|${sh}|${s.id}`));
    });

    // Ordem: preferida válida -> cabe sem extras (menor desperdício) -> cabe com +10% extras -> APERTO (cabe base)
    const prefSala = dem.salaPreferida
      ? candidates.find((s) => s.id === dem.salaPreferida || s.codigo === dem.salaPreferida)
      : undefined;

    const evalCand = (s: SalaRegistro) =>
      avaliarCapacidadeEnsalamento2027(
        { salaId: s.id, disciplinaCodigo: cod, dia: dem.dia, alunosPrevistos: base, previsaoBase: base, previsaoComFolga: comFolga },
        state.salas,
        params
      );

    let chosen: SalaRegistro | undefined;
    if (prefSala && !isEspacoAvancado(prefSala) && evalCand(prefSala).status === 'ok') {
      chosen = prefSala;
    }
    if (!chosen) chosen = candidates.find((s) => !isEspacoAvancado(s) && evalCand(s).status === 'ok');
    if (!chosen) chosen = candidates.find((s) => !isEspacoAvancado(s) && evalCand(s).status === 'extras');
    if (!chosen) chosen = candidates.find((s) => !isEspacoAvancado(s) && evalCand(s).status === 'aperto');
    if (!chosen) chosen = candidates.find((s) => isEspacoAvancado(s) && !evalCand(s).bloqueado);

    if (!chosen) {
      result.push({
        id: `AUTO-${semestre.replace('.', '')}-${idx + 1}`,
        semestre,
        docenteId: docObj?.id || '',
        docenteNome: docObj?.nome || canonDoc,
        disciplinaCodigo: cod,
        disciplinaNome: dem.disciplinaNome,
        turma: 'A1',
        dia: dem.dia,
        horario: dem.horario,
        turno,
        chSemanal: slots.length === 1 ? 2 : 4,
        salaId: 'SEM-SALA',
        alunosPrevistos: base,
        isOptativa: isOpt,
        isSugestao: true,
        sugestaoOrigem: 'motor_auto',
        sugestaoStatus: 'sem_sala',
        previsaoBase: base,
        previsaoComFolga: comFolga,
        motivoSemSala: `Nenhuma sala livre comporta ${base} alunos (máx. +${params.limiteExtrasPercentual}%) em ${dem.dia} ${dem.horario}`,
      });
      return;
    }

    const avalChosen = evalCand(chosen);
    for (const sh of slots) {
      occRoom.add(`${dem.dia}|${sh}|${chosen.id}`);
      if (docKey) occDoc.add(`${dem.dia}|${sh}|${docKey}`);
    }

    result.push({
      id: `AUTO-${semestre.replace('.', '')}-${idx + 1}`,
      semestre,
      docenteId: docObj?.id || '',
      docenteNome: docObj?.nome || canonDoc,
      disciplinaCodigo: cod,
      disciplinaNome: dem.disciplinaNome,
      turma: 'A1',
      dia: dem.dia,
      horario: dem.horario,
      turno,
      chSemanal: slots.length === 1 ? 2 : 4,
      salaId: chosen.id,
      alunosPrevistos: base,
      isOptativa: isOpt,
      isSugestao: true,
      sugestaoOrigem: 'motor_auto',
      sugestaoStatus: avalChosen.status,
      previsaoBase: base,
      previsaoComFolga: comFolga,
      cadeirasExtrasNecessarias: avalChosen.cadeirasExtrasNecessarias,
      alertasValidacao: avalChosen.avisos,
      observacaoEnsalamento: isOpt ? 'estimativa fraca (optativa)' : undefined,
    });
  });

  return result;
}

export interface ParsedTurmaHistoricoRow {
  semestre: string;
  codigo: string;
  disciplina: string;
  turma: string;
  vru: number;
  vvu: number;
  inscritos: number;
  duplicadaRemovida?: boolean;
}

export function parseHistoricoTurmasCsv(csvText: string): {
  rows: ParsedTurmaHistoricoRow[];
  duplicadasRemovidas: number;
  resumoPorDisciplina: Array<{ codigo: string; disciplina: string; totalInscritos: number; turmas: number; estimativaFraca: boolean }>;
} {
  const rawLines = String(csvText || '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (rawLines.length < 2) {
    return { rows: [], duplicadasRemovidas: 0, resumoPorDisciplina: [] };
  }
  const delim = (rawLines[0].match(/;/g) || []).length > (rawLines[0].match(/,/g) || []).length ? ';' : ',';
  const parseLine = (line: string) =>
    line.split(delim).map((c) => c.trim().replace(/^"|"$/g, ''));

  const headers = parseLine(rawLines[0]).map(chaveNormalizada);
  const idx = (keys: string[]) => headers.findIndex((h) => keys.some((k) => h.includes(k)));
  const iSem = idx(['semestre', 'periodo', 'ano']);
  const iCod = idx(['codigo', 'cod']);
  const iDisc = idx(['disciplina', 'nome', 'atividade']);
  const iTurma = idx(['turma']);
  const iVru = idx(['vru']);
  const iVvu = idx(['vvu']);
  const iInsc = idx(['inscrit', 'total']);

  const seen = new Set<string>();
  const rows: ParsedTurmaHistoricoRow[] = [];
  let duplicadasRemovidas = 0;

  for (let i = 1; i < rawLines.length; i++) {
    const cols = parseLine(rawLines[i]);
    const semestre = iSem >= 0 ? cols[iSem] || '' : '';
    const codigo = toCodCompleto(iCod >= 0 ? cols[iCod] || '' : '');
    const disciplina = iDisc >= 0 ? cols[iDisc] || codigo : codigo;
    const turma = iTurma >= 0 ? cols[iTurma] || '' : '';
    const vru = iVru >= 0 ? Number(String(cols[iVru] || '0').replace(/\D/g, '')) || 0 : 0;
    const vvu = iVvu >= 0 ? Number(String(cols[iVvu] || '0').replace(/\D/g, '')) || 0 : 0;
    const inscritosDirect = iInsc >= 0 ? Number(String(cols[iInsc] || '0').replace(/\D/g, '')) || 0 : 0;
    const inscritos = iVru >= 0 || iVvu >= 0 ? vru + vvu : inscritosDirect;

    if (!codigo) continue;
    const dedupKey = `${semestre}|${codigo}|${turma}|${vru}|${vvu}`;
    if (seen.has(dedupKey)) {
      duplicadasRemovidas++;
      continue;
    }
    seen.add(dedupKey);
    rows.push({ semestre, codigo, disciplina, turma, vru, vvu, inscritos });
  }

  const agg = new Map<string, { codigo: string; disciplina: string; totalInscritos: number; turmas: number }>();
  for (const r of rows) {
    if (isCodigoExcluidoEnsalamento(r.codigo)) continue;
    const prev = agg.get(r.codigo) || { codigo: r.codigo, disciplina: r.disciplina, totalInscritos: 0, turmas: 0 };
    prev.totalInscritos += r.inscritos;
    prev.turmas += 1;
    agg.set(r.codigo, prev);
  }

  return {
    rows,
    duplicadasRemovidas,
    resumoPorDisciplina: Array.from(agg.values())
      .map((x) => ({
        ...x,
        estimativaFraca: OPTATIVA_CODES.has(x.codigo),
      }))
      .sort((a, b) => b.totalInscritos - a.totalInscritos),
  };
}

export interface RoomHeatmapRow {
  salaId: string;
  codigo: string;
  capacidade: number;
  somenteTerca: boolean;
  cells: Record<string, number>; // key: `${Dia}_${T|N}`
  total: number;
}

export const HEATMAP_DIAS: DiaSemana[] = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'];

export function computeRoomHeatmap(
  alocacoes: AlocacaoGrade[],
  salas: SalaRegistro[]
): RoomHeatmapRow[] {
  const targetSalas = salas
    .filter((s) => !s.foraEnsalamento20271)
    .sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }));

  return targetSalas.map((sala) => {
    const cells: Record<string, number> = {};
    let total = 0;
    for (const d of HEATMAP_DIAS) {
      cells[`${d}_T`] = 0;
      cells[`${d}_N`] = 0;
    }
    for (const a of alocacoes) {
      if (a.salaId !== sala.id && a.salaId !== sala.codigo) continue;
      const t = a.turno === 'Noite' || /^18|^20/.test(a.horario) ? 'N' : 'T';
      const key = `${a.dia}_${t}`;
      if (key in cells) {
        cells[key] += 1;
        total += 1;
      }
    }
    return {
      salaId: sala.id,
      codigo: sala.codigo,
      capacidade: isEspacoAvancado(sala) ? 60 : sala.capacidade,
      somenteTerca: Boolean(sala.somenteTerca || isSalaTerceiroAndar(sala.codigo)),
      cells,
      total,
    };
  });
}

export interface DocenteHistoricoHighlight {
  docenteNome: string;
  tipo: 'repeticao' | 'novo_pedido';
  disciplinas: string[];
  semestresContados: number;
  detalhe: string;
}

/**
 * Análise exclusivamente informativa (sem troca automática):
 * destaca docentes repetindo as mesmas 1–2 disciplinas entre semestres
 * e novos pedidos de disciplina/optativa no formulário do semestre alvo.
 */
export function computeDocenteHistoricoHighlights(
  state: Pick<UnifiedOperationsState, 'alocacoesGrade' | 'respostasFormulario' | 'docenteAliasMap'>,
  semestreAlvo: string
): DocenteHistoricoHighlight[] {
  const aliases = state.docenteAliasMap;
  const normDoc = (n: string) =>
    isDocentePlaceholder(n) ? '' : canonicalizarNomeCadastro(n, aliases);

  const histPorDoc = new Map<string, { display: string; codigos: Set<string>; semestres: Set<string> }>();
  for (const a of state.alocacoesGrade) {
    if (a.isEvento) continue;
    const canon = normDoc(a.docenteNome);
    if (!canon) continue;
    const key = chaveNormalizada(canon);
    const entry = histPorDoc.get(key) || { display: canon, codigos: new Set<string>(), semestres: new Set<string>() };
    const cod = toCodCompleto(a.disciplinaCodigo);
    if (cod) entry.codigos.add(cod);
    if (a.semestre) entry.semestres.add(a.semestre);
    histPorDoc.set(key, entry);
  }

  const out: DocenteHistoricoHighlight[] = [];

  for (const info of histPorDoc.values()) {
    if (info.semestres.size >= 2 && info.codigos.size >= 1 && info.codigos.size <= 2) {
      const list = Array.from(info.codigos);
      out.push({
        docenteNome: info.display,
        tipo: 'repeticao',
        disciplinas: list,
        semestresContados: info.semestres.size,
        detalhe: `Mesma(s) ${list.length} disciplina(s) em ${info.semestres.size} semestres (${list.join(', ')}) — apenas informativo`,
      });
    }
  }

  // Novos pedidos no formulário do semestre alvo que não aparecem em semestres anteriores
  const histCodesByDoc = new Map<string, Set<string>>();
  for (const a of state.alocacoesGrade) {
    if (a.semestre === semestreAlvo || a.isEvento) continue;
    const canon = normDoc(a.docenteNome);
    if (!canon) continue;
    const key = chaveNormalizada(canon);
    const set = histCodesByDoc.get(key) || new Set<string>();
    set.add(toCodCompleto(a.disciplinaCodigo));
    histCodesByDoc.set(key, set);
  }

  for (const resp of state.respostasFormulario) {
    if (resp.semestre !== semestreAlvo) continue;
    const canon = normDoc(resp.docenteNome);
    if (!canon) continue;
    const key = chaveNormalizada(canon);
    const prevCodes = histCodesByDoc.get(key) || new Set<string>();
    const novos: string[] = [];
    for (const d of resp.disciplinasSelecionadas) {
      const cod = toCodCompleto(d.codigo);
      if (cod && cod !== 'DISPENSADO' && !prevCodes.has(cod)) {
        novos.push(cod);
      }
    }
    if (resp.interesseOptativa && resp.optativaTema?.trim()) {
      novos.push(`Optativa: ${resp.optativaTema.trim()}`);
    }
    if (novos.length > 0) {
      out.push({
        docenteNome: canon,
        tipo: 'novo_pedido',
        disciplinas: novos,
        semestresContados: prevCodes.size > 0 ? 1 : 0,
        detalhe: `Novo pedido no formulário ${semestreAlvo}: ${novos.join(', ')}`,
      });
    }
  }

  return out;
}
