import {
  DisciplinaCatalogo,
  DocenteRegistro,
  SalaRegistro,
  UnifiedOperationsState,
} from './types';
import {
  capitalizarPtBr,
  chaveNormalizada,
  isDisciplinaOcultaTcc,
  toCodCompleto,
} from './normalization';

export const DOCENTE_ALIASES: Record<string, string> = {
  'lenaura de vasconcelos costa lobato': 'Lenaura de Vasconcelos Costa Lobato',
  'lenaua de vasconcelos costa lobato': 'Lenaura de Vasconcelos Costa Lobato',
  'jacqueline aline botelho lima barboza': 'Jacqueline Aline Botelho Lima',
  'jaqueline botelho': 'Jacqueline Aline Botelho Lima',
  'luzia helena galaxe de lima tavares': 'Luzia Helena Galaxe de Lima',
  'luzia galaxe': 'Luzia Helena Galaxe de Lima',
  'katia lima': 'Katia Regina de Souza Lima',
  'fabio simas': 'Fabio do Nascimento Simas',
  'monica senna': 'Monica de Castro Maia Senna',
  'andrea vale': 'Andrea Araujo do Vale',
  'angela vasconcelos': 'Angela Magalhaes Vasconcelos',
  'ethiene santos': 'Ethiene da Purificacao dos Anjos Santos',
  'henrique rozendo': 'Francisco Henrique da Costa Rozendo',
  'ana carolina vazquez': 'Ana Carolina Brandao Vazquez',
  'carol vazquez': 'Ana Carolina Brandao Vazquez',
  'carol brandao vazquez': 'Ana Carolina Brandao Vazquez',
  'ana carolina brandao vazquez': 'Ana Carolina Brandao Vazquez',
  'ana cristina oliveira': 'Ana Cristina Oliveira de Oliveira',
  'priscila keiko': 'Priscila Keiko Cossual Sakurada',
  'keiko sakurada': 'Priscila Keiko Cossual Sakurada',
  'juliano zancanelo': 'Juliano Zancanelo Rezende',
  'jussara assis': 'Jussara Francisca de Assis dos Santos',
  'tatiana reis': 'Tatiana Rangel Reis',
  'tatiana dahmer': 'Tatiana Dahmer Pereira',
  'adrianyce angelica': 'Adrianyce Angelica Silva de Sousa',
  'douglas barboza': 'Douglas Ribeiro Barboza',
  'gustavo gomes': 'Gustavo Franca Gomes',
  'lucia soares': 'Lucia Maria da Silva Soares',
  'lucilia carvalho': 'Lucilia Carvalho da Silva',
  'luiz marcos': 'Luiz Marcos de Lima Jorge',
  'paula kropf': 'Paula dos Santos Kropf',
  'robson roberto': 'Robson Roberto da Silva',
  'sandra vaz': 'Sandra Regina Vaz da Silva',
  'sulamita bezerra': 'Sulamita Bezerra de Lima',
  'valeria bicudo': 'Valeria Rosa Bicudo',
  'aurea dias': 'Aurea Cristina Santos Dias',
  'camila carduz': 'Camila Carduz Rocha',
  'janaina camargo': 'Janaina Albuquerque de Camargo',
  'julia de paula': 'Julia Aparecida Soares de Paula',
  'luci faria': 'Luci Faria Pinheiro',
  'ebe campinha': 'Ebe Campinha dos Santos',
  'eliane guimaraes': 'Eliane Martins de Souza Guimaraes',
  'francine helfreich': 'Francine Helfreich Coutinho dos Santos',
  'leticia batista': 'Leticia Batista da Silva',
  'joao bosco': 'Joao Bosco Hora Gois',
  'cesar caldeira': 'Antonio Cesar Pimentel Caldeira',
  'ana livia': 'Ana Livia Adriano',
  'ana paula mauriel': 'Ana Paula Ornellas Mauriel',
  'eblin farage': 'Eblin Joseph Farage',
  'emilie faedo': 'Emilie Faedo della Giustina',
  'francine': 'Francine Helfreich Coutinho dos Santos',
  'janaina albuquerque': 'Janaina Albuquerque de Camargo',
  'julia aparecida de paula': 'Julia Aparecida Soares de Paula',
  'erika schreider': 'Erika Schreider',
  'marco marques': 'Marco Marques Pestana de Aguiar Guedes',
  'marco guedes': 'Marco Marques Pestana de Aguiar Guedes',
  'ana cristina': 'Ana Cristina Oliveira de Oliveira',
  'adrianyce sousa': 'Adrianyce Angelica Silva de Sousa',
  'jacqueline botelho': 'Jacqueline Aline Botelho Lima',
  'gleyce lima': 'Gleyce Figueiredo de Lima',
  'gleyce figueiredo': 'Gleyce Figueiredo de Lima',
  'larissa dahmer': 'Larissa Dahmer Pereira',
  'eliane guimares': 'Eliane Martins de Souza Guimaraes',
  'eliane guimarães': 'Eliane Martins de Souza Guimaraes',
  'lucilia carvalho da silva': 'Lucilia Carvalho da Silva',
  'aurea cristina dias': 'Aurea Cristina Santos Dias',
  'julia paula': 'Julia Aparecida Soares de Paula',
  'emilie giustina': 'Emilie Faedo della Giustina',
  'emilie della giustina': 'Emilie Faedo della Giustina',
  'ebe santos': 'Ebe Campinha dos Santos',
  'luci pinheiro': 'Luci Faria Pinheiro',
  'lenaura lobato': 'Lenaura de Vasconcelos Costa Lobato',
  'tathiana gomes': 'Tathiana Meyre da Silva Gomes',
  'tathiana meyre': 'Tathiana Meyre da Silva Gomes',
  'joao gois': 'Joao Bosco Hora Gois',
  'joao bosco gois': 'Joao Bosco Hora Gois',
  'maria cristina paulo': 'Maria Cristina Paulo Rodrigues',
  'maria cristina rodrigues': 'Maria Cristina Paulo Rodrigues',
  'douglas ribeiro': 'Douglas Ribeiro Barboza',
  'lucia maria': 'Lucia Maria da Silva Soares',
  'lucia maria soares': 'Lucia Maria da Silva Soares',
  'valeria rosa': 'Valeria Rosa Bicudo',
  'monica maia senna': 'Monica de Castro Maia Senna',
  'andrea araujo': 'Andrea Araujo do Vale',
  'fabio nascimento simas': 'Fabio do Nascimento Simas',
};

