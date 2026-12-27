import {
  AfastamentoRegistro,
  AlocacaoGrade,
  AuditLogEntry,
  ChecklistItem,
  CrossAlert,
  DiaSemana,
  DisciplinaCatalogo,
  DocenteRegraCH,
  DocenteRegistro,
  DtsPublicacaoRegistro,
  EmentaRegistro,
  FilaOptativaItem,
  FormRespostaMapa,
  LivingManualSection,
  MapaEntregaValidacao,
  MapaExtensaoAcao,
  MapaLicencaRegistro,
  MapaOptativaRegistro,
  MapaOrientacaoRegistro,
  MapaPesquisaProjeto,
  MapaSugestaoRegistro,
  PlenariaAno,
  PlenariaReuniaoPreparacao,
  PredictiveGradeSuggestion,
  ProjecaoTurma,
  SalaRegistro,
  SeiProcesso,
  SsnCrossModuleDraft,
  TurnoType,
  UnifiedOperationsState,
} from './types';
import {
  capitalizarPtBr,
  chaveNormalizada,
  isDisciplinaOcultaGraduacao,
  isDisciplinaOcultaTcc,
  isSemestreSegundo,
  toCodCompleto,
  toCodCurto,
} from './normalization';
import { canonicalizarNomeCadastro } from './unification';

export function getCargaHorariaEsperada(
  docente: DocenteRegistro,
  regrasCH?: DocenteRegraCH[]
): number {
  if (typeof docente.chMaximaCustom === 'number' && docente.chMaximaCustom >= 0) {
    return docente.chMaximaCustom;
  }
  if (regrasCH && regrasCH.length > 0 && docente.cargoDescricao) {
    const cargoNorm = chaveNormalizada(docente.cargoDescricao);
    const match = regrasCH.find(
      (r) => r.cargo !== '*' && (chaveNormalizada(r.cargo) === cargoNorm || cargoNorm.includes(chaveNormalizada(r.cargo)))
    );
    if (match) return match.chMaxima;
  }
  if (docente.cargoGestao === 'chefia' || docente.cargoGestao === 'direcao') return 4;
  if (docente.cargoGestao === 'coordenacao') return 8;
  const padraoRule = regrasCH?.find((r) => r.cargo === '*');
  return padraoRule ? padraoRule.chMaxima : 12;
}

export function getDocentesElegiveisFormulario(docentes: DocenteRegistro[]): DocenteRegistro[] {
  return docentes.filter((d) => d.ativo && d.vinculo === 'efetivo');
}

export function getDisciplinasVisiveisCatalogo(catalogo: DisciplinaCatalogo[]): DisciplinaCatalogo[] {
  return catalogo.filter((d) => !isDisciplinaOcultaTcc(d.codigo));
}

export function getDisciplinasGraduacaoFormulario(
  catalogo: DisciplinaCatalogo[]
): DisciplinaCatalogo[] {
  return catalogo.filter((d) => !isDisciplinaOcultaGraduacao(d.codigo));
}

export const MAX_CODIGOS_TURMA_POR_DOCENTE = 2;

