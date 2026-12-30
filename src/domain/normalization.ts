const PREPOSITIONS = new Set([
  'de',
  'da',
  'do',
  'dos',
  'das',
  'e',
  'em',
  'para',
  'com',
  'por',
  'a',
  'o',
  'no',
  'na',
  'ao',
  'à',
]);

const ACRONYMS = new Set([
  'SSN',
  'ESS',
  'UFF',
  'SEI',
  'SCDP',
  'PCDP',
  'TCC',
  'PROGRAD',
  'PROGEPE',
  'DACQ/CPD',
  'DAP/GEPE',
  'PROEX',
  'PROPPI',
  'PROAES',
  'HUAP',
  'FIOCRUZ',
  'UFRJ',
  'USP',
  'UFJF',
  'UERJ',
  'UFSC',
  'UFV',
  'UFPE',
  'CAPES',
  'ISCTE',
  'I-A',
  'II-A',
  'III-A',
  'I-B',
  'II-B',
  'III-B',
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
]);

export const HIDDEN_TCC_CODES = new Set(['SSN00303', 'SSN00304', 'SSN00305', '303', '304', '305']);

export const GRADUACAO_HIDDEN_CODES = new Set([
  'SSN00303',
  'SSN00304',
  'SSN00305',
  '303',
  '304',
  '305',
  'SSN00280',
  'SSN00281',
  'SSN00282',
  '280',
  '281',
  '282',
  'EV',
  'DISPENSADO',
]);

export const PII_HEADER_KEYS = new Set([
  'cpf',
  'siape',
  'cress',
  'email_pessoal',
  'telefone',
  'celular',
  'rg',
]);

