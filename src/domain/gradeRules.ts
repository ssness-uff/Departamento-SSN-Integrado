import {
  AlocacaoGrade,
  DisciplinaCatalogo,
  DocenteRegraCH,
  DocenteRegistro,
  ProjecaoTurma,
  SalaRegistro,
} from './types';
import {
  chaveNormalizada,
  isDisciplinaOcultaGraduacao,
  isDisciplinaOcultaTcc,
} from './normalization';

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
      (r) =>
        r.cargo !== '*' &&
        (chaveNormalizada(r.cargo) === cargoNorm || cargoNorm.includes(chaveNormalizada(r.cargo)))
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
  const simple = clean.match(/^(\d{1,2})\s*h?\s*[-–]\s*(\d{1,2})\s*h?$/);
  if (simple) {
    return [Number(simple[1]) * 60, Number(simple[2]) * 60];
  }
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