function getNormalizedInitialLetter(nome: string): string {
  const clean = (nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
  const ch = clean.charAt(0);
  return /^[A-Z]$/.test(ch) ? ch : 'A';
}

export function isValidCodigoTurma(code: string): boolean {
  return /^[A-Z][0-9]$/.test((code || '').trim().toUpperCase());
}

export function normalizeDocenteCodigosTurma(rawCodes: string[]): {
  codes: string[];
  error?: string;
} {
  const cleaned = Array.from(
    new Set((rawCodes || []).map((c) => c.trim().toUpperCase()).filter(Boolean))
  );
  if (cleaned.length > MAX_CODIGOS_TURMA_POR_DOCENTE) {
    return {
      codes: cleaned.slice(0, MAX_CODIGOS_TURMA_POR_DOCENTE),
      error: 'Cada docente pode ter no máximo 2 códigos de turma.',
    };
  }
  const invalid = cleaned.find((c) => !isValidCodigoTurma(c));
  if (invalid) {
    return {
      codes: cleaned,
      error: `Código "${invalid}" inválido. Use 1 letra + 1 dígito de 0 a 9 (ex.: A0, A9, S0, X1).`,
    };
  }
  return { codes: cleaned };
}

export function gerarCodigoTurmaOptativa(
  docente: DocenteRegistro,
  codigosUsados: string[]
): string {
  const usedSet = new Set(codigosUsados.map((c) => c.trim().toUpperCase()));

  if (Array.isArray(docente.codigosTurma) && docente.codigosTurma.length > 0) {
    for (const c of docente.codigosTurma.slice(0, MAX_CODIGOS_TURMA_POR_DOCENTE)) {
      const up = c.trim().toUpperCase();
      if (isValidCodigoTurma(up) && !usedSet.has(up)) return up;
    }
  }

  // Substitutos iniciam em S (S0..S9) e, ao esgotar os 10 códigos, avançam para X (X0..X9).
  if (docente.vinculo === 'substituto') {
    for (const prefix of ['S', 'X']) {
      for (let n = 0; n <= 9; n++) {
        const candidate = `${prefix}${n}`;
        if (!usedSet.has(candidate)) return candidate;
      }
    }
    return 'X9';
  }

  // Efetivos: inicial do nome + dígito 0..9 (máx. 10 códigos); ao esgotar, avança para a letra subsequente.
  const startLetter = getNormalizedInitialLetter(docente.nome);
  const startIdx = startLetter.charCodeAt(0) - 65;
  for (let offset = 0; offset < 26; offset++) {
    const letter = String.fromCharCode(65 + ((startIdx + offset) % 26));
    if (offset > 0 && (letter === 'S' || letter === 'X')) continue;
    for (let n = 0; n <= 9; n++) {
      const candidate = `${letter}${n}`;
      if (!usedSet.has(candidate)) return candidate;
    }
  }
  return 'Z9';
}

export interface AvaliacaoSalaResult {
  capacidadeEfetiva: number;
  excesso: number;
  statusCapacidade: 'ok' | 'tolerancia' | 'critica';
  avisosInfra: string[];
  naoBloqueante: boolean;
}

export function avaliarCapacidadeAlocacao(
  alocacao: AlocacaoGrade,
  salas: SalaRegistro[]
): AvaliacaoSalaResult {
  const sala = salas.find((s) => s.id === alocacao.salaId || s.codigo === alocacao.salaId);
  if (!sala) {
    return {
      capacidadeEfetiva: 0,
      excesso: alocacao.alunosPrevistos,
      statusCapacidade: 'critica',
      avisosInfra: ['Sala não vinculada'],
      naoBloqueante: true,
    };
  }

  const capacidadeEfetiva = sala.modulacaoEspacoAvancado ?? sala.capacidade;
  const excesso = Math.max(0, alocacao.alunosPrevistos - capacidadeEfetiva);
  const statusCapacidade: AvaliacaoSalaResult['statusCapacidade'] =
    excesso === 0 ? 'ok' : excesso <= 8 ? 'tolerancia' : 'critica';

  const avisosInfra: string[] = [];
  if (!sala.arCondicionado) avisosInfra.push('Sem ar-condicionado');
  if (sala.datashowSemHdmi) avisosInfra.push('Datashow s/ HDMI');
  else if (!sala.datashowSom) avisosInfra.push('Sem datashow fixo');
  if (sala.caixaSom === false && !sala.datashowSom) avisosInfra.push('Sem caixa de som');
  if (excesso > 0) avisosInfra.push(`Lotação +${excesso} sobre ${capacidadeEfetiva} lugares`);

  return {
    capacidadeEfetiva,
    excesso,
    statusCapacidade,
    avisosInfra,
    naoBloqueante: true,
  };
}

export function computeProjecaoStatus(projecao: ProjecaoTurma): {
  status: 'normal' | 'atencao' | 'segunda-turma';
  mensagem: string;
} {
  const porTurma = projecao.alunosEstimados / Math.max(1, projecao.turmasPlanejadas);
  if (porTurma > 65) {
    return {
      status: 'segunda-turma',
      mensagem: `${Math.round(porTurma)} alunos/turma (>65): recomendada abertura de 2ª turma`,
    };
  }
  if (porTurma >= 55) {
    return {
      status: 'atencao',
      mensagem: `${Math.round(porTurma)} alunos/turma (faixa 55–65): monitorar limite de 60`,
    };
  }
  return {
    status: 'normal',
    mensagem: `${Math.round(porTurma)} alunos/turma (dentro do padrão de 60)`,
  };
}

export function parseHorarioMinutos(horario: string): [number, number] | null {
  const clean = String(horario || '').trim();
  // Format 14-18 or 14h-18h
  const simple = clean.match(/^(\d{1,2})\s*h?\s*[-–]\s*(\d{1,2})\s*h?$/);
  if (simple) {
    return [Number(simple[1]) * 60, Number(simple[2]) * 60];
  }
  // Format 14:00–18:00 or 14:30-18:00
  const hhmm = clean.match(/^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/);
  if (hhmm) {
    return [
      Number(hhmm[1]) * 60 + Number(hhmm[2]),
      Number(hhmm[3]) * 60 + Number(hhmm[4]),
    ];
  }
  return null;
}

export function horariosOverlap(h1: string, h2: string): boolean {
  if (!h1 || !h2) return false;
  if (h1.trim() === h2.trim()) return true;
  const a = parseHorarioMinutos(h1);
  const b = parseHorarioMinutos(h2);
  if (!a || !b) return false;
  return a[0] < b[1] && b[0] < a[1];
}

export function duracaoHorasHorario(horario: string, fallback: number = 4): number {
  const range = parseHorarioMinutos(horario);
  if (!range) return fallback;
  return Math.max(0, (range[1] - range[0]) / 60);
}

export function isDocentePlaceholderLabel(nome: string): boolean {
  const n = chaveNormalizada(nome);
  return (
    !n ||
    n === 'sem docente' ||
    n === 'a definir' ||
    n === 'a confirmar' ||
    n === 'docente a definir' ||
    n === 'todos os docentes' ||
    n === 'equipe' ||
    n.includes('oriunda do concurso') ||
    n.includes('oriundo do concurso') ||
    n.includes('professor substituto')
  );
}

export function splitDocentesCoDocencia(docenteNome: string): string[] {
  return String(docenteNome || '')
    .split(/\s*[\/;]\s*/)
    .map((p) => p.trim())
    .filter((p) => p && !isDocentePlaceholderLabel(p));
}

export interface GradeConflictPair {
  tipo: 'sala' | 'docente' | 'periodo';
  label: string;
  aId: string;
  bId: string;
  aLabel: string;
  bLabel: string;
}

export function computeGradeConflicts(
  alocacoes: AlocacaoGrade[],
  aliasMap?: Record<string, string>
): {
  conflitosDocente: string[];
  conflitosSala: string[];
  conflitosPeriodo: string[];
  conflictingIds: string[];
  conflictPairs: GradeConflictPair[];
  uniquePairsCount: number;
  byTipoCounts: { sala: number; docente: number; periodo: number };
} {
  const conflitosDocente: string[] = [];
  const conflitosSala: string[] = [];
  const conflitosPeriodo: string[] = [];
  const conflictPairs: GradeConflictPair[] = [];
  const conflictIdSet = new Set<string>();
  const seenPairs = new Set<string>();
  const uniquePairKeys = new Set<string>();

  const formatAlocLabel = (x: AlocacaoGrade) =>
    `${x.disciplinaCodigo}${x.turma ? ` (${x.turma})` : ''} · ${x.docenteNome}`;

  const registerUniquePair = (aId: string, bId: string) => {
    const pairKey = aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`;
    uniquePairKeys.add(pairKey);
  };

  for (let i = 0; i < alocacoes.length; i++) {
    for (let j = i + 1; j < alocacoes.length; j++) {
      const a = alocacoes[i];
      const b = alocacoes[j];
      if (a.semestre !== b.semestre || a.dia !== b.dia) continue;
      if (!horariosOverlap(a.horario, b.horario)) continue;

      // 1. Sala collision (ignore SEM-SALA / empty)
      const salaA = chaveNormalizada(a.salaId || '').replace(/[\s_-]+/g, '');
      const salaB = chaveNormalizada(b.salaId || '').replace(/[\s_-]+/g, '');
      if (salaA && salaB && salaA !== 'semsala' && salaA === salaB) {
        conflictIdSet.add(a.id);
        conflictIdSet.add(b.id);
        registerUniquePair(a.id, b.id);
        const key = `sala|${a.id}|${b.id}`;
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          const label = `Sala ${a.salaId} ocupada simultaneamente em ${a.dia} ${a.horario} (${a.disciplinaCodigo} × ${b.disciplinaCodigo})`;
          conflitosSala.push(label);
          conflictPairs.push({
            tipo: 'sala',
            label,
            aId: a.id,
            bId: b.id,
            aLabel: formatAlocLabel(a),
            bLabel: formatAlocLabel(b),
          });
        }
      }

      // 2. Docente collision (ignore placeholders & eventos, canonicalize with aliasMap)
      if (!a.isEvento && !b.isEvento) {
        const docsA = splitDocentesCoDocencia(a.docenteNome).map((n) =>
          chaveNormalizada(canonicalizarNomeCadastro(n, aliasMap))
        );
        const docsB = splitDocentesCoDocencia(b.docenteNome).map((n) =>
          chaveNormalizada(canonicalizarNomeCadastro(n, aliasMap))
        );
        const sharedDoc = docsA.find((d) => d && docsB.includes(d));
        if (sharedDoc) {
          conflictIdSet.add(a.id);
          conflictIdSet.add(b.id);
          registerUniquePair(a.id, b.id);
          const key = `doc|${a.id}|${b.id}`;
          if (!seenPairs.has(key)) {
            seenPairs.add(key);
            const label = `${a.docenteNome}: choque em ${a.dia} ${a.horario} (${a.turma || a.disciplinaCodigo} × ${b.turma || b.disciplinaCodigo})`;
            conflitosDocente.push(label);
            conflictPairs.push({
              tipo: 'docente',
              label,
              aId: a.id,
              bId: b.id,
              aLabel: formatAlocLabel(a),
              bLabel: formatAlocLabel(b),
            });
          }
        }
      }

      // 3. Obligatory period collision (1V..8N only — OP, EX, EV, SAE I/II/III excluded)
      const perA = String(a.periodoCodigo || '').trim().toUpperCase();
      const perB = String(b.periodoCodigo || '').trim().toUpperCase();
      const isSae = (x: AlocacaoGrade) =>
        ['SSN00317', 'SSN00318', 'SSN00319'].includes(toCodCompleto(x.disciplinaCodigo)) ||
        /\bsae\s*(i|ii|iii)\b/i.test(x.disciplinaNome || '');
      if (
        !isSae(a) &&
        !isSae(b) &&
        /^\d{1,2}[VN]$/.test(perA) &&
        perA === perB &&
        toCodCurto(a.disciplinaCodigo) !== toCodCurto(b.disciplinaCodigo)
      ) {
        conflictIdSet.add(a.id);
        conflictIdSet.add(b.id);
        registerUniquePair(a.id, b.id);
        const key = `per|${a.id}|${b.id}`;
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          const label = `Período ${perA} em ${a.dia} ${a.horario}: ${a.disciplinaCodigo} × ${b.disciplinaCodigo}`;
          conflitosPeriodo.push(label);
          conflictPairs.push({
            tipo: 'periodo',
            label,
            aId: a.id,
            bId: b.id,
            aLabel: formatAlocLabel(a),
            bLabel: formatAlocLabel(b),
          });
        }
      }
    }
  }

  return {
    conflitosDocente,
    conflitosSala,
    conflitosPeriodo,
    conflictingIds: Array.from(conflictIdSet),
    conflictPairs,
    uniquePairsCount: uniquePairKeys.size,
    byTipoCounts: {
      sala: conflitosSala.length,
      docente: conflitosDocente.length,
      periodo: conflitosPeriodo.length,
    },
  };
}

export function isAfastamentoAtivoInSemestre(
  afast: AfastamentoRegistro,
  semestre: string
): boolean {
  const anoSem = Number(String(semestre || '').split('.')[0]);
  if (afast.status === 'Cancelado') return false;
  if (afast.ano === anoSem && (afast.status === 'Ativo' || afast.status === 'Programado')) {
    return true;
  }
  const iniYear = Number(String(afast.inicio || '').slice(0, 4));
  const fimYear = Number(String(afast.termino || '').slice(0, 4));
  if (iniYear && fimYear && anoSem >= iniYear && anoSem <= fimYear && afast.status === 'Ativo') {
    return true;
  }
  return false;
}

export interface DocenteCargaGradeRow {
  docente: DocenteRegistro;
  cargoExibicao: string;
  chEsperada: number;
  chAlocada: number;
  turmas: AlocacaoGrade[];
  afastadoAtivo: boolean;
  ocultoNoSemestre: boolean;
  situacao: 'em_aula' | 'sem_turmas' | 'acima_limite' | 'afastado' | 'oculto';
}

export function computeDocentesCargaGrade(
  state: UnifiedOperationsState,
  semestre: string
): DocenteCargaGradeRow[] {
  const aliases = state.docenteAliasMap;
  const rowsSem = state.alocacoesGrade.filter((a) => a.semestre === semestre);
  const ocultosSet = new Set((state.docentesOcultosSemestre?.[semestre] || []).map(chaveNormalizada));
  const afastadosSet = new Set(
    state.afastamentos
      .filter((af) => isAfastamentoAtivoInSemestre(af, semestre))
      .map((af) => chaveNormalizada(canonicalizarNomeCadastro(af.docenteNome, aliases)))
  );
  const entregasMap = new Map<string, string>();
  for (const ent of state.mapaEntregas || []) {
    if (ent.semestre === semestre && ent.cargo && !/não exercendo/i.test(ent.cargo)) {
      entregasMap.set(chaveNormalizada(canonicalizarNomeCadastro(ent.docenteNome, aliases)), ent.cargo);
    }
  }

  return state.docentes
    .filter((d) => d.ativo)
    .map((doc) => {
      const kDoc = chaveNormalizada(canonicalizarNomeCadastro(doc.nome, aliases));
      const turmas = rowsSem.filter((a) =>
        splitDocentesCoDocencia(a.docenteNome).some(
          (p) => chaveNormalizada(canonicalizarNomeCadastro(p, aliases)) === kDoc
        )
      );
      const chAlocada = turmas.reduce(
        (acc, a) => acc + duracaoHorasHorario(a.horario, a.chSemanal || 4),
        0
      );
      const chEsperada = getCargaHorariaEsperada(doc, state.regrasCH);
      const cargoExibicao =
        entregasMap.get(kDoc) ||
        doc.cargoDescricao ||
        (doc.vinculo === 'substituto' ? 'Substituto' : 'Padrão (12h)');
      const afastadoAtivo = afastadosSet.has(kDoc);
      const ocultoNoSemestre = ocultosSet.has(kDoc);

      let situacao: DocenteCargaGradeRow['situacao'] = 'em_aula';
      if (ocultoNoSemestre) situacao = 'oculto';
      else if (afastadoAtivo && turmas.length > 0) situacao = 'afastado';
      else if (chAlocada > chEsperada) situacao = 'acima_limite';
      else if (turmas.length === 0) situacao = 'sem_turmas';

      return {
        docente: doc,
        cargoExibicao,
        chEsperada,
        chAlocada,
        turmas,
        afastadoAtivo,
        ocultoNoSemestre,
        situacao,
      };
    })
    .sort((a, b) => a.docente.nome.localeCompare(b.docente.nome, 'pt-BR'));
}

export function replicateSemestreGrade(
  state: UnifiedOperationsState,
  origemSem: string,
  destinoSem: string
): { nextState: UnifiedOperationsState; addedCount: number } {
  const source = state.alocacoesGrade.filter((a) => a.semestre === origemSem);
  const existingKeys = new Set(
    state.alocacoesGrade
      .filter((a) => a.semestre === destinoSem)
      .map((a) => `${toCodCurto(a.disciplinaCodigo)}|${a.dia}|${a.horario}|${a.salaId}|${a.turma}`)
  );

  const clones: AlocacaoGrade[] = [];
  for (const item of source) {
    const k = `${toCodCurto(item.disciplinaCodigo)}|${item.dia}|${item.horario}|${item.salaId}|${item.turma}`;
    if (!existingKeys.has(k)) {
      clones.push({
        ...item,
        id: `AL-${destinoSem.replace('.', '')}-${Date.now()}-${clones.length + 1}`,
        semestre: destinoSem,
      });
    }
  }

  return {
    addedCount: clones.length,
    nextState: {
      ...state,
      alocacoesGrade: [...state.alocacoesGrade, ...clones],
      semestreStatus: {
        ...(state.semestreStatus || {}),
        [destinoSem]: state.semestreStatus?.[destinoSem] || 'rascunho',
      },
      atividadesRecentes: [
        {
          id: `ACT-REP-${Date.now()}`,
          timestamp: new Date().toISOString(),
          regra: `Replicação de Grade (${origemSem} → ${destinoSem})`,
          detalhe: `${clones.length} alocação(ões) replicada(s) para ${destinoSem} em rascunho.`,
          ator: 'Planejamento SSN',
          modulo: 'planejamento' as const,
        },
        ...state.atividadesRecentes,
      ].slice(0, 30),
    },
  };
}

export function aggregateSemestreLacunas(
  state: UnifiedOperationsState,
  origemSem: string,
  destinoSem: string
): { nextState: UnifiedOperationsState; addedCount: number } {
  const source = state.alocacoesGrade.filter((a) => a.semestre === origemSem);
  const destRows = state.alocacoesGrade.filter((a) => a.semestre === destinoSem);
  const coveredKeys = new Set(
    destRows.map((a) => `${toCodCurto(a.disciplinaCodigo)}|${a.turno}|${a.periodoCodigo || ''}`)
  );

  const lacunas: AlocacaoGrade[] = [];
  for (const item of source) {
    const key = `${toCodCurto(item.disciplinaCodigo)}|${item.turno}|${item.periodoCodigo || ''}`;
    if (!coveredKeys.has(key)) {
      coveredKeys.add(key);
      lacunas.push({
        ...item,
        id: `AL-LAC-${Date.now()}-${lacunas.length + 1}`,
        semestre: destinoSem,
      });
    }
  }

  return {
    addedCount: lacunas.length,
    nextState: {
      ...state,
      alocacoesGrade: [...state.alocacoesGrade, ...lacunas],
      atividadesRecentes: [
        {
          id: `ACT-LAC-${Date.now()}`,
          timestamp: new Date().toISOString(),
          regra: `Agregar Lacunas (${origemSem} → ${destinoSem})`,
          detalhe: `${lacunas.length} lacuna(s) importada(s) sem duplicar turmas já preenchidas em ${destinoSem}.`,
          ator: 'Planejamento SSN',
          modulo: 'planejamento' as const,
        },
        ...state.atividadesRecentes,
      ].slice(0, 30),
    },
  };
}

export function moveFilaOptativa(
  fila: FilaOptativaItem[],
  itemId: string,
  direction: -1 | 1
): FilaOptativaItem[] {
  const sorted = [...fila].sort((a, b) => a.ordem - b.ordem);
  const idx = sorted.findIndex((i) => i.id === itemId);
  if (idx < 0) return fila;
  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= sorted.length) return fila;

  const swapped = [...sorted];
  const temp = swapped[idx];
  swapped[idx] = swapped[targetIdx];
  swapped[targetIdx] = temp;

  return swapped.map((item, i) => ({
    ...item,
    ordem: i + 1,
  }));
}

export function computeCrossProjectAlerts(state: UnifiedOperationsState): CrossAlert[] {
  const alerts: CrossAlert[] = [];

  for (const s of state.scdp) {
    if (s.docForaPadrao || s.status === 'Pendente') {
      const linkedSei = state.sei.find((p) => p.numero === s.numeroSei);
      alerts.push({
        id: `scdp-${s.id}`,
        severidade: s.docForaPadrao ? 'critica' : 'atencao',
        categoria: 'SCDP × SEI',
        titulo: `${s.docenteNome} · PCDP ${s.pcdp}`,
        detalhe: s.docForaPadrao
          ? s.docForaPadraoMotivo || 'Documentação fora do padrão aguardando correção'
          : linkedSei
          ? `SEI ${linkedSei.numero}: ${linkedSei.pendencia}`
          : s.pendencia,
        modulo: 'sei-scdp',
      });
    }
  }

  for (const p of state.sei) {
    if (p.situacao !== 'Concluído' && (!p.vistoSSN || !p.cienciaChefia)) {
      alerts.push({
        id: `sei-${p.id}`,
        severidade: !p.vistoSSN ? 'atencao' : 'info',
        categoria: 'Fluxo SEI',
        titulo: `${p.numero} · ${p.interessado !== '—' ? p.interessado : p.assunto}`,
        detalhe: `${p.pendencia || p.situacao} → Destino: ${p.unidadeEncaminhar || 'A definir'}`,
        modulo: 'sei-scdp',
      });
    }
  }

  const aliases = state.docenteAliasMap;
  const afastadosNomes = new Set(
    state.afastamentos
      .filter((a) => isAfastamentoAtivoInSemestre(a, state.semestreAtivo))
      .map((a) => chaveNormalizada(canonicalizarNomeCadastro(a.docenteNome, aliases)))
  );
  for (const aloc of state.alocacoesGrade.filter((x) => x.semestre === state.semestreAtivo)) {
    const matchedDoc = splitDocentesCoDocencia(aloc.docenteNome).find((n) =>
      afastadosNomes.has(chaveNormalizada(canonicalizarNomeCadastro(n, aliases)))
    );
    if (matchedDoc) {
      alerts.push({
        id: `afast-grade-${aloc.id}`,
        severidade: 'critica',
        categoria: 'Grade × Afastamento',
        titulo: `${matchedDoc} em afastamento ativo`,
        detalhe: `Disciplina ${aloc.disciplinaCodigo} (${aloc.turma}) alocada em ${aloc.dia} ${aloc.horario}.`,
        modulo: 'planejamento',
      });
    }
  }

  for (const aloc of state.alocacoesGrade.filter((x) => x.semestre === state.semestreAtivo)) {
    const aval = avaliarCapacidadeAlocacao(aloc, state.salas);
    if (aval.avisosInfra.length > 0) {
      alerts.push({
        id: `sala-${aloc.id}`,
        severidade: aval.statusCapacidade === 'critica' ? 'atencao' : 'info',
        categoria: 'Ensalamento (Atenção)',
        titulo: `${aloc.disciplinaCodigo} (${aloc.turma || 'EV'}) · ${aloc.salaId}`,
        detalhe: aval.avisosInfra.join(' · '),
        modulo: 'planejamento',
        naoBloqueante: true,
      });
    }
  }

  for (const proj of state.projecoes) {
    const st = computeProjecaoStatus(proj);
    if (st.status === 'segunda-turma') {
      alerts.push({
        id: `proj-${proj.id}`,
        severidade: 'atencao',
        categoria: 'Projeção Coordenação',
        titulo: `${proj.disciplinaCodigo} · ${proj.turno}`,
        detalhe: st.mensagem,
        modulo: 'planejamento',
      });
    }
  }

  const vencidas = state.funcional.filter((f) => f.vencimento === 'VENCIDA');
  if (vencidas.length > 0) {
    alerts.push({
      id: 'funcional-vencidas',
      severidade: 'atencao',
      categoria: 'Carreira Docente',
      titulo: `${vencidas.length} docentes com progressão vencida`,
      detalhe: 'Verificar abertura de processo de progressão funcional no SEI.',
      modulo: 'colegiado',
    });
  }

  const tardias = state.respostasFormulario.filter(
    (r) => r.semestre === state.semestreAtivo && r.submissaoTardia
  );
  for (const r of tardias) {
    alerts.push({
      id: `form-tardio-${r.id}`,
      severidade: 'atencao',
      categoria: 'formulário-tardio',
      titulo: `Formulário tardio em semestre confirmado · ${r.docenteNome}`,
      detalhe: `Enviado em ${r.semestre} já confirmado. Grade manual preservada sem sobrescrita; revise o ensalamento caso necessário.`,
      modulo: 'planejamento',
      naoBloqueante: true,
    });
  }

  const emailIrreg = state.respostasFormulario.filter(
    (r) => r.semestre === state.semestreAtivo && Boolean(r.irregularidadeEmail)
  );
  for (const r of emailIrreg) {
    alerts.push({
      id: `form-email-${r.id}`,
      severidade: 'info',
      categoria: 'Irregularidade de E-mail',
      titulo: `${r.docenteNome} · Conferir e-mail informado`,
      detalhe: r.irregularidadeEmail || 'Divergência entre e-mail institucional e pessoal.',
      modulo: 'mapa-form',
      naoBloqueante: true,
    });
  }

  return alerts;
}

export function buildLivingManualSections(
  semestre: string,
  state: UnifiedOperationsState
): LivingManualSection[] {
  const isSecond = isSemestreSegundo(semestre);
  const pendentesSei = state.sei.filter((s) => s.situacao !== 'Concluído').length;
  const ementasPendentes = state.ementas.filter(
    (e) => e.semestre === semestre && (e.enviou === 'Não' || e.modelo === 'Não')
  ).length;
  const salasAtivas = state.salas.length;
  const alocSem = state.alocacoesGrade.filter((a) => a.semestre === semestre).length;
  const dtsCount = (state.dtsPublicacoes || []).length;
  const concCount = (state.concursosCertames || []).length;
  const gedocCount = (state.gedocDocumentos || []).length;
  const patPend = (state.patrimonioCompras || []).filter((c) => c.statusEntrega !== 'Completo').length;

  return [
    {
      id: 'man-form-docente',
      codigo: 'MV-01',
      titulo: `Mapa de Produção & Formulário Docente (${semestre})`,
      categoria: 'formulario',
      publicoAlvo: 'Docentes e Gestão',
      versao: `Semestre ${semestre}`,
      atualizadoEm: '2026-12-05',
      resumo:
        'Explica o preenchimento do Formulário Semestral (link público separado) e a operação completa do Mapa de Produção Docente: edição inline por aba interna, pendências, alertas de agrupamento, 6 relatórios analíticos e impressão aba por aba.',
      passos: [
        'Link Público em Nova Aba (?mode=form&perfil=respondente): abre fora do painel de gestão e permite preenchimento e envio livres sem exigir login prévio. O docente informa e-mail @id.uff.br, identifica-se (Efetivo ou Substituto), cargo administrativo (com dispensa automática para Chefia ou Licença) e escolhe disciplinas obrigatórias/estágios (sem TCC SSN00303–305, optativas SSN00280–282, EV ou DISPENSADO), com opção de turno "A critério da Comissão de Planejamento".',
        'Etapas 03 a 08 do Formulário: Optativas (com modal de critérios e ordem da fila), Orientação (vagas/justificativa + temas), Pesquisa (Grupo/Núcleo vs Projeto Isolado, tipo de bolsa até 60 caracteres e até 20 bolsistas separados por "; "), Extensão, Licença (oculta em .2) e Sugestões.',
        'No Mapa & Relatórios: use Orientação filtrando "Apenas com vagas" ou "Apenas sem vagas + justificativas", visualize temas consolidados por docente em 1 linha separados por "; ", e em Pesquisa/Extensão visualize Grupo/Núcleo acima de Projeto Isolado em ordem alfabética.',
        'Impressão Aba por Aba: clique em Imprimir dentro de qualquer aba interna do Mapa para abrir a pré-visualização A4 exatamente daquela aba (ou alterne para Por Docente / Relatório Geral).',
      ],
      regrasSemestre2: isSecond
        ? 'Regra ativa para semestre .2: a etapa 07 (Programação de Licenças) fica oculta automaticamente no Formulário público, reduzindo o fluxo para 7 etapas.'
        : 'Em semestre .1, a etapa 07 exibe a programação anual de licenças para o exercício seguinte.',
      indicadorVivo: `${state.respostasFormulario.length} respostas · ${isSecond ? 'Modo .2 ativo' : 'Modo .1 ativo'}`,
      moduloDestino: 'mapa-form',
    },
    {
      id: 'man-ensalamento',
      codigo: 'MV-02',
      titulo: 'Planejamento, Grade Unificada & Ensalamento',
      categoria: 'planejamento',
      publicoAlvo: 'Docentes e Gestão',
      versao: `v${semestre}`,
      atualizadoEm: '2026-12-23',
      resumo:
        'Controla a Grade Unificada (Salas × 2ª a 6ª nos turnos Vespertino e Noturno), Ensalamento e Infraestrutura, Carga Horária Docente, Lista Editável, Afastamentos (separados das intenções futuras do Formulário), Fila de Optativas (5 a 12 vagas), Projeção e Cadastros Mestres.',
      passos: [
        `Grade Unificada & Sugestões Preditivas: ${salasAtivas} salas oficiais ESS nos turnos Vespertino (14h–18h) e Noturno (18h–22h). Cada sugestão preditiva pode ser aplicada ou dispensada individualmente para manter a grade limpa, e conflitos detectados podem ser resolvidos removendo diretamente a alocação em choque.`,
        'Regra Oficial de Códigos de Turma SSN: inicial do primeiro nome do docente + numeração sequencial (ex.: A1, A0/B5, M2). Docentes substitutos utilizam códigos com S ou X (ex.: S3, S4).',
        'Afastamentos Oficiais vs Intenções do Formulário: os afastamentos homologados ficam na tabela principal; respostas do Formulário sobre licenças futuras (ex.: pós-doc, qualificação) aparecem em aviso separado como possibilidades de planejamento.',
        'Fila de Optativas & Impressão A4 Paisagem: ajuste a meta de optativas (5 a 12), reordene com ↑ / ↓ ou valide na Grade para girar docentes ofertantes ao final da fila. Use Imprimir para exportar Grade, Lista ou Ensalamento em A4 paisagem.',
      ],
      regrasSemestre2: isSecond
        ? 'No 2º semestre (.2), conferir programação de licenças diretamente na sub-aba Afastamentos & Licenças (ordenação decrescente por ano).'
        : undefined,
      indicadorVivo: `${salasAtivas} salas ativas · ${alocSem} alocações em ${semestre}`,
      moduloDestino: 'planejamento',
    },
    {
      id: 'man-sei-scdp',
      codigo: 'MV-03',
      titulo: 'Processos SEI & SCDP (Afastamentos)',
      categoria: 'processos',
      publicoAlvo: 'Apenas Gestores',
      versao: 'Fluxo Integrado 2026',
      atualizadoEm: '2026-12-05',
      resumo:
        'Acompanha tramitações SEI (Visto SSN, Ciência da Chefia, Ciência do Interessado, Encaminhamento), comparação de caixa SEI em lote e solicitações SCDP (PCDP).',
      passos: [
        'Use os botões de etapa em cada linha SEI para registrar Visto SSN, Ciência da Chefia, Ciência do Interessado e Encaminhamento com log automático.',
        'Utilize "Importar Lote" ou "Comparar Caixa SEI" para colar números diretamente da caixa do SEI-UFF e identificar processos novos ou já encerrados.',
        'No SCDP, sinalize "Doc. fora do padrão" para travar envios incompletos e gerar alerta cruzado automático no Painel Central.',
      ],
      indicadorVivo: `${pendentesSei} processos SEI abertos · ${state.scdp.filter((x) => x.docForaPadrao).length} alertas SCDP`,
      moduloDestino: 'sei-scdp',
    },
    {
      id: 'man-dts',
      codigo: 'MV-04',
      titulo: 'DTSs & Comissões Departamentais',
      categoria: 'dts',
      publicoAlvo: 'Apenas Gestores',
      versao: 'Normativa SSN 2026',
      atualizadoEm: '2026-12-05',
      resumo:
        'Gerencia Determinações de Serviço com status EM CONSTRUÇÃO, ENVIADA e PUBLICADA, seletores internos de membros e ponte direta para emissão no Gerador de Documentos.',
      passos: [
        'Clique em "Nova DTS" ou edite uma DTS para selecionar assunto e membros (docentes, servidores, alunos/externos). O SIAPE é exibido apenas nestes seletores internos de criação/edição e nunca nas tabelas públicas.',
        'Alterne o controle entre EM CONSTRUÇÃO, ENVIADA e PUBLICADA diretamente na tabela ou modal.',
        'Use "Preparar DTS no Gerador de Documentos" em qualquer linha para abrir o Gerador de Documentos já preenchido com epígrafe, assunto, interessado e lista de membros.',
      ],
      indicadorVivo: `${dtsCount} DTSs catalogadas`,
      moduloDestino: 'dts',
    },
    {
      id: 'man-colegiado',
      codigo: 'MV-05',
      titulo: 'Plenárias SSN & Preparação de Pauta',
      categoria: 'colegiado',
      publicoAlvo: 'Apenas Gestores',
      versao: 'Colegiado 2026',
      atualizadoEm: '2026-12-23',
      resumo:
        'Reúne o controle anual de presença em Plenárias (leitura tolerante a linhas de resumo, colunas em branco, bloco de substitutos e remoção automática de sufixos SIAPE por Zero-PII) e a Preparação de Reuniões (1ª/2ª chamada, pasta Drive e ponte ao Gerador de Documentos).',
      passos: [
        'Em Presença, edite a data diretamente no cabeçalho da coluna, exclua reuniões obsoletas com confirmação ou use "Chamada Rápida" para registrar presenças e justificadas.',
        'Sincronização Real com a Planilha: o leitor ignora cabeçalhos de resumo (PRESENÇAS/FALTAS), pula colunas vazias sem interromper a varredura, separa automaticamente o bloco SUBSTITUTO e remove qualquer sufixo (SIAPE ...) antes de gravar.',
        'Clique em "Preparar no Gerador de Documentos" para abrir Convocação, Pauta, Lista LA-3 ou Ata já preenchidos com os dados da reunião selecionada.',
      ],
      indicadorVivo: `${Object.keys(state.plenarias).length} exercícios · ${(state.plenariaPreparacoes || []).length} reuniões preparadas`,
      moduloDestino: 'plenarias',
    },
    {
      id: 'man-concursos',
      codigo: 'MV-06',
      titulo: 'Concursos & Seleções Docentes (8 Fases Cronológicas)',
      categoria: 'concursos',
      publicoAlvo: 'Apenas Gestores',
      versao: 'v3.4 Completo (55 tarefas)',
      atualizadoEm: '2026-12-06',
      resumo:
        'Manual cronológico das 8 fases dos Concursos e Seleções Docentes do SSN (55 tarefas nos Checklists Unificados), Matriz de 27 Documentos, Calculadora Ponderada e Barema 4/3/2/1, com explicadores normativos no topo de cada fase.',
      passos: [
        'Fase 1 · Pré-Certame & Instalação da Banca (5 tarefas · Chefia): emitir Portaria de Designação (Titulares/Suplentes), coletar Termos de Aceite/Não Impedimento, abrir o Processo SEI com Edital e inscritos, homologar pagamentos/isenções no PASUFF e definir salas (Escrita, Didática e Banca).',
        'Fase 2 · Preparação Logística - Dia 0 (21 tarefas · Secretaria): sinalizar as 3 salas, montar Caixa-Arquivo do Certame e Caixa-Arquivo exclusiva da Banca, imprimir os 15 formulários/listas oficiais (LA-1, Instalação, Término, Desidentificação, Pontos, Notas, Fichas, Edital, Cronograma, Identificação de Caixas/Salas) e preparar envelopes/papéis idênticos.',
        'Fase 3 · Prova Escrita, Sorteio de Ponto & Desidentificação (7 tarefas · Fiscal/Banca/Secretaria): identificar candidatos (doc. foto + LA-1), sortear ponto e conceder consulta, lacrar envelopes com códigos aleatórios, corrigir às cegas com Fichas de Avaliação, reidentificar e lançar no CPD, publicar lista e colher Resultado Assinado.',
        'Fase 4 · Vista de Prova, Reconsideração e Recursos (6 tarefas · Secretaria/Banca): protocolar pedidos no E-mail oficial, receber candidatos na vista presencial, conferir lista assinada e digitalizar no Drive, elaborar Parecer Fundamentado pela Banca e notificar/atualizar notas no CPD (com botão para registrar ausência de pedidos).',
        'Fase 5 · Avaliação de Títulos e Barema (4 tarefas · Banca/Secretaria): receber Currículo Lattes comprovado somente dos aprovados na Escrita, conferir comprovantes e justificar glosas nos Grupos I–IV (4/3/2/1), registrar Lista de Entrega de Barema e publicar notas no CPD.',
        'Fase 6 · Prova Didática — Sorteio 24h antes & Arguição (5 tarefas · Banca/Secretaria): sortear ponto único 24h antes, sortear ordem de apresentação com 3 vias do Plano de Aula, gerar Lista de Apresentação, conduzir sessão pública (30–40 min aula + 10 min arguição) e lançar fichas individuais no CPD.',
        'Fase 7 · Resultado Final & Classificação (3 tarefas · Secretaria/Banca): calcular médias ponderadas finais no CPD, aplicar critérios legais de desempate e lavrar Ata Final, colher assinaturas da Banca e publicar resultado nos canais oficiais.',
        'Fase 8 · Encerramento, SEI & CPD (4 tarefas · Secretaria/Chefia): digitalizar integralmente todo o acervo em PDF, organizar a árvore cronológica do SEI com Despacho da Chefia, tramitar para DGLD/CPD visando Homologação no DOU e lacrar/etiquetar a Caixa-Arquivo na custódia do SSN.',
      ],
      indicadorVivo: `${concCount} certame(s) cadastrado(s)`,
      moduloDestino: 'concursos',
    },
    {
      id: 'man-gedoc',
      codigo: 'MV-07',
      titulo: 'Gerador de Documentos · 18 Espécies & Manual UFF',
      categoria: 'gedoc',
      publicoAlvo: 'Apenas Gestores',
      versao: 'IN 26/2022 & Manual UFF',
      atualizadoEm: '2026-12-05',
      resumo:
        'Emissão de 18 espécies documentais oficiais seguindo o Manual de Atos Oficiais da UFF (IN 26/2022): Brasão de Armas, Classificação Público, timbre condicional por espécie, assinatura sem barra e DTS padronizada.',
      passos: [
        'Selecione a espécie documental: DTSs exibem apenas MINISTÉRIO DA EDUCAÇÃO / UNIVERSIDADE FEDERAL FLUMINENSE, epígrafe centralizada sem negrito, ementa recuada à direita e preâmbulo em 2,5 cm; Ofícios/Atas/Comunicações incluem Escola de Serviço Social e Departamento de Serviço Social de Niterói.',
        'A assinatura oficial é centralizada com nome em CAIXA ALTA sem negrito, cargo em Title Case, sem traço horizontal e sem pronome de tratamento (SIAPE exibido apenas quando aplicável em DTS).',
        'Revise o Painel de Auditoria antes de imprimir A4, baixar HTML ou exportar para Google Docs, ou registre a DTS diretamente no Controle DTS.',
      ],
      indicadorVivo: `${gedocCount} documento(s) salvo(s) no acervo`,
      moduloDestino: 'gedoc',
    },
    {
      id: 'man-patrimonio',
      codigo: 'MV-08',
      titulo: 'Patrimônio & Compras (Salas 516 e Chefia SSN)',
      categoria: 'patrimonio',
      publicoAlvo: 'Apenas Gestores',
      versao: 'Inventário SSN',
      atualizadoEm: '2026-12-23',
      resumo:
        'Controla bens patrimoniais tombados nas salas 516 e Sala da Chefia SSN com os status oficiais (Em Uso, Para Manutenção, Obsoleto, Inutilizado) e pedidos de compras anuais (Unidade ou Caixa/Pacote), com envio de itens pendentes à Plenária.',
      passos: [
        'Filtre bens entre Sala 516 e Sala da Chefia SSN e atualize o estado de conservação (Em Uso, Para Manutenção, Obsoleto ou Inutilizado).',
        'Na aba Pedidos de Compras, selecione a unidade oficial (Unidade ou Caixa/Pacote) e acompanhe quantidades solicitadas × recebidas.',
        'Clique em "Enviar Pendentes à Plenária" para incluir automaticamente os itens pendentes na pauta da próxima reunião departamental.',
      ],
      indicadorVivo: `${(state.patrimonioBens || []).length} bens · ${patPend} compra(s) pendente(s)`,
      moduloDestino: 'patrimonio',
    },
    {
      id: 'man-ementas-funcional',
      codigo: 'MV-09',
      titulo: 'Controle de Ementas & Carreira Funcional',
      categoria: 'colegiado',
      publicoAlvo: 'Apenas Gestores',
      versao: 'Normativa SSN',
      atualizadoEm: '2026-12-23',
      resumo:
        'Sincroniza turmas e docentes diretamente da Grade de Planejamento preservando status de ementas já entregues e acompanha interstícios de progressão e promoção docente em ordem alfabética.',
      passos: [
        'Em Controle de Ementas, use "Sincronizar Grade" para importar exclusivamente as turmas/disciplinas planejadas no semestre ativo, mantendo intactos os registros já enviados.',
        'Em Carreira Funcional, acompanhe a lista em ordem alfabética, o indicador de previsões no ano corrente e o campo editável de Alerta/Formulário integrado às respostas docentes.',
      ],
      indicadorVivo: `${ementasPendentes} ementas pendentes · ${state.funcional.filter((f) => f.vencimento === 'VENCIDA').length} progressões vencidas`,
      moduloDestino: 'colegiado',
    },
    {
      id: 'man-sistemas-workspace',
      codigo: 'MV-10',
      titulo: 'Sistemas UFF, Perfis RBAC & Google Workspace',
      categoria: 'workspace',
      publicoAlvo: 'Docentes e Gestão',
      versao: 'Workspace API v2',
      atualizadoEm: '2026-12-23',
      resumo:
        'Centraliza os 16 portais institucionais da UFF (aba Sistemas UFF), a conexão OAuth com Google Drive/Sheets/Docs, os 13 endpoints Apps Script corrigidos, o controle de perfis por chave+e-mail @id.uff.br e estes Manuais Vivos.',
      passos: [
        'Perfis de Acesso (RBAC): Departamento/Chefia (5 contas irrestritas); Comissão de Planejamento (até 7 chaves extras vinculadas a nome + @id.uff.br); Banca Temporária (vinculada ao certame, nome + @id.uff.br e janela de datas).',
        'Em Sistemas UFF, acesse diretamente Boletim, CITSmart, STI-Id.UFF, Quadro de Horários, Petrvs (PGD), SEI, SCDP, RAD, SisAd, CPD, FEC, Velti, Drive e Mail.',
        'Em Google Workspace, conecte a conta @id.uff.br, sincronize planilhas com proteção anti-duplicidade e gere backups JSON/ZIP.',
      ],
      indicadorVivo: `${(state.sistemasUffLinks || []).length} portais UFF · ${state.checklists.filter((c) => !c.concluido).length} checklists abertos`,
      moduloDestino: 'workspace',
    },
  ];
}

export function computeChecklistDashboardStats(
  checklists: ChecklistItem[],
  manuais: LivingManualSection[]
) {
  const total = checklists.length;
  const concluidos = checklists.filter((c) => c.concluido).length;
  const pendentes = total - concluidos;
  const criticosPendentes = checklists.filter(
    (c) => !c.concluido && c.prioridade === 'critica'
  ).length;
  const percentualGeral = total > 0 ? Math.round((concluidos / total) * 100) : 0;

  const porSetorMap = new Map<
    string,
    { setor: string; total: number; concluidos: number; criticos: number }
  >();
  for (const item of checklists) {
    const entry = porSetorMap.get(item.setor) || {
      setor: item.setor,
      total: 0,
      concluidos: 0,
      criticos: 0,
    };
    entry.total += 1;
    if (item.concluido) entry.concluidos += 1;
    if (!item.concluido && item.prioridade === 'critica') entry.criticos += 1;
    porSetorMap.set(item.setor, entry);
  }

  const porManual = manuais.map((m) => {
    const items = checklists.filter((c) => c.manualId === m.id);
    const done = items.filter((c) => c.concluido).length;
    return {
      manualId: m.id,
      codigo: m.codigo,
      titulo: m.titulo,
      total: items.length,
      concluidos: done,
      percentual: items.length > 0 ? Math.round((done / items.length) * 100) : 100,
    };
  });

  return {
    total,
    concluidos,
    pendentes,
    criticosPendentes,
    percentualGeral,
    porSetor: Array.from(porSetorMap.values()),
    porManual,
  };
}

export function validateDualFormEmails(
  emailInstitucional: string = '',
  emailPessoal: string = ''
): { valid: boolean; irregularidadeEmail?: string; warnings: string[] } {
  const inst = emailInstitucional.trim();
  const pess = emailPessoal.trim();
  const warnings: string[] = [];
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!inst || !emailRegex.test(inst)) {
    warnings.push('E-mail institucional inválido ou ausente.');
  } else if (!/@(id\.)?uff\.br$/i.test(inst)) {
    warnings.push('E-mail institucional fora do domínio oficial @id.uff.br / @uff.br.');
  }

  if (!pess || !emailRegex.test(pess)) {
    warnings.push('E-mail pessoal inválido ou não informado.');
  } else {
    if (inst && pess.toLowerCase() === inst.toLowerCase()) {
      warnings.push('E-mail pessoal idêntico ao institucional (informe um endereço alternativo).');
    }
    if (/@(id\.)?uff\.br$/i.test(pess)) {
      warnings.push('Campo de e-mail pessoal preenchido com endereço @uff.br.');
    }
  }

  return {
    valid: warnings.length === 0,
    irregularidadeEmail: warnings.length > 0 ? warnings.join(' ') : undefined,
    warnings,
  };
}

export function isFormSubmissionLate(
  state: UnifiedOperationsState,
  semestre: string
): boolean {
  return state.semestreStatus?.[semestre] === 'confirmado';
}

export function filterOptativasInteressados(
  optativas: MapaOptativaRegistro[] = []
): MapaOptativaRegistro[] {
  return optativas.filter((o) => {
    const nucleo = (o.nucleo || '').trim();
    if (!nucleo) return false;
    return !/n[aã]o\s+tenho\s+interesse/i.test(nucleo);
  });
}

export function applyFormularioSubmission(
  state: UnifiedOperationsState,
  submission: Omit<FormRespostaMapa, 'id' | 'enviadoEm'>
): UnifiedOperationsState {
  const aliases = state.docenteAliasMap;
  const canonDocenteNome =
    canonicalizarNomeCadastro(submission.docenteNome, aliases) || submission.docenteNome;
  const isSecond = isSemestreSegundo(submission.semestre);
  const safeDisciplinas = submission.disciplinasSelecionadas.filter(
    (d) => !isDisciplinaOcultaGraduacao(d.codigo)
  );
  const emailValidation = validateDualFormEmails(
    submission.emailInstitucional || '',
    submission.emailPessoal || ''
  );
  const isLate = Boolean(submission.submissaoTardia || isFormSubmissionLate(state, submission.semestre));

  const newResposta: FormRespostaMapa = {
    ...submission,
    docenteNome: canonDocenteNome,
    pesquisa: submission.pesquisa
      ? {
          ...submission.pesquisa,
          pesquisadores: (submission.pesquisa.pesquisadores || []).map(
            (p) => canonicalizarNomeCadastro(p, aliases) || p
          ),
        }
      : undefined,
    extensaoCoordenacao: submission.extensaoCoordenacao?.map(
      (c) => canonicalizarNomeCadastro(c, aliases) || c
    ),
    emailPessoal: submission.emailPessoal?.trim() || undefined,
    irregularidadeEmail:
      submission.irregularidadeEmail || emailValidation.irregularidadeEmail || undefined,
    submissaoTardia: isLate,
    disciplinasSelecionadas: safeDisciplinas,
    programacaoLicenca: isSecond ? undefined : submission.programacaoLicenca,
    licencaModalidade: isSecond ? undefined : submission.licencaModalidade,
    licencaAno: isSecond ? undefined : submission.licencaAno,
    licencaEspecificacao: isSecond ? undefined : submission.licencaEspecificacao,
    id: `RESP-${Date.now()}`,
    enviadoEm: new Date().toISOString(),
  };

  const existingAlocKeys = new Set(
    state.alocacoesGrade.map(
      (a) =>
        `${a.semestre}|${chaveNormalizada(canonicalizarNomeCadastro(a.docenteNome, aliases))}|${toCodCompleto(a.disciplinaCodigo)}`
    )
  );
  const novasAlocacoes: AlocacaoGrade[] = [];
  if (!isLate) {
    for (const disc of safeDisciplinas) {
      const cod = toCodCompleto(disc.codigo);
      if (!cod || cod === 'DISPENSADO') continue;
      const key = `${submission.semestre}|${chaveNormalizada(canonDocenteNome)}|${cod}`;
      if (!existingAlocKeys.has(key)) {
        const docenteObj = state.docentes.find(
          (d) =>
            d.id === submission.docenteId ||
            chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases)) ===
              chaveNormalizada(canonDocenteNome)
        ) || {
          id: submission.docenteId || 'DOC-EXT',
          nome: canonDocenteNome,
          vinculo: submission.isSubstituto ? ('substituto' as const) : ('efetivo' as const),
          depto: 'Serviço Social - SSN',
          ativo: true,
        };
        // Não inventar códigos sintéticos (C44, J95, L123): deixar em branco para a comissão definir
        // conforme a capacidade específica do período (.2 tem mais ingressantes que .1).
        novasAlocacoes.push({
          id: `ALOC-${Date.now()}-${cod}`,
          semestre: submission.semestre,
          docenteId: docenteObj.id,
          docenteNome: canonDocenteNome,
          disciplinaCodigo: cod,
          disciplinaNome: disc.nome,
          turma: '',
          dia: disc.diaPreferido,
          horario: disc.horarioPreferido,
          turno:
            disc.turno === 'Ambas' || disc.turno === 'A critério da Comissão de Planejamento'
              ? 'Noite'
              : disc.turno,
          chSemanal: 4,
          salaId: 'SEM-SALA',
          alunosPrevistos: isSecond ? 58 : 48,
          isOptativa: false,
          observacaoEnsalamento: isSecond
            ? 'Semestre .2 (maior volume de ingressantes — conferir vagas e código de turma)'
            : 'Aguardando distribuição automática de sala e código de turma',
        });
      }
    }
  }

  const nextEntregas = [...(state.mapaEntregas || [])];
  const deliveryIdx = nextEntregas.findIndex(
    (e) =>
      e.semestre === submission.semestre &&
      chaveNormalizada(canonicalizarNomeCadastro(e.docenteNome, aliases)) ===
        chaveNormalizada(canonDocenteNome)
  );
  const resolvedCargo = submission.isSubstituto
    ? 'Substituto'
    : submission.cargoTipo || 'Não exercendo cargo';
  if (deliveryIdx >= 0) {
    nextEntregas[deliveryIdx] = {
      ...nextEntregas[deliveryIdx],
      docenteNome: canonDocenteNome,
      cargo: resolvedCargo,
      cargoFuncao: submission.cargoFuncao,
      cargoOutro: submission.cargoOutro,
      licencaProxSemestre: submission.licencaProxSem,
      dataRegistro: new Date().toISOString().slice(0, 10),
    };
  } else {
    nextEntregas.push({
      id: `MEN-${Date.now()}`,
      semestre: submission.semestre,
      docenteNome: canonDocenteNome,
      origem: 'Formulario',
      cargo: resolvedCargo,
      cargoFuncao: submission.cargoFuncao,
      cargoOutro: submission.cargoOutro,
      licencaProxSemestre: submission.licencaProxSem,
      dataRegistro: new Date().toISOString().slice(0, 10),
    });
  }

  const nextOptativas = [...(state.mapaOptativas || [])];
  if (submission.interesseOptativa) {
    nextOptativas.unshift({
      id: `MOP-${Date.now()}`,
      semestre: submission.semestre,
      docente: canonDocenteNome,
      nucleo: submission.optativaNucleo || 'Optativa SSN',
      outro: submission.optativaOutro,
      disciplinaOptativa: submission.optativaTema || 'Tema a definir',
      turno: submission.optativaTurno || 'Vespertino',
      confirmado: 'Não',
    });
  }

  const nextOrientacoes = [...(state.mapaOrientacoes || [])];
  if (submission.orientacaoVagas !== undefined) {
    const existingOriIdx = nextOrientacoes.findIndex(
      (o) =>
        o.semestre === submission.semestre &&
        chaveNormalizada(canonicalizarNomeCadastro(o.docente, aliases)) ===
          chaveNormalizada(canonDocenteNome)
    );
    const oriRecord: MapaOrientacaoRegistro = {
      id: existingOriIdx >= 0 ? nextOrientacoes[existingOriIdx].id : `MOR-${Date.now()}`,
      semestre: submission.semestre,
      docente: canonDocenteNome,
      vagasProximoPeriodo: submission.orientacaoVagas || '0',
      orientandosGraduacao: submission.orientacaoAtuaisGrad || 0,
      orientandosPos: submission.orientacaoAtuaisPos || 0,
      temas: submission.orientacaoTemas || '',
      justificativa: submission.orientacaoJustificativa || '',
    };
    if (existingOriIdx >= 0) nextOrientacoes[existingOriIdx] = oriRecord;
    else nextOrientacoes.unshift(oriRecord);
  }

  const nextPesquisas = [...(state.mapaPesquisas || [])];
  if (submission.pesquisa && submission.pesquisa.titulo.trim()) {
    nextPesquisas.unshift({
      id: `MPQ-${Date.now()}`,
      semestre: submission.semestre,
      modalidade:
        submission.pesquisa.modalidade === 'Projeto Isolado'
          ? 'Projeto Isolado'
          : 'Grupo / Núcleo',
      nucleoGrupo: submission.pesquisa.titulo.trim(),
      pesquisadores:
        submission.pesquisa.pesquisadores && submission.pesquisa.pesquisadores.length > 0
          ? submission.pesquisa.pesquisadores.map((p) => canonicalizarNomeCadastro(p, aliases) || p)
          : [canonDocenteNome],
      docentesExternos: submission.pesquisa.docentesExternos || [],
      linhasPesquisa: submission.pesquisa.linhasPesquisa || '',
      possuiBolsistas: submission.pesquisa.bolsistasQtd !== '0' ? 'Sim' : 'Não',
      tipoBolsa: submission.pesquisa.bolsistasNomes
        ? `${submission.pesquisa.bolsistasQtd} (${submission.pesquisa.bolsistasNomes})`
        : '',
    });
  }

  const nextExtensoes = [...(state.mapaExtensoes || [])];
  if (submission.extensaoTitulo && submission.extensaoTitulo.trim()) {
    nextExtensoes.unshift({
      id: `MEX-${Date.now()}`,
      semestre: submission.semestre,
      tipo: submission.extensaoTipo || 'Projeto',
      tituloAcao: submission.extensaoTitulo.trim(),
      coordenacao:
        submission.extensaoCoordenacao && submission.extensaoCoordenacao.length > 0
          ? submission.extensaoCoordenacao.map((c) => canonicalizarNomeCadastro(c, aliases) || c)
          : [canonDocenteNome],
      docentesExternos: submission.extensaoExternos || [],
      periodoAcao: submission.extensaoPeriodo || submission.semestre,
      possuiBolsistas:
        submission.extensaoBolsistasQtd && submission.extensaoBolsistasQtd !== '0' ? 'Sim' : 'Não',
      tipoBolsa: submission.extensaoBolsistasNomes || '',
    });
  }

  const nextLicencas = [...(state.mapaLicencas || [])];
  if (!isSecond && (submission.licencaModalidade || submission.programacaoLicenca)) {
    nextLicencas.unshift({
      id: `MLC-${Date.now()}`,
      semestre: submission.semestre,
      docente: canonDocenteNome,
      modalidade: submission.licencaModalidade || 'Licença / Afastamento',
      ano: submission.licencaAno || submission.semestre.split('.')[0],
      especificacao: submission.licencaEspecificacao || submission.programacaoLicenca || '',
    });
  }

  const nextSugestoes = [...(state.mapaSugestoes || [])];
  if (submission.sugestaoTexto && submission.sugestaoTexto.trim()) {
    nextSugestoes.unshift({
      id: `MSU-${Date.now()}`,
      semestre: submission.semestre,
      docente: canonDocenteNome,
      sugestao: submission.sugestaoTexto.trim(),
    });
  }

  const updatedAutomacoes = state.automacoes.map((rule) =>
    rule.id === 'AUTO-FORM-GRADE'
      ? { ...rule, execucoes: rule.execucoes + 1, ultimaExecucao: new Date().toISOString() }
      : rule
  );

  const novoLog = {
    id: `LOG-${Date.now()}`,
    timestamp: new Date().toISOString(),
    regra: isLate ? 'formulário-tardio · Alerta à Comissão' : 'Formulário → Grade & Mapa Completo',
    detalhe: isLate
      ? `${submission.docenteNome} enviou formulário tardio para semestre confirmado ${submission.semestre}. Grade manual preservada; revisar necessidade de ajuste.`
      : `${submission.docenteNome} enviou ${safeDisciplinas.length} disciplina(s) e produção docente para ${submission.semestre}.`,
    ator: submission.docenteNome,
    modulo: isLate ? ('planejamento' as const) : ('mapa-form' as const),
  };

  return {
    ...state,
    respostasFormulario: [newResposta, ...state.respostasFormulario],
    alocacoesGrade: [...state.alocacoesGrade, ...novasAlocacoes],
    mapaEntregas: nextEntregas,
    mapaOptativas: nextOptativas,
    mapaOrientacoes: nextOrientacoes,
    mapaPesquisas: nextPesquisas,
    mapaExtensoes: nextExtensoes,
    mapaLicencas: nextLicencas,
    mapaSugestoes: nextSugestoes,
    automacoes: updatedAutomacoes,
    atividadesRecentes: [novoLog, ...state.atividadesRecentes].slice(0, 30),
  };
}

export function upsertDtsFromCrossDraft(
  existing: DtsPublicacaoRegistro[],
  draft: SsnCrossModuleDraft
): { nextList: DtsPublicacaoRegistro[]; created: boolean } {
  const epigrafe =
    draft.payload.dtsEpigrafe?.trim() ||
    (draft.payload.numero
      ? `DTS SSN nº ${draft.payload.numero}/${(draft.payload.data || new Date().toISOString().slice(0, 10)).slice(0, 4)}`
      : `DTS SSN nº ${existing.length + 14}/${new Date().getFullYear()}`);
  const normEp = chaveNormalizada(epigrafe);
  const idx = existing.findIndex(
    (d) =>
      chaveNormalizada(d.dts) === normEp ||
      (draft.payload.numero &&
        d.numero === draft.payload.numero &&
        chaveNormalizada(d.assunto) === chaveNormalizada(draft.payload.assunto || ''))
  );
  if (idx >= 0) {
    const updated = existing.map((d, i) =>
      i === idx
        ? {
            ...d,
            assunto: draft.payload.assunto || d.assunto,
            interessado: draft.payload.interessado || d.interessado,
            membros: draft.payload.membros || d.membros,
          }
        : d
    );
    return { nextList: updated, created: false };
  }
  const maxOrdem = existing.reduce((acc, item, idx) => {
    const ord = typeof item.ordemRegistro === 'number' ? item.ordemRegistro : idx + 1;
    return Math.max(acc, ord);
  }, existing.length);
  const novo: DtsPublicacaoRegistro = {
    id: `DTS-${Date.now()}`,
    dts: epigrafe,
    numero: draft.payload.dtsNumero || draft.payload.numero || String(existing.length + 14),
    data: draft.payload.dtsData || draft.payload.data || new Date().toISOString().slice(0, 10),
    assunto: draft.payload.assunto || 'Determinação de Serviço SSN',
    interessado: draft.payload.interessado || 'Departamento de Serviço Social de Niterói (SSN)',
    membros: draft.payload.membros || '',
    controle: draft.payload.dtsControle || 'ENVIADA',
    tipo: 'comissao',
    ordemRegistro: maxOrdem + 1,
  };
  return { nextList: [...existing, novo], created: true };
}

export function appendPautaFromCrossDraft(
  pautaAtual: string,
  addendum: string
): { nextPauta: string; added: boolean } {
  const clean = addendum.trim();
  if (!clean) return { nextPauta: pautaAtual, added: false };
  if (chaveNormalizada(pautaAtual).includes(chaveNormalizada(clean))) {
    return { nextPauta: pautaAtual, added: false };
  }
  return {
    nextPauta: pautaAtual.trim() ? `${pautaAtual.trim()}\n${clean}` : clean,
    added: true,
  };
}

export function advanceSeiWorkflow(
  state: UnifiedOperationsState,
  processoId: number,
  field: 'vistoSSN' | 'cienciaChefia' | 'cienciaInteressado' | 'encaminhado',
  actor: string
): UnifiedOperationsState {
  const today = new Date().toISOString().slice(0, 10);
  let changedNumero = '';

  const updatedSei = state.sei.map((proc): SeiProcesso => {
    if (proc.id !== processoId) return proc;
    changedNumero = proc.numero;
    const next = { ...proc, [field]: !proc[field] };
    if (field === 'encaminhado' && next.encaminhado) {
      next.dataEncaminhamento = today;
      next.situacao = 'Concluído';
      next.pendencia = '';
    } else if (next.vistoSSN && next.cienciaChefia && !next.encaminhado) {
      next.situacao = next.cienciaInteressado
        ? 'Para encaminhar'
        : 'Concluir após ciência do Interessado';
    }
    const labelMap = {
      vistoSSN: 'Visto SSN',
      cienciaChefia: 'Ciência da Chefia',
      cienciaInteressado: 'Ciência do Interessado',
      encaminhado: `Encaminhado para ${proc.unidadeEncaminhar || 'unidade destino'}`,
    };
    next.historico = [
      ...proc.historico,
      {
        data: today,
        desc: `${labelMap[field]} ${next[field] ? 'registrado(a)' : 'removido(a)'} na plataforma`,
        autor: actor,
      },
    ];
    return next;
  });

  const updatedAutomacoes = state.automacoes.map((rule) =>
    rule.id === 'AUTO-SEI-CHECKLIST'
      ? { ...rule, execucoes: rule.execucoes + 1, ultimaExecucao: new Date().toISOString() }
      : rule
  );

  return {
    ...state,
    sei: updatedSei,
    automacoes: updatedAutomacoes,
    atividadesRecentes: [
      {
        id: `LOG-${Date.now()}`,
        timestamp: new Date().toISOString(),
        regra: 'Tramitação SEI Automatizada',
        detalhe: `Etapa "${field}" atualizada no processo ${changedNumero}.`,
        ator: actor,
        modulo: 'sei-scdp' as const,
      },
      ...state.atividadesRecentes,
    ].slice(0, 30),
  };
}

// =========================================================================
// MAPA DE PRODUÇÃO DOCENTE — MÉTRICAS, ALERTAS E 6 RELATÓRIOS ANALÍTICOS
// =========================================================================

export interface MapaAlertaItem {
  id: string;
  tipo: 'codigo_inexistente' | 'docente_nao_cadastrado' | 'pesquisa_similar' | 'extensao_similar';
  severidade: 'alta' | 'media';
  aba: 'Disciplinas' | 'Pesquisa' | 'Extensao' | 'Entregas';
  titulo: string;
  detalhe: string;
  codigoPendente?: string;
  docenteNome?: string;
  recordIds?: string[];
  grupoSugeridoNome?: string;
}

function jaccardTokenSim(a: string, b: string): number {
  const toksA = new Set(
    chaveNormalizada(a)
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
  const toksB = new Set(
    chaveNormalizada(b)
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
  if (toksA.size === 0 || toksB.size === 0) return 0;
  let inter = 0;
  toksA.forEach((t) => {
    if (toksB.has(t)) inter++;
  });
  return inter / (toksA.size + toksB.size - inter);
}

export function detectMapaAlertas(
  state: UnifiedOperationsState,
  semestre: string
): MapaAlertaItem[] {
  const aliases = state.docenteAliasMap;
  const alerts: MapaAlertaItem[] = [];
  const conferred = new Set(state.alertasConferidos || []);
  const catCodes = new Set(state.disciplinasCatalogo.map((c) => toCodCompleto(c.codigo)));
  const knownDocs = new Set(
    state.docentes.map((d) => chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases)))
  );

  // 1. Disciplinas fora do catálogo (vindas de respostas)
  for (const resp of state.respostasFormulario.filter((r) => r.semestre === semestre)) {
    const docKey = chaveNormalizada(canonicalizarNomeCadastro(resp.docenteNome, aliases));
    if (!knownDocs.has(docKey)) {
      const id = `AL-DOC-${docKey}`;
      if (!conferred.has(id)) {
        alerts.push({
          id,
          tipo: 'docente_nao_cadastrado',
          severidade: 'alta',
          aba: 'Entregas',
          titulo: `Docente fora da base oficial: ${resp.docenteNome}`,
          detalhe: 'Nome enviado no formulário não consta na Base de Docentes SSN.',
          docenteNome: resp.docenteNome,
        });
      }
    }
    for (const d of resp.disciplinasSelecionadas) {
      const full = toCodCompleto(d.codigo);
      if (full && full !== 'DISPENSADO' && !catCodes.has(full)) {
        const id = `AL-COD-${full}`;
        if (!conferred.has(id) && !alerts.some((x) => x.id === id)) {
          alerts.push({
            id,
            tipo: 'codigo_inexistente',
            severidade: 'alta',
            aba: 'Disciplinas',
            titulo: `Código não catalogado: ${full}`,
            detalhe: `Informado por ${resp.docenteNome} (${d.nome}). Incluir no catálogo de disciplinas?`,
            codigoPendente: full,
          });
        }
      }
    }
  }

  // 2. Pesquisas parecidas (para agrupar em 1 linha na impressão)
  const pesqSem = (state.mapaPesquisas || []).filter(
    (p) => p.semestre === semestre && !p.grupoVisualId
  );
  for (let i = 0; i < pesqSem.length; i++) {
    for (let j = i + 1; j < pesqSem.length; j++) {
      const a = pesqSem[i];
      const b = pesqSem[j];
      const sim = jaccardTokenSim(a.nucleoGrupo, b.nucleoGrupo);
      if (sim >= 0.45) {
        const id = `AL-PESQ-${a.id}-${b.id}`;
        if (!conferred.has(id)) {
          alerts.push({
            id,
            tipo: 'pesquisa_similar',
            severidade: 'media',
            aba: 'Pesquisa',
            titulo: `Núcleos de Pesquisa parecidos (${Math.round(sim * 100)}% similaridade)`,
            detalhe: `"${a.nucleoGrupo}" × "${b.nucleoGrupo}"`,
            recordIds: [a.id, b.id],
            grupoSugeridoNome: a.nucleoGrupo.length >= b.nucleoGrupo.length ? a.nucleoGrupo : b.nucleoGrupo,
          });
        }
      }
    }
  }

  // 3. Extensões parecidas
  const extSem = (state.mapaExtensoes || []).filter(
    (e) => e.semestre === semestre && !e.grupoVisualId
  );
  for (let i = 0; i < extSem.length; i++) {
    for (let j = i + 1; j < extSem.length; j++) {
      const a = extSem[i];
      const b = extSem[j];
      const sim = jaccardTokenSim(a.tituloAcao, b.tituloAcao);
      if (sim >= 0.45) {
        const id = `AL-EXT-${a.id}-${b.id}`;
        if (!conferred.has(id)) {
          alerts.push({
            id,
            tipo: 'extensao_similar',
            severidade: 'media',
            aba: 'Extensao',
            titulo: `Ações de Extensão parecidas (${Math.round(sim * 100)}% similaridade)`,
            detalhe: `"${a.tituloAcao}" × "${b.tituloAcao}"`,
            recordIds: [a.id, b.id],
            grupoSugeridoNome: a.tituloAcao,
          });
        }
      }
    }
  }

  return alerts;
}

export interface MapaMetricasSemestre {
  semestre: string;
  efetivosAtivos: number;
  entregasTotais: number;
  formEnvios: number;
  validadosManuais: number;
  percentualAdesao: number;
  pendentesLista: DocenteRegistro[];
  substitutosEntregues: MapaEntregaValidacao[];
  disciplinasTotal: number;
  dispensasCount: number;
  codigosDistintos: number;
  optativasInteressados: number;
  orientacaoComVaga: number;
  orientacaoIndisponiveis: number;
  vagasOrientacaoSomadas: number;
  orientandosGradPos: number;
  pesquisaUnicos: number;
  extensaoUnicos: number;
  licencasCount: number;
  cargosLista: MapaEntregaValidacao[];
  sugestoesCount: number;
}

export function computeMapaMetricas(
  state: UnifiedOperationsState,
  semestre: string
): MapaMetricasSemestre {
  const aliases = state.docenteAliasMap;
  const efetivosAtivosList = state.docentes.filter((d) => d.ativo && d.vinculo === 'efetivo');
  const isPlaceholderNome = (raw?: string): boolean => {
    const k = chaveNormalizada(raw || '');
    return !k || k === 'adefinir' || k === 'semdocente' || k === 'semprofessor' || k === 'naoinformado';
  };
  const entregasSem = (state.mapaEntregas || []).filter((e) => e.semestre === semestre);
  const entregasByKey = new Map<string, MapaEntregaValidacao>();
  for (const ent of entregasSem) {
    if (isPlaceholderNome(ent.docenteNome)) continue;
    entregasByKey.set(chaveNormalizada(canonicalizarNomeCadastro(ent.docenteNome, aliases)), ent);
  }
  for (const resp of state.respostasFormulario.filter((r) => r.semestre === semestre)) {
    if (isPlaceholderNome(resp.docenteNome)) continue;
    const k = chaveNormalizada(canonicalizarNomeCadastro(resp.docenteNome, aliases));
    if (!entregasByKey.has(k)) {
      entregasByKey.set(k, {
        id: `AUTO-ENT-${resp.id}`,
        semestre,
        docenteNome: resp.docenteNome,
        origem: 'Formulario',
        cargo: resp.isSubstituto ? 'Substituto' : 'Não exercendo cargo',
        dataRegistro: resp.enviadoEm.slice(0, 10),
      });
    }
  }

  const allEntregas = Array.from(entregasByKey.values());
  const formEnvios = allEntregas.filter((e) => e.origem === 'Formulario').length;
  const validadosManuais = allEntregas.filter((e) => e.origem === 'Validacao Manual').length;

  const deliveredKeys = new Set(entregasByKey.keys());
  const pendentesLista = efetivosAtivosList
    .filter((d) => !deliveredKeys.has(chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases))))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const subNames = new Set(
    state.docentes
      .filter((d) => d.vinculo === 'substituto')
      .map((d) => chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases)))
  );
  const substitutosEntregues = allEntregas.filter(
    (e) =>
      subNames.has(chaveNormalizada(canonicalizarNomeCadastro(e.docenteNome, aliases))) ||
      /substitut/i.test(e.cargo)
  );

  const efetivosDeliveredCount = efetivosAtivosList.length - pendentesLista.length;
  const percentualAdesao =
    efetivosAtivosList.length > 0
      ? Math.round((efetivosDeliveredCount / efetivosAtivosList.length) * 100)
      : 0;

  const respsSem = state.respostasFormulario.filter((r) => r.semestre === semestre);
  const discLines = respsSem.flatMap((r) => r.disciplinasSelecionadas);
  const dispensasCount = discLines.filter(
    (d) => toCodCompleto(d.codigo) === 'DISPENSADO'
  ).length;
  const codigosDistintos = new Set(
    discLines.map((d) => toCodCompleto(d.codigo)).filter((c) => c && c !== 'DISPENSADO')
  ).size;

  const optsSem = (state.mapaOptativas || []).filter((o) => o.semestre === semestre);
  const orisSem = (state.mapaOrientacoes || []).filter((o) => o.semestre === semestre);
  const comVaga = orisSem.filter((o) => /^\d+$/.test(o.vagasProximoPeriodo) && Number(o.vagasProximoPeriodo) > 0);
  const indisponiveis = orisSem.filter((o) => !/^\d+$/.test(o.vagasProximoPeriodo) || Number(o.vagasProximoPeriodo) === 0);
  const vagasOrientacaoSomadas = comVaga.reduce((s, o) => s + (Number(o.vagasProximoPeriodo) || 0), 0);
  const orientandosGradPos = orisSem.reduce(
    (s, o) => s + (o.orientandosGraduacao || 0) + (o.orientandosPos || 0),
    0
  );

  const pesqsSem = (state.mapaPesquisas || []).filter((p) => p.semestre === semestre);
  const extsSem = (state.mapaExtensoes || []).filter((e) => e.semestre === semestre);
  const licsSem = (state.mapaLicencas || []).filter((l) => l.semestre === semestre);
  const sugsSem = (state.mapaSugestoes || []).filter((s) => s.semestre === semestre);
  const cargosLista = allEntregas.filter(
    (e) => e.cargo && !/não exercendo|substituto/i.test(e.cargo)
  );

  return {
    semestre,
    efetivosAtivos: efetivosAtivosList.length,
    entregasTotais: allEntregas.length,
    formEnvios,
    validadosManuais,
    percentualAdesao,
    pendentesLista,
    substitutosEntregues,
    disciplinasTotal: discLines.length,
    dispensasCount,
    codigosDistintos,
    optativasInteressados: optsSem.length,
    orientacaoComVaga: comVaga.length,
    orientacaoIndisponiveis: indisponiveis.length,
    vagasOrientacaoSomadas,
    orientandosGradPos,
    pesquisaUnicos: new Set(pesqsSem.map((p) => p.grupoVisualId || chaveNormalizada(p.nucleoGrupo))).size,
    extensaoUnicos: new Set(extsSem.map((e) => e.grupoVisualId || chaveNormalizada(e.tituloAcao))).size,
    licencasCount: licsSem.length,
    cargosLista,
    sugestoesCount: sugsSem.length,
  };
}

export function computeMapaRelatorioAlocacao(
  state: UnifiedOperationsState,
  semestre: string,
  docenteFilter: string = '',
  query: string = ''
) {
  const aliases = state.docenteAliasMap;
  const qNorm = chaveNormalizada(query);
  const dNorm = chaveNormalizada(canonicalizarNomeCadastro(docenteFilter, aliases));
  const resps = state.respostasFormulario.filter(
    (r) =>
      r.semestre === semestre &&
      (!dNorm || chaveNormalizada(canonicalizarNomeCadastro(r.docenteNome, aliases)) === dNorm)
  );

  const catMap = new Map(state.disciplinasCatalogo.map((c) => [toCodCompleto(c.codigo), c.nome]));
  const mapGrupos = new Map<
    string,
    { codigo: string; disciplina: string; turno: string; docentes: string[] }
  >();
  let totalEscolhas = 0;
  let dispensas = 0;

  for (const r of resps) {
    for (const d of r.disciplinasSelecionadas) {
      const cod = toCodCompleto(d.codigo) || '—';
      const nome = d.nome || catMap.get(cod) || cod;
      const hay = chaveNormalizada(`${cod} ${nome} ${d.turno} ${r.docenteNome}`);
      if (qNorm && !hay.includes(qNorm)) continue;
      totalEscolhas++;
      if (cod === 'DISPENSADO') dispensas++;
      const key = `${cod}|${chaveNormalizada(String(d.turno))}`;
      const existing = mapGrupos.get(key) || {
        codigo: cod,
        disciplina: nome,
        turno: String(d.turno),
        docentes: [],
      };
      if (!existing.docentes.includes(r.docenteNome)) existing.docentes.push(r.docenteNome);
      mapGrupos.set(key, existing);
    }
  }

  const grupos = Array.from(mapGrupos.values()).sort((a, b) => {
    if (a.codigo === 'DISPENSADO' && b.codigo !== 'DISPENSADO') return 1;
    if (b.codigo === 'DISPENSADO' && a.codigo !== 'DISPENSADO') return -1;
    return a.disciplina.localeCompare(b.disciplina, 'pt-BR');
  });
  grupos.forEach((g) => g.docentes.sort((a, b) => a.localeCompare(b, 'pt-BR')));

  const impactosMap = new Map<
    string,
    { docente: string; cargo: string; licenca: string; observacao: string }
  >();
  for (const ent of (state.mapaEntregas || []).filter((e) => e.semestre === semestre)) {
    if (!ent.cargo || /não exercendo|substituto/i.test(ent.cargo)) continue;
    const k = chaveNormalizada(canonicalizarNomeCadastro(ent.docenteNome, aliases));
    if (dNorm && k !== dNorm) continue;
    if (qNorm && !chaveNormalizada(`${ent.docenteNome} ${ent.cargo}`).includes(qNorm)) continue;
    impactosMap.set(k, {
      docente: ent.docenteNome,
      cargo: ent.cargoFuncao || ent.cargo,
      licenca: '',
      observacao: `Cargo de gestão (${ent.origem})`,
    });
  }
  for (const lic of (state.mapaLicencas || []).filter((l) => l.semestre === semestre)) {
    const k = chaveNormalizada(canonicalizarNomeCadastro(lic.docente, aliases));
    if (dNorm && k !== dNorm) continue;
    const licTxt = [lic.modalidade, lic.ano, lic.especificacao].filter(Boolean).join(' · ');
    const prev = impactosMap.get(k);
    if (prev) {
      prev.licenca = licTxt;
      prev.observacao = 'Cargo + Licença programada';
    } else {
      impactosMap.set(k, {
        docente: lic.docente,
        cargo: '—',
        licenca: licTxt,
        observacao: 'Afastamento / Licença prevista',
      });
    }
  }

  return {
    totalEscolhas,
    codigosDistintos: new Set(grupos.filter((g) => g.codigo !== 'DISPENSADO').map((g) => g.codigo)).size,
    concorrentes: grupos.filter((g) => g.codigo !== 'DISPENSADO' && g.docentes.length > 1).length,
    dispensas,
    grupos,
    impactos: Array.from(impactosMap.values()).sort((a, b) =>
      a.docente.localeCompare(b.docente, 'pt-BR')
    ),
  };
}

export function computeMapaRelatorioCobertura(
  state: UnifiedOperationsState,
  semestre: string,
  docenteFilter: string = '',
  query: string = '',
  statusFilter: 'todas' | 'sem' | 'multiplo' | 'simples' = 'todas'
) {
  const aliases = state.docenteAliasMap;
  const qNorm = chaveNormalizada(query);
  const dNorm = chaveNormalizada(canonicalizarNomeCadastro(docenteFilter, aliases));
  const obrigatorias = state.disciplinasCatalogo.filter(
    (d) =>
      (d.tipo === 'obrigatoria' || d.tipo === 'estagio') &&
      !isDisciplinaOcultaTcc(d.codigo)
  );

  const byCod = new Map<string, { docentes: string[]; turnos: string[] }>();
  for (const r of state.respostasFormulario.filter((x) => x.semestre === semestre)) {
    if (dNorm && chaveNormalizada(canonicalizarNomeCadastro(r.docenteNome, aliases)) !== dNorm) continue;
    for (const d of r.disciplinasSelecionadas) {
      const cod = toCodCompleto(d.codigo);
      if (!cod || cod === 'DISPENSADO') continue;
      const cur = byCod.get(cod) || { docentes: [], turnos: [] };
      if (!cur.docentes.includes(r.docenteNome)) cur.docentes.push(r.docenteNome);
      if (d.turno && !cur.turnos.includes(String(d.turno))) cur.turnos.push(String(d.turno));
      byCod.set(cod, cur);
    }
  }
  // Complementa com alocações já confirmadas na grade quando houver
  for (const al of state.alocacoesGrade.filter((a) => a.semestre === semestre && !a.isOptativa && !a.isEvento)) {
    if (dNorm && !chaveNormalizada(al.docenteNome).includes(dNorm)) continue;
    const cod = toCodCompleto(al.disciplinaCodigo);
    const cur = byCod.get(cod) || { docentes: [], turnos: [] };
    if (al.docenteNome && !cur.docentes.includes(al.docenteNome)) cur.docentes.push(al.docenteNome);
    if (al.turno && !cur.turnos.includes(al.turno)) cur.turnos.push(al.turno);
    byCod.set(cod, cur);
  }

  const allItens = obrigatorias.map((disc) => {
    const info = byCod.get(toCodCompleto(disc.codigo)) || { docentes: [], turnos: [] };
    info.docentes.sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const qtd = info.docentes.length;
    const statusKey: 'sem' | 'simples' | 'multiplo' =
      qtd === 0 ? 'sem' : qtd === 1 ? 'simples' : 'multiplo';
    const statusLbl =
      qtd === 0 ? 'Sem indicação' : qtd === 1 ? '1 docente' : `${qtd} docentes (concorrência)`;
    return {
      codigo: disc.codigo,
      nome: disc.nome,
      qtd,
      docentes: info.docentes,
      turnos: info.turnos,
      statusKey,
      statusLbl,
    };
  });

  const cobertas = allItens.filter((x) => x.qtd > 0).length;
  const semInd = allItens.filter((x) => x.qtd === 0).length;
  const simples = allItens.filter((x) => x.qtd === 1).length;
  const multiplas = allItens.filter((x) => x.qtd > 1).length;
  const pctCob = allItens.length ? Math.round((cobertas / allItens.length) * 100) : 0;

  let itens = allItens.filter((x) => statusFilter === 'todas' || x.statusKey === statusFilter);
  if (qNorm) {
    itens = itens.filter((x) =>
      chaveNormalizada(`${x.codigo} ${x.nome} ${x.docentes.join(' ')} ${x.turnos.join(' ')}`).includes(
        qNorm
      )
    );
  }
  const orderRank = { sem: 0, multiplo: 1, simples: 2 };
  itens.sort(
    (a, b) => orderRank[a.statusKey] - orderRank[b.statusKey] || a.nome.localeCompare(b.nome, 'pt-BR')
  );

  return { totalObr: allItens.length, cobertas, semInd, simples, multiplas, pctCob, itens };
}

export function computeMapaRelatorioOrientacao(
  state: UnifiedOperationsState,
  semestre: string,
  docenteFilter: string = '',
  query: string = ''
) {
  const aliases = state.docenteAliasMap;
  const qNorm = chaveNormalizada(query);
  const dNorm = chaveNormalizada(canonicalizarNomeCadastro(docenteFilter, aliases));
  const rows = (state.mapaOrientacoes || [])
    .filter(
      (r) =>
        r.semestre === semestre &&
        (!dNorm || chaveNormalizada(canonicalizarNomeCadastro(r.docente, aliases)) === dNorm) &&
        (!qNorm ||
          chaveNormalizada(`${r.docente} ${r.temas} ${r.justificativa}`).includes(qNorm))
    )
    .sort((a, b) => a.docente.localeCompare(b.docente, 'pt-BR'));

  const comV = rows.filter(
    (r) => /^\d+$/.test(r.vagasProximoPeriodo) && Number(r.vagasProximoPeriodo) > 0
  );
  const indisp = rows.filter(
    (r) => !/^\d+$/.test(r.vagasProximoPeriodo) || Number(r.vagasProximoPeriodo) === 0
  );
  const vagasTot = comV.reduce((s, r) => s + (Number(r.vagasProximoPeriodo) || 0), 0);
  const gradTot = rows.reduce((s, r) => s + (r.orientandosGraduacao || 0), 0);
  const posTot = rows.reduce((s, r) => s + (r.orientandosPos || 0), 0);

  const temaMap = new Map<string, { tema: string; docentes: string[]; vagas: number }>();
  for (const r of comV) {
    const vN = Number(r.vagasProximoPeriodo) || 0;
    const parts = (r.temas || '')
      .split(/\s*(?:\||;|\/|,|\n)\s*/)
      .map((t) => t.trim())
      .filter(Boolean);
    const list = parts.length > 0 ? parts : ['Tema livre / A combinar'];
    for (const tema of list) {
      const k = chaveNormalizada(tema);
      const entry = temaMap.get(k) || { tema: capitalizarPtBr(tema), docentes: [], vagas: 0 };
      if (!entry.docentes.includes(r.docente)) {
        entry.docentes.push(r.docente);
        entry.vagas += vN;
      }
      temaMap.set(k, entry);
    }
  }

  const temasPorDocente = comV
    .map((r) => {
      const parts = (r.temas || '')
        .split(/\s*(?:\||;|\/|\n)\s*/)
        .map((t) => t.trim())
        .filter(Boolean);
      return {
        docente: r.docente,
        vagas: r.vagasProximoPeriodo,
        comVaga: true,
        temasLine: parts.length > 0 ? parts.join('; ') : 'Tema livre / A combinar',
        justificativa: r.justificativa || '',
      };
    })
    .sort((a, b) => a.docente.localeCompare(b.docente, 'pt-BR'));

  return {
    rows,
    comV,
    indisp,
    vagasTot,
    gradTot,
    posTot,
    temasPorDocente,
    temas: Array.from(temaMap.values()).sort(
      (a, b) => b.docentes.length - a.docentes.length || a.tema.localeCompare(b.tema, 'pt-BR')
    ),
  };
}

export function computeMapaRelatorioDossie(
  state: UnifiedOperationsState,
  semestre: string,
  docenteFilter: string = '',
  query: string = ''
) {
  const aliases = state.docenteAliasMap;
  const qNorm = chaveNormalizada(query);
  const dNorm = chaveNormalizada(canonicalizarNomeCadastro(docenteFilter, aliases));

  const rawPesq = (state.mapaPesquisas || []).filter(
    (p) =>
      p.semestre === semestre &&
      (!dNorm ||
        p.pesquisadores.some((n) => chaveNormalizada(canonicalizarNomeCadastro(n, aliases)) === dNorm)) &&
      (!qNorm ||
        chaveNormalizada(
          `${p.nucleoGrupo} ${p.pesquisadores.join(' ')} ${p.linhasPesquisa} ${p.tipoBolsa}`
        ).includes(qNorm))
  );

  // Consolida grupos visuais validados em 1 linha sem duplicidade
  const pesqGroups = new Map<string, MapaPesquisaProjeto>();
  for (const p of rawPesq) {
    const key = p.grupoVisualId || `RAW-${p.id}`;
    const existing = pesqGroups.get(key);
    const modResolved: 'Grupo / Núcleo' | 'Projeto Isolado' =
      p.modalidade === 'Projeto Isolado' || /projeto isolado/i.test(p.nucleoGrupo)
        ? 'Projeto Isolado'
        : 'Grupo / Núcleo';
    if (!existing) {
      pesqGroups.set(key, {
        ...p,
        modalidade: modResolved,
        pesquisadores: [...p.pesquisadores],
        docentesExternos: [...p.docentesExternos],
      });
    } else {
      if (modResolved === 'Grupo / Núcleo') existing.modalidade = 'Grupo / Núcleo';
      for (const pes of p.pesquisadores) {
        if (!existing.pesquisadores.includes(pes)) existing.pesquisadores.push(pes);
      }
      for (const ext of p.docentesExternos) {
        if (!existing.docentesExternos.includes(ext)) existing.docentesExternos.push(ext);
      }
      if (p.linhasPesquisa && !existing.linhasPesquisa.includes(p.linhasPesquisa)) {
        existing.linhasPesquisa = `${existing.linhasPesquisa}; ${p.linhasPesquisa}`;
      }
      if (p.possuiBolsistas === 'Sim') existing.possuiBolsistas = 'Sim';
    }
  }
  const pesquisasConsolidadas = Array.from(pesqGroups.values())
    .map((p) => ({
      ...p,
      pesquisadores: [...p.pesquisadores].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    }))
    .sort((a, b) => {
      const rankA = a.modalidade === 'Projeto Isolado' ? 1 : 0;
      const rankB = b.modalidade === 'Projeto Isolado' ? 1 : 0;
      if (rankA !== rankB) return rankA - rankB;
      const docA = a.pesquisadores[0] || '';
      const docB = b.pesquisadores[0] || '';
      const byDoc = docA.localeCompare(docB, 'pt-BR');
      if (byDoc !== 0) return byDoc;
      return a.nucleoGrupo.localeCompare(b.nucleoGrupo, 'pt-BR');
    });

  const rawExt = (state.mapaExtensoes || []).filter(
    (e) =>
      e.semestre === semestre &&
      (!dNorm ||
        e.coordenacao.some((n) => chaveNormalizada(canonicalizarNomeCadastro(n, aliases)) === dNorm)) &&
      (!qNorm ||
        chaveNormalizada(
          `${e.tipo} ${e.tituloAcao} ${e.coordenacao.join(' ')} ${e.periodoAcao}`
        ).includes(qNorm))
  );
  const extGroups = new Map<string, MapaExtensaoAcao>();
  for (const e of rawExt) {
    const key = e.grupoVisualId || `RAW-${e.id}`;
    const existing = extGroups.get(key);
    if (!existing) {
      extGroups.set(key, {
        ...e,
        coordenacao: [...e.coordenacao],
        docentesExternos: [...e.docentesExternos],
      });
    } else {
      for (const c of e.coordenacao) {
        if (!existing.coordenacao.includes(c)) existing.coordenacao.push(c);
      }
    }
  }
  const tipoOrd: Record<MapaExtensaoAcao['tipo'], number> = { Programa: 0, Projeto: 1, Curso: 2 };
  const extensoesConsolidadas = Array.from(extGroups.values())
    .map((e) => ({
      ...e,
      coordenacao: [...e.coordenacao].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    }))
    .sort((a, b) => {
      const docA = a.coordenacao[0] || '';
      const docB = b.coordenacao[0] || '';
      const byDoc = docA.localeCompare(docB, 'pt-BR');
      if (byDoc !== 0) return byDoc;
      return (
        (tipoOrd[a.tipo] ?? 3) - (tipoOrd[b.tipo] ?? 3) ||
        a.tituloAcao.localeCompare(b.tituloAcao, 'pt-BR')
      );
    });

  const pesqDocs = new Set(
    pesquisasConsolidadas.flatMap((p) => p.pesquisadores.map((n) => chaveNormalizada(n)))
  );
  const extDocs = new Set(
    extensoesConsolidadas.flatMap((e) => e.coordenacao.map((n) => chaveNormalizada(n)))
  );

  return {
    pesquisas: pesquisasConsolidadas,
    extensoes: extensoesConsolidadas,
    pesqDocsCount: pesqDocs.size,
    extDocsCount: extDocs.size,
    gruposVisuaisAtivos:
      new Set([
        ...rawPesq.map((p) => p.grupoVisualId).filter(Boolean),
        ...rawExt.map((e) => e.grupoVisualId).filter(Boolean),
      ]).size,
  };
}

export function computeMapaRelatorioComparacao(
  state: UnifiedOperationsState,
  semAtual: string,
  semAnterior: string
) {
  if (!semAnterior || semAnterior === semAtual) {
    return {
      temComp: false,
      semAtual,
      semAnterior,
      linhasInd: [] as Array<{ indicador: string; ant: number; atual: number; deltaTxt: string; cls: 'ok' | 'warn' | 'neu' }>,
      mudancas: [] as Array<{ docente: string; dimensao: string; anterior: string; atual: string }>,
    };
  }

  const mAnt = computeMapaMetricas(state, semAnterior);
  const mAt = computeMapaMetricas(state, semAtual);

  const rawRows: Array<[string, number, number]> = [
    ['Entregas contabilizadas (form. + val. manual)', mAnt.entregasTotais, mAt.entregasTotais],
    ['Escolhas de disciplinas (linhas)', mAnt.disciplinasTotal, mAt.disciplinasTotal],
    ['Disciplinas distintas escolhidas', mAnt.codigosDistintos, mAt.codigosDistintos],
    ['Dispensas (chefia / licença)', mAnt.dispensasCount, mAt.dispensasCount],
    ['Interessados em optativas', mAnt.optativasInteressados, mAt.optativasInteressados],
    ['Docentes c/ vagas de orientação', mAnt.orientacaoComVaga, mAt.orientacaoComVaga],
    ['Total de novas vagas de orientação', mAnt.vagasOrientacaoSomadas, mAt.vagasOrientacaoSomadas],
    ['Orientandos atuais (Grad. + Pós)', mAnt.orientandosGradPos, mAt.orientandosGradPos],
    ['Docentes indisponíveis em orientação', mAnt.orientacaoIndisponiveis, mAt.orientacaoIndisponiveis],
    ['Núcleos/projetos de pesquisa distintos', mAnt.pesquisaUnicos, mAt.pesquisaUnicos],
    ['Ações de extensão distintas', mAnt.extensaoUnicos, mAt.extensaoUnicos],
    ['Docentes programando licença', mAnt.licencasCount, mAt.licencasCount],
    ['Docentes em cargos de gestão', mAnt.cargosLista.length, mAt.cargosLista.length],
    ['Sugestões enviadas', mAnt.sugestoesCount, mAt.sugestoesCount],
  ];

  const linhasInd = rawRows.map(([indicador, ant, atual]) => {
    const d = atual - ant;
    const deltaTxt = d > 0 ? `+${d}` : String(d);
    const cls: 'ok' | 'warn' | 'neu' = d > 0 ? 'ok' : d < 0 ? 'warn' : 'neu';
    return { indicador, ant, atual, deltaTxt, cls };
  });

  const mudancas: Array<{ docente: string; dimensao: string; anterior: string; atual: string }> = [];
  const oriAnt = new Map<string, string>();
  (state.mapaOrientacoes || [])
    .filter((o) => o.semestre === semAnterior)
    .forEach((o) => oriAnt.set(chaveNormalizada(o.docente), o.vagasProximoPeriodo));
  (state.mapaOrientacoes || [])
    .filter((o) => o.semestre === semAtual)
    .forEach((o) => {
      const ant = oriAnt.get(chaveNormalizada(o.docente));
      if (ant && ant !== o.vagasProximoPeriodo) {
        mudancas.push({
          docente: o.docente,
          dimensao: 'Orientação (vagas)',
          anterior: ant,
          atual: o.vagasProximoPeriodo,
        });
      }
    });

  return { temComp: true, semAtual, semAnterior, linhasInd, mudancas };
}

export function computeMapaRelatorioAta(
  state: UnifiedOperationsState,
  semestre: string,
  docenteFilter: string = '',
  query: string = ''
) {
  const aliases = state.docenteAliasMap;
  const m = computeMapaMetricas(state, semestre);
  const qNorm = chaveNormalizada(query);
  const dNorm = chaveNormalizada(canonicalizarNomeCadastro(docenteFilter, aliases));
  const sugs = (state.mapaSugestoes || [])
    .filter(
      (s) =>
        s.semestre === semestre &&
        (!dNorm || chaveNormalizada(canonicalizarNomeCadastro(s.docente, aliases)) === dNorm) &&
        (!qNorm || chaveNormalizada(`${s.docente} ${s.sugestao}`).includes(qNorm))
    )
    .sort((a, b) => a.docente.localeCompare(b.docente, 'pt-BR'));
  const alertasAbertos = detectMapaAlertas(state, semestre).length;
  return { metricas: m, sugestoes: sugs, alertasAbertos };
}

// ---------------------------------------------------------------------------
// 11. Fila de Optativas (Validação na Grade & Giro), Ementas Auto-Sync e Plenárias
// ---------------------------------------------------------------------------

export function findDocenteOptativaNaGrade(
  alocacoesGrade: AlocacaoGrade[],
  semestre: string,
  docenteNome: string,
  aliasMap?: Record<string, string>
): AlocacaoGrade | undefined {
  const targetKey = chaveNormalizada(canonicalizarNomeCadastro(docenteNome, aliasMap));
  if (!targetKey) return undefined;
  return alocacoesGrade.find((a) => {
    if (a.semestre !== semestre) return false;
    const isOpt = a.isOptativa || String(a.periodoCodigo || '').trim().toUpperCase() === 'OP';
    if (!isOpt) return false;
    return splitDocentesCoDocencia(a.docenteNome).some(
      (n) => chaveNormalizada(canonicalizarNomeCadastro(n, aliasMap)) === targetKey
    );
  });
}

export function validarEGirarFilaOptativas(
  state: UnifiedOperationsState,
  semestre: string,
  itemId?: string
): { nextState: UnifiedOperationsState; movidos: string[] } {
  const ordered = [...state.filaOptativas].sort((a, b) => a.ordem - b.ordem);
  const toRotate: FilaOptativaItem[] = [];
  const keep: FilaOptativaItem[] = [];
  const movidos: string[] = [];

  for (const item of ordered) {
    if (itemId && item.id !== itemId) {
      keep.push(item);
      continue;
    }
    const matched = findDocenteOptativaNaGrade(
      state.alocacoesGrade,
      semestre,
      item.docenteNome,
      state.docenteAliasMap
    );
    if (matched) {
      movidos.push(item.docenteNome);
      toRotate.push({
        ...item,
        historicoPrioridade: `Ministrada em ${semestre} (${toCodCompleto(matched.disciplinaCodigo)} ${matched.turma || ''}) — movido ao fim`.trim(),
        observacao: item.observacao
          ? `${item.observacao} · Validado em ${semestre}`
          : `Oferta validada na Grade ${semestre}`,
      });
    } else {
      keep.push(item);
    }
  }

  if (toRotate.length === 0) {
    return { nextState: state, movidos: [] };
  }

  const reordered = [...keep, ...toRotate].map((item, idx) => ({
    ...item,
    ordem: idx + 1,
  }));

  const newLog = {
    id: `ACT-FILA-${Date.now()}`,
    timestamp: new Date().toISOString(),
    regra: 'Fila de Optativas · Giro de Ciclo',
    detalhe: `${movidos.length} docente(s) validado(s) na Grade (${semestre}) e movido(s) para o final da fila: ${movidos.join(', ')}.`,
    ator: 'Planejamento SSN',
    modulo: 'planejamento' as const,
  };

  return {
    nextState: {
      ...state,
      filaOptativas: reordered,
      atividadesRecentes: [newLog, ...state.atividadesRecentes].slice(0, 40),
    },
    movidos,
  };
}

export function syncEmentasFromGrade(
  ementas: EmentaRegistro[],
  alocacoesGrade: AlocacaoGrade[],
  semestre: string,
  aliasMap?: Record<string, string>,
  disciplinasCatalogo?: Array<{ codigo: string; nome: string }>
): { nextEmentas: EmentaRegistro[]; adicionadas: number } {
  if (!semestre) return { nextEmentas: ementas, adicionadas: 0 };

  const catNameByCod = new Map<string, string>();
  (disciplinasCatalogo || []).forEach((d) => {
    const c = toCodCompleto(d.codigo);
    if (c && d.nome && d.nome.trim() && d.nome.trim().toUpperCase() !== c) {
      catNameByCod.set(c, d.nome.trim());
    }
  });
  for (const al of alocacoesGrade) {
    const c = toCodCompleto(al.disciplinaCodigo);
    const nm = String(al.disciplinaNome || '').trim();
    if (c && nm && nm.toUpperCase() !== c && !catNameByCod.has(c)) {
      catNameByCod.set(c, nm);
    }
  }
  const resolveNome = (cod: string, fallback?: string): string => {
    const f = String(fallback || '').trim();
    if (f && f.toUpperCase() !== cod && f.toUpperCase() !== toCodCompleto(f)) return f;
    return catNameByCod.get(cod) || f || cod;
  };

  // Preenche nomes ausentes ou iguais ao código em registros já existentes
  const hydratedEmentas = ementas.map((e) => {
    const cod = toCodCompleto(e.coddisc);
    const resolved = resolveNome(cod, e.nomedisc);
    return resolved !== e.nomedisc ? { ...e, nomedisc: resolved } : e;
  });

  const existingKeys = new Set(
    hydratedEmentas.map(
      (e) =>
        `${e.semestre}|${toCodCompleto(e.coddisc)}|${chaveNormalizada(e.turma || 'A1')}|${chaveNormalizada(
          canonicalizarNomeCadastro(e.docente, aliasMap)
        )}`
    )
  );

  const additions: EmentaRegistro[] = [];
  for (const al of alocacoesGrade) {
    if (al.semestre !== semestre) continue;
    if (al.isEvento || String(al.periodoCodigo || '').trim().toUpperCase() === 'EV') continue;
    const cod = toCodCompleto(al.disciplinaCodigo);
    if (!cod || isDisciplinaOcultaTcc(cod)) continue;
    const rawDocName = String(al.docenteNome || '').trim();
    const normDocCheck = chaveNormalizada(rawDocName);
    if (!normDocCheck || normDocCheck === 'adefinir' || normDocCheck === 'semdocente') continue;
    const docentesSplit = splitDocentesCoDocencia(rawDocName);
    if (docentesSplit.length === 0) continue;
    const turma = (al.turma || 'A1').trim() || 'A1';

    for (const rawDoc of docentesSplit) {
      const docenteCanon = canonicalizarNomeCadastro(rawDoc, aliasMap);
      const dedupKey = `${semestre}|${cod}|${chaveNormalizada(turma)}|${chaveNormalizada(docenteCanon)}`;
      if (existingKeys.has(dedupKey)) continue;
      existingKeys.add(dedupKey);
      additions.push({
        id: `EM-SYNC-${semestre.replace('.', '')}-${cod}-${chaveNormalizada(turma)}-${additions.length + 1}-${Date.now().toString().slice(-4)}`,
        semestre,
        turma,
        docente: docenteCanon,
        coddisc: cod,
        nomedisc: resolveNome(cod, al.disciplinaNome),
        enviou: 'Não',
        modelo: 'Não',
      });
    }
  }

  const nextEmentas = additions.length === 0 ? hydratedEmentas : [...hydratedEmentas, ...additions];
  return {
    nextEmentas,
    adicionadas: additions.length,
  };
}

export function renamePlenariaData(
  plenaria: PlenariaAno,
  oldDate: string,
  newDate: string
): { ok: boolean; error?: string; nextPlenaria: PlenariaAno } {
  const cleanNew = newDate.trim().toUpperCase();
  if (!cleanNew) {
    return { ok: false, error: 'Informe uma data válida para a coluna.', nextPlenaria: plenaria };
  }
  if (cleanNew === oldDate) {
    return { ok: true, nextPlenaria: plenaria };
  }
  if (plenaria.datas.some((d) => d.trim().toUpperCase() === cleanNew)) {
    return { ok: false, error: `A data "${cleanNew}" já existe neste ano.`, nextPlenaria: plenaria };
  }
  return {
    ok: true,
    nextPlenaria: {
      ...plenaria,
      datas: plenaria.datas.map((d) => (d === oldDate ? cleanNew : d)),
      docentes: plenaria.docentes.map((doc) => {
        const nextPresencas = { ...doc.presencas };
        if (Object.prototype.hasOwnProperty.call(nextPresencas, oldDate)) {
          nextPresencas[cleanNew] = nextPresencas[oldDate];
          delete nextPresencas[oldDate];
        }
        return { ...doc, presencas: nextPresencas };
      }),
    },
  };
}

export function computeSugestoesAlocacaoGrade(
  state: UnifiedOperationsState,
  semestre: string
): PredictiveGradeSuggestion[] {
  const aliases = state.docenteAliasMap;
  const alocsSem = state.alocacoesGrade.filter((a) => a.semestre === semestre);
  const existingKeys = new Set(
    alocsSem.map(
      (a) =>
        `${chaveNormalizada(canonicalizarNomeCadastro(a.docenteNome, aliases))}|${toCodCompleto(a.disciplinaCodigo)}`
    )
  );
  const diasDisponiveis: DiaSemana[] = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'];
  const salasElegiveis = state.salas.filter((s) => s.capacidade >= 35);
  const occupiedSlots = new Set<string>();
  const occupiedDocSlots = new Set<string>();

  for (const a of alocsSem) {
    occupiedSlots.add(`${a.salaId}|${a.dia}|${a.turno}`);
    for (const n of splitDocentesCoDocencia(a.docenteNome)) {
      occupiedDocSlots.add(`${chaveNormalizada(canonicalizarNomeCadastro(n, aliases))}|${a.dia}|${a.turno}`);
    }
  }

  const usedTurmas = [...alocsSem.map((a) => a.turma)];
  const suggestions: PredictiveGradeSuggestion[] = [];

  for (const resp of state.respostasFormulario.filter((r) => r.semestre === semestre)) {
    const docCanon = canonicalizarNomeCadastro(resp.docenteNome, aliases);
    const docKey = chaveNormalizada(docCanon);
    const docObj = state.docentes.find(
      (d) => chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases)) === docKey
    );

    for (const disc of resp.disciplinasSelecionadas || []) {
      const cod = toCodCompleto(disc.codigo);
      if (!cod || cod === 'DISPENSADO' || isDisciplinaOcultaGraduacao(cod)) continue;
      const pairKey = `${docKey}|${cod}`;
      if (existingKeys.has(pairKey)) continue;
      existingKeys.add(pairKey);

      const turnoSugerido: TurnoType =
        disc.turno === 'Tarde' ? 'Tarde' : 'Noite';
      const horarioSugerido = turnoSugerido === 'Tarde' ? '14-18' : '18-22';

      const diasCandidatos: DiaSemana[] = [
        disc.diaPreferido,
        ...(resp.diasPreferenciais || []),
        ...diasDisponiveis,
      ].filter((d, i, arr) => diasDisponiveis.includes(d) && arr.indexOf(d) === i);

      let chosenDia: DiaSemana = diasCandidatos[0] || 'Seg';
      let chosenSala: SalaRegistro | undefined;

      for (const dia of diasCandidatos) {
        if (occupiedDocSlots.has(`${docKey}|${dia}|${turnoSugerido}`)) continue;
        const freeRoom = salasElegiveis.find(
          (s) => !occupiedSlots.has(`${s.id}|${dia}|${turnoSugerido}`)
        );
        if (freeRoom) {
          chosenDia = dia;
          chosenSala = freeRoom;
          break;
        }
      }

      const chosenSalaId = chosenSala ? chosenSala.id : 'SEM-SALA';
      if (chosenSala) {
        occupiedSlots.add(`${chosenSala.id}|${chosenDia}|${turnoSugerido}`);
      }
      occupiedDocSlots.add(`${docKey}|${chosenDia}|${turnoSugerido}`);

      const prefix = docObj?.vinculo === 'substituto' || resp.isSubstituto ? 'S' : docCanon.charAt(0).toUpperCase() || 'T';
      const turmaSugerida = `${prefix}${usedTurmas.length + suggestions.length + 1}`;
      usedTurmas.push(turmaSugerida);

      const catItem = state.disciplinasCatalogo.find(
        (c) => toCodCompleto(c.codigo) === cod
      );

      suggestions.push({
        id: `SUG-${semestre}-${cod}-${docKey}`,
        docenteNome: docCanon,
        disciplinaCodigo: cod,
        disciplinaNome: disc.nome || catItem?.nome || cod,
        turmaSugerida,
        turno: turnoSugerido,
        dia: chosenDia,
        horario: horarioSugerido,
        salaId: chosenSalaId,
        salaLabel: chosenSala ? `${chosenSala.codigo} (${chosenSala.capacidade} lug.)` : 'Sala Virtual (Em espera)',
        chSemanal: catItem?.chSemanal || 4,
        alunosPrevistos: chosenSala ? Math.min(chosenSala.capacidade, 48) : 48,
        motivo: resp.submissaoTardia
          ? `Formulário tardio pendente de inserção manual (${chosenDia} · ${turnoSugerido === 'Tarde' ? 'Vespertino' : 'Noturno'})`
          : `Demanda do Mapa sem choque de docente/sala (${chosenDia} · ${turnoSugerido === 'Tarde' ? 'Vespertino' : 'Noturno'})`,
      });
    }
  }

  return suggestions;
}