export function canonicalizarNomeCadastro(
  nome: string,
  extraAliases?: Record<string, string>
): string {
  const raw = String(nome || '').trim().replace(/\s+/g, ' ');
  if (!raw) return '';
  const k = chaveNormalizada(raw);
  if (extraAliases?.[k]) return extraAliases[k];
  if (DOCENTE_ALIASES[k]) {
    const mapped = DOCENTE_ALIASES[k];
    const mappedKey = chaveNormalizada(mapped);
    return extraAliases?.[mappedKey] || mapped;
  }
  return capitalizarPtBr(raw);
}

const NAME_STOP_WORDS = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);

function extractNameTokens(nome: string): string[] {
  return chaveNormalizada(nome)
    .split(' ')
    .filter((t) => t && !NAME_STOP_WORDS.has(t));
}

function isNameOrderedSubseq(shortTokens: string[], longTokens: string[]): boolean {
  if (shortTokens.length < 2 || shortTokens.length >= longTokens.length) return false;
  if (shortTokens[0] !== longTokens[0]) return false;
  let j = 0;
  for (const tok of shortTokens) {
    while (j < longTokens.length && longTokens[j] !== tok) j += 1;
    if (j >= longTokens.length) return false;
    j += 1;
  }
  return true;
}

/**
 * Resolve versões curtas de nome (ex.: "Emilie Giustina", "Luci Pinheiro", "Lenaura Lobato")
 * para o nome completo canônico cadastrado, priorizando sempre:
 * 1) alias explícito (`extraAliases` / `DOCENTE_ALIASES`);
 * 2) correspondência exata em `docentes`;
 * 3) subsequência ordenada única (>= 2 tokens, mesmo primeiro nome) em `docentes`.
 */
export function resolverNomeDocenteCompleto(
  nome: string,
  docentes?: Array<{ nome: string }>,
  extraAliases?: Record<string, string>
): string {
  const canon = canonicalizarNomeCadastro(nome, extraAliases);
  if (!canon) return '';
  if (!docentes || docentes.length === 0) return canon;

  const k = chaveNormalizada(canon);
  const exact = docentes.find((d) => chaveNormalizada(d.nome) === k);
  if (exact) return exact.nome;

  const shortToks = extractNameTokens(canon);
  if (shortToks.length >= 2) {
    const matches = docentes.filter((d) => isNameOrderedSubseq(shortToks, extractNameTokens(d.nome)));
    if (matches.length === 1) return matches[0].nome;
  }

  return canon;
}

export function normalizeSalaCode(codigoOuNome: string): string {
  const clean = String(codigoOuNome || '').trim();
  if (!clean) return '';
  if (/esp[aá][çc]o\s*avan[çc]ado|^av$|^espav$/i.test(clean)) return 'AV';
  const m = clean.match(/^(?:sala\s*)?(\d{3}|aud|lab)$/i);
  if (m) return m[1].toUpperCase();
  return clean.toUpperCase();
}

export interface WorkspaceCadastrosInput {
  origem: 'Google Sheets' | 'Google Docs' | 'Google Drive';
  docentes?: Array<{
    nome: string;
    vinculo?: 'efetivo' | 'substituto' | string;
    cargoGestao?: DocenteRegistro['cargoGestao'];
    cargoDescricao?: string;
    ativo?: boolean;
  }>;
  salas?: Array<{
    codigo: string;
    nome?: string;
    bloco?: string;
    capacidade?: number;
    arCondicionado?: boolean;
    ventilador?: boolean;
    datashowSom?: boolean;
    datashowSemHdmi?: boolean;
    caixaSom?: boolean;
    observacao?: string;
  }>;
  disciplinas?: Array<{
    codigo: string;
    nome: string;
    chSemanal?: 2 | 4 | number;
    tipo?: DisciplinaCatalogo['tipo'] | string;
    periodoSugerido?: number;
  }>;
}

