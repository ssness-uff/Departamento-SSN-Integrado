import {
  AppsScriptEndpointRegistro,
  ConcursoBaremaRow,
  ConcursoCandidato,
  ConcursoCertame,
  ConcursoFaseData,
  DocenteRegistro,
  DtsPublicacaoRegistro,
  EmentaRegistro,
  FuncionalRegistro,
  GedocEspecieId,
  PatrimonioBem,
  PatrimonioCompra,
  PlenariaAno,
  PlenariaDocentePresenca,
  ScdpRegistro,
  SeiProcesso,
  UnifiedOperationsState,
} from './types';
import { chaveNormalizada } from './normalization';
import { canonicalizarNomeCadastro } from './unification';

export const PATRIMONIO_SALAS_OFICIAIS = ['Sala 516', 'Sala da Chefia SSN'] as const;

export function sanitizePatrimonioBens(bens: PatrimonioBem[]): PatrimonioBem[] {
  const out: PatrimonioBem[] = [];
  for (const bem of bens || []) {
    const norm = chaveNormalizada(bem.local || '');
    let localOficial: string | null = null;
    if (norm.includes('chefia')) {
      localOficial = 'Sala da Chefia SSN';
    } else if (norm.includes('516')) {
      localOficial = 'Sala 516';
    }
    if (!localOficial) continue;
    out.push({ ...bem, local: localOficial });
  }
  return out;
}

export const ASSUNTO_PRESETS_DTS: string[] = [
  'Designação de Banca Examinadora de Concurso / Processo Seletivo',
  'Designação de Banca Examinadora de Trabalho de Conclusão de Curso (TCC)',
  'Designação de Comissão de Afastamento e Capacitação Docente',
  'Designação de Comissão de Estágio Supervisionado',
  'Designação de Comissão de Ementas e Projeto Pedagógico (NDE)',
  'Designação de Comissão de Avaliação de Progressão / Promoção Funcional',
  'Designação de Coordenação / Representação Departamental e Colegiado',
  'Designação de Núcleo de Pesquisa, Extensão ou Grupo de Trabalho (GT)',
  'Alteração / Retificação de Determinação de Serviço Anterior',
];

// ---------------------------------------------------------------------------
// 1. SEI — Unidades, Pendências, Consolidação, Parser em Lote & Comparação
// ---------------------------------------------------------------------------

export const SEI_PENDENCIAS = [
  'Nenhuma',
  'Aguardando ciência do interessado',
  'Aguardando análise da chefia',
  'Aguardando documentação complementar',
  'Aguardando parecer de comissão',
  'Para encaminhar na próxima semana',
  'Retido para conferência da secretaria',
] as const;

export const UNIDADES_UFF = [
  'ESS - Escola de Serviço Social',
  'SSN - Departamento de Serviço Social de Niterói',
  'CGSS - Coordenação de Graduação em Serviço Social',
  'PPGSS - Programa de Pós-Graduação em Serviço Social',
  'PROGRAD - Pró-Reitoria de Graduação',
  'PROGEPE - Pró-Reitoria de Gestão de Pessoas',
  'PROPPI - Pró-Reitoria de Pesquisa, Pós-Graduação e Inovação',
  'PROEX - Pró-Reitoria de Extensão',
  'PROPLAN - Pró-Reitoria de Planejamento',
  'DAP/PROGEPE - Divisão de Aposentadorias e Pensões',
  'DDP/PROGEPE - Departamento de Administração de Pessoal',
  'DPM/PROGEPE - Divisão de Provimento e Movimentação',
  'CPM/PROGEPE - Coordenação de Pessoal Docente',
  'CPPD - Comissão Permanente de Pessoal Docente',
  'DCC/PROGRAD - Divisão de Currículos e Programas',
  'DAA/PROGRAD - Divisão de Apoio Acadêmico',
  'SCDP/UFF - Divisão de Diárias e Passagens',
  'SENG/UFF - Superintendência de Engenharia e Projetos',
  'STI/UFF - Superintendência de Tecnologia da Informação',
  'PROAD - Pró-Reitoria de Administração',
  'CGC/PROAD - Coordenação de Gestão de Compras',
  'DPT/PROAD - Divisão de Patrimônio',
  'GAB/REITORIA - Gabinete da Reitoria',
  'PF/UFF - Procuradoria Federal junto à UFF',
  'COSEAC - Coordenação de Seleção Acadêmica',
  'CEE/ESS - Comissão de Estágio e Extensão',
  'NDE/SSN - Núcleo Docente Estruturante',
  'SAU/ESS - Secretaria Administrativa de Unidade',
];

export function formatarMascaraSei(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 17);
  if (digits.length <= 5) return digits;
  if (digits.length <= 11) return `${digits.slice(0, 5)}.${digits.slice(5)}`;
  if (digits.length <= 15) return `${digits.slice(0, 5)}.${digits.slice(5, 11)}/${digits.slice(11)}`;
  return `${digits.slice(0, 5)}.${digits.slice(5, 11)}/${digits.slice(11, 15)}-${digits.slice(15)}`;
}

export function diasDesdeEntradaSei(dataEntrada: string, refDate = new Date()): number {
  const clean = (dataEntrada || '').trim();
  let dt: Date | null = null;
  if (/^\d{4}-\d{2}-\d{2}/.test(clean)) {
    dt = new Date(clean.slice(0, 10) + 'T12:00:00');
  } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) {
    const [d, m, y] = clean.split('/').map(Number);
    dt = new Date(y, m - 1, d, 12, 0, 0);
  }
  if (!dt || Number.isNaN(dt.getTime())) return 0;
  return Math.max(0, Math.floor((refDate.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24)));
}

export function classificarUrgenciaSei(proc: SeiProcesso, refDate = new Date()): 'critico' | 'urgente' | 'normal' {
  if (proc.situacao === 'Concluído' || proc.encaminhado) return 'normal';
  const dias = diasDesdeEntradaSei(proc.dataEntrada, refDate);
  if (dias > 45) return 'critico';
  if (dias > 30 || !proc.cienciaChefia || !proc.cienciaInteressado) return 'urgente';
  return 'normal';
}

export function consolidarSituacaoSei(proc: SeiProcesso): SeiProcesso['situacao'] {
  if (proc.encaminhado) return 'Concluído';
  if (proc.vistoSSN && proc.cienciaChefia && !proc.cienciaInteressado) {
    return 'Concluir após ciência do Interessado';
  }
  if (proc.vistoSSN && proc.cienciaChefia && proc.cienciaInteressado && proc.unidadeEncaminhar) {
    return 'Para encaminhar';
  }
  return 'Em andamento';
}

export interface SeiLoteParsedRow {
  numero: string;
  interessado: string;
  assunto: string;
  unidade: string;
  dataEntrada: string;
  jaExiste: boolean;
}

export function parseBlocoSeiImport(rawText: string, existentes: SeiProcesso[]): SeiLoteParsedRow[] {
  const linhas = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const numerosExistentes = new Set(existentes.map((p) => p.numero.replace(/\s+/g, '')));
  const hoje = new Date().toISOString().slice(0, 10);
  const out: SeiLoteParsedRow[] = [];

  for (const line of linhas) {
    const seiMatch = line.match(/\d{5}\.\d{6}\/\d{4}-\d{2}/);
    if (!seiMatch) continue;
    const numero = seiMatch[0];
    const parts = line.split(/\t|\s{2,}|;/).map((s) => s.trim()).filter(Boolean);
    const resto = parts.filter((p) => p !== numero);
    const assunto = resto[0] || 'Autuação via Controle SEI';
    const interessado = resto[1] || '—';
    const unidade = resto[2] || 'SSN - Departamento de Serviço Social de Niterói';
    out.push({
      numero,
      interessado,
      assunto,
      unidade,
      dataEntrada: hoje,
      jaExiste: numerosExistentes.has(numero),
    });
  }
  return out;
}

export interface ComparacaoCaixaSeiResultado {
  apenasNaCaixa: string[];
  apenasNoSistema: SeiProcesso[];
  emAmbos: SeiProcesso[];
}

export function compararCaixaSei(rawCaixaText: string, processos: SeiProcesso[]): ComparacaoCaixaSeiResultado {
  const matches = rawCaixaText.match(/\d{5}\.\d{6}\/\d{4}-\d{2}/g) || [];
  const caixaSet = new Set(matches);
  const ativos = processos.filter((p) => !p.arquivado && p.situacao !== 'Concluído' && !p.encaminhado);
  const sysSet = new Set(ativos.map((p) => p.numero));

  const apenasNaCaixa = Array.from(caixaSet).filter((num) => !sysSet.has(num));
  const apenasNoSistema = ativos.filter((p) => !caixaSet.has(p.numero));
  const emAmbos = ativos.filter((p) => caixaSet.has(p.numero));

  return { apenasNaCaixa, apenasNoSistema, emAmbos };
}

export function gerarRascunhoSemanalSei(processos: SeiProcesso[]): string {
  const ativos = processos.filter((p) => !p.arquivado && p.situacao !== 'Concluído' && !p.encaminhado);
  const prontos = ativos.filter((p) => p.situacao === 'Para encaminhar');
  const pendentes = ativos.filter((p) => p.situacao !== 'Para encaminhar');

  const lines: string[] = [
    `RESUMO SEMANAL DE TRAMITAÇÃO SEI — SECRETARIA SSN/UFF`,
    `Data de referência: ${new Date().toLocaleDateString('pt-BR')}`,
    '',
    `1. PRONTOS PARA ENCAMINHAMENTO (${prontos.length})`,
    ...(prontos.length
      ? prontos.map((p) => `- SEI ${p.numero} | ${p.interessado} | Destino: ${p.unidadeEncaminhar || 'A definir'} (${p.assunto})`)
      : ['- Nenhum processo pronto para despacho imediato.']),
    '',
    `2. EM ANDAMENTO / PENDÊNCIAS INTERNAS (${pendentes.length})`,
    ...(pendentes.length
      ? pendentes.map((p) => `- SEI ${p.numero} | ${p.interessado} | Situação: ${p.situacao}${p.pendencia ? ` (${p.pendencia})` : ''}`)
      : ['- Nenhuma pendência interna registrada.']),
  ];
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// 2. SCDP — Countdown & Ordenação Decrescente por PCDP
// ---------------------------------------------------------------------------

export interface ScdpCountdownInfo {
  dias: number | null;
  label: string;
  nivel: 'critico' | 'atencao' | 'ok' | 'neutro';
}

export function calcularDiasRestantesScdp(prazoStr: string, refDate = new Date()): ScdpCountdownInfo {
  const clean = (prazoStr || '').trim();
  if (!clean) return { dias: null, label: 'Sem prazo', nivel: 'neutro' };

  let dt: Date | null = null;
  if (/^\d{4}-\d{2}-\d{2}/.test(clean)) {
    dt = new Date(clean.slice(0, 10) + 'T12:00:00');
  } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) {
    const [d, m, y] = clean.split('/').map(Number);
    dt = new Date(y, m - 1, d, 12, 0, 0);
  }
  if (!dt || Number.isNaN(dt.getTime())) {
    return { dias: null, label: clean, nivel: 'neutro' };
  }

  const startToday = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate(), 12, 0, 0);
  const dias = Math.round((dt.getTime() - startToday.getTime()) / (1000 * 60 * 60 * 24));
  if (dias < 0) return { dias, label: `Encerrado há ${Math.abs(dias)}d`, nivel: 'critico' };
  if (dias === 0) return { dias: 0, label: 'Vence hoje', nivel: 'critico' };
  if (dias <= 5) return { dias, label: `Faltam ${dias}d`, nivel: 'critico' };
  if (dias <= 15) return { dias, label: `Faltam ${dias}d`, nivel: 'atencao' };
  return { dias, label: `Faltam ${dias}d`, nivel: 'ok' };
}

export function ordenarScdpPorPcdpDesc(lista: ScdpRegistro[]): ScdpRegistro[] {
  const parsePcdp = (pcdp: string): number => {
    const m = (pcdp || '').match(/(\d+)\s*\/\s*(\d{2,4})/);
    if (!m) return 0;
    const seq = Number(m[1]) || 0;
    const yrRaw = Number(m[2]) || 0;
    const yr = yrRaw < 100 ? 2000 + yrRaw : yrRaw;
    return yr * 1000000 + seq;
  };
  return [...lista].sort((a, b) => parsePcdp(b.pcdp) - parsePcdp(a.pcdp));
}

