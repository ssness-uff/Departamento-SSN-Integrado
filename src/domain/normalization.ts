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
  'II-A',
  'I-A',
  'III-A',
  'IV',
  'II',
  'III',
  'I',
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