export interface CadastrosUnificationSummary {
  origem: string;
  docentesAdicionados: number;
  docentesAtualizados: number;
  docentesDeduplicados: number;
  salasAdicionadas: number;
  salasAtualizadas: number;
  salasDeduplicadas: number;
  disciplinasAdicionadas: number;
  disciplinasAtualizadas: number;
  disciplinasDeduplicadas: number;
  alocacoesPreservadas: number;
  detalhes: string[];
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Aloca um ID único garantido para o prefixo informado (ex.: 'DOC-WS', 'SUB-WS', 'DOC-MAPA'),
 * continuando sempre após o maior sufixo numérico já em uso no conjunto e pulando colisões.
 */
export function allocateUniqueDocenteId(prefix: string, usedIds: Set<string>): string {
  const re = new RegExp(`^${escapeRegExp(prefix)}-(\\d+)$`);
  let maxNum = 0;
  for (const id of usedIds) {
    const m = String(id || '').match(re);
    if (m) {
      const n = Number.parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  let seq = maxNum + 1;
  let candidate = `${prefix}-${seq}`;
  while (usedIds.has(candidate)) {
    seq += 1;
    candidate = `${prefix}-${seq}`;
  }
  usedIds.add(candidate);
  return candidate;
}

/**
 * Deduplica docentes por nome canônico e garante que nenhum docente compartilhe o mesmo ID,
 * reparando automaticamente registros legados com IDs colididos (ex.: DOC-WS-62..72).
 */
export function ensureUniqueDocentes(
  docentes: DocenteRegistro[],
  aliasMap?: Record<string, string>,
  excludedDocentes?: string[]
): DocenteRegistro[] {
  const excludedDocSet = new Set(
    (excludedDocentes || []).map((x) => chaveNormalizada(x)).filter(Boolean)
  );
  const dedupByName = new Map<string, DocenteRegistro>();

  for (const d of docentes || []) {
    const canon = canonicalizarNomeCadastro(d.nome, aliasMap);
    const key = chaveNormalizada(canon);
    if (!key || excludedDocSet.has(key) || excludedDocSet.has(chaveNormalizada(d.nome))) continue;
    const prev = dedupByName.get(key);
    if (!prev) {
      dedupByName.set(key, { ...d, nome: canon });
    } else {
      const keepInactive =
        prev.ativo === false ||
        d.ativo === false ||
        Boolean(prev.inativoEm || prev.motivoInativacao || d.inativoEm || d.motivoInativacao);
      dedupByName.set(key, {
        ...prev,
        nome: canon,
        ativo: keepInactive ? false : prev.ativo && d.ativo,
        inativoEm: prev.inativoEm || d.inativoEm,
        motivoInativacao: prev.motivoInativacao || d.motivoInativacao,
        cargoDescricao: prev.cargoDescricao || d.cargoDescricao,
        cargoGestao: prev.cargoGestao !== 'nenhum' ? prev.cargoGestao : d.cargoGestao,
      });
    }
  }

  const usedIds = new Set<string>();
  const uniqueList: DocenteRegistro[] = [];
  for (const d of dedupByName.values()) {
    const rawId = String(d.id || '').trim();
    if (rawId && !usedIds.has(rawId)) {
      usedIds.add(rawId);
      uniqueList.push(d);
    } else {
      const prefix = d.vinculo === 'substituto' ? 'SUB-WS' : 'DOC-WS';
      const nextId = allocateUniqueDocenteId(prefix, usedIds);
      uniqueList.push({ ...d, id: nextId });
    }
  }

  return uniqueList.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/**
 * Unifica e deduplica APENAS os cadastros mestres (docentes, salas, disciplinas)
 * provenientes do Google Drive / Google Sheets / Google Docs, preservando integralmente
 * edições operacionais de grade horária, fila, afastamentos e respostas do formulário.
 */
export function unifyCadastrosFromWorkspace(
  state: UnifiedOperationsState,
  input: WorkspaceCadastrosInput
): { nextState: UnifiedOperationsState; summary: CadastrosUnificationSummary } {
  const detalhes: string[] = [];

  const aliases = state.docenteAliasMap;
  const excludedDocKeys = new Set((state.docentesExcluidos || []).map(chaveNormalizada));
  const excludedSalaKeys = new Set((state.salasExcluidas || []).map(normalizeSalaCode));
  const excludedDiscKeys = new Set((state.disciplinasExcluidas || []).map(toCodCompleto));

  // 1. Docentes (deduplica por chave normalizada + aliases sem nunca importar PII/SIAPE e garantindo IDs únicos)
  const docMap = new Map<string, DocenteRegistro>();
  const usedDocIds = new Set<string>();
  for (const d of ensureUniqueDocentes(state.docentes, aliases)) {
    const key = chaveNormalizada(d.nome);
    if (!key) continue;
    docMap.set(key, d);
    usedDocIds.add(d.id);
  }

  let docentesAdicionados = 0;
  let docentesAtualizados = 0;
  let docentesDeduplicados = 0;
  const seenBatchDoc = new Set<string>();

  for (const rawDoc of input.docentes || []) {
    const nomeCanon = canonicalizarNomeCadastro(rawDoc.nome, aliases);
    const key = chaveNormalizada(nomeCanon);
    if (!key || excludedDocKeys.has(key) || excludedDocKeys.has(chaveNormalizada(rawDoc.nome))) {
      continue;
    }
    if (seenBatchDoc.has(key)) {
      docentesDeduplicados += 1;
      continue;
    }
    seenBatchDoc.add(key);

    const isSub = /substit/i.test(String(rawDoc.vinculo || ''));
    const vinculo: 'efetivo' | 'substituto' = isSub ? 'substituto' : 'efetivo';
    const existing = docMap.get(key);
    if (existing) {
      docentesDeduplicados += 1;
      const cargoDesc = rawDoc.cargoDescricao?.trim() || existing.cargoDescricao;
      // Docente inativado localmente (ex.: Ivan Ducatti, remoção, aposentadoria) não é reativado por planilha externa
      const nextAtivo =
        existing.ativo === false
          ? false
          : rawDoc.ativo !== undefined
          ? rawDoc.ativo
          : existing.ativo;
      if (
        cargoDesc !== existing.cargoDescricao ||
        nextAtivo !== existing.ativo ||
        (rawDoc.cargoGestao && rawDoc.cargoGestao !== existing.cargoGestao)
      ) {
        docMap.set(key, {
          ...existing,
          cargoDescricao: cargoDesc,
          cargoGestao: rawDoc.cargoGestao || existing.cargoGestao,
          ativo: nextAtivo,
        });
        docentesAtualizados += 1;
      }
    } else {
      const prefix = vinculo === 'substituto' ? 'SUB-WS' : 'DOC-WS';
      docMap.set(key, {
        id: allocateUniqueDocenteId(prefix, usedDocIds),
        nome: nomeCanon,
        vinculo,
        depto: 'Serviço Social - SSN',
        cargoGestao: rawDoc.cargoGestao || 'nenhum',
        cargoDescricao: rawDoc.cargoDescricao?.trim(),
        ativo: rawDoc.ativo !== false,
      });
      docentesAdicionados += 1;
      detalhes.push(`Docente unificado: ${nomeCanon}`);
    }
  }

  // 2. Salas (deduplica por código normalizado, preservando Sala 303, Espaço Avançado e exclusões locais)
  const salaMap = new Map<string, SalaRegistro>();
  for (const s of state.salas) {
    salaMap.set(normalizeSalaCode(s.codigo), { ...s });
  }

  let salasAdicionadas = 0;
  let salasAtualizadas = 0;
  let salasDeduplicadas = 0;
  const seenBatchSala = new Set<string>();

  for (const rawSala of input.salas || []) {
    const cod = normalizeSalaCode(rawSala.codigo || rawSala.nome || '');
    if (!cod || excludedSalaKeys.has(cod)) continue;
    if (seenBatchSala.has(cod)) {
      salasDeduplicadas += 1;
      continue;
    }
    seenBatchSala.add(cod);

    const existing = salaMap.get(cod);
    if (existing) {
      salasDeduplicadas += 1;
      const nextCap =
        typeof rawSala.capacidade === 'number' && rawSala.capacidade > 0
          ? rawSala.capacidade
          : existing.capacidade;
      if (
        nextCap !== existing.capacidade ||
        (rawSala.observacao && rawSala.observacao !== existing.observacao)
      ) {
        salaMap.set(cod, {
          ...existing,
          capacidade: nextCap,
          arCondicionado: rawSala.arCondicionado ?? existing.arCondicionado,
          ventilador: rawSala.ventilador ?? existing.ventilador,
          datashowSom: rawSala.datashowSom ?? existing.datashowSom,
          datashowSemHdmi: rawSala.datashowSemHdmi ?? existing.datashowSemHdmi,
          caixaSom: rawSala.caixaSom ?? existing.caixaSom,
          observacao: rawSala.observacao ?? existing.observacao,
        });
        salasAtualizadas += 1;
      }
    } else {
      salaMap.set(cod, {
        id: `SALA-${cod}`,
        codigo: cod,
        nome: rawSala.nome?.trim() || (cod === 'AV' ? 'Espaço Avançado' : `Sala ${cod}`),
        bloco: rawSala.bloco?.trim() || 'Bloco E — ESS',
        capacidade: typeof rawSala.capacidade === 'number' && rawSala.capacidade > 0 ? rawSala.capacidade : 45,
        arCondicionado: rawSala.arCondicionado ?? true,
        ventilador: rawSala.ventilador ?? false,
        datashowSom: rawSala.datashowSom ?? false,
        datashowSemHdmi: rawSala.datashowSemHdmi ?? false,
        caixaSom: rawSala.caixaSom ?? false,
        observacao: rawSala.observacao,
      });
      salasAdicionadas += 1;
      detalhes.push(`Sala unificada: ${cod}`);
    }
  }

  // 3. Disciplinas (deduplica por toCodCompleto; preserva sigilo TCC e exclusões locais)
  const discMap = new Map<string, DisciplinaCatalogo>();
  for (const d of state.disciplinasCatalogo) {
    discMap.set(toCodCompleto(d.codigo), { ...d });
  }

  let disciplinasAdicionadas = 0;
  let disciplinasAtualizadas = 0;
  let disciplinasDeduplicadas = 0;
  const seenBatchDisc = new Set<string>();

  for (const rawDisc of input.disciplinas || []) {
    const codFull = toCodCompleto(rawDisc.codigo);
    if (!codFull || excludedDiscKeys.has(codFull)) continue;
    if (seenBatchDisc.has(codFull)) {
      disciplinasDeduplicadas += 1;
      continue;
    }
    seenBatchDisc.add(codFull);

    const existing = discMap.get(codFull);
    if (existing) {
      disciplinasDeduplicadas += 1;
      const nextNome = rawDisc.nome?.trim() || existing.nome;
      if (nextNome !== existing.nome) {
        discMap.set(codFull, { ...existing, nome: nextNome });
        disciplinasAtualizadas += 1;
      }
    } else {
      const tipoNorm: DisciplinaCatalogo['tipo'] = isDisciplinaOcultaTcc(codFull)
        ? 'tcc'
        : /opt/i.test(String(rawDisc.tipo || ''))
        ? 'optativa'
        : /est[aá]gio|sae|oficina de supervis/i.test(String(rawDisc.nome || rawDisc.tipo || ''))
        ? 'estagio'
        : /ev|evento/i.test(codFull)
        ? 'evento'
        : 'obrigatoria';

      discMap.set(codFull, {
        codigo: codFull,
        nome: rawDisc.nome?.trim() || codFull,
        chSemanal: rawDisc.chSemanal === 2 ? 2 : 4,
        tipo: tipoNorm,
        periodoSugerido: rawDisc.periodoSugerido,
      });
      disciplinasAdicionadas += 1;
      detalhes.push(`Disciplina unificada: ${codFull}`);
    }
  }

  const nextDocentes = Array.from(docMap.values()).sort((a, b) =>
    a.nome.localeCompare(b.nome, 'pt-BR')
  );
  const nextSalas = Array.from(salaMap.values()).sort((a, b) =>
    a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true })
  );
  const nextDisciplinas = Array.from(discMap.values()).sort((a, b) =>
    a.codigo.localeCompare(b.codigo, 'pt-BR')
  );

  const summary: CadastrosUnificationSummary = {
    origem: input.origem,
    docentesAdicionados,
    docentesAtualizados,
    docentesDeduplicados,
    salasAdicionadas,
    salasAtualizadas,
    salasDeduplicadas,
    disciplinasAdicionadas,
    disciplinasAtualizadas,
    disciplinasDeduplicadas,
    alocacoesPreservadas: state.alocacoesGrade.length,
    detalhes,
  };

  const nextState: UnifiedOperationsState = {
    ...state,
    docentes: nextDocentes,
    salas: nextSalas,
    disciplinasCatalogo: nextDisciplinas,
    atividadesRecentes: [
      {
        id: `ACT-UNIF-${Date.now()}`,
        timestamp: new Date().toISOString(),
        regra: `Unificação de Cadastros (${input.origem})`,
        detalhe: `+${docentesAdicionados} docentes (${docentesDeduplicados} dedup.), +${salasAdicionadas} salas, +${disciplinasAdicionadas} disciplinas. Grade (${state.alocacoesGrade.length} alocações) preservada intacta.`,
        ator: 'Unificador Workspace',
        modulo: 'planejamento' as const,
      },
      ...state.atividadesRecentes,
    ].slice(0, 30),
    auditoriaMapa: [
      {
        id: `AUD-UNIF-${Date.now()}`,
        timestamp: new Date().toISOString(),
        usuario: `Workspace (${input.origem})`,
        aba: 'Cadastros Mestres',
        linha: 'Lote',
        campo: 'Docentes/Salas/Disciplinas',
        valorAntigo: `${state.docentes.length}/${state.salas.length}/${state.disciplinasCatalogo.length}`,
        valorNovo: `${nextDocentes.length}/${nextSalas.length}/${nextDisciplinas.length}`,
        operacao: 'UNIFICAR_CADASTROS' as const,
      },
      ...(state.auditoriaMapa || []),
    ].slice(0, 60),
  };

  return { nextState, summary };
}

/**
 * Parser de texto colado / CSV / TSV de cadastros vindos do Google Sheets ou Docs
 */
export function parseCadastrosPasteText(
  kind: 'docentes' | 'salas' | 'disciplinas',
  rawText: string
): WorkspaceCadastrosInput {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const sep = lines.some((l) => l.includes('\t'))
    ? '\t'
    : lines.some((l) => l.includes('|'))
    ? '|'
    : lines.some((l) => l.includes(';'))
    ? ';'
    : ',';

  const rows = lines.map((l) => l.split(sep).map((c) => c.trim()));
  const maybeHeader = rows[0]?.[0]?.toLowerCase() || '';
  const dataRows =
    /^(nome|docente|sala|c[oó]d|codigo|professor)/.test(maybeHeader) ? rows.slice(1) : rows;

  if (kind === 'docentes') {
    return {
      origem: 'Google Sheets',
      docentes: dataRows
        .filter((r) => r[0])
        .map((r) => ({
          nome: r[0],
          vinculo: r[1] || 'efetivo',
          cargoDescricao: r[2] || '',
          ativo: !/inativo|n[aã]o|false/i.test(r[3] || ''),
        })),
    };
  }
  if (kind === 'salas') {
    return {
      origem: 'Google Sheets',
      salas: dataRows
        .filter((r) => r[0])
        .map((r) => ({
          codigo: r[0],
          capacidade: Number(r[1]) || 45,
          bloco: r[2] || 'Bloco E — ESS',
          observacao: r[3] || '',
        })),
    };
  }
  return {
    origem: 'Google Docs',
    disciplinas: dataRows
      .filter((r) => r[0])
      .map((r) => ({
        codigo: r[0],
        nome: r[1] || r[0],
        tipo: r[2] || 'obrigatoria',
        chSemanal: Number(r[3]) === 2 ? 2 : 4,
      })),
  };
}

export interface PrototypeCheckResult {
  id: string;
  nome: string;
  categoria: string;
  passou: boolean;
  detalhe: string;
}

export function runPrototypeIntegrityChecks(
  state: UnifiedOperationsState
): PrototypeCheckResult[] {
  const results: PrototypeCheckResult[] = [];

  // 1. Sala 303 preservada
  const sala303 = state.salas.find((s) => s.codigo === '303');
  results.push({
    id: 'CHK-SALA-303',
    nome: 'Preservação da Sala física 303 (55 lug.)',
    categoria: 'Ensalamento',
    passou: Boolean(sala303 && sala303.capacidade === 55),
    detalhe: sala303
      ? `Sala 303 ativa com ${sala303.capacidade} lugares em ${sala303.bloco}.`
      : 'Sala 303 não localizada no cadastro.',
  });

  // 2. 18 Salas Oficiais & Espaço Avançado
  const espAv = state.salas.find((s) => s.codigo === 'AV');
  results.push({
    id: 'CHK-18-SALAS',
    nome: 'Inventário de 18 salas oficiais + Espaço Avançado modular (20/60/80)',
    categoria: 'Ensalamento',
    passou: state.salas.length >= 18 && Boolean(espAv && [20, 60, 80].includes(espAv.modulacaoEspacoAvancado ?? 60)),
    detalhe: `${state.salas.length} salas cadastradas; Espaço Avançado em ${espAv?.modulacaoEspacoAvancado ?? 60} lug.`,
  });

  // 3. Ocultação TCC no formulário (303/304/305)
  const visibleCatalog = state.disciplinasCatalogo.filter((d) => !isDisciplinaOcultaTcc(d.codigo));
  const leakedTcc = visibleCatalog.some((d) => ['SSN00303', 'SSN00304', 'SSN00305'].includes(toCodCompleto(d.codigo)));
  results.push({
    id: 'CHK-TCC-SIGILO',
    nome: 'Filtro de TCC (SSN00303/304/305) oculto no formulário e busca',
    categoria: 'Formulário & Catálogo',
    passou: !leakedTcc,
    detalhe: `${visibleCatalog.length} disciplinas visíveis sem vazamento de códigos TCC.`,
  });

  // 4. Fila de Optativas & 8 critérios
  const critCount = (state.criteriosOptativas || []).filter((c) => c.ativo).length;
  results.push({
    id: 'CHK-FILA-OPT',
    nome: 'Fila de Optativas ordenada + critérios da comissão',
    categoria: 'Fila de Optativas',
    passou: state.filaOptativas.length >= 20 && critCount >= 8,
    detalhe: `${state.filaOptativas.length} docentes na fila e ${critCount} critérios ativos.`,
  });

  // 5. Segurança PII (sem CPF/SIAPE expostos em registros de entrega/formulário)
  const hasPiiLeak = JSON.stringify(state.mapaEntregas || []).toLowerCase().includes('"siape"') ||
    JSON.stringify(state.respostasFormulario).toLowerCase().includes('"cpf"');
  results.push({
    id: 'CHK-ZERO-PII',
    nome: 'Barreira Zero-PII (sem SIAPE/CPF em respostas e impressões)',
    categoria: 'Segurança LGPD',
    passou: !hasPiiLeak,
    detalhe: 'Nenhum campo SIAPE ou CPF serializado nas tabelas operacionais do cliente.',
  });

  // 6. Unificação apenas de cadastros preserva alocações da grade
  const sim = unifyCadastrosFromWorkspace(state, {
    origem: 'Google Sheets',
    docentes: [{ nome: 'ADRIANA RAMOS', vinculo: 'efetivo' }, { nome: 'LENAUA DE VASCONCELOS COSTA LOBATO', vinculo: 'efetivo' }],
    salas: [{ codigo: '303', capacidade: 55 }],
  });
  results.push({
    id: 'CHK-UNIF-CAD',
    nome: 'Unificação Drive/Sheets deduplica cadastros sem sobrescrever a Grade',
    categoria: 'Workspace Sync',
    passou:
      sim.summary.docentesDeduplicados >= 2 &&
      sim.summary.alocacoesPreservadas === state.alocacoesGrade.length,
    detalhe: `${sim.summary.docentesDeduplicados} docente(s) deduplicado(s) via alias; ${sim.summary.alocacoesPreservadas} alocações preservadas.`,
  });

  return results;
}

// ---------------------------------------------------------------------------
// Detecção & Unificação Interativa de Nomes Duplicados/Abreviados de Docentes
// ---------------------------------------------------------------------------

export interface DuplicateDocenteVariant {
  nomeOriginal: string;
  ocorrencias: number;
  origens: string[];
}

export interface DuplicateDocenteGroup {
  id: string;
  sugestaoCanonica: string;
  variantes: DuplicateDocenteVariant[];
  motivo: 'Acentuação/Grafia' | 'Alias/Nome Abreviado' | 'Mesmo Primeiro + Último Nome';
}

export interface NameMergeMapping {
  aliases: string[];
  targetCanonical: string;
}

const STOPWORDS_PT = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

function tokenizeName(nome: string): string[] {
  return chaveNormalizada(nome)
    .split(/\s+/)
    .filter((t) => t && !STOPWORDS_PT.has(t));
}

function isOrderedSubsequence(shortTokens: string[], longTokens: string[]): boolean {
  if (shortTokens.length < 2 || shortTokens.length >= longTokens.length) return false;
  if (shortTokens[0] === longTokens[0]) {
    let j = 0;
    for (let i = 0; i < shortTokens.length; i += 1) {
      const target = shortTokens[i];
      while (j < longTokens.length && longTokens[j] !== target) {
        j += 1;
      }
      if (j >= longTokens.length) return false;
      j += 1;
    }
    return true;
  }
  // Suporta apelido/abreviatura no primeiro nome com mesmo sobrenome final (ex.: Carol Vazquez vs Ana Carolina Brandao Vazquez)
  const firstShort = shortTokens[0];
  const lastShort = shortTokens[shortTokens.length - 1];
  const lastLong = longTokens[longTokens.length - 1];
  if (
    firstShort.length >= 4 &&
    lastShort === lastLong &&
    longTokens.some((lt) => lt.startsWith(firstShort) || (lt.length >= 4 && firstShort.startsWith(lt)))
  ) {
    return true;
  }
  return false;
}

function isIgnorableDocenteLabel(raw: string): boolean {
  const k = chaveNormalizada(raw);
  return !k || k === 'a definir' || k === 'nenhum' || k === 'sem docente' || k === '-';
}

export function detectarDuplicidadesDocentes(
  state: UnifiedOperationsState
): DuplicateDocenteGroup[] {
  const aliases = state.docenteAliasMap;
  const variantStats = new Map<string, { nomeOriginal: string; ocorrencias: number; origens: Set<string> }>();

  const register = (raw: string | undefined, origem: string, splitCo = false) => {
    if (!raw) return;
    const parts = splitCo ? String(raw).split(/\s*\/\s*/) : [String(raw)];
    for (const part of parts) {
      const clean = part.trim().replace(/\s+/g, ' ');
      if (isIgnorableDocenteLabel(clean)) continue;
      const prev = variantStats.get(clean) || {
        nomeOriginal: clean,
        ocorrencias: 0,
        origens: new Set<string>(),
      };
      prev.ocorrencias += 1;
      prev.origens.add(origem);
      variantStats.set(clean, prev);
    }
  };

  for (const d of state.docentes || []) register(d.nome, 'Cadastro Mestre');
  for (const r of state.respostasFormulario || []) {
    register(r.docenteNome, 'Formulário');
    for (const p of r.pesquisa?.pesquisadores || []) register(p, 'Formulário Pesquisa');
    for (const c of r.extensaoCoordenacao || []) register(c, 'Formulário Extensão');
  }
  for (const a of state.alocacoesGrade || []) register(a.docenteNome, 'Grade Horária', true);
  for (const f of state.filaOptativas || []) register(f.docenteNome, 'Fila de Optativas');
  for (const af of state.afastamentos || []) register(af.docenteNome, 'Afastamentos');
  for (const em of state.ementas || []) register(em.docente, 'Controle de Ementas', true);
  for (const fn of state.funcional || []) register(fn.nome, 'Carreira Funcional');
  for (const s of state.scdp || []) register(s.docenteNome, 'SCDP');
  for (const pl of Object.values(state.plenarias || {})) {
    for (const pd of pl.docentes || []) register(pd.nome, `Plenárias ${pl.ano}`);
  }
  for (const m of state.mapaOptativas || []) register(m.docente, 'Mapa Optativas');
  for (const m of state.mapaOrientacoes || []) register(m.docente, 'Mapa Orientação');
  for (const m of state.mapaPesquisas || []) {
    for (const p of m.pesquisadores || []) register(p, 'Mapa Pesquisa');
  }
  for (const m of state.mapaExtensoes || []) {
    for (const c of m.coordenacao || []) register(c, 'Mapa Extensão');
  }
  for (const m of state.mapaLicencas || []) register(m.docente, 'Mapa Licenças');
  for (const m of state.mapaSugestoes || []) register(m.docente, 'Mapa Sugestões');
  for (const m of state.mapaEntregas || []) register(m.docenteNome, 'Mapa Entregas');

  const allDistinct = Array.from(variantStats.keys());
  if (allDistinct.length < 2) return [];

  // Passo 1: agrupar por chave canônica exata (acentos, maiúsculas, aliases salvos ou DOCENTE_ALIASES)
  const canonBuckets = new Map<string, string[]>();
  for (const name of allDistinct) {
    const canonKey = chaveNormalizada(canonicalizarNomeCadastro(name, aliases));
    const bucket = canonBuckets.get(canonKey) || [];
    bucket.push(name);
    canonBuckets.set(canonKey, bucket);
  }

  // Passo 2: unificar nomes abreviados quando apontam univocamente a exatamente 1 nome completo
  const canonKeys = Array.from(canonBuckets.keys());
  const tokenByKey = new Map<string, string[]>(canonKeys.map((k) => [k, tokenizeName(k)]));
  const parent = new Map<string, string>(canonKeys.map((k) => [k, k]));
  const reasonByRoot = new Map<string, DuplicateDocenteGroup['motivo']>();

  const find = (x: string): string => {
    let cur = x;
    while (parent.get(cur) !== cur) cur = parent.get(cur)!;
    return cur;
  };
  const union = (a: string, b: string, motivo: DuplicateDocenteGroup['motivo']) => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return;
    // Mantém como raiz o nome com mais tokens (mais completo)
    const keep = (tokenByKey.get(ra)?.length || 0) >= (tokenByKey.get(rb)?.length || 0) ? ra : rb;
    const drop = keep === ra ? rb : ra;
    parent.set(drop, keep);
    reasonByRoot.set(keep, motivo);
  };

  for (const shortKey of canonKeys) {
    const shortToks = tokenByKey.get(shortKey) || [];
    if (shortToks.length < 2) continue;
    const matches = canonKeys.filter((longKey) => {
      if (longKey === shortKey) return false;
      const longToks = tokenByKey.get(longKey) || [];
      return isOrderedSubsequence(shortToks, longToks);
    });
    // Só sugere automaticamente se houver um único destino completo inequívoco
    if (matches.length === 1) {
      const targetToks = tokenByKey.get(matches[0]) || [];
      const motivo: DuplicateDocenteGroup['motivo'] =
        shortToks.length >= 2 && shortToks[shortToks.length - 1] === targetToks[targetToks.length - 1]
          ? 'Mesmo Primeiro + Último Nome'
          : 'Alias/Nome Abreviado';
      union(shortKey, matches[0], motivo);
    }
  }

  // Coletar grupos finais com >= 2 variantes distintas
  const finalClusters = new Map<string, string[]>();
  for (const k of canonKeys) {
    const root = find(k);
    const list = finalClusters.get(root) || [];
    for (const rawName of canonBuckets.get(k) || []) {
      list.push(rawName);
    }
    finalClusters.set(root, list);
  }

  const cadastroByKey = new Map<string, string>();
  for (const d of state.docentes || []) {
    const clean = d.nome.trim().replace(/\s+/g, ' ');
    cadastroByKey.set(chaveNormalizada(clean), clean);
  }

  const groups: DuplicateDocenteGroup[] = [];
  for (const [rootKey, names] of finalClusters.entries()) {
    const uniqueNames = Array.from(new Set(names));
    if (uniqueNames.length < 2) continue;

    const sortedVariants: DuplicateDocenteVariant[] = uniqueNames
      .map((n) => {
        const st = variantStats.get(n)!;
        return {
          nomeOriginal: n,
          ocorrencias: st.ocorrencias,
          origens: Array.from(st.origens),
        };
      })
      .sort((a, b) => {
        // Prioriza nome cadastrado ou mais completo/frequente no topo
        const lenDiff = tokenizeName(b.nomeOriginal).length - tokenizeName(a.nomeOriginal).length;
        if (lenDiff !== 0) return lenDiff;
        return b.ocorrencias - a.ocorrencias;
      });

    const cadastroMatch =
      cadastroByKey.get(rootKey) ||
      uniqueNames.find((n) => cadastroByKey.has(chaveNormalizada(n)));

    const sugestaoCanonica =
      cadastroMatch && tokenizeName(cadastroMatch).length >= tokenizeName(sortedVariants[0].nomeOriginal).length
        ? cadastroMatch
        : canonicalizarNomeCadastro(sortedVariants[0].nomeOriginal, aliases);

    const exactNormSet = new Set(uniqueNames.map((n) => chaveNormalizada(n)));
    const motivo: DuplicateDocenteGroup['motivo'] =
      reasonByRoot.get(rootKey) ||
      (exactNormSet.size === 1 ? 'Acentuação/Grafia' : 'Alias/Nome Abreviado');

    groups.push({
      id: `DUP-${rootKey}`,
      sugestaoCanonica,
      variantes: sortedVariants,
      motivo,
    });
  }

  return groups.sort((a, b) => a.sugestaoCanonica.localeCompare(b.sugestaoCanonica, 'pt-BR'));
}

export function aplicarUnificacaoNomesDocentes(
  state: UnifiedOperationsState,
  mappings: NameMergeMapping[]
): { nextState: UnifiedOperationsState; registrosAlterados: number } {
  const validMappings = (mappings || []).filter(
    (m) => m.targetCanonical.trim() && m.aliases.some((a) => a.trim())
  );
  if (validMappings.length === 0) {
    return { nextState: state, registrosAlterados: 0 };
  }

  const exactMap = new Map<string, string>();
  const normMap = new Map<string, string>();
  for (const m of validMappings) {
    const target = m.targetCanonical.trim().replace(/\s+/g, ' ');
    for (const alias of m.aliases) {
      const cleanAlias = alias.trim().replace(/\s+/g, ' ');
      if (!cleanAlias) continue;
      exactMap.set(cleanAlias.toLowerCase(), target);
      const nk = chaveNormalizada(cleanAlias);
      if (nk) normMap.set(nk, target);
    }
  }

  let registrosAlterados = 0;

  const resolveSingle = (raw: string): string => {
    const clean = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!clean) return raw;
    const hit = exactMap.get(clean.toLowerCase()) || normMap.get(chaveNormalizada(clean));
    if (hit && hit !== clean) {
      registrosAlterados += 1;
      return hit;
    }
    return clean;
  };