// ---------------------------------------------------------------------------
// 3. DTSs & Comissões — Epígrafe, Membros (Zero-PII), Presidente no Topo
// ---------------------------------------------------------------------------

const MESES_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

export function formatDtsEpigrafe(numero: string, dataIso: string): string {
  const raw = (numero || '').trim() || '01';
  const cleanNum = raw.replace(/^0+(\d)/, '$1');
  const match = (dataIso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return `DTS SSN Nº ${cleanNum}`;
  const [, year, month, day] = match;
  const mesNome = MESES_PT[Math.max(0, Math.min(11, Number(month) - 1))];
  const diaNum = Number(day);
  const diaOrd = diaNum === 1 ? '1º' : String(diaNum);
  return `DTS SSN Nº ${cleanNum}, de ${diaOrd} de ${mesNome} de ${year}`;
}

export function formatDtsEpigrafeFormal(numero: string, dataIso: string): string {
  const raw = (numero || '').trim() || '1';
  const numPart = raw.split('/')[0].trim().replace(/^0+(\d)/, '$1') || '1';
  const match = (dataIso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return `DETERMINAÇÃO DE SERVIÇO SSN/UFF Nº ${numPart}`;
  const [, year, month, day] = match;
  const mesUpper = (MESES_PT[Math.max(0, Math.min(11, Number(month) - 1))] || '').toUpperCase();
  const diaNum = Number(day);
  const diaOrd = diaNum === 1 ? '1º' : String(diaNum);
  return `DETERMINAÇÃO DE SERVIÇO SSN/UFF Nº ${numPart}, DE ${diaOrd} DE ${mesUpper} DE ${year}`;
}

export interface DtsMembroParsed {
  nome: string;
  papel: string;
  rawLine: string;
  rawWithSiape?: string;
}

export function stripSiapeFromText(text: string): string {
  return (text || '')
    .replace(/\s*[-–]?\s*\b(?:siape|matr[ií]cula|cpf)\s*[:\-]?\s*[\d.\-]{4,14}/gi, '')
    .replace(/\(\s*\d{6,11}\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,;)])/g, '$1')
    .trim();
}