export function chaveNormalizada(valor: string): string {
  return (valor || '')
    .replace(/[\u00a0\u200b-\u200d\ufeff\r]/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function capitalizarPtBr(texto: string): string {
  if (!texto) return '';
  const words = texto.trim().split(/\s+/);
  return words
    .map((word, idx) => {
      const upper = word.toUpperCase();
      if (ACRONYMS.has(upper)) return upper;
      const lower = word.toLowerCase();
      if (idx > 0 && PREPOSITIONS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

const DISCIPLINA_CONNECTORS = new Set(['de', 'da', 'do', 'dos', 'das', 'e', 'em']);
const ROMAN_NUMERAL_REGEX = /^(?:X|IX|IV|V?I{0,3})(?:-[AB])?$/;

export function normalizarNomeDisciplina(nome: string): string {
  if (!nome) return '';
  const compact = String(nome)
    .replace(/[\u00a0\u200b-\u200d\ufeff\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!compact) return '';
  return compact
    .split(' ')
    .map((word, idx) => {
      const stripped = word.replace(/[()[\],.;:]+/g, '').toUpperCase();
      const lower = word.toLowerCase();
      const matchEdge = word.match(/^([(["']*)(.+?)([)\]"',.;:]*)$/);
      const prefix = matchEdge ? matchEdge[1] : '';
      const core = matchEdge ? matchEdge[2] : word;
      const suffix = matchEdge ? matchEdge[3] : '';
      const coreUpper = core.toUpperCase();
      const coreLower = core.toLowerCase();
      if (ACRONYMS.has(coreUpper) || (coreUpper.length > 0 && ROMAN_NUMERAL_REGEX.test(coreUpper) && /^(?:I|II|III|IV|V|VI|VII|VIII|IX|X)(?:-[AB])?$/.test(coreUpper))) {
        return `${prefix}${coreUpper}${suffix}`;
      }
      if (idx > 0 && DISCIPLINA_CONNECTORS.has(coreLower)) {
        return `${prefix}${coreLower}${suffix}`;
      }
      if (stripped && ACRONYMS.has(stripped)) {
        return word.toUpperCase();
      }
      if (PREPOSITIONS.has(lower) && idx > 0) {
        return lower;
      }
      return `${prefix}${coreLower.charAt(0).toUpperCase()}${coreLower.slice(1)}${suffix}`;
    })
    .join(' ');
}

export function compararNomeDisciplina(a: string, b: string): boolean {
  return chaveNormalizada(a) === chaveNormalizada(b);
}

export function normalizarCodigoDisciplina(codigo: string): string {
  return toCodCompleto(String(codigo || '').replace(/\s+/g, '').toUpperCase());
}

export function toCodCompleto(codigo: string): string {
  const clean = (codigo || '').trim().toUpperCase();
  if (!clean) return '';
  if (/^SSN0*\d+/.test(clean)) {
    const digits = clean.replace(/\D/g, '').padStart(5, '0');
    return `SSN${digits}`;
  }
  if (/^\d+$/.test(clean)) {
    return `SSN${clean.padStart(5, '0')}`;
  }
  return clean;
}

export function toCodCurto(codigo: string): string {
  const full = toCodCompleto(codigo);
  if (full.startsWith('SSN00')) {
    return full.slice(5);
  }
  return full;
}

export function isDisciplinaOcultaTcc(codigo: string): boolean {
  const full = toCodCompleto(codigo);
  const short = toCodCurto(codigo);
  return HIDDEN_TCC_CODES.has(full) || HIDDEN_TCC_CODES.has(short);
}

export function isDisciplinaOcultaGraduacao(codigo: string): boolean {
  const clean = (codigo || '').trim().toUpperCase();
  if (!clean) return true;
  const full = toCodCompleto(clean);
  const short = toCodCurto(clean);
  return (
    GRADUACAO_HIDDEN_CODES.has(clean) ||
    GRADUACAO_HIDDEN_CODES.has(full) ||
    GRADUACAO_HIDDEN_CODES.has(short)
  );
}

export function isSemestreSegundo(semestre: string): boolean {
  return /\.2\s*$/.test((semestre || '').trim());
}

export function stripPiiFields<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    const normKey = key.toLowerCase().trim();
    if (PII_HEADER_KEYS.has(normKey)) continue;
    out[key] = val;
  }
  return out;
}

export function sortAfastamentosDesc<T extends { ano: number; inicio?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    if (b.ano !== a.ano) return b.ano - a.ano;
    return (b.inicio || '').localeCompare(a.inicio || '');
  });
}

export function sortRecords<T>(
  items: T[],
  key: keyof T,
  direction: 'asc' | 'desc' = 'asc'
): T[] {
  const mult = direction === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    const va = a[key];
    const vb = b[key];
    if (typeof va === 'number' && typeof vb === 'number') {
      return (va - vb) * mult;
    }
    return String(va ?? '').localeCompare(String(vb ?? ''), 'pt-BR', { sensitivity: 'base' }) * mult;
  });
}

const TEST_IDENTITY_RE =
  /(?:^|[\s[\](){}<>,.;:/\\|_\-])(teste|testes|test|demo|mock|dummy|fulano|beltrano|sicrano|fictici[oa]|prot[oó]tipo|sandbox|lorem\s+ipsum|apagar\s+depois|registro\s+de\s+teste|envio\s+de\s+teste|simula[cç][aã]o\s+prot[oó]tipo|simulador[-_\s]interno|exemplo\s+de\s+teste|docente\s+exemplo|aluno\s+exemplo)(?:$|[\s[\](){}<>,.;:/\\|_\-])/i;

const TEST_EMAIL_RE =
  /\b(teste?|test|demo|mock|fake|dummy|noreply|no-reply|exemplo|example)@|@example\.(com|org|net)|@mailinator\.com|@teste?\./i;

const TEST_FREETEXT_RE =
  /(\[\s*(?:teste|test|tst|demo|mock)\s*\]|simula[cç][aã]o\s+prot[oó]tipo|envio\s+simulado\s+pelo\s+laborat[oó]rio|simulador[-_\s]interno|registro\s+de\s+teste|envio\s+de\s+teste|processo\s+teste|apagar\s+depois|lorem\s+ipsum|\b(?:fulano|beltrano|sicrano)\b)/i;

const TEST_DUMMY_RE = /^\s*(aaa+|xxx+|zzz+|asdf+|qwerty+|123456+|000000+)\s*$/i;

const TEST_IDENTITY_HEADER_RE =
  /(docente|nome|professor|interessado|solicitante|servidor|autor|email|e-mail|origem|numero|n[uú]mero|processo|sei|codigo|c[oó]digo|tombamento|item|disciplina\s+proposta|optativa)/i;

export function isTestIdentityOrEmail(value: unknown): boolean {
  const s = String(value ?? '').trim();
  if (!s) return false;
  if (TEST_DUMMY_RE.test(s)) return true;
  if (TEST_EMAIL_RE.test(s)) return true;
  return TEST_IDENTITY_RE.test(s);
}

export function isTestFreeText(value: unknown): boolean {
  const s = String(value ?? '').trim();
  if (!s) return false;
  if (TEST_DUMMY_RE.test(s)) return true;
  if (TEST_EMAIL_RE.test(s)) return true;
  return TEST_FREETEXT_RE.test(s);
}

/**
 * Detecta linhas de teste/simulação diretamente da matriz bruta da planilha
 * (incluindo colunas de e-mail que são posteriormente descartadas por Zero-PII).
 * Retorna true apenas para marcadores inequívocos, evitando falsos positivos
 * em palavras como "atestado", "contestação", "protesto" ou "testemunha".
 */
export function isTestRowForSheet(headers: string[], row: unknown[]): boolean {
  if (!Array.isArray(row) || row.length === 0) return false;
  for (let c = 0; c < row.length; c++) {
    const val = String(row[c] ?? '').trim();
    if (!val) continue;
    const hdr = String(headers[c] ?? '').trim();
    if (TEST_IDENTITY_HEADER_RE.test(hdr) || !hdr) {
      if (isTestIdentityOrEmail(val)) return true;
    } else if (isTestFreeText(val)) {
      return true;
    }
  }
  return false;
}