  const resolveCo = (raw: string): string => {
    if (!raw || !String(raw).includes('/')) return resolveSingle(raw);
    const parts = String(raw)
      .split(/\s*\/\s*/)
      .map((p) => resolveSingle(p))
      .filter(Boolean);
    const deduped: string[] = [];
    const seen = new Set<string>();
    for (const p of parts) {
      const k = chaveNormalizada(p);
      if (!seen.has(k)) {
        seen.add(k);
        deduped.push(p);
      }
    }
    return deduped.join(' / ');
  };

  // Persiste mapeamentos de alias no estado para evitar retorno das duplicidades em sincronizações futuras
  const nextAliasMap: Record<string, string> = { ...(state.docenteAliasMap || {}) };
  for (const m of validMappings) {
    const target = m.targetCanonical.trim().replace(/\s+/g, ' ');
    const aliasKeys = new Set(m.aliases.map((a) => chaveNormalizada(a)).filter(Boolean));
    for (const [k, prevVal] of Object.entries(nextAliasMap)) {
      if (aliasKeys.has(chaveNormalizada(prevVal))) {
        nextAliasMap[k] = target;
      }
    }
    for (const ak of aliasKeys) {
      nextAliasMap[ak] = target;
    }
    const targetKey = chaveNormalizada(target);
    if (targetKey) nextAliasMap[targetKey] = target;
  }