export function parseMembrosComissao(membrosText: string): DtsMembroParsed[] {
  return (membrosText || '')
    .split(/\r?\n|;/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((rawWithSiape) => {
      const line = stripSiapeFromText(rawWithSiape);
      const hasPres = /\bpresident[ea]\b/i.test(line);
      const hasSupl = /\bsuplente\b/i.test(line);
      const hasTit = /\btitular\b/i.test(line);
      const cleanName = line
        .replace(/\s*[-–(]\s*(presidente|suplente|titular|membro|secret[aá]ri[oa]).*$/i, '')
        .trim();
      const papel = hasPres ? 'Presidente' : hasSupl ? 'Suplente' : hasTit ? 'Titular' : 'Membro';
      return { nome: cleanName || line, papel, rawLine: line, rawWithSiape };
    });
}

export function sortPresidenteNoTopo(membrosText: string): string {
  const parsed = parseMembrosComissao(membrosText);
  const sorted = [...parsed].sort((a, b) => {
    const score = (p: string) => (p === 'Presidente' ? 0 : p === 'Titular' ? 1 : p === 'Membro' ? 2 : 3);
    return score(a.papel) - score(b.papel);
  });
  return sorted
    .map((m) => {
      if (m.rawWithSiape && /siape/i.test(m.rawWithSiape)) {
        return m.rawWithSiape;
      }
      return m.papel === 'Membro' ? m.nome : `${m.nome} (${m.papel})`;
    })
    .join('\n');
}

export function detectarAvisosComissao(membrosText: string): string[] {
  const parsed = parseMembrosComissao(membrosText);
  const warnings: string[] = [];
  const presidents = parsed.filter((m) => m.papel === 'Presidente');
  if (presidents.length > 1) {
    warnings.push(`A comissão possui ${presidents.length} presidências marcadas; ajuste para 1 Presidente.`);
  }
  const seen = new Map<string, number>();
  for (const m of parsed) {
    const key = chaveNormalizada(m.nome);
    if (!key) continue;
    seen.set(key, (seen.get(key) || 0) + 1);
  }
  for (const [key, count] of seen.entries()) {
    if (count > 1) {
      const sample = parsed.find((p) => chaveNormalizada(p.nome) === key)?.nome || key;
      warnings.push(`Membro duplicado na composição: ${sample}.`);
    }
  }
  return warnings;
}

export function filterDtsRegistros(
  lista: DtsPublicacaoRegistro[],
  search: string,
  controleFilter: 'TODOS' | 'EM CONSTRUÇÃO' | 'ENVIADA' | 'PUBLICADA'
): DtsPublicacaoRegistro[] {
  const q = chaveNormalizada(search);
  return lista.filter((d) => {
    if (controleFilter !== 'TODOS' && d.controle !== controleFilter) return false;
    if (!q) return true;
    const hay = chaveNormalizada(`${d.dts} ${d.assunto} ${d.interessado} ${d.membros}`);
    return hay.includes(q);
  });
}

// ---------------------------------------------------------------------------
// 4. Plenárias & Preparação de Reuniões
// ---------------------------------------------------------------------------

export const PLENARIA_STATUS_OPCOES = [
  'PRESENTE',
  'AUSENTE',
  'FALTA JUSTIFICADA POR EMAIL',
  'LICENÇA MÉDICA',
  'LICENÇA CAPACITAÇÃO',
  'AFASTAMENTO PÓS-DOUTORADO',
  'LICENÇA PRÊMIO',
  'FIM DE CONTRATO',
  'APOSENTADORIA',
  'REMOÇÃO',
  '',
] as const;

export const PLENARIA_MOTIVOS_DESATIVACAO = [
  'Remoção',
  'Aposentadoria',
  'Fim de Contrato',
] as const;

export type PlenariaMotivoDesativacao = (typeof PLENARIA_MOTIVOS_DESATIVACAO)[number];

export function motivoToPlenariaStatus(motivo: PlenariaMotivoDesativacao): string {
  if (motivo === 'Aposentadoria') return 'APOSENTADORIA';
  if (motivo === 'Remoção') return 'REMOÇÃO';
  return 'FIM DE CONTRATO';
}

export function isDocenteInativoPlenaria(
  doc: PlenariaDocentePresenca,
  docentesCadastro?: DocenteRegistro[],
  aliasMap?: Record<string, string>
): boolean {
  if (doc.inativoEm || doc.inativoDesdeData || doc.motivoInativacao) return true;
  const vals = Object.values(doc.presencas || {});
  if (
    vals.some(
      (v) => v === 'FIM DE CONTRATO' || v === 'APOSENTADORIA' || v === 'REMOÇÃO'
    )
  ) {
    return true;
  }
  if (docentesCadastro && docentesCadastro.length > 0) {
    const key = chaveNormalizada(canonicalizarNomeCadastro(nomeVisivelDocente(doc.nome), aliasMap));
    const cad = docentesCadastro.find(
      (c) => chaveNormalizada(canonicalizarNomeCadastro(c.nome, aliasMap)) === key
    );
    if (cad && cad.ativo === false) return true;
  }
  return false;
}

export function desativarDocentePlenaria(
  state: UnifiedOperationsState,
  ano: string,
  docenteNome: string,
  motivo: PlenariaMotivoDesativacao,
  aPartirDeData?: string
): UnifiedOperationsState {
  const plen = state.plenarias[ano];
  if (!plen) return state;

  const aliases = state.docenteAliasMap;
  const targetKey = chaveNormalizada(canonicalizarNomeCadastro(nomeVisivelDocente(docenteNome), aliases));
  const statusCodigo = motivoToPlenariaStatus(motivo);
  const hojeBr = new Date().toLocaleDateString('pt-BR');
  const startIdx = aPartirDeData ? plen.datas.indexOf(aPartirDeData) : -1;

  const nextPlenDocentes = plen.docentes.map((d) => {
    const k = chaveNormalizada(canonicalizarNomeCadastro(nomeVisivelDocente(d.nome), aliases));
    if (k !== targetKey) return d;
    const nextPresencas = { ...d.presencas };
    if (startIdx >= 0) {
      for (let i = startIdx; i < plen.datas.length; i++) {
        nextPresencas[plen.datas[i]] = statusCodigo;
      }
    }
    return {
      ...d,
      inativoEm: hojeBr,
      inativoDesdeData: aPartirDeData || plen.datas[0] || hojeBr,
      motivoInativacao: motivo,
      presencas: nextPresencas,
    };
  });

  const nextCadastroDocentes = state.docentes.map((c) => {
    const k = chaveNormalizada(canonicalizarNomeCadastro(c.nome, aliases));
    if (k !== targetKey) return c;
    return {
      ...c,
      ativo: false,
      inativoEm: c.inativoEm || hojeBr,
      motivoInativacao: motivo,
    };
  });

  return {
    ...state,
    docentes: nextCadastroDocentes,
    plenarias: {
      ...state.plenarias,
      [ano]: {
        ...plen,
        docentes: nextPlenDocentes,
      },
    },
    atividadesRecentes: [
      {
        id: `ACT-PL-DESAT-${Date.now()}`,
        timestamp: new Date().toISOString(),
        regra: `Plenárias · ${motivo}`,
        detalhe: `${nomeVisivelDocente(docenteNome)} desativado(a) a partir de ${aPartirDeData || ano} (${motivo}); excluído(a) de futuras replicações anuais.`,
        ator: 'Secretaria SSN',
        modulo: 'plenarias' as const,
      },
      ...(state.atividadesRecentes || []),
    ].slice(0, 30),
  };
}

export function reativarDocentePlenaria(
  state: UnifiedOperationsState,
  ano: string,
  docenteNome: string
): UnifiedOperationsState {
  const plen = state.plenarias[ano];
  if (!plen) return state;

  const aliases = state.docenteAliasMap;
  const targetKey = chaveNormalizada(canonicalizarNomeCadastro(nomeVisivelDocente(docenteNome), aliases));

  const nextPlenDocentes = plen.docentes.map((d) => {
    const k = chaveNormalizada(canonicalizarNomeCadastro(nomeVisivelDocente(d.nome), aliases));
    if (k !== targetKey) return d;
    const nextPresencas = { ...d.presencas };
    const startIdx = d.inativoDesdeData ? plen.datas.indexOf(d.inativoDesdeData) : -1;
    for (let i = startIdx >= 0 ? startIdx : 0; i < plen.datas.length; i++) {
      const dt = plen.datas[i];
      if (['REMOÇÃO', 'APOSENTADORIA', 'FIM DE CONTRATO'].includes(nextPresencas[dt] || '')) {
        delete nextPresencas[dt];
      }
    }
    return {
      ...d,
      inativoEm: undefined,
      inativoDesdeData: undefined,
      motivoInativacao: undefined,
      presencas: nextPresencas,
    };
  });

  const nextCadastroDocentes = state.docentes.map((c) => {
    const k = chaveNormalizada(canonicalizarNomeCadastro(c.nome, aliases));
    if (k !== targetKey) return c;
    return {
      ...c,
      ativo: true,
      inativoEm: undefined,
      motivoInativacao: undefined,
    };
  });

  return {
    ...state,
    docentes: nextCadastroDocentes,
    plenarias: {
      ...state.plenarias,
      [ano]: {
        ...plen,
        docentes: nextPlenDocentes,
      },
    },
  };
}

export function replicarPlenariaProximoAno(
  plenarias: Record<string, PlenariaAno>,
  sourceAno: string,
  targetAno: string,
  docentesCadastro?: DocenteRegistro[],
  aliasMap?: Record<string, string>
): {
  nextPlenarias: Record<string, PlenariaAno>;
  incluidos: number;
  excluidosInativos: string[];
} {
  const source = plenarias[sourceAno];
  if (!source) {
    return { nextPlenarias: plenarias, incluidos: 0, excluidosInativos: [] };
  }

  const excluidosInativos: string[] = [];
  const activeFromSource: PlenariaDocentePresenca[] = [];

  for (const d of source.docentes) {
    if (isDocenteInativoPlenaria(d, docentesCadastro, aliasMap)) {
      excluidosInativos.push(nomeVisivelDocente(d.nome));
      continue;
    }
    activeFromSource.push({
      nome: d.nome,
      substituto: d.substituto,
      presencas: {},
    });
  }

  const existingTarget = plenarias[targetAno];
  if (existingTarget) {
    const existingByKey = new Map(
      existingTarget.docentes.map((d) => [
        chaveNormalizada(canonicalizarNomeCadastro(nomeVisivelDocente(d.nome), aliasMap)),
        d,
      ])
    );
    const mergedDocentes: PlenariaDocentePresenca[] = [];
    const seenKeys = new Set<string>();

    for (const d of activeFromSource) {
      const k = chaveNormalizada(canonicalizarNomeCadastro(nomeVisivelDocente(d.nome), aliasMap));
      seenKeys.add(k);
      const prevRow = existingByKey.get(k);
      if (prevRow && isDocenteInativoPlenaria(prevRow, docentesCadastro, aliasMap)) {
        continue;
      }
      mergedDocentes.push(
        prevRow ? { nome: prevRow.nome, substituto: prevRow.substituto, presencas: prevRow.presencas } : d
      );
    }

    for (const prevRow of existingTarget.docentes) {
      const k = chaveNormalizada(canonicalizarNomeCadastro(nomeVisivelDocente(prevRow.nome), aliasMap));
      if (seenKeys.has(k)) continue;
      if (isDocenteInativoPlenaria(prevRow, docentesCadastro, aliasMap)) {
        if (!excluidosInativos.includes(nomeVisivelDocente(prevRow.nome))) {
          excluidosInativos.push(nomeVisivelDocente(prevRow.nome));
        }
        continue;
      }
      seenKeys.add(k);
      mergedDocentes.push(prevRow);
    }

    return {
      nextPlenarias: {
        ...plenarias,
        [targetAno]: {
          ...existingTarget,
          docentes: mergedDocentes,
        },
      },
      incluidos: mergedDocentes.length,
      excluidosInativos,
    };
  }

  return {
    nextPlenarias: {
      ...plenarias,
      [targetAno]: {
        ano: targetAno,
        datas: [`MARÇO - 10.03.${targetAno}`],
        docentes: activeFromSource,
      },
    },
    incluidos: activeFromSource.length,
    excluidosInativos,
  };
}

export function nomeVisivelDocente(nomeRaw: string): string {
  return stripSiapeFromText(nomeRaw);
}

export function detectJustifiedStatus(motivoRaw: string): string {
  const k = chaveNormalizada(motivoRaw);
  if (k.includes('medic') || k.includes('saude') || k.includes('atestado')) return 'LICENÇA MÉDICA';
  if (k.includes('capacit')) return 'LICENÇA CAPACITAÇÃO';
  if (k.includes('pos-doc') || k.includes('posdoc') || k.includes('doutor')) return 'AFASTAMENTO PÓS-DOUTORADO';
  if (k.includes('premio')) return 'LICENÇA PRÊMIO';
  if (k.includes('aposent')) return 'APOSENTADORIA';
  if (k.includes('remo')) return 'REMOÇÃO';
  if (k.includes('contrato')) return 'FIM DE CONTRATO';
  return 'FALTA JUSTIFICADA POR EMAIL';
}

export interface PlenariaDocenteStat {
  nome: string;
  substituto: boolean;
  presencas: number;
  faltas: number;
  justificadas: number;
  freqPct: number;
}

export function computePlenariaDocenteStats(
  docentes: PlenariaDocentePresenca[],
  datas: string[]
): PlenariaDocenteStat[] {
  return docentes.map((d) => {
    let presencas = 0;
    let faltas = 0;
    let justificadas = 0;
    for (const dt of datas) {
      const st = d.presencas[dt] || '';
      if (st === 'PRESENTE') presencas += 1;
      else if (st === 'AUSENTE') faltas += 1;
      else if (st) justificadas += 1;
    }
    const denom = presencas + faltas;
    const freqPct = denom > 0 ? Math.round((presencas / denom) * 100) : 100;
    return {
      nome: nomeVisivelDocente(d.nome),
      substituto: d.substituto,
      presencas,
      faltas,
      justificadas,
      freqPct,
    };
  });
}

export interface ChamadaRapidaResultado {
  updatedDocentes: PlenariaDocentePresenca[];
  aplicadosPresentes: number;
  aplicadosJustificados: number;
  marcadosAusentes: number;
  naoEncontrados: string[];
}

export function aplicarChamadaRapidaPlenaria(
  docentes: PlenariaDocentePresenca[],
  dataColuna: string,
  presentesText: string,
  justificadosText: string,
  marcarRestantesAusente: boolean,
  datasOrdem?: string[]
): ChamadaRapidaResultado {
  const next = docentes.map((d) => ({ ...d, presencas: { ...d.presencas } }));
  const findDocenteIdx = (query: string) => {
    const q = chaveNormalizada(nomeVisivelDocente(query));
    if (!q) return -1;
    let idx = next.findIndex((d) => chaveNormalizada(nomeVisivelDocente(d.nome)) === q);
    if (idx !== -1) return idx;
    idx = next.findIndex((d) => chaveNormalizada(nomeVisivelDocente(d.nome)).includes(q));
    return idx;
  };

  const naoEncontrados: string[] = [];
  const touched = new Set<number>();
  let aplicadosPresentes = 0;
  let aplicadosJustificados = 0;

  for (const line of presentesText.split(/\r?\n|;|,/).map((s) => s.trim()).filter(Boolean)) {
    const idx = findDocenteIdx(line);
    if (idx === -1) {
      naoEncontrados.push(line);
    } else {
      next[idx].presencas[dataColuna] = 'PRESENTE';
      touched.add(idx);
      aplicadosPresentes += 1;
    }
  }

  for (const line of justificadosText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
    const [nomePart, motivoPart = ''] = line.split(/—|-|:/);
    const idx = findDocenteIdx(nomePart || '');
    if (idx === -1) {
      naoEncontrados.push(line);
    } else {
      next[idx].presencas[dataColuna] = detectJustifiedStatus(motivoPart);
      touched.add(idx);
      aplicadosJustificados += 1;
    }
  }

  let marcadosAusentes = 0;
  if (marcarRestantesAusente) {
    const colIdx = datasOrdem ? datasOrdem.indexOf(dataColuna) : -1;
    next.forEach((doc, idx) => {
      if (touched.has(idx) || doc.presencas[dataColuna]) return;
      const inatIdx =
        datasOrdem && doc.inativoDesdeData ? datasOrdem.indexOf(doc.inativoDesdeData) : -1;
      const isDesativadoNestaOuAntes =
        isDocenteInativoPlenaria(doc) && (colIdx === -1 || inatIdx === -1 || colIdx >= inatIdx);
      if (isDesativadoNestaOuAntes) {
        if (doc.motivoInativacao) {
          doc.presencas[dataColuna] = motivoToPlenariaStatus(
            (doc.motivoInativacao as PlenariaMotivoDesativacao) || 'Fim de Contrato'
          );
        }
        return;
      }
      doc.presencas[dataColuna] = 'AUSENTE';
      marcadosAusentes += 1;
    });
  }

  return {
    updatedDocentes: next,
    aplicadosPresentes,
    aplicadosJustificados,
    marcadosAusentes,
    naoEncontrados,
  };
}

export function sugerirNumeroPlenaria(
  existentes: { ano: string; tipo: 'Ordinária' | 'Extraordinária'; numero: string }[],
  ano: string,
  tipo: 'Ordinária' | 'Extraordinária'
): string {
  const doAno = existentes.filter((r) => r.ano === ano);
  const ordinarias = doAno
    .filter((r) => r.tipo === 'Ordinária')
    .map((r) => parseInt(r.numero, 10))
    .filter((n) => !Number.isNaN(n));
  const maxOrd = ordinarias.length ? Math.max(...ordinarias) : 0;
  if (tipo === 'Ordinária') return String(maxOrd + 1);
  const baseOrd = Math.max(1, maxOrd);
  const extras = doAno
    .filter((r) => r.tipo === 'Extraordinária' && r.numero.startsWith(`${baseOrd}.`))
    .map((r) => parseInt(r.numero.split('.')[1] || '0', 10))
    .filter((n) => !Number.isNaN(n));
  const nextSub = extras.length ? Math.max(...extras) + 1 : 1;
  return `${baseOrd}.${nextSub}`;
}

export function buildPlenariaDriveFolderPreview(
  ano: string,
  numero: string,
  tipo: 'Ordinária' | 'Extraordinária',
  dataIso: string
): string {
  const m = (dataIso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return `PLENÁRIAS/PLENÁRIAS ${ano}/${numero || '1'}. Plenária ${tipo}`;
  const [, yr, mo, dy] = m;
  const mes = MESES_PT[Math.max(0, Math.min(11, Number(mo) - 1))];
  const mesCap = mes.charAt(0).toUpperCase() + mes.slice(1);
  return `PLENÁRIAS/PLENÁRIAS ${ano}/${numero || '1'}. ${mesCap} - Plenária ${tipo} - ${dy}.${mo}.${yr}`;
}

export function gerarTextoComunicacaoPlenaria(params: {
  chamadaTipo: '1a_chamada' | '2a_chamada' | 'pauta_final';
  numero: string;
  tipo: 'Ordinária' | 'Extraordinária';
  dataIso: string;
  pautaTexto: string;
  pastaDrive: string;
}): string {
  const dataFmt = params.dataIso.split('-').reverse().join('/');
  const header =
    params.chamadaTipo === '1a_chamada'
      ? `CONVOCAÇÃO (1ª CHAMADA) — ${params.numero}ª REUNIÃO PLENÁRIA ${params.tipo.toUpperCase()} DO SSN`
      : params.chamadaTipo === '2a_chamada'
      ? `LEMBRETE / 2ª CHAMADA DE PAUTA — ${params.numero}ª REUNIÃO PLENÁRIA ${params.tipo.toUpperCase()} DO SSN`
      : `PAUTA FINAL & DOCUMENTOS — ${params.numero}ª REUNIÃO PLENÁRIA ${params.tipo.toUpperCase()} DO SSN`;

  return [
    header,
    `Data: ${dataFmt} · Horário regimental: 14h00 · Local: Sala 207 / Bloco E (ESS/UFF)`,
    `Diretório no Google Drive: ${params.pastaDrive}`,
    '',
    'PONTOS DE PAUTA:',
    params.pautaTexto.trim() || '1. Informes da Chefia\n2. Aprovação de atas e pareceres\n3. Assuntos gerais.',
    '',
    'Atenciosamente,',
    'Chefia e Secretaria do Departamento de Serviço Social de Niterói (SSN/ESS/UFF)',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// 5. Controle de Ementas — Regra de Negócio & Replicação de Semestre
// ---------------------------------------------------------------------------

export function toggleEmentaComRegra(
  ementa: EmentaRegistro,
  field: 'enviou' | 'modelo'
): EmentaRegistro {
  if (field === 'enviou') {
    const nextEnviou: 'Sim' | 'Não' = ementa.enviou === 'Sim' ? 'Não' : 'Sim';
    return {
      ...ementa,
      enviou: nextEnviou,
      modelo: nextEnviou === 'Não' ? 'Não' : ementa.modelo,
    };
  }
  if (ementa.enviou !== 'Sim') {
    return { ...ementa, modelo: 'Não' };
  }
  return {
    ...ementa,
    modelo: ementa.modelo === 'Sim' ? 'Não' : 'Sim',
  };
}

export function replicarEmentasSemestre(
  ementas: EmentaRegistro[],
  origemSemestre: string,
  destinoSemestre: string
): { nextEmentas: EmentaRegistro[]; adicionadas: number } {
  const existingKeys = new Set(
    ementas
      .filter((e) => e.semestre === destinoSemestre)
      .map((e) => `${e.turma}::${chaveNormalizada(e.docente)}::${e.coddisc}`)
  );
  const origens = ementas.filter((e) => e.semestre === origemSemestre);
  const novas: EmentaRegistro[] = [];
  for (const e of origens) {
    const key = `${e.turma}::${chaveNormalizada(e.docente)}::${e.coddisc}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);
    novas.push({
      ...e,
      id: `EM-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      semestre: destinoSemestre,
      enviou: 'Não',
      modelo: 'Não',
    });
  }
  return {
    nextEmentas: [...ementas, ...novas],
    adicionadas: novas.length,
  };
}

// ---------------------------------------------------------------------------
// 6. Carreira Funcional — Categorias, MM/AAAA & Ranking Vencidas
// ---------------------------------------------------------------------------

export const FUNCIONAL_NIVEL_OPTIONS = [
  'ASSISTENTE I - A1',
  'ASSISTENTE II - A2',
  'ADJUNTO I - B1',
  'ADJUNTO II - B2',
  'ADJUNTO III - B3',
  'ADJUNTO IV - B4',
  'ASSOCIADO I - C1',
  'ASSOCIADO II - C2',
  'ASSOCIADO III - C3',
  'ASSOCIADO IV - C4',
  'TITULAR - D1',
] as const;

export function normalizarMesAno(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  const m = clean.match(/^(\d{1,2})\s*[\/\-]\s*(\d{2,4})$/);
  if (!m) return clean;
  const mes = Math.max(1, Math.min(12, Number(m[1])));
  let ano = Number(m[2]);
  if (ano < 100) ano += 2000;
  return `${String(mes).padStart(2, '0')}/${ano}`;
}

export function isValidMesAno(val: string): boolean {
  if (!val.trim()) return true;
  return /^(0[1-9]|1[0-2])\/\d{4}$/.test(val.trim());
}

export function parseMesAnoScore(val: string): number {
  const norm = normalizarMesAno(val);
  const m = norm.match(/^(\d{2})\/(\d{4})$/);
  if (!m) return Number.MAX_SAFE_INTEGER;
  return Number(m[2]) * 100 + Number(m[1]);
}

export type CategoriaFuncional = 'ASSISTENTE' | 'ADJUNTO' | 'ASSOCIADO' | 'TITULAR';

export function categoriaFuncional(nivelAtual: string): CategoriaFuncional {
  const up = (nivelAtual || '').toUpperCase();
  if (up.includes('TITULAR')) return 'TITULAR';
  if (up.includes('ASSOCIADO')) return 'ASSOCIADO';
  if (up.includes('ADJUNTO')) return 'ADJUNTO';
  return 'ASSISTENTE';
}

export function computeFuncionalStats(lista: FuncionalRegistro[]) {
  const categorias: Record<CategoriaFuncional, number> = {
    ASSISTENTE: 0,
    ADJUNTO: 0,
    ASSOCIADO: 0,
    TITULAR: 0,
  };
  let vencidas = 0;
  let emAndamento = 0;
  let teto = 0;
  for (const r of lista) {
    categorias[categoriaFuncional(r.nivelAtual)] += 1;
    if (r.vencimento === 'VENCIDA') vencidas += 1;
    else if (r.vencimento === 'EM ANDAMENTO') emAndamento += 1;
    else teto += 1;
  }
  const maisAntigasVencidas = [...lista]
    .filter((r) => r.vencimento === 'VENCIDA')
    .sort((a, b) => parseMesAnoScore(a.proximaProgr) - parseMesAnoScore(b.proximaProgr));

  return { categorias, vencidas, emAndamento, teto, maisAntigasVencidas };
}

// ---------------------------------------------------------------------------
// 7. GEDOC — 18 Espécies Documentais & Conformidade IN 26/2022
// ---------------------------------------------------------------------------

export interface GedocEspecieMeta {
  id: GedocEspecieId;
  grupo: 'Comunicações' | 'Atos & Expedientes' | 'Listas Acadêmicas';
  label: string;
  siglaPadrao: string;
  orientacaoPadrao: 'portrait' | 'landscape';
}

export const GEDOC_ESPECIES: GedocEspecieMeta[] = [
  { id: 'oficio', grupo: 'Comunicações', label: 'Ofício', siglaPadrao: 'OFÍCIO Nº', orientacaoPadrao: 'portrait' },
  { id: 'carta', grupo: 'Comunicações', label: 'Carta Institucional', siglaPadrao: 'CARTA Nº', orientacaoPadrao: 'portrait' },
  { id: 'ata', grupo: 'Atos & Expedientes', label: 'Ata de Reunião', siglaPadrao: 'ATA Nº', orientacaoPadrao: 'portrait' },
  { id: 'atestado', grupo: 'Atos & Expedientes', label: 'Atestado', siglaPadrao: 'ATESTADO', orientacaoPadrao: 'portrait' },
  { id: 'autorizacao', grupo: 'Atos & Expedientes', label: 'Autorização', siglaPadrao: 'AUTORIZAÇÃO Nº', orientacaoPadrao: 'portrait' },
  { id: 'comunicado', grupo: 'Atos & Expedientes', label: 'Comunicado', siglaPadrao: 'COMUNICADO Nº', orientacaoPadrao: 'portrait' },
  { id: 'declaracao', grupo: 'Atos & Expedientes', label: 'Declaração', siglaPadrao: 'DECLARAÇÃO', orientacaoPadrao: 'portrait' },
  { id: 'despacho', grupo: 'Atos & Expedientes', label: 'Despacho Administrativo', siglaPadrao: 'DESPACHO Nº', orientacaoPadrao: 'portrait' },
  { id: 'dts', grupo: 'Atos & Expedientes', label: 'Determinação de Serviço (DTS)', siglaPadrao: 'DTS SSN Nº', orientacaoPadrao: 'portrait' },
  { id: 'edital', grupo: 'Atos & Expedientes', label: 'Edital Interno', siglaPadrao: 'EDITAL SSN Nº', orientacaoPadrao: 'portrait' },
  { id: 'parecer', grupo: 'Atos & Expedientes', label: 'Parecer Circunstanciado', siglaPadrao: 'PARECER Nº', orientacaoPadrao: 'portrait' },
  { id: 'processo', grupo: 'Atos & Expedientes', label: 'Capa / Folha de Processo', siglaPadrao: 'PROCESSO SEI', orientacaoPadrao: 'portrait' },
  { id: 'regimento', grupo: 'Atos & Expedientes', label: 'Minuta de Regimento', siglaPadrao: 'REGIMENTO SSN', orientacaoPadrao: 'portrait' },
  { id: 'regulamento', grupo: 'Atos & Expedientes', label: 'Regulamento / Norma', siglaPadrao: 'REGULAMENTO Nº', orientacaoPadrao: 'portrait' },
  { id: 'relatorio', grupo: 'Atos & Expedientes', label: 'Relatório Técnico', siglaPadrao: 'RELATÓRIO Nº', orientacaoPadrao: 'portrait' },
  { id: 'lista_presenca', grupo: 'Listas Acadêmicas', label: 'Lista de Presença (LA-1)', siglaPadrao: 'LA-1', orientacaoPadrao: 'portrait' },
  { id: 'lista_notas', grupo: 'Listas Acadêmicas', label: 'Mapa de Notas / Avaliações (LA-2)', siglaPadrao: 'LA-2', orientacaoPadrao: 'landscape' },
  { id: 'lista_plenaria', grupo: 'Listas Acadêmicas', label: 'Lista de Presença em Plenária (LA-3)', siglaPadrao: 'LA-3', orientacaoPadrao: 'portrait' },
];

export const GEDOC_PROIBIDAS = [
  'venho por meio deste',
  'venho através deste',
  'sirvo-me do presente',
  'vimos pelo presente',
  'sem mais para o momento',
  'subscrevo-me',
  'no aguardo',
  'certo de sua compreensão',
  'desde já agradeço',
  'a vossa senhoria',
  'conforme combinado',
  'em anexo segue',
] as const;

export const GEDOC_VERBOS_ASSUNTO = [
  'solicita',
  'encaminha',
  'comunica',
  'informa',
  'designa',
  'declara',
  'autoriza',
  'convoca',
  'atesta',
  'submete',
  'aprova',
  'indica',
  'divulga',
] as const;

export interface GedocConformidadeResultado {
  pct: number;
  errs: string[];
  warns: string[];
  checks: { label: string; ok: boolean }[];
}

export function avaliarConformidadeGedoc(input: {
  especie: GedocEspecieId;
  assunto: string;
  corpo: string;
  vocativo?: string;
  signatario?: string;
}): GedocConformidadeResultado {
  const checks: { label: string; ok: boolean }[] = [];
  const errs: string[] = [];
  const warns: string[] = [];

  const hasAssunto = (input.assunto || '').trim().length >= 5;
  checks.push({ label: 'Assunto / Ementa preenchido', ok: hasAssunto });
  if (!hasAssunto) errs.push('Informe um assunto ou título objetivo.');

  const corpoLimpo = (input.corpo || '').trim();
  const hasCorpo = corpoLimpo.length >= 12 || input.especie.startsWith('lista_');
  checks.push({ label: 'Corpo textual ou lista preenchida', ok: hasCorpo });
  if (!hasCorpo) errs.push('O corpo do documento está vazio ou curto demais.');

  const lowerCorpo = chaveNormalizada(corpoLimpo);
  const encontradas = GEDOC_PROIBIDAS.filter((expr) => lowerCorpo.includes(chaveNormalizada(expr)));
  const semClishes = encontradas.length === 0;
  checks.push({ label: 'Sem clichês vedados (Manual da Presidência / IN 26)', ok: semClishes });
  if (!semClishes) warns.push(`Expressão(ões) vedada(s) detectada(s): ${encontradas.join(', ')}.`);

  const voc = (input.vocativo || '').trim();
  const vocativoOk = !/^prezad/i.test(voc);
  checks.push({ label: 'Vocativo formal (evitar "Prezado" em atos oficiais)', ok: vocativoOk });
  if (!vocativoOk) warns.push('Substitua "Prezado(a)" por vocativo oficial ("Senhor(a)...").');

  const assuntoNorm = chaveNormalizada(input.assunto || '');
  const comVerbo =
    input.especie.startsWith('lista_') ||
    GEDOC_VERBOS_ASSUNTO.some((v) => assuntoNorm.includes(v));
  checks.push({ label: 'Assunto claro / verbo de ação oficial', ok: comVerbo });
  if (!comVerbo && hasAssunto) {
    warns.push('Sugestão IN 26/2022: inicie o assunto com verbo oficial (ex.: Solicita, Encaminha, Designa).');
  }

  const hasSign = (input.signatario || '').trim().length >= 3;
  const temTituloAcademico = /\b(?:prof\.?|profa\.?|dr\.?|dra\.?|me\.?|msc\.?|ph\.?d\.?)\s+/i.test(
    input.signatario || ''
  );
  checks.push({
    label: 'Signatário sem título acadêmico (Manual UFF p. 16)',
    ok: hasSign && !temTituloAcademico,
  });
  if (!hasSign) warns.push('Informe o signatário para fechamento formal.');
  if (temTituloAcademico) {
    warns.push('Manual UFF (p. 16): remova títulos acadêmicos ("Prof. Dr.", "Profa.") do nome do signatário.');
  }

  const temEmNiteroi = /departamento de servi[cç]o social em niter[oó]i/i.test(
    `${input.assunto} ${input.corpo}`
  );
  if (temEmNiteroi) {
    warns.push('Grafia institucional oficial: "Departamento de Serviço Social de Niterói" (não "em Niterói").');
  }

  const passed = checks.filter((c) => c.ok).length;
  const pct = Math.round((passed / checks.length) * 100);
  return { pct, errs, warns, checks };
}

export function formatDataExtensoPtBr(dataIso: string): string {
  const m = (dataIso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return dataIso;
  const [, yr, mo, dy] = m;
  const mes = MESES_PT[Math.max(0, Math.min(11, Number(mo) - 1))];
  const diaNum = Number(dy);
  const diaOrd = diaNum === 1 ? '1º' : String(diaNum);
  return `Niterói/RJ, ${diaOrd} de ${mes} de ${yr}`;
}

export function formatDataOficioPtBr(dataIso: string): string {
  const m = (dataIso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return dataIso;
  const [, yr, mo, dy] = m;
  const mes = MESES_PT[Math.max(0, Math.min(11, Number(mo) - 1))];
  const diaNum = Number(dy);
  const diaOrd = diaNum === 1 ? '1º' : String(diaNum);
  return `Niterói, ${diaOrd} de ${mes} de ${yr}.`;
}

// ---------------------------------------------------------------------------
// 8. Concursos & Seleções Docentes (8 Fases · Multi-Certame · Barema · 55 itens)
// ---------------------------------------------------------------------------

export const CONCURSO_DOCS_MATRIX_ROWS: string[] = [
  'Portaria de Designação da Banca (Titulares e Suplentes)',
  'Termos de Aceite e Declarações de Não Impedimento',
  'Edital do Certame e Cronograma publicados',
  'Lista de Presença (Prova Escrita)',
  'Lista de Instalação da Banca',
  'Lista de Término de Prova e Códigos de Desidentificação',
  'Lista de Códigos de Desidentificação',
  'Listagem dos Pontos de Prova',
  'Folhas de Provas e Rascunhos',
  'Fichas de Avaliação da Banca',
  'Lista de Notas (consolidada e desidentificada)',
  'Folhas de Registro de Notas/Correção de Candidatos',
  'Provas Escritas Desidentificadas',
  'Resultado Assinado (Prova Escrita)',
  'Lista de Vista de Prova (assinaturas)',
  'Listagem de Vistas Digitalizada (Drive)',
  'Lista de Entrega de Barema',
  'Formulários do Barema e Lattes dos Habilitados',
  'Lista de Apresentação da Prova Didática',
  'Planos de Aula (3 vias por candidato)',
  'Fichas de Avaliação Didática (por examinador)',
  'Ata Final do Processo Seletivo',
  'Ata Final em PDF (gerada automaticamente)',
  'Mapas CPD Oficiais (parciais e finais)',
  'Despacho da Chefia no SEI',
  'Identificação de Caixa-Arquivo (etiquetas)',
  'Termo de Encerramento e Lacre da Caixa-Arquivo',
];

export function interpolateCertameText(template: string, certame: ConcursoCertame): string {
  const membrosBanca = certame.modalidade === 'efetivo' ? '5 membros' : '3 membros';
  return (template || '')
    .replace(/\{edital\}/g, certame.edital)
    .replace(/\{sei\}/g, certame.processoSei)
    .replace(/\{area\}/g, certame.area)
    .replace(/\{vagas\}/g, String(certame.vagas))
    .replace(/\{modalidade\}/g, certame.modalidade === 'substituto' ? 'Professor Substituto' : 'Professor Efetivo')
    .replace(/\{membrosBanca\}/g, membrosBanca)
    .replace(/\{salaEscrita\}/g, certame.salaEscrita || 'Sala 207, Bloco E')
    .replace(/\{salaDidatica\}/g, certame.salaDidatica || 'Sala 208, Bloco E')
    .replace(/\{salaBanca\}/g, certame.salaBanca || 'Sala 209, Bloco E')
    .replace(/\{pesoEscrita\}/g, String(certame.pesoPe))
    .replace(/\{pesoDidatica\}/g, String(certame.pesoDi))
    .replace(/\{pesoTitulos\}/g, String(certame.pesoTi))
    .replace(/\{pesoTitG1\}/g, String(certame.pesoTiG1 ?? 4))
    .replace(/\{pesoTitG2\}/g, String(certame.pesoTiG2 ?? 3))
    .replace(/\{pesoTitG3\}/g, String(certame.pesoTiG3 ?? 2))
    .replace(/\{pesoTitG4\}/g, String(certame.pesoTiG4 ?? 1))
    .replace(/\{datas\}/g, certame.datasPeriodo || 'A definir')
    .replace(/\{local\}/g, certame.localGeral || 'Campus do Gragoatá, Niterói/RJ');
}

export function calcularMediaCandidato(
  cand: ConcursoCandidato,
  certame: Pick<ConcursoCertame, 'pesoPe' | 'pesoDi' | 'pesoTi'>
): { media: number | null; habilitado: boolean } {
  if (cand.nPe === undefined || cand.nDi === undefined || cand.nTi === undefined) {
    return { media: null, habilitado: false };
  }
  const somaPesos = certame.pesoPe + certame.pesoDi + certame.pesoTi || 10;
  const mediaRaw = (cand.nPe * certame.pesoPe + cand.nDi * certame.pesoDi + cand.nTi * certame.pesoTi) / somaPesos;
  const media = Math.round(mediaRaw * 100) / 100;
  return {
    media,
    habilitado: cand.situacao !== 'Eliminado' && cand.situacao !== 'Ausente' && media >= 7.0,
  };
}

export function validarBaremaCandidato(row: ConcursoBaremaRow): {
  total: number;
  erros: string[];
} {
  const erros: string[] = [];
  if (row.g1 < 0 || row.g1 > 4) erros.push('Grupo I (Formação) deve variar entre 0 e 4,0.');
  if (row.g2 < 0 || row.g2 > 3) erros.push('Grupo II (Produção) deve variar entre 0 e 3,0.');
  if (row.g3 < 0 || row.g3 > 2) erros.push('Grupo III (Docência) deve variar entre 0 e 2,0.');
  if (row.g4 < 0 || row.g4 > 1) erros.push('Grupo IV (Outras Atividades) deve variar entre 0 e 1,0.');
  const total = Math.round((row.g1 + row.g2 + row.g3 + row.g4) * 100) / 100;
  if (total > 10) erros.push('Soma do Barema não pode exceder 10,00 pontos.');
  return { total, erros };
}

export function createConcursoFasesTemplate(): ConcursoFaseData[] {
  return [
    {
      id: 'precertame',
      ordem: 1,
      titulo: '1. Fase Pré-Certame & Instalação da Banca',
      subtitulo: 'Instrução do Processo SEI, Portarias e Preparação da Banca',
      descricao: 'Conferência documental do {edital} (SEI {sei}), reserva de salas e portaria de banca.',
      explainer: {
        objetivo: 'Garantir a legalidade da constituição da Banca Examinadora e abertura regular do Processo SEI.',
        responsavel: 'Chefia do SSN',
        cronograma: 'Até 10 dias antes do início das provas presenciais.',
        comoFunciona:
          'A Chefia emite a Portaria designando os membros titulares e suplentes ({membrosBanca}), recolhe Termos de Aceite/Não Impedimento, confere pagamentos e isenções no PASUFF e autua o Processo SEI {sei}.',
        documentos: 'Portaria de Banca, Termos de Aceite, Declarações de Não Impedimento, Edital do Certame.',
        alerta:
          'Verificar ausência estrita de parentesco ou orientação acadêmica recente entre membros da Banca e candidatos.',
      },
      itens: [
        { id: 'pc1', titulo: 'Elaborar e assinar Portaria de Designação da Banca Examinadora (Titulares e Suplentes)', detalhe: 'Designação formal ({membrosBanca}) via DTS/Boletim de Serviços.', papel: 'Chefia', concluido: false },
        { id: 'pc2', titulo: 'Coletar Termos de Aceite e Declarações de Não Impedimento/Suspeição de todos os examinadores', detalhe: 'Arquivar declarações individuais antes da instalação.', papel: 'Chefia', concluido: false },
        { id: 'pc3', titulo: 'Abrir o Processo SEI ({sei}), anexando o {edital} publicado e a relação oficial de inscritos', detalhe: 'Instrução inicial na árvore do processo.', papel: 'Chefia', concluido: false },
        { id: 'pc4', titulo: 'Conferir pagamentos e isenções no PASUFF e homologar a lista de inscritos', detalhe: 'Publicar listagem nominal de deferimentos.', papel: 'Chefia', concluido: false },
        { id: 'pc5', titulo: 'Definir e comunicar as salas: Prova Escrita ({salaEscrita}), Didática ({salaDidatica}) e Reuniões da Banca ({salaBanca})', detalhe: 'Assegurar reserva confirmada no Bloco E.', papel: 'Chefia', concluido: false },
      ],
    },
    {
      id: 'dia0',
      ordem: 2,
      titulo: '2. Preparação Logística - Dia 0',
      subtitulo: 'Infraestrutura Física, Impressos, Envelopes de Sigilo e Caixas-Arquivo',
      descricao: 'Preparação completa de impressos, envelopes de sigilo, salas e duas Caixas-Arquivo.',
      explainer: {
        objetivo: 'Preparar o ambiente presencial e todo o material físico exigido para a aplicação e sigilo das provas.',
        responsavel: 'Secretaria do Certame',
        cronograma: 'Véspera do primeiro dia de provas (Dia 0).',
        comoFunciona:
          'A Secretaria reserva e sinaliza as salas, monta as duas Caixas-Arquivo (Certame e Banca) e imprime toda a documentação operacional: listas, fichas, códigos, folhas de prova, rascunhos, edital e cronograma.',
        documentos: 'Caixas-Arquivo, Listas de Presença, Fichas de Avaliação, Folhas de Prova, Identificações.',
        alerta: 'As tiras de papel para sorteio devem ter gramatura e dobras rigorosamente idênticas para evitar vícios.',
      },
      itens: [
        { id: 'd01', titulo: 'Reservar e sinalizar a {salaEscrita} com cartazes informativos (Prova Escrita)', detalhe: 'Sinalização externa e conferência de carteiras.', papel: 'Secretaria', concluido: false },
        { id: 'd02', titulo: 'Reservar e sinalizar a {salaDidatica} com cartazes informativos (Prova Didática)', detalhe: 'Testar projetor, áudio e quadro.', papel: 'Secretaria', concluido: false },
        { id: 'd03', titulo: 'Preparar a {salaBanca} (reservada à Banca) com materiais de apoio e sigilo', detalhe: 'Espaço reservado para deliberação e correção cega.', papel: 'Secretaria', concluido: false },
        { id: 'd04', titulo: 'Montar a Caixa-Arquivo do Certame etiquetada com o padrão institucional SSN', detalhe: 'Caixa administrativa geral.', papel: 'Secretaria', concluido: false },
        { id: 'd05', titulo: 'Montar a Caixa-Arquivo exclusiva da Banca (material sigiloso — provas e fichas)', detalhe: 'Caixa lacrada para trânsito da Banca.', papel: 'Secretaria', concluido: false },
        { id: 'd06', titulo: 'Imprimir Lista de Presença', detalhe: 'Modelo LA-1 para assinatura dos candidatos ({vagas} vaga(s)).', papel: 'Secretaria', concluido: false },
        { id: 'd07', titulo: 'Imprimir Lista de Instalação da Banca', detalhe: 'Termo/lista de instalação dos examinadores.', papel: 'Secretaria', concluido: false },
        { id: 'd08', titulo: 'Imprimir Lista de Término de Prova e Códigos de Desidentificação', detalhe: 'Controle de entrega ao fim da prova escrita.', papel: 'Secretaria', concluido: false },
        { id: 'd09', titulo: 'Imprimir Lista de Códigos de Desidentificação', detalhe: 'Folha-mestra de pareamento sigiloso.', papel: 'Secretaria', concluido: false },
        { id: 'd10', titulo: 'Imprimir Listagem dos Pontos de Prova', detalhe: 'Pontos oficiais previstos no {edital}.', papel: 'Secretaria', concluido: false },
        { id: 'd11', titulo: 'Imprimir Lista de Notas (lançamento provisório)', detalhe: 'Planilha de apoio à correção.', papel: 'Secretaria', concluido: false },
        { id: 'd12', titulo: 'Imprimir Identificação de Caixa-Arquivo (etiquetas)', detalhe: 'Etiquetas padronizadas com {edital} e SEI {sei}.', papel: 'Secretaria', concluido: false },
        { id: 'd13', titulo: 'Imprimir Folhas de Provas e Rascunhos', detalhe: 'Cadernos pautados sem identificação prévia.', papel: 'Secretaria', concluido: false },
        { id: 'd14', titulo: 'Imprimir Fichas de Avaliação da Banca', detalhe: 'Formulários individuais por examinador ({membrosBanca}).', papel: 'Secretaria', concluido: false },
        { id: 'd15', titulo: 'Imprimir Listagem de Notas (consolidada)', detalhe: 'Quadro-resumo após identificação.', papel: 'Secretaria', concluido: false },
        { id: 'd16', titulo: 'Imprimir Folhas de Registro de Notas/Correção de Candidatos', detalhe: 'Espelho por candidato.', papel: 'Secretaria', concluido: false },
        { id: 'd17', titulo: 'Imprimir Lista de Notas Desidentificadas', detalhe: 'Registro por código sigiloso antes da sessão pública.', papel: 'Secretaria', concluido: false },
        { id: 'd18', titulo: 'Imprimir Identificação das Salas', detalhe: 'Placas de porta para {salaEscrita}, {salaDidatica} e {salaBanca}.', papel: 'Secretaria', concluido: false },
        { id: 'd19', titulo: 'Imprimir {edital}', detalhe: 'Exemplar completo disponível na sala da Banca.', papel: 'Secretaria', concluido: false },
        { id: 'd20', titulo: 'Imprimir Cronograma do Certame', detalhe: 'Cópia para mural e sala da Banca.', papel: 'Secretaria', concluido: false },
        { id: 'd21', titulo: 'Preparar envelopes pardos e papéis idênticos com os pontos do edital para o sorteio', detalhe: 'Gramatura e dobra padronizadas.', papel: 'Secretaria', concluido: false },
      ],
    },
    {
      id: 'dia1',
      ordem: 3,
      titulo: '3. Prova Escrita, Sorteio de Ponto & Desidentificação',
      subtitulo: 'Aplicação, Sigilo e Correção Cega da Prova Escrita',
      descricao: 'Identificação, sorteio público de ponto, desidentificação cega e correção da Prova Escrita.',
      explainer: {
        objetivo: 'Garantir a lisura, imparcialidade e sigilo na aplicação e correção da prova escrita.',
        responsavel: 'Banca Examinadora, Fiscal & Secretaria',
        cronograma: 'Dia 1 (Vespertino / Turno do Edital) — local: {salaEscrita}.',
        comoFunciona:
          'Chamamento e verificação de documentos, sorteio público do ponto, tempo de consulta prévia, realização da prova, desidentificação cega com códigos sorteados. A banca corrige sem identificar o candidato e após a nota ocorre a reidentificação pública.',
        documentos: 'Lista de Presença, Ata do Sorteio, Provas Desidentificadas, Fichas de Avaliação, Resultado Assinado.',
        alerta: 'Nenhum candidato pode assinar ou fazer marcas identificatórias nas folhas de resposta.',
      },
      itens: [
        { id: 'd1a', titulo: 'Identificar presencialmente os candidatos com documento original com foto e colher assinaturas na Lista de Presença', detalhe: 'Conferência na entrada da {salaEscrita}.', papel: 'Fiscal', concluido: false },
        { id: 'd1b', titulo: 'Sorteio público do Ponto da Prova Escrita e concessão do tempo regulamentar de consulta', detalhe: 'Registrar horário exato do sorteio e consulta.', papel: 'Banca', concluido: false },
        { id: 'd1c', titulo: 'Proceder à desidentificação das provas em envelopes lacrados com códigos numéricos aleatórios', detalhe: 'Envelopes rubricados na presença dos presentes.', papel: 'Fiscal', concluido: false },
        { id: 'd1d', titulo: 'Correção cega das provas e preenchimento das Fichas de Avaliação por critério', detalhe: 'Execução na {salaBanca} sem identificação nominal.', papel: 'Banca', concluido: false },
        { id: 'd1e', titulo: 'Realizar reidentificação, consolidar os mapas e lançar o resultado no CPD', detalhe: 'Conferência pública dos códigos desidentificados.', papel: 'Secretaria', concluido: false },
        { id: 'd1f', titulo: 'Produzir lista com o resultado para publicação em mural e e-mail institucional', detalhe: 'Divulgação tempestiva conforme cronograma.', papel: 'Secretaria', concluido: false },
        { id: 'd1g', titulo: 'Assinar o Resultado da Prova Escrita (Resultado Assinado) para encaminhamento e arquivamento', detalhe: 'Coletar assinatura de todos os examinadores.', papel: 'Banca', concluido: false },
      ],
    },
    {
      id: 'recursos',
      ordem: 4,
      titulo: '4. Vista de Prova, Reconsideração e Recursos',
      subtitulo: 'Garantia do Contraditório e Ampla Defesa',
      descricao: 'Recepção de pedidos de vista/recurso, digitalização no Drive e parecer técnico da Banca.',
      waived: false,
      explainer: {
        objetivo: 'Dar transparência e julgar requerimentos ou pedidos de vista/recurso formalizados por candidatos.',
        responsavel: 'Banca Examinadora & Secretaria',
        cronograma: 'Prazo editalício (ex: 24h a 48h após publicação de resultados parciais).',
        comoFunciona:
          'A Secretaria recebe os candidatos no horário pré-determinado para vista, confere assinaturas e digitaliza a listagem em pasta virtual (Drive). A Banca emite Parecer Técnico Fundamentado.',
        documentos: 'Formulário de Vista, Requerimento de Recurso, Parecer Fundamentado, Digitalizações no Drive.',
        alerta: 'Respeitar rigorosamente o prazo do edital. O Parecer da Banca deve ser individualizado.',
      },
      itens: [
        { id: 'rc1', titulo: 'Receber e registrar protocolo de pedido de vista ou recurso tempestivo no E-mail oficial', detalhe: 'Conferir tempestividade pelo registro de recebimento.', papel: 'Secretaria', concluido: false },
        { id: 'rc2', titulo: 'Receber candidatos para vista no horário pré-determinado', detalhe: 'Atendimento presencial controlado sem retirada de originais.', papel: 'Secretaria', concluido: false },
        { id: 'rc3', titulo: 'Listar e conferir assinatura de candidatos que pediram vista de prova', detalhe: 'Anexar lista de vistas assinada ao acervo.', papel: 'Secretaria', concluido: false },
        { id: 'rc4', titulo: 'Digitalizar e salvar em pasta virtual (Drive) a listagem de vistas (quando houver)', detalhe: 'Backup imediato em PDF.', papel: 'Secretaria', concluido: false },
        { id: 'rc5', titulo: 'Análise técnica do mérito e emissão de Parecer Fundamentado assinado por toda a banca', detalhe: 'Resposta individualizada por item recorrido.', papel: 'Banca', concluido: false },
        { id: 'rc6', titulo: 'Notificar candidatos por e-mail e atualizar notas no CPD se alteradas', detalhe: 'Publicar retificação caso haja provimento.', papel: 'Secretaria', concluido: false },
      ],
    },
    {
      id: 'titulos',
      ordem: 5,
      titulo: '5. Avaliação de Títulos e Barema',
      subtitulo: 'Análise Curricular e Lattes dos Habilitados',
      descricao: 'Recebimento dos Lattes comprovados, glosas justificadas (Grupos I–IV) e lançamento no CPD.',
      explainer: {
        objetivo: 'Classificar os candidatos habilitados mediante valoração de títulos comprovados, com pesos internos dos Grupos I, II, III e IV.',
        responsavel: 'Banca Examinadora & Secretaria',
        cronograma: 'Conforme cronograma após divulgação da prova escrita.',
        comoFunciona:
          'Apenas aprovados na prova escrita entregam o Lattes comprovado, exclusivamente à Banca. A Banca confere, efetua glosas justificadas e calcula pontos aplicando os pesos internos dos Grupos ({pesoTitG1}, {pesoTitG2}, {pesoTitG3}, {pesoTitG4}).',
        documentos: 'Baremas preenchidos, Cópia dos Currículos Lattes comprovados, Lista de Entrega de Barema.',
        alerta: 'Títulos não comprovados ou apresentados fora da ordem do Barema devem ser expressamente glosados.',
      },
      itens: [
        { id: 'pt1', titulo: 'Recebimento do Currículo Lattes documentado exclusivamente dos aprovados na prova escrita', detalhe: 'Conferir documentação comprobatória encadernada/PDF.', papel: 'Banca', concluido: false },
        { id: 'pt2', titulo: 'Conferência dos comprovantes via Barema e justificativa expressa de glosas (aplicando pesos internos dos Grupos I–IV)', detalhe: 'Pesos dos grupos: {pesoTitG1} / {pesoTitG2} / {pesoTitG3} / {pesoTitG4}.', papel: 'Banca', concluido: false },
        { id: 'pt3', titulo: 'Lista de Entrega de Barema — registro e arquivo das entregas dos candidatos', detalhe: 'Protocolo nominal na entrega curricular.', papel: 'Secretaria', concluido: false },
        { id: 'pt4', titulo: 'Lançamento das notas da Prova de Títulos no CPD e publicação do resultado', detalhe: 'Registrar na aba Calculadora & Candidatos.', papel: 'Secretaria', concluido: false },
      ],
    },
    {
      id: 'didatica',
      ordem: 6,
      titulo: '6. Prova Didática (Sorteio 24h antes & Arguição)',
      subtitulo: 'Sessão Pública de Apresentação de Aula — {salaDidatica}',
      descricao: 'Sorteio com 24h de antecedência, ordem de apresentação, planos de aula e arguição.',
      explainer: {
        objetivo: 'Avaliar a capacidade didático-pedagógica, domínio do tema e clareza de exposição do candidato.',
        responsavel: 'Banca Examinadora (condução) & Secretaria (lista de apresentação)',
        cronograma: 'Sorteio do ponto 24 horas antes da prova didática.',
        comoFunciona:
          'Sorteia-se o ponto único com 24h de antecedência. A Secretaria cria a lista de apresentação. No dia, a Banca conduz a sessão (30–40 min + 10 min de arguição) e cada examinador atribui nota individual.',
        documentos: 'Ata de Sorteio 24h, Lista de Apresentação, Planos de Aula, Fichas de Avaliação.',
        alerta: 'A sessão é pública. Nota mínima de habilitação = 7,0.',
      },
      itens: [
        { id: 'pd1', titulo: 'Realizar sorteio do ponto único da Prova Didática com antecedência mínima obrigatória de 24 horas', detalhe: 'Registrar ciência de todos os candidatos.', papel: 'Banca', concluido: false },
        { id: 'pd2', titulo: 'Sorteio da ordem de apresentação e recolhimento de 3 vias do Plano de Aula de cada candidato', detalhe: 'Recolher vias antes do início das aulas.', papel: 'Banca', concluido: false },
        { id: 'pd3', titulo: 'Criação da Lista de Apresentação da Prova Didática (ordem de apresentação)', detalhe: 'Afixar na porta e arquivar na pasta do certame.', papel: 'Secretaria', concluido: false },
        { id: 'pd4', titulo: 'Conduzir e cronometrar a sessão pública (30 a 40 min de aula + 10 min de arguição)', detalhe: 'Local: {salaDidatica}.', papel: 'Banca', concluido: false },
        { id: 'pd5', titulo: 'Preenchimento individual das Fichas de Avaliação e lançamento do resultado no CPD', detalhe: 'Notas individuais dos examinadores.', papel: 'Banca', concluido: false },
      ],
    },
    {
      id: 'resultado',
      ordem: 7,
      titulo: '7. Resultado Final & Classificação',
      subtitulo: 'Consolidação de Médias Ponderadas e Classificação',
      descricao: 'Apuração das médias ({pesoEscrita}/{pesoDidatica}/{pesoTitulos}), desempate e Ata Final.',
      explainer: {
        objetivo: 'Apurar a Média Final Ponderada ({pesoEscrita}/{pesoDidatica}/{pesoTitulos}) e aplicar os critérios legais de desempate.',
        responsavel: 'Banca Examinadora & Secretaria',
        cronograma: 'Após término da Prova Didática.',
        comoFunciona:
          'Calcula-se a média ponderada. Em caso de empate aplicam-se os critérios do edital. Lavra-se a Ata Final e a Secretaria assina junto da Banca, publicando o resultado.',
        documentos: 'Ata Final, Mapa de Notas Final (CPD), Resultado Assinado.',
        alerta: 'Verificar se a ordem dos critérios de desempate respeita exatamente a redação do {edital}.',
      },
      itens: [
        { id: 'rf1', titulo: 'Calcular as médias finais ponderadas no CPD e gerar o Mapa Final do Concurso', detalhe: 'Pesos: Escrita {pesoEscrita}, Didática {pesoDidatica}, Títulos {pesoTitulos}.', papel: 'Secretaria', concluido: false },
        { id: 'rf2', titulo: 'Aplicar critérios legais de desempate e lavrar a Ata Final do Processo Seletivo', detalhe: 'Conferir habilitação (>= 7,00).', papel: 'Banca', concluido: false },
        { id: 'rf3', titulo: 'Assinar a Ata Final junto com a Banca e publicar o resultado final nos canais oficiais', detalhe: 'Disponibilizar cópia na página e enviar ao SEI.', papel: 'Secretaria', concluido: false },
      ],
    },
    {
      id: 'encerramento',
      ordem: 8,
      titulo: '8. Encerramento, SEI & CPD',
      subtitulo: 'Digitalização SEI e Arquivamento Físico',
      descricao: 'Digitalização integral, organização cronológica do SEI {sei}, remessa DGLD/CPD e lacre físico.',
      explainer: {
        objetivo: 'Concluir a instrução do Processo SEI para homologação e lacrar o acervo físico na custódia do SSN.',
        responsavel: 'Chefia do SSN & Secretaria',
        cronograma: 'Imediatamente após a divulgação do resultado final.',
        comoFunciona:
          'A Secretaria digitaliza o acervo, a Chefia organiza a árvore do SEI em ordem cronológica estrita e emite Despacho. A Chefia tramita à DGLD/CPD para homologação.',
        documentos: 'Despacho da Chefia no SEI, Termo de Encerramento, Caixa-Arquivo Lacrada.',
        alerta: 'Nenhum documento físico pode ser descartado. A Caixa-Arquivo permanece sob responsabilidade do SSN.',
      },
      itens: [
        { id: 'ec1', titulo: 'Digitalizar integralmente todas as folhas de prova, listas de presença e formulários em PDF', detalhe: 'Conferir legibilidade antes de subir ao SEI/Drive.', papel: 'Secretaria', concluido: false },
        { id: 'ec2', titulo: 'Organizar a árvore do Processo SEI em estrita ordem cronológica e emitir o Despacho da Chefia', detalhe: 'Instrução processual no SEI {sei}.', papel: 'Chefia', concluido: false },
        { id: 'ec3', titulo: 'Tramitar Processo SEI para a DGLD/CPD solicitando publicação da Homologação no DOU', detalhe: 'Registrar tramitação no módulo SEI.', papel: 'Chefia', concluido: false },
        { id: 'ec4', titulo: 'Acondicionar, lacrar e etiquetar a Caixa-Arquivo na custódia física do SSN', detalhe: 'Lacre definitivo em arquivo departamental.', papel: 'Secretaria', concluido: false },
      ],
    },
  ];
}

export function createDefaultConcursoCertame(): ConcursoCertame {
  return {
    id: 'CERT-86-2026',
    edital: 'Edital nº 86/2026',
    processoSei: '23069.162706/2026-12',
    modalidade: 'substituto',
    area: 'Serviço Social, Fundamentos e Política Social',
    unidade: 'Departamento de Serviço Social de Niterói (SSN/ESS)',
    datasPeriodo: 'A definir no cronograma do Edital',
    localGeral: 'Bloco E — Escola de Serviço Social (Campus Gragoatá / UFF)',
    salaEscrita: 'Sala 207 / Bloco E',
    salaDidatica: 'Sala 303 / Bloco E',
    salaBanca: 'Sala 516 / Chefia SSN',
    emailSsn: 'ssn.ess@id.uff.br',
    emailCpd: 'cpd@id.uff.br',
    vagas: 1,
    pesoPe: 4,
    pesoDi: 3,
    pesoTi: 3,
    pesoTiG1: 4,
    pesoTiG2: 3,
    pesoTiG3: 2,
    pesoTiG4: 1,
    parametersConfirmed: true,
    noOccurrences: false,
    fases: createConcursoFasesTemplate(),
    candidatos: [
      { id: 'CAND-1', nome: 'Candidato(a) Inscrito(a) 01', inscricao: '2026-001', nPe: 8.2, nDi: 8.5, nTi: 7.8, situacao: 'Presente' },
      { id: 'CAND-2', nome: 'Candidato(a) Inscrito(a) 02', inscricao: '2026-002', nPe: 7.4, nDi: 7.6, nTi: 7.1, situacao: 'Presente' },
      { id: 'CAND-3', nome: 'Candidato(a) Inscrito(a) 03', inscricao: '2026-003', nPe: 6.1, nDi: 6.8, nTi: 6.5, situacao: 'Presente' },
    ],
    barema: [
      { candidatoId: 'CAND-1', g1: 3.5, g2: 2.2, g3: 1.4, g4: 0.7 },
      { candidatoId: 'CAND-2', g1: 3.0, g2: 1.9, g3: 1.5, g4: 0.7 },
      { candidatoId: 'CAND-3', g1: 2.8, g2: 1.7, g3: 1.2, g4: 0.8 },
    ],
    ocorrencias: [],
    atualizadoEm: '2026-12-01',
  };
}

// ---------------------------------------------------------------------------
// 9. Registro Oficial dos 13 Projetos Google Apps Script Internalizados
// ---------------------------------------------------------------------------

export const APPS_SCRIPT_REGISTRY: AppsScriptEndpointRegistro[] = [
  {
    id: 'AS-01',
    nome: 'Painel de Planejamento SSN',
    modulo: 'planejamento',
    escopo: 'Grade horária, ensalamento, fila de optativas, afastamentos e docs',
    execUrl: 'https://script.google.com/a/macros/id.uff.br/s/AKfycbzWrJpNp0e2QtSLN6UI-Ckg_nTNcmpTrErDLVozKv2gBK662AMRxs7nBGnbfsE2cE1N/exec',
    sheetIdKey: 'filaId',
    sheetIdValor: '1L_toe7u8uQ0WOJdlBlW0a7rjc1Z-WFXhlG0T5X3ABOo',
    relatedSheetKeys: ['baseId', 'filaId', 'afastId', 'cadId', 'quadroDocId', 'ensalamentoDocId'],
  },
  {
    id: 'AS-02',
    nome: 'Acompanhamento SEI SSN',
    modulo: 'sei-scdp',
    escopo: 'Tramitação SEI, vista SSN, ciência da chefia e comparador de caixa',
    execUrl: 'https://script.google.com/macros/s/AKfycbwTTWizk4SbZvzvsW3gsxb_-AkU1GGgmaVIgGrvcJ_peDOf7L0nsEF3mLVQ0UBXzA4/exec',
    sheetIdKey: 'seiId',
    sheetIdValor: '1ZkVB2lGLsLEbOmERer8ip3nD2lKIKAph6663fzHErao',
  },
  {
    id: 'AS-03',
    nome: 'Controle SCDP',
    modulo: 'sei-scdp',
    escopo: 'PCDPs, prorrogações, férias e prazos de prestação de contas',
    execUrl: 'https://script.google.com/macros/s/AKfycbxhf9zwpyozMSjp7g2S6rK3s1N3rzAhBaZYnPCHVvpBuWANMMcKdn7TlUfpuG8D9to/exec',
    sheetIdKey: 'scdpId',
  },
  {
    id: 'AS-04',
    nome: 'Controle de Publicações de DTSs e Comissões',
    modulo: 'dts',
    escopo: 'Determinações de Serviço, membros não docentes e controle de publicação',
    execUrl: 'https://script.google.com/a/macros/id.uff.br/s/AKfycbyDJFk9hfyC7jpjhzvYgZH53a7DhB46oU7gFu3yo3PyRsvdEeG1yerLJ88U9u0Ey0Tc/exec',
    sheetIdKey: 'dtsId',
    sheetIdValor: '1yNzfSDtzsNpm_nbnROa1Fh2EGlbrzop-Pu_z78PFK0M',
  },
  {
    id: 'AS-05',
    nome: 'Controle de Ementas',
    modulo: 'colegiado',
    escopo: 'Acompanhamento semestral por turma/docente e replicação',
    execUrl: 'https://script.google.com/macros/s/AKfycbz1D8Mnath8Wm7Vcz__thArFCmn3X3BtuwxmKOo9Rf0hQ42Hb-XuDtGN_mEvZOebk0/exec',
    sheetIdKey: 'ementasId',
  },
  {
    id: 'AS-06',
    nome: 'Livro de Presenças em Plenária Departamental',
    modulo: 'plenarias',
    escopo: 'Quórum de efetivos/substitutos, justificativas e ranking anual',
    execUrl: 'https://script.google.com/a/macros/id.uff.br/s/AKfycby-VIr76aDGJhnvKyGLqvQrTcA-nwLrJHCREwcHybuI-uto2XEI0NOrm7YN14ddgyA/exec',
    sheetIdKey: 'plenariasId',
  },
  {
    id: 'AS-07',
    nome: 'Acompanhamento Funcional — Promoção/Progressão',
    modulo: 'colegiado',
    escopo: 'Interstícios MM/AAAA, categorias docentes e vencimentos',
    execUrl: 'https://script.google.com/macros/s/AKfycbz480BkE8YNXIRKhUxm0VmKl7Rf5mtpxrZxgKCeR4U8_pNd-DyQRxSSbG9-CesxMHA/exec',
    sheetIdKey: 'funcionalId',
  },
  {
    id: 'AS-08',
    nome: 'Formulário de Planejamento Docente',
    modulo: 'mapa-form',
    escopo: 'Coleta semestral de disciplinas, optativas, pesquisa e extensão',
    execUrl: 'https://script.google.com/macros/s/AKfycbzjlIP-6zA95m1himIWUD-W1KZ8y3ZIr_P40Xg4IHxvl7Q4086JQMaxt0f9R9A4bfs/exec',
    sheetIdKey: 'mapaId',
    sheetIdValor: '1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE',
  },
  {
    id: 'AS-09',
    nome: 'Gerador de Documentos Oficiais e Publicações SSN',
    modulo: 'gedoc',
    escopo: '18 espécies documentais, auditoria IN 26/2022 e exportação Google Docs',
    execUrl: 'https://script.google.com/a/macros/id.uff.br/s/AKfycbyCOk-xYLGXGnl0q-3amyGBhLhv7gDxKv9hm08sUnLVOTmHeCr8cqqy5tlMJtP9gmk/exec',
    sheetIdKey: 'gedocFolderId',
    sheetIdValor: '1HUBL85oFy42xMG6bPIOtekTgBevlgtde',
    relatedSheetKeys: ['gedocFolderId', 'gedocDocentesId'],
  },
  {
    id: 'AS-10',
    nome: 'Checklist/Manual de Concursos e Seleções Docentes',
    modulo: 'concursos',
    escopo: 'Multi-certame, cálculo ponderado, barema 4/3/2/1 e ocorrências',
    execUrl: 'https://script.google.com/a/macros/id.uff.br/s/AKfycbyazuoYa6eDacIIAhxhrxvH0c9HbrXyZJJ3btB6oIQqXGE9q42JdOMLj8KSuOZG6G0/exec',
  },
  {
    id: 'AS-11',
    nome: 'Gestão Patrimonial Integrada',
    modulo: 'patrimonio',
    escopo: 'Tombamentos por sala ESS, estado de conservação e pedidos anuais',
    execUrl: 'https://script.google.com/a/macros/id.uff.br/s/AKfycbwHdaQ5iXTI6ty717XfILHQAd46l96bqrIR5-v9tu5KxBRko-cU26pp-OhT9h-aOEQ_/exec',
    sheetIdKey: 'patrimonioId',
    sheetIdValor: '1DqvNgN4SHF_abwd2ETOemfVorjDrcRaC57nz5knPj_Q',
  },
  {
    id: 'AS-12',
    nome: 'Preparação para Plenárias',
    modulo: 'plenarias',
    escopo: 'Pastas automáticas no Drive, upload de pareceres e convocações',
    execUrl: 'https://script.google.com/a/macros/id.uff.br/s/AKfycbwWWph7k-YFvtm_f2XK7_IOwXm7QsFHsiREQtABOBSprTsUbYe4neLsgekLmlZvSHA/exec',
    sheetIdKey: 'plenariasFolderId',
    sheetIdValor: '1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB',
    relatedSheetKeys: ['plenariasFolderId', 'plenariasId'],
  },
  {
    id: 'AS-13',
    nome: 'Mapa de Produção Docente (?page=dashboard)',
    modulo: 'mapa-form',
    escopo: 'Dashboards gerenciais, comparação entre semestres e auditoria',
    execUrl: 'https://script.google.com/a/macros/id.uff.br/s/AKfycbzjlIP-6zA95m1himIWUD-W1KZ8y3ZIr_P40Xg4IHxvl7Q4086JQMaxt0f9R9A4bfs/exec?page=dashboard',
    sheetIdKey: 'mapaId',
    sheetIdValor: '1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE',
  },
];

export function formatDtsArchiveFilename(
  numero: string,
  dataIso: string,
  assunto: string
): string {
  const parts = String(numero || '')
    .trim()
    .split('/');
  const rawNum = (parts[0] || '01').replace(/\D/g, '').replace(/^0+(?=\d)/, '') || '1';
  const year =
    (parts[1] && parts[1].replace(/\D/g, '').slice(0, 4)) ||
    String(dataIso || new Date().toISOString().slice(0, 10)).slice(0, 4) ||
    String(new Date().getFullYear());
  const slug = String(assunto || 'Determinacao_de_Servico')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'Determinacao_de_Servico';
  return `DTS_${rawNum}_${year}_${slug}.html`;
}

export function buildPatrimonioReplicationBens(
  bens: PatrimonioBem[],
  targetYear: string
): { nextBens: PatrimonioBem[]; atualizados: number } {
  const cleanBens = sanitizePatrimonioBens(bens);
  if (cleanBens.length === 0) return { nextBens: cleanBens, atualizados: 0 };
  const tag = `[Inventário ${targetYear}]`;
  const nextBens = cleanBens.map((b) => {
    const baseObs = (b.observacao || '').replace(/\[Invent[aá]rio\s+\d{4}\]/gi, '').trim();
    return {
      ...b,
      observacao: baseObs ? `${tag} ${baseObs}` : tag,
    };
  });
  return { nextBens, atualizados: nextBens.length };
}

export function buildPatrimonioReplicationCompras(
  compras: PatrimonioCompra[],
  sourceYear: string,
  targetYear: string
): { nextCompras: PatrimonioCompra[]; adicionadas: number } {
  const src = (compras || []).filter((c) => String(c.ano) === String(sourceYear));
  if (src.length === 0) return { nextCompras: compras || [], adicionadas: 0 };
  const existingKeys = new Set(
    (compras || [])
      .filter((c) => String(c.ano) === String(targetYear))
      .map((c) => chaveNormalizada(c.item))
  );
  const novos: PatrimonioCompra[] = [];
  src.forEach((c, idx) => {
    const k = chaveNormalizada(c.item);
    if (!k || existingKeys.has(k)) return;
    existingKeys.add(k);
    novos.push({
      ...c,
      id: `COMP-${targetYear}-${Date.now()}-${idx + 1}`,
      ano: String(targetYear),
      qtdRecebida: 0,
      statusEntrega: 'Pendente',
      observacao: c.observacao ? `${c.observacao} (Replicado de ${sourceYear})` : `Replicado de ${sourceYear}`,
    });
  });
  return {
    nextCompras: [...novos, ...(compras || [])],
    adicionadas: novos.length,
  };
}

// ---------------------------------------------------------------------------
// 10. Ordenação DTS & Catálogo Padrão de Materiais / Unidades (Patrimônio)
// ---------------------------------------------------------------------------

export function sortDtsRegistros(
  lista: DtsPublicacaoRegistro[],
  sortBy: 'planilha' | 'data_numero' | 'data' | 'numero' = 'planilha',
  sortDir: 'desc' | 'asc' = 'desc'
): DtsPublicacaoRegistro[] {
  const mult = sortDir === 'asc' ? 1 : -1;
  const parseNumeroTuple = (numero?: string, dtsFallback?: string): [number, number] => {
    const clean = String(numero || dtsFallback || '').trim();
    const m = clean.match(/(\d+)\s*\/\s*(\d{4})/);
    if (m) return [Number(m[2]), Number(m[1])];
    const onlyNum = clean.match(/\d+/);
    return [0, onlyNum ? Number(onlyNum[0]) : 0];
  };
  const parseDataScore = (dataIso?: string): number => {
    const clean = String(dataIso || '').trim();
    const iso = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return Number(`${iso[1]}${iso[2]}${iso[3]}`);
    const br = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (br) return Number(`${br[3]}${br[2]}${br[1]}`);
    return 0;
  };
  const getOrdemPlanilha = (item: DtsPublicacaoRegistro, idx: number): number => {
    if (typeof item.ordemRegistro === 'number' && Number.isFinite(item.ordemRegistro)) {
      return item.ordemRegistro;
    }
    const wsMatch = String(item.id || '').match(/^DTS-WS-(\d+)$/);
    if (wsMatch) return Number(wsMatch[1]);
    return idx + 1;
  };

  const indexed = (lista || []).map((item, idx) => ({
    item,
    ordem: getOrdemPlanilha(item, idx),
  }));

  if (sortBy === 'planilha') {
    return indexed
      .sort((a, b) => (a.ordem - b.ordem) * mult)
      .map((entry) => entry.item);
  }

  return indexed
    .sort((ea, eb) => {
      const a = ea.item;
      const b = eb.item;
      if (sortBy === 'numero') {
        const [ya, na] = parseNumeroTuple(a.numero, a.dts);
        const [yb, nb] = parseNumeroTuple(b.numero, b.dts);
        if (ya !== yb) return (ya - yb) * mult;
        if (na !== nb) return (na - nb) * mult;
        return (parseDataScore(a.data) - parseDataScore(b.data)) * mult;
      }
      if (sortBy === 'data') {
        const da = parseDataScore(a.data);
        const db = parseDataScore(b.data);
        if (da !== db) return (da - db) * mult;
        const [ya, na] = parseNumeroTuple(a.numero, a.dts);
        const [yb, nb] = parseNumeroTuple(b.numero, b.dts);
        if (ya !== yb) return (ya - yb) * mult;
        return (na - nb) * mult;
      }
      // data_numero
      const da = parseDataScore(a.data);
      const db = parseDataScore(b.data);
      if (da !== db) return (da - db) * mult;
      const [ya, na] = parseNumeroTuple(a.numero, a.dts);
      const [yb, nb] = parseNumeroTuple(b.numero, b.dts);
      if (ya !== yb) return (ya - yb) * mult;
      if (na !== nb) return (na - nb) * mult;
      return (ea.ordem - eb.ordem) * mult;
    })
    .map((entry) => entry.item);
}

export interface CandidatoListaParsedItem {
  nome: string;
  inscricao: string;
}

/**
 * Faz o parse de uma listagem colada de candidatos (1 por linha).
 * Suporta:
 * - "86-004\tMaria Silva", "86-004 ; Maria Silva", "86-004 - Maria Silva", "86-004 | Maria Silva"
 * - "Maria Silva ; 86-004", "Maria Silva\t86-004", "Maria Silva, 86-004"
 * - Apenas nomes ("1. Maria Silva" ou "Maria Silva"), gerando inscrição sequencial automática.
 */
export function parseCandidatosEmLista(
  rawText: string,
  existingCount = 0
): CandidatoListaParsedItem[] {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const looksLikeInscricao = (val: string): boolean => {
    const t = val.trim();
    if (!t || /\s/.test(t)) return false;
    return /\d/.test(t) && /^[A-Za-z0-9./_-]+$/.test(t);
  };

  let seq = existingCount;
  const nextAutoInsc = () => {
    seq += 1;
    return `INSC-${seq}`;
  };

  const out: CandidatoListaParsedItem[] = [];
  for (const rawLine of lines) {
    // Ignora possível linha de cabeçalho copiada de planilha
    const normHead = chaveNormalizada(rawLine);
    if (
      (normHead.includes('candidato') || normHead.includes('nome')) &&
      normHead.includes('inscricao') &&
      lines.length > 1
    ) {
      continue;
    }

    // Remove numeração inicial tipo "1. Nome" ou "02) Nome"
    const cleaned = rawLine.replace(/^\s*\d{1,3}\s*[.)]\s+/, '').trim();
    if (!cleaned) continue;

    // Tenta separadores explícitos: TAB, ponto-e-vírgula, pipe, hífen espaçado, ou vírgula (se houver dígitos)
    const explicitMatch =
      cleaned.split(/\t+/) ||
      [];
    let parts = explicitMatch.length >= 2 ? explicitMatch : cleaned.split(/\s*[;|]\s*/);
    if (parts.length < 2) {
      const dashParts = cleaned.split(/\s+[-–—]\s+/);
      if (dashParts.length >= 2) parts = dashParts;
    }
    if (parts.length < 2 && cleaned.includes(',')) {
      const commaParts = cleaned.split(/\s*,\s*/);
      if (
        commaParts.length === 2 &&
        (looksLikeInscricao(commaParts[0]) || looksLikeInscricao(commaParts[1]))
      ) {
        parts = commaParts;
      }
    }

    if (parts.length >= 2) {
      const p0 = parts[0].trim();
      const p1 = parts.slice(1).join(' - ').trim();
      if (looksLikeInscricao(p0) && p1) {
        out.push({ nome: p1, inscricao: p0 });
        continue;
      }
      if (looksLikeInscricao(p1) && p0) {
        out.push({ nome: p0, inscricao: p1 });
        continue;
      }
    }

    // Caso 2 tokens onde o primeiro ou o último é inscrição separada por espaço (ex.: "2026004 Maria Silva")
    const spaceMatch = cleaned.match(/^([A-Za-z0-9./_-]*\d[A-Za-z0-9./_-]*)\s+(.+)$/);
    if (spaceMatch && looksLikeInscricao(spaceMatch[1]) && /[A-Za-zÀ-ÿ]/.test(spaceMatch[2])) {
      out.push({ nome: spaceMatch[2].trim(), inscricao: spaceMatch[1].trim() });
      continue;
    }

    out.push({ nome: cleaned, inscricao: nextAutoInsc() });
  }

  return out;
}

export const PATRIMONIO_UNIDADES_OFICIAIS = ['Unidade', 'Caixa/Pacote'] as const;

export const PATRIMONIO_MATERIAIS_PADRAO: string[] = [
  'Álcool em gel 70% (500ml)',
  'Apagador para quadro branco',
  'Borracha branca macia',
  'Caderno / Bloco de notas institucional',
  'Café em pó (500g)',
  'Caixa arquivo em polionda (Ofício)',
  'Caneta esferográfica azul',
  'Caneta esferográfica preta',
  'Caneta esferográfica vermelha',
  'Clipes metálicos nº 2/0',
  'Copo descartável 200ml (cento)',
  'Corretivo líquido / fita',
  'Envelope pardo A4 / Ofício',
  'Etiqueta adesiva para caixa-arquivo',
  'Extrator de grampos metálico',
  'Filtro de linha / Régua 6 tomadas',
  'Grampeador de mesa 26/6',
  'Grampo 26/6 galvanizado',
  'Lápis preto nº 2',
  'Marca-texto fluorescente',
  'Marcador para quadro branco (Azul)',
  'Marcador para quadro branco (Preto)',
  'Marcador para quadro branco (Vermelho)',
  'Papel A4 branco (Resma 500 folhas)',
  'Pasta L transparente A4',
  'Pasta suspensa com visor',
  'Pilha alcalina AA',
  'Pilha alcalina AAA',
  'Post-it / Bloco autoadesivo',
  'Prancheta acrílica / MDF A4',
  'Régua acrílica 30cm',
  'Tesoura multiuso',
  'Toner / Cartucho para impressora',
];


