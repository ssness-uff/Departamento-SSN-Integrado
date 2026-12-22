import {
  DisciplinaCatalogo,
  DocenteRegistro,
  FormRespostaMapa,
  MapaEntregaValidacao,
  MapaExtensaoAcao,
  MapaLicencaRegistro,
  MapaOptativaRegistro,
  MapaOrientacaoRegistro,
  MapaPesquisaProjeto,
  MapaSugestaoRegistro,
  UnifiedOperationsState,
} from './types';
import { chaveNormalizada, isTestRowForSheet, toCodCompleto } from './normalization';
import {
  allocateUniqueDocenteId,
  canonicalizarNomeCadastro,
  ensureUniqueDocentes,
} from './unification';

const MAPA_ABAS_ALIASES: Record<string, string[]> = {
  Identificacao: ['Identificacao', '03_IDENTIFICACAO', 'Identificação'],
  Disciplinas: ['Disciplinas', '04_DISCIPLINAS', 'Disciplinas_Graduacao'],
  Optativas: ['Optativas', '05_OPTATIVAS', 'Interesse_Optativas'],
  Orientacao: ['Orientacao', '06_ORIENTACAO', 'Orientação'],
  Pesquisa: ['Pesquisa', '08_PESQUISA', '08 - PESQUISA', 'Projetos_Pesquisa'],
  Extensao: ['Extensao', '09_EXTENSAO', '09 - EXTENSAO', 'Acoes_Extensao'],
  Licencas: ['Licencas', '11_LICENCAS', 'Programacao_Licenca'],
  Sugestoes: ['Sugestoes', '10_SUGESTOES', '10 - SUGESTOES'],
  Validacoes: ['Validações', '13_VALIDACOES', 'Validacoes'],
  Docentes: ['Docentes', '01_CADASTRO_DOCENTES'],
  DisciplinasCatalogo: ['DisciplinasCatalogo', 'Catalogo_Disciplinas'],
  Semestres: ['Semestres', '00_CONFIG'],
  AlertasConferidos: ['AlertasConferidos'],
};