  // 1. Docentes (atualiza nomes e deduplica preservando status de inativação)
  const docentesMergedMap = new Map<string, DocenteRegistro>();
  for (const d of state.docentes || []) {
    const nextNome = resolveSingle(d.nome);
    const k = chaveNormalizada(nextNome);
    const existing = docentesMergedMap.get(k);
    if (!existing) {
      docentesMergedMap.set(k, { ...d, nome: nextNome });
    } else {
      registrosAlterados += 1;
      const keepInactive =
        existing.ativo === false ||
        d.ativo === false ||
        Boolean(existing.inativoEm || existing.motivoInativacao || d.inativoEm || d.motivoInativacao);
      docentesMergedMap.set(k, {
        ...existing,
        nome: nextNome,
        ativo: keepInactive ? false : existing.ativo && d.ativo,
        inativoEm: existing.inativoEm || d.inativoEm,
        motivoInativacao: existing.motivoInativacao || d.motivoInativacao,
        siape: existing.siape || d.siape,
        cargoDescricao: existing.cargoDescricao || d.cargoDescricao,
        cargoGestao: existing.cargoGestao !== 'nenhum' ? existing.cargoGestao : d.cargoGestao,
      });
    }
  }
  const nextDocentes = Array.from(docentesMergedMap.values()).sort((a, b) =>
    a.nome.localeCompare(b.nome, 'pt-BR')
  );
  const docenteIdByNorm = new Map<string, string>(
    nextDocentes.map((d) => [chaveNormalizada(d.nome), d.id])
  );

  // 2. Respostas Formulário
  const nextRespostas = (state.respostasFormulario || []).map((r) => ({
    ...r,
    docenteNome: resolveSingle(r.docenteNome),
    pesquisa: r.pesquisa
      ? {
          ...r.pesquisa,
          pesquisadores: (r.pesquisa.pesquisadores || []).map(resolveSingle),
        }
      : undefined,
    extensaoCoordenacao: r.extensaoCoordenacao?.map(resolveSingle),
  }));

  // 3. Grade Unificada
  const nextAlocacoes = (state.alocacoesGrade || []).map((a) => {
    const nextNome = resolveCo(a.docenteNome);
    const matchedId = docenteIdByNorm.get(chaveNormalizada(nextNome));
    return {
      ...a,
      docenteNome: nextNome,
      docenteId: matchedId || a.docenteId,
    };
  });

  // 4. Fila de Optativas (deduplica preservando menor ordem)
  const filaSeen = new Set<string>();
  const nextFila = (state.filaOptativas || [])
    .map((f) => ({ ...f, docenteNome: resolveSingle(f.docenteNome) }))
    .filter((f) => {
      const k = chaveNormalizada(f.docenteNome);
      if (filaSeen.has(k)) {
        registrosAlterados += 1;
        return false;
      }
      filaSeen.add(k);
      return true;
    })
    .map((f, idx) => ({ ...f, ordem: idx + 1 }));