const COLUNAS_ALIASES: Record<string, string> = {
  nome: 'Docente',
  docentes: 'Docente',
  'nome do docente': 'Docente',
  'nome completo': 'Docente',
  professor: 'Docente',
  'professor(a)': 'Docente',
  docente: 'Docente',
  periodo: 'Semestre',
  'semestre letivo': 'Semestre',
  'semestre referencia': 'Semestre',
  'periodo letivo': 'Semestre',
  'sem.': 'Semestre',
  semestre: 'Semestre',
  codigo: 'Codigo',
  cod: 'Codigo',
  'cod disciplina': 'Codigo',
  disciplina: 'Disciplina',
  turno: 'Turno',
  nucleo: 'Nucleo',
  'nucleo de fundamentacao': 'Nucleo',
  'outro (especificacao)': 'Outro',
  outro: 'Outro',
  'disciplina proposta': 'DisciplinaOptativa',
  'disciplina optativa': 'DisciplinaOptativa',
  confirmado: 'Confirmado',
  'possibilidades de orientacao': 'VagasProximoPeriodo',
  'vagas no proximo periodo': 'VagasProximoPeriodo',
  'vagas proximo periodo': 'VagasProximoPeriodo',
  justificativa: 'Justificativa',
  orientandos: 'OrientandosGraduacao',
  'orientandos (periodo corrente)': 'OrientandosGraduacao',
  'orientandos no periodo corrente': 'OrientandosGraduacao',
  'orientandos graduacao (periodo corrente)': 'OrientandosGraduacao',
  'orientandos pos-graduacao (periodo corrente)': 'OrientandosPosGraduacao',
  'orientandos pos-graduacao': 'OrientandosPosGraduacao',
  'quantidade de orientandos de pos-graduacao no periodo corrente': 'OrientandosPosGraduacao',
  'temas de interesse': 'Temas',
  'temas de pesquisa disponiveis para orientacao de alunos': 'Temas',
  temas: 'Temas',
  'nucleo/grupo': 'NucleoGrupo',
  'nucleo / grupo': 'NucleoGrupo',
  'nucleo de pesquisa': 'NucleoGrupo',
  'grupo de pesquisa': 'NucleoGrupo',
  'pesquisadoras/es': 'Pesquisadores',
  pesquisadoras: 'Pesquisadores',
  'pesquisadores/as': 'Pesquisadores',
  pesquisadores: 'Pesquisadores',
  'docentes externos': 'DocentesExternos',
  docentesexternos: 'DocentesExternos',
  externos: 'DocentesExternos',
  'linha de pesquisa': 'LinhasPesquisa',
  'linhas de pesquisa': 'LinhasPesquisa',
  linhas: 'LinhasPesquisa',
  'possui bolsistas': 'PossuiBolsistas',
  'tipo de bolsa': 'TipoBolsa',
  tipo: 'Tipo',
  ativo: 'Ativo',
  enfase: 'Enfase',
  titulo: 'Titulo',
  'titulo da acao': 'Titulo',
  'acao de extensao': 'Titulo',
  'titulo da acao de extensao': 'Titulo',
  coordenacao: 'Coordenacao',
  'coordenacao / equipe': 'Coordenacao',
  coordenadores: 'Coordenacao',
  coordenador: 'Coordenacao',
  equipe: 'Coordenacao',
  'periodo da acao': 'PeriodoAcao',
  resposta: 'Modalidade',
  'modalidade da licenca': 'Modalidade',
  modalidade: 'Modalidade',
  ano: 'Ano',
  'especificacao (outro)': 'Especificacao',
  especificacao: 'Especificacao',
  sugestao: 'Sugestao',
  sugestoes: 'Sugestao',
  cargo: 'Cargo',
  'cargo (outro)': 'CargoOutro',
  'cargo/funcao': 'CargoFuncao',
  'entrará em licença no próximo semestre?': 'LicencaProxSemestre',
  'entrara em licenca no proximo semestre?': 'LicencaProxSemestre',
  'licenca proximo semestre': 'LicencaProxSemestre',
  'licenca prox. semestre': 'LicencaProxSemestre',
  'substituto - nome': 'SubstitutoNome',
  nivel: 'Nivel',
  timestamp: 'Timestamp',
  datavalidacao: 'DataValidacao',
  chave: 'Chave',
};

const PII_BLOCKED_HEADERS = new Set([
  'siape',
  'email',
  'e-mail',
  'substituto - siape',
  'cress-rj',
  'cress',
  'cpf',
]);