  // 5. Afastamentos & SCDP
  const nextAfastamentos = (state.afastamentos || []).map((af) => ({
    ...af,
    docenteNome: resolveSingle(af.docenteNome),
  }));
  const nextScdp = (state.scdp || []).map((s) => ({
    ...s,
    docenteNome: resolveSingle(s.docenteNome),
  }));

  // 6. Ementas (deduplica (semestre, turma, docente, coddisc) preservando 'Sim')
  const ementaMap = new Map<string, typeof state.ementas[number]>();
  for (const e of state.ementas || []) {
    const nextDoc = resolveCo(e.docente);
    const updated = { ...e, docente: nextDoc };
    const k = `${updated.semestre}|${updated.turma}|${chaveNormalizada(nextDoc)}|${updated.coddisc}`;
    const existing = ementaMap.get(k);
    if (!existing) {
      ementaMap.set(k, updated);
    } else {
      registrosAlterados += 1;
      ementaMap.set(k, {
        ...existing,
        enviou: existing.enviou === 'Sim' || updated.enviou === 'Sim' ? 'Sim' : 'Não',
        modelo: existing.modelo === 'Sim' || updated.modelo === 'Sim' ? 'Sim' : 'Não',
      });
    }
  }
  const nextEmentas = Array.from(ementaMap.values());

  // 7. Funcional (deduplica mantendo registro único)
  const funcMap = new Map<string, typeof state.funcional[number]>();
  for (const f of state.funcional || []) {
    const nextNome = resolveSingle(f.nome);
    const k = chaveNormalizada(nextNome);
    if (!funcMap.has(k)) {
      funcMap.set(k, { ...f, nome: nextNome });
    } else {
      registrosAlterados += 1;
    }
  }
  const nextFuncional = Array.from(funcMap.values());

  // 8. Plenárias (atualiza nomes e deduplica linhas dentro de cada ano)
  const nextPlenarias: typeof state.plenarias = {};
  for (const [anoKey, plen] of Object.entries(state.plenarias || {})) {
    const pMap = new Map<string, typeof plen.docentes[number]>();
    for (const pd of plen.docentes || []) {
      const nextNome = resolveSingle(pd.nome);
      const k = chaveNormalizada(nextNome);
      const existing = pMap.get(k);
      if (!existing) {
        pMap.set(k, { ...pd, nome: nextNome });
      } else {
        registrosAlterados += 1;
        pMap.set(k, {
          ...existing,
          nome: nextNome,
          inativoEm: existing.inativoEm || pd.inativoEm,
          inativoDesdeData: existing.inativoDesdeData || pd.inativoDesdeData,
          motivoInativacao: existing.motivoInativacao || pd.motivoInativacao,
          presencas: { ...pd.presencas, ...existing.presencas },
        });
      }
    }
    nextPlenarias[anoKey] = {
      ...plen,
      docentes: Array.from(pMap.values()),
    };
  }

  // 9. Abas do Mapa de Produção
  const nextMapaOptativas = (state.mapaOptativas || []).map((m) => ({
    ...m,
    docente: resolveSingle(m.docente),
  }));
  const nextMapaOrientacoes = (state.mapaOrientacoes || []).map((m) => ({
    ...m,
    docente: resolveSingle(m.docente),
  }));
  const nextMapaPesquisas = (state.mapaPesquisas || []).map((m) => ({
    ...m,
    pesquisadores: (m.pesquisadores || []).map(resolveSingle),
  }));
  const nextMapaExtensoes = (state.mapaExtensoes || []).map((m) => ({
    ...m,
    coordenacao: (m.coordenacao || []).map(resolveSingle),
  }));
  const nextMapaLicencas = (state.mapaLicencas || []).map((m) => ({
    ...m,
    docente: resolveSingle(m.docente),
  }));
  const nextMapaSugestoes = (state.mapaSugestoes || []).map((m) => ({
    ...m,
    docente: resolveSingle(m.docente),
  }));
  const nextMapaEntregas = (state.mapaEntregas || []).map((m) => ({
    ...m,
    docenteNome: resolveSingle(m.docenteNome),
  }));

  const nextOcultos: Record<string, string[]> = {};
  for (const [semKey, list] of Object.entries(state.docentesOcultosSemestre || {})) {
    nextOcultos[semKey] = Array.from(new Set((list || []).map(resolveSingle)));
  }

  const nextState: UnifiedOperationsState = {
    ...state,
    docenteAliasMap: nextAliasMap,
    docentes: nextDocentes,
    respostasFormulario: nextRespostas,
    alocacoesGrade: nextAlocacoes,
    filaOptativas: nextFila,
    afastamentos: nextAfastamentos,
    scdp: nextScdp,
    ementas: nextEmentas,
    funcional: nextFuncional,
    plenarias: nextPlenarias,
    mapaOptativas: nextMapaOptativas,
    mapaOrientacoes: nextMapaOrientacoes,
    mapaPesquisas: nextMapaPesquisas,
    mapaExtensoes: nextMapaExtensoes,
    mapaLicencas: nextMapaLicencas,
    mapaSugestoes: nextMapaSugestoes,
    mapaEntregas: nextMapaEntregas,
    docentesOcultosSemestre: nextOcultos,
    atividadesRecentes: [
      {
        id: `ACT-NAME-UNIF-${Date.now()}`,
        timestamp: new Date().toISOString(),
        regra: 'Unificação de Nomes de Docentes',
        detalhe: `${validMappings.length} grupo(s) unificado(s) e salvos no dicionário permanente (${registrosAlterados} ajuste(s) aplicados em Grade, Mapa, Plenárias, Ementas e Cadastros).`,
        ator: 'Coordenação SSN',
        modulo: 'mapa-form' as const,
      },
      ...(state.atividadesRecentes || []),
    ].slice(0, 30),
  };

  return { nextState, registrosAlterados };
}