function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeMapaSemestre(raw: string): string {
  const s = String(raw || '').trim().replace(/\//g, '.');
  if (!s) return '';
  const exact = s.match(/^(\d{4})[.\-_\s]?([12])$/);
  if (exact) return `${exact[1]}.${exact[2]}`;
  // Caso o Sheets tenha convertido "2027.1" / "2027.2" em data ISO YYYY-01-01 / YYYY-02-01
  const isoDate = s.match(/^(\d{4})-0?([12])-\d{2}$/);
  if (isoDate) return `${isoDate[1]}.${isoDate[2]}`;
  const inline = s.match(/\b(\d{4})[.\-/]([12])\b/);
  return inline ? `${inline[1]}.${inline[2]}` : s;
}

function normalizeTurnoToForm(
  raw: string
): FormRespostaMapa['disciplinasSelecionadas'][number]['turno'] {
  const n = chaveNormalizada(raw || '');
  if (n.includes('noturn') || n.includes('noit')) return 'Noite';
  if (n.includes('ambas')) return 'Ambas';
  if (n.includes('criterio')) return 'A critério da Comissão de Planejamento';
  return 'Tarde';
}

function normalizeTurnoOptativa(raw: string): MapaOptativaRegistro['turno'] {
  const n = chaveNormalizada(raw || '');
  if (n.includes('noturn') || n.includes('noit')) return 'Noturno';
  if (n.includes('ambas')) return 'Ambas';
  if (n.includes('criterio')) return 'A critério da Comissão de Planejamento';
  return 'Vespertino';
}

function splitListField(raw: string): string[] {
  return String(raw || '')
    .split(/[;\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function cleanDocenteName(raw: string): string {
  return String(raw || '')
    .replace(/\s*\(substituto\/a\)\s*$/i, '')
    .trim();
}

function findMatchingTabKey(rawTabs: Record<string, string[][]>, canon: keyof typeof MAPA_ABAS_ALIASES): string | null {
  const aliases = MAPA_ABAS_ALIASES[canon] || [canon];
  const rawEntries = Object.keys(rawTabs);
  for (const alias of aliases) {
    const aliasNorm = chaveNormalizada(alias);
    const found = rawEntries.find((k) => chaveNormalizada(k) === aliasNorm);
    if (found) return found;
  }
  return null;
}

function matrixToObjectsWithStats(rows: string[][] | undefined): {
  items: Record<string, string>[];
  skippedTestRows: number;
} {
  if (!rows || rows.length < 2) return { items: [], skippedTestRows: 0 };
  const headers = rows[0] || [];
  const mappedHeaders = headers.map((h) => {
    const key = normalizeHeaderKey(h);
    if (PII_BLOCKED_HEADERS.has(key)) return '__BLOCKED_PII__';
    return COLUNAS_ALIASES[key] || String(h || '').trim();
  });

  const out: Record<string, string>[] = [];
  let skippedTestRows = 0;
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i] || [];
    if (row.every((c) => !String(c || '').trim())) continue;
    // Detecta linhas de teste/simulação na matriz bruta antes de descartar colunas PII
    if (isTestRowForSheet(headers, row)) {
      skippedTestRows += 1;
      continue;
    }
    const obj: Record<string, string> = {};
    for (let c = 0; c < mappedHeaders.length; c++) {
      const colName = mappedHeaders[c];
      if (!colName || colName === '__BLOCKED_PII__') continue;
      obj[colName] = String(row[c] ?? '').trim();
    }
    out.push(obj);
  }
  return { items: out, skippedTestRows };
}

export interface MapaSpreadsheetParseSummary {
  patch: Partial<UnifiedOperationsState>;
  counts: {
    respostas: number;
    disciplinas: number;
    optativas: number;
    orientacoes: number;
    pesquisas: number;
    extensoes: number;
    licencas: number;
    sugestoes: number;
    validacoes: number;
    docentes: number;
  };
  skippedTestRows: number;
  semestresDetectados: string[];
  semestreRecomendado?: string;
  abasLidas: string[];
}

export function getMapaSheetTabNamesToFetch(availableTabs: string[]): string[] {
  const selected = new Set<string>();
  const availNorm = new Map<string, string>();
  for (const t of availableTabs) {
    availNorm.set(chaveNormalizada(t), t);
  }
  for (const aliases of Object.values(MAPA_ABAS_ALIASES)) {
    for (const alias of aliases) {
      const realName = availNorm.get(chaveNormalizada(alias));
      if (realName) {
        selected.add(realName);
        break;
      }
    }
  }
  return Array.from(selected);
}

export function parseMapaSpreadsheetTabs(
  rawTabs: Record<string, string[][]>,
  currentState: UnifiedOperationsState
): MapaSpreadsheetParseSummary {
  const abasLidas: string[] = [];
  const hasCanonTab = (canon: keyof typeof MAPA_ABAS_ALIASES): boolean =>
    Boolean(findMatchingTabKey(rawTabs, canon));

  let skippedTestRows = 0;
  const readCanon = (canon: keyof typeof MAPA_ABAS_ALIASES): Record<string, string>[] => {
    const key = findMatchingTabKey(rawTabs, canon);
    if (!key) return [];
    abasLidas.push(key);
    const parsed = matrixToObjectsWithStats(rawTabs[key]);
    skippedTestRows += parsed.skippedTestRows;
    return parsed.items;
  };

  const docRows = readCanon('Docentes');
  const catRows = readCanon('DisciplinasCatalogo');
  const semTabRows = readCanon('Semestres');
  const identRows = readCanon('Identificacao');
  const discRows = readCanon('Disciplinas');
  const optRows = readCanon('Optativas');
  const oriRows = readCanon('Orientacao');
  const pesqRows = readCanon('Pesquisa');
  const extRows = readCanon('Extensao');
  const licRows = readCanon('Licencas');
  const sugRows = readCanon('Sugestoes');
  const valRows = readCanon('Validacoes');
  const alertRows = readCanon('AlertasConferidos');

  const aliases = currentState.docenteAliasMap;
  const excludedDocKeys = new Set(
    (currentState.docentesExcluidos || []).map((x) => chaveNormalizada(x)).filter(Boolean)
  );
  const excludedDiscKeys = new Set(
    (currentState.disciplinasExcluidas || []).map((x) => toCodCompleto(x)).filter(Boolean)
  );

  // Mescla Docentes oficiais da aba Docentes sem expor SIAPE/Email (preservando cargos, exclusões, inativos locais e IDs únicos)
  const docMap = new Map<string, DocenteRegistro>();
  const usedDocIds = new Set<string>();
  for (const d of ensureUniqueDocentes(
    currentState.docentes,
    aliases,
    currentState.docentesExcluidos
  )) {
    const key = chaveNormalizada(d.nome);
    if (!key) continue;
    docMap.set(key, d);
    usedDocIds.add(d.id);
  }
  let docentesSheetCount = 0;
  for (const r of docRows) {
    const rawName = cleanDocenteName(r.Docente || '');
    if (!rawName) continue;
    const canonName = canonicalizarNomeCadastro(rawName, aliases);
    const key = chaveNormalizada(canonName);
    if (!key || excludedDocKeys.has(key) || excludedDocKeys.has(chaveNormalizada(rawName))) continue;
    docentesSheetCount += 1;
    const isSub = /substit/i.test(String(r.Tipo || '')) || key.startsWith('ethienedapurificacao');
    const sheetAtivo = !/^(nao|não|inativ|0|false)$/i.test(String(r.Ativo || 'Sim').trim());
    const existing = docMap.get(key);
    if (existing) {
      // Docente marcado como inativo localmente (ex.: Ivan Ducatti, aposentadoria, remoção) não é reativado pela planilha
      const finalAtivo = existing.ativo === false ? false : sheetAtivo;
      docMap.set(key, {
        ...existing,
        nome: canonName,
        vinculo: isSub ? 'substituto' : 'efetivo',
        ativo: finalAtivo,
      });
    } else {
      const prefix = isSub ? 'SUB-MAPA' : 'DOC-MAPA';
      docMap.set(key, {
        id: allocateUniqueDocenteId(prefix, usedDocIds),
        nome: canonName,
        vinculo: isSub ? 'substituto' : 'efetivo',
        depto: 'Serviço Social - SSN',
        cargoGestao: 'nenhum',
        ativo: sheetAtivo,
      });
    }
  }
  const nextDocentes = ensureUniqueDocentes(
    Array.from(docMap.values()),
    aliases,
    currentState.docentesExcluidos
  );

  // Mescla catálogo de disciplinas da aba DisciplinasCatalogo (respeitando exclusões locais)
  const discCatMap = new Map<string, DisciplinaCatalogo>();
  for (const d of currentState.disciplinasCatalogo) {
    discCatMap.set(toCodCompleto(d.codigo), d);
  }
  for (const r of catRows) {
    const cod = toCodCompleto(r.Codigo || '');
    const nome = String(r.Disciplina || r.Nome || '').trim();
    if (!cod || !nome || excludedDiscKeys.has(cod)) continue;
    if (!discCatMap.has(cod)) {
      discCatMap.set(cod, {
        codigo: cod,
        nome,
        chSemanal: 4,
        tipo: /optativa/i.test(r.Tipo || '') ? 'optativa' : 'obrigatoria',
        enfase: r.Enfase || undefined,
      });
    }
  }

  const semSet = new Set<string>();
  const semCounts = new Map<string, number>();
  const countSemestreSubmission = (sem: string) => {
    if (!/^\d{4}\.[12]$/.test(sem)) return;
    semCounts.set(sem, (semCounts.get(sem) || 0) + 1);
  };

  for (const r of semTabRows) {
    const s = normalizeMapaSemestre(r.Semestre || '');
    if (/^\d{4}\.[12]$/.test(s)) semSet.add(s);
  }

  const respostasMap = new Map<string, FormRespostaMapa>();

  const findDocenteMatch = (nome: string): DocenteRegistro | undefined => {
    const canon = canonicalizarNomeCadastro(nome, aliases);
    const k = chaveNormalizada(canon);
    return nextDocentes.find(
      (d) => chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases)) === k
    );
  };

  for (let i = 0; i < identRows.length; i++) {
    const r = identRows[i];
    const sem = normalizeMapaSemestre(r.Semestre || currentState.semestreAtivo);
    const rawDoc = cleanDocenteName(r.Docente || '');
    if (!sem || !rawDoc) continue;
    const canonDoc = canonicalizarNomeCadastro(rawDoc, aliases);
    const matchedDoc = findDocenteMatch(canonDoc);
    const displayDoc = matchedDoc?.nome || canonDoc;
    semSet.add(sem);
    countSemestreSubmission(sem);

    const key = `${sem}::${chaveNormalizada(displayDoc)}`;
    const isSub =
      matchedDoc?.vinculo === 'substituto' ||
      chaveNormalizada(r.Docente || '').includes('substituto') ||
      chaveNormalizada(r.Nivel || '').includes('substituto') ||
      Boolean(r.SubstitutoNome);

    respostasMap.set(key, {
      id: `SHEET-RESP-${sem}-${i + 1}`,
      semestre: sem,
      docenteId: matchedDoc?.id || `SHEET-${chaveNormalizada(displayDoc).slice(0, 12) || 'DOC'}`,
      docenteNome: displayDoc,
      isSubstituto: isSub,
      substitutoNome: r.SubstitutoNome || undefined,
      cargoFuncao: r.CargoFuncao || r.Cargo || undefined,
      cargoOutro: r.CargoOutro || undefined,
      disciplinasSelecionadas: [],
      interesseOptativa: false,
      programacaoLicenca: r.LicencaProxSemestre || undefined,
      observacoes: r.CargoOutro || '',
      enviadoEm: r.Timestamp || new Date().toISOString(),
      origem: 'formulario-publico',
    });
  }

  for (let i = 0; i < discRows.length; i++) {
    const r = discRows[i];
    const sem = normalizeMapaSemestre(r.Semestre || currentState.semestreAtivo);
    const docRaw = cleanDocenteName(r.Docente || '');
    const codigo = String(r.Codigo || '').trim().toUpperCase();
    const nome = String(r.Disciplina || codigo).trim();
    if (!sem || !docRaw || !codigo) continue;
    const matchedDoc = findDocenteMatch(docRaw);
    const displayDoc = matchedDoc?.nome || canonicalizarNomeCadastro(docRaw, aliases);
    semSet.add(sem);
    const key = `${sem}::${chaveNormalizada(displayDoc)}`;
    let resp = respostasMap.get(key);
    if (!resp) {
      resp = {
        id: `SHEET-RESP-${sem}-${respostasMap.size + 1}`,
        semestre: sem,
        docenteId: matchedDoc?.id || `SHEET-${chaveNormalizada(displayDoc).slice(0, 12) || 'DOC'}`,
        docenteNome: displayDoc,
        isSubstituto: matchedDoc?.vinculo === 'substituto',
        disciplinasSelecionadas: [],
        interesseOptativa: false,
        observacoes: '',
        enviadoEm: r.Timestamp || new Date().toISOString(),
        origem: 'formulario-publico',
      };
      respostasMap.set(key, resp);
      countSemestreSubmission(sem);
    }
    resp.disciplinasSelecionadas.push({
      codigo,
      nome,
      turno: normalizeTurnoToForm(r.Turno || 'Vespertino'),
      diaPreferido: 'Seg',
      horarioPreferido: normalizeTurnoToForm(r.Turno || '') === 'Noite' ? '18:00–22:00' : '14:00–18:00',
    });
  }

  const mapaOptativas: MapaOptativaRegistro[] = optRows
    .map((r, i): MapaOptativaRegistro | null => {
      const sem = normalizeMapaSemestre(r.Semestre || currentState.semestreAtivo);
      const docRaw = cleanDocenteName(r.Docente || '');
      if (!sem || !docRaw) return null;
      const doc = findDocenteMatch(docRaw)?.nome || canonicalizarNomeCadastro(docRaw, aliases);
      semSet.add(sem);
      const confNorm = chaveNormalizada(r.Confirmado || '');
      return {
        id: `SHEET-MOP-${i + 1}`,
        semestre: sem,
        docente: doc,
        nucleo: r.Nucleo || 'Não tenho interesse',
        outro: r.Outro || undefined,
        disciplinaOptativa: r.DisciplinaOptativa || r.Disciplina || '',
        turno: normalizeTurnoOptativa(r.Turno || 'Vespertino'),
        confirmado: confNorm === 'sim' || confNorm === 'true' ? 'Sim' : 'Não',
      };
    })
    .filter((x): x is MapaOptativaRegistro => x !== null);

  for (const op of mapaOptativas) {
    const key = `${op.semestre}::${chaveNormalizada(op.docente)}`;
    const resp = respostasMap.get(key);
    if (resp && !chaveNormalizada(op.nucleo).includes('nao tenho interesse')) {
      resp.interesseOptativa = true;
      resp.optativaTema = op.disciplinaOptativa || op.nucleo;
    }
  }

  const mapaOrientacoes: MapaOrientacaoRegistro[] = oriRows
    .map((r, i): MapaOrientacaoRegistro | null => {
      const sem = normalizeMapaSemestre(r.Semestre || currentState.semestreAtivo);
      const docRaw = cleanDocenteName(r.Docente || '');
      if (!sem || !docRaw) return null;
      const doc = findDocenteMatch(docRaw)?.nome || canonicalizarNomeCadastro(docRaw, aliases);
      semSet.add(sem);
      return {
        id: `SHEET-MOR-${i + 1}`,
        semestre: sem,
        docente: doc,
        vagasProximoPeriodo: r.VagasProximoPeriodo || '0',
        orientandosGraduacao: Number.parseInt(r.OrientandosGraduacao || '0', 10) || 0,
        orientandosPos: Number.parseInt(r.OrientandosPosGraduacao || '0', 10) || 0,
        temas: r.Temas || '',
        justificativa: r.Justificativa || '',
      };
    })
    .filter((x): x is MapaOrientacaoRegistro => x !== null);

  const mapaPesquisas: MapaPesquisaProjeto[] = pesqRows
    .map((r, i): MapaPesquisaProjeto | null => {
      const sem = normalizeMapaSemestre(r.Semestre || currentState.semestreAtivo);
      const docRaw = cleanDocenteName(r.Docente || '');
      if (!sem || (!docRaw && !r.NucleoGrupo)) return null;
      const doc = docRaw ? (findDocenteMatch(docRaw)?.nome || canonicalizarNomeCadastro(docRaw, aliases)) : '';
      semSet.add(sem);
      const pesquisadores = splitListField(r.Pesquisadores || doc).map((p) =>
        findDocenteMatch(p)?.nome || canonicalizarNomeCadastro(p, aliases)
      );
      const bolNorm = chaveNormalizada(r.PossuiBolsistas || '');
      return {
        id: `SHEET-MPQ-${i + 1}`,
        semestre: sem,
        nucleoGrupo: r.NucleoGrupo || 'Projeto de Pesquisa',
        pesquisadores: pesquisadores.length > 0 ? pesquisadores : doc ? [doc] : [],
        docentesExternos: splitListField(r.DocentesExternos || ''),
        linhasPesquisa: r.LinhasPesquisa || '',
        possuiBolsistas: bolNorm === 'sim' ? 'Sim' : 'Não',
        tipoBolsa: r.TipoBolsa || '',
      };
    })
    .filter((x): x is MapaPesquisaProjeto => x !== null);

  const mapaExtensoes: MapaExtensaoAcao[] = extRows
    .map((r, i): MapaExtensaoAcao | null => {
      const sem = normalizeMapaSemestre(r.Semestre || currentState.semestreAtivo);
      const docRaw = cleanDocenteName(r.Docente || '');
      if (!sem || (!docRaw && !r.Titulo)) return null;
      const doc = docRaw ? (findDocenteMatch(docRaw)?.nome || canonicalizarNomeCadastro(docRaw, aliases)) : '';
      semSet.add(sem);
      const tipoNorm = chaveNormalizada(r.Tipo || '');
      const tipo: MapaExtensaoAcao['tipo'] = tipoNorm.includes('programa')
        ? 'Programa'
        : tipoNorm.includes('curso')
        ? 'Curso'
        : 'Projeto';
      const coord = splitListField(r.Coordenacao || doc).map((p) =>
        findDocenteMatch(p)?.nome || canonicalizarNomeCadastro(p, aliases)
      );
      const bolNorm = chaveNormalizada(r.PossuiBolsistas || '');
      return {
        id: `SHEET-MEX-${i + 1}`,
        semestre: sem,
        tipo,
        tituloAcao: r.Titulo || 'Ação de Extensão',
        coordenacao: coord.length > 0 ? coord : doc ? [doc] : [],
        docentesExternos: splitListField(r.DocentesExternos || ''),
        periodoAcao: r.PeriodoAcao || '',
        possuiBolsistas: bolNorm === 'sim' ? 'Sim' : 'Não',
        tipoBolsa: r.TipoBolsa || '',
      };
    })
    .filter((x): x is MapaExtensaoAcao => x !== null);

  const mapaLicencas: MapaLicencaRegistro[] = licRows
    .map((r, i): MapaLicencaRegistro | null => {
      const sem = normalizeMapaSemestre(r.Semestre || currentState.semestreAtivo);
      const docRaw = cleanDocenteName(r.Docente || '');
      if (!sem || !docRaw) return null;
      const doc = findDocenteMatch(docRaw)?.nome || canonicalizarNomeCadastro(docRaw, aliases);
      semSet.add(sem);
      return {
        id: `SHEET-MLI-${i + 1}`,
        semestre: sem,
        docente: doc,
        modalidade: r.Modalidade || 'Não informado',
        ano: r.Ano || sem.slice(0, 4),
        especificacao: r.Especificacao || '',
      };
    })
    .filter((x): x is MapaLicencaRegistro => x !== null);

  const mapaSugestoes: MapaSugestaoRegistro[] = sugRows
    .map((r, i): MapaSugestaoRegistro | null => {
      const sem = normalizeMapaSemestre(r.Semestre || currentState.semestreAtivo);
      const docRaw = cleanDocenteName(r.Docente || '');
      const texto = String(r.Sugestao || '').trim();
      if (!sem || !docRaw || !texto) return null;
      const doc = findDocenteMatch(docRaw)?.nome || canonicalizarNomeCadastro(docRaw, aliases);
      semSet.add(sem);
      return {
        id: `SHEET-MSU-${i + 1}`,
        semestre: sem,
        docente: doc,
        sugestao: texto,
      };
    })
    .filter((x): x is MapaSugestaoRegistro => x !== null);

  const entregasMap = new Map<string, MapaEntregaValidacao>();
  for (const r of respostasMap.values()) {
    const key = `${r.semestre}::${chaveNormalizada(r.docenteNome)}`;
    entregasMap.set(key, {
      id: `SHEET-ENT-F-${entregasMap.size + 1}`,
      semestre: r.semestre,
      docenteNome: r.docenteNome,
      origem: 'Formulario',
      cargo: r.cargoFuncao || 'Não exercendo cargo',
      cargoFuncao: r.cargoFuncao,
      licencaProxSemestre: r.programacaoLicenca,
      dataRegistro: r.enviadoEm.slice(0, 10),
    });
  }

  for (const r of valRows) {
    const sem = normalizeMapaSemestre(r.Semestre || currentState.semestreAtivo);
    const docRaw = cleanDocenteName(r.Docente || '');
    if (!sem || !docRaw) continue;
    const doc = findDocenteMatch(docRaw)?.nome || canonicalizarNomeCadastro(docRaw, aliases);
    semSet.add(sem);
    countSemestreSubmission(sem);
    const key = `${sem}::${chaveNormalizada(doc)}`;
    entregasMap.set(key, {
      id: `SHEET-ENT-V-${entregasMap.size + 1}`,
      semestre: sem,
      docenteNome: doc,
      origem: 'Validacao Manual',
      cargo: r.Cargo || 'Validado manualmente',
      cargoOutro: r.CargoOutro || undefined,
      cargoFuncao: r.CargoFuncao || undefined,
      dataRegistro: new Date().toISOString().slice(0, 10),
    });
  }

  const alertasConferidosSet = new Set<string>(currentState.alertasConferidos || []);
  for (const r of alertRows) {
    if (r.Chave) alertasConferidosSet.add(r.Chave);
  }

  const nextSemStatus = { ...(currentState.semestreStatus || {}) };
  for (const sem of semSet) {
    if (!nextSemStatus[sem]) {
      nextSemStatus[sem] = 'rascunho';
    }
  }

  const respostasLista = Array.from(respostasMap.values());
  const entregasLista = Array.from(entregasMap.values());

  // Escolhe o semestre mais recente com envios reais (ex.: 2027.1 com 46 formulários)
  const semsComEnvios = Array.from(semCounts.keys()).sort();
  const semestreRecomendado =
    semsComEnvios.length > 0 ? semsComEnvios[semsComEnvios.length - 1] : undefined;

  const patch: Partial<UnifiedOperationsState> = {
    semestreStatus: nextSemStatus,
    ...(docRows.length > 0 ? { docentes: nextDocentes } : {}),
    ...(catRows.length > 0
      ? {
          disciplinasCatalogo: Array.from(discCatMap.values()).sort((a, b) =>
            a.codigo.localeCompare(b.codigo, 'pt-BR')
          ),
        }
      : {}),
    ...(hasCanonTab('Identificacao') || hasCanonTab('Disciplinas')
      ? { respostasFormulario: respostasLista }
      : {}),
    ...(hasCanonTab('Optativas') ? { mapaOptativas } : {}),
    ...(hasCanonTab('Orientacao') ? { mapaOrientacoes } : {}),
    ...(hasCanonTab('Pesquisa') ? { mapaPesquisas } : {}),
    ...(hasCanonTab('Extensao') ? { mapaExtensoes } : {}),
    ...(hasCanonTab('Licencas') ? { mapaLicencas } : {}),
    ...(hasCanonTab('Sugestoes') ? { mapaSugestoes } : {}),
    ...(hasCanonTab('Identificacao') || hasCanonTab('Validacoes')
      ? { mapaEntregas: entregasLista }
      : {}),
    ...(semestreRecomendado ? { semestreAtivo: semestreRecomendado } : {}),
    alertasConferidos: Array.from(alertasConferidosSet),
  };

  return {
    patch,
    counts: {
      respostas: respostasLista.length,
      disciplinas: discRows.length,
      optativas: mapaOptativas.length,
      orientacoes: mapaOrientacoes.length,
      pesquisas: mapaPesquisas.length,
      extensoes: mapaExtensoes.length,
      licencas: mapaLicencas.length,
      sugestoes: mapaSugestoes.length,
      validacoes: valRows.length,
      docentes: docentesSheetCount,
    },
    skippedTestRows,
    semestresDetectados: Array.from(semSet).sort(),
    semestreRecomendado,
    abasLidas,
  };
}

