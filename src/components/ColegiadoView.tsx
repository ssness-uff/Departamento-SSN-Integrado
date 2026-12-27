import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Download,
  Pencil,
  Plus,
  Printer,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  DocenteRegistro,
  EmentaRegistro,
  FuncionalRegistro,
  UnifiedOperationsState,
} from '../domain/types';
import {
  FUNCIONAL_NIVEL_OPTIONS,
  computeFuncionalStats,
  isValidMesAno,
  nomeVisivelDocente,
  normalizarMesAno,
  replicarEmentasSemestre,
  toggleEmentaComRegra,
} from '../domain/legacyModules';
import { canonicalizarNomeCadastro } from '../domain/unification';
import { chaveNormalizada } from '../domain/normalization';
import {
  gerarCodigoTurmaOptativa,
  normalizeDocenteCodigosTurma,
  syncEmentasFromGrade,
} from '../domain/integration';
import { executeElementPrint } from '../utils/printSheet';
import { escapeCsvCell } from '../utils/security';
import { useUrlTab } from '../hooks/useUrlTab';
import { DisciplinaAutocompleteField, DocenteSelectField } from './shared/EntityPickers';

interface ColegiadoViewProps {
  state: UnifiedOperationsState;
  docenteFilter: string;
  onToggleEmentaField: (ementaId: string, field: 'enviou' | 'modelo') => void;
  onCommitState?: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
  hasGoogleToken?: boolean;
  isSyncingSheets?: boolean;
  onRequestPushEmentas?: () => void;
  onRequestPushFuncional?: () => void;
  onNotify?: (msg: string) => void;
}

export const ColegiadoView: React.FC<ColegiadoViewProps> = ({
  state,
  docenteFilter,
  onToggleEmentaField,
  onCommitState,
  onRequestPushEmentas,
  onRequestPushFuncional,
  onNotify,
}) => {
  const [tab, setTab] = useUrlTab<'ementas' | 'funcional'>(['ementas', 'funcional'], 'ementas');
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);

  // 1. Controle de Ementas
  const ementaSemestres = useMemo(() => {
    const s = new Set(state.ementas.map((e) => e.semestre));
    s.add(state.semestreAtivo);
    return Array.from(s).sort().reverse();
  }, [state.ementas, state.semestreAtivo]);
  const [ementaSemestre, setEmentaSemestre] = useState<string>(state.semestreAtivo);
  const [ementaStatusFilter, setEmentaStatusFilter] = useState<
    'todos' | 'pendente' | 'enviada' | 'fora'
  >('todos');
  const [showAddEmenta, setShowAddEmenta] = useState(false);
  const [newEmenta, setNewEmenta] = useState({
    turma: 'A0',
    docente: state.docentes[0]?.nome || '',
    coddisc: 'SSN00291',
    nomedisc: 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social I-A',
  });
  const [editingCodeDocKey, setEditingCodeDocKey] = useState<string | null>(null);
  const [editingCodeValue, setEditingCodeValue] = useState<string>('');
  const [editingCodeError, setEditingCodeError] = useState<string | null>(null);

  // 2. Carreira Funcional
  const [catFilter, setCatFilter] = useState<
    'TODAS' | 'ASSISTENTE' | 'ADJUNTO' | 'ASSOCIADO' | 'TITULAR'
  >('TODAS');
  const [vencFilter, setVencFilter] = useState<'TODOS' | 'VENCIDA' | 'EM ANDAMENTO' | 'TETO'>(
    'TODOS'
  );
  const [novoFunc, setNovoFunc] = useState<{
    nome: string;
    nivelAtual: string;
    proximoNivel: string;
    ultimaProgr: string;
    proximaProgr: string;
  }>({
    nome: '',
    nivelAtual: FUNCIONAL_NIVEL_OPTIONS[2],
    proximoNivel: FUNCIONAL_NIVEL_OPTIONS[3],
    ultimaProgr: '08/2025',
    proximaProgr: '08/2027',
  });

  const disciplinaNomeByCod = useMemo(() => {
    const map = new Map<string, string>();
    (state.disciplinasCatalogo || []).forEach((d) => {
      const c = String(d.codigo || '').trim().toUpperCase();
      const nm = String(d.nome || '').trim();
      if (c && nm && nm.toUpperCase() !== c) map.set(c, nm);
    });
    (state.alocacoesGrade || []).forEach((al) => {
      const c = String(al.disciplinaCodigo || '').trim().toUpperCase();
      const nm = String(al.disciplinaNome || '').trim();
      if (c && nm && nm.toUpperCase() !== c && !map.has(c)) map.set(c, nm);
    });
    return map;
  }, [state.disciplinasCatalogo, state.alocacoesGrade]);

  const isDiscCode = (raw?: string): boolean => {
    const s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
    return Boolean(s) && /^(?:[A-Z]{2,4}\d{3,5}|\d{3,5})$/.test(s);
  };

  const isTurmaCode = (raw?: string): boolean => {
    const s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
    return Boolean(s) && /^(?:[A-Z]\d|VAG|SUB|EXT|TCC)$/.test(s);
  };

  const findDocenteByNome = (nomeRaw: string): DocenteRegistro | undefined => {
    const targetKey = chaveNormalizada(
      canonicalizarNomeCadastro(nomeVisivelDocente(nomeRaw), state.docenteAliasMap)
    );
    if (!targetKey) return undefined;
    return state.docentes.find(
      (d) =>
        chaveNormalizada(canonicalizarNomeCadastro(d.nome, state.docenteAliasMap)) === targetKey
    );
  };

  const getAllUsedTurmaCodes = (excludeDocId?: string): string[] => {
    const used = new Set<string>();
    for (const d of state.docentes) {
      if (excludeDocId && d.id === excludeDocId) continue;
      for (const c of d.codigosTurma || []) {
        if (c.trim()) used.add(c.trim().toUpperCase());
      }
    }
    for (const e of state.ementas) {
      if (e.semestre !== ementaSemestre) continue;
      const t = (e.turma || '').trim().toUpperCase();
      if (/^[A-Z][0-9]$/.test(t)) used.add(t);
    }
    for (const a of state.alocacoesGrade) {
      if (a.semestre !== ementaSemestre) continue;
      const t = (a.turma || '').trim().toUpperCase();
      if (/^[A-Z][0-9]$/.test(t)) used.add(t);
    }
    return Array.from(used);
  };

  const startEditingDocenteCodes = (nomeRaw: string, fallbackCodes: string[] = []) => {
    const doc = findDocenteByNome(nomeRaw);
    const key = chaveNormalizada(canonicalizarNomeCadastro(nomeVisivelDocente(nomeRaw), state.docenteAliasMap));
    const current = (doc?.codigosTurma && doc.codigosTurma.length > 0
      ? doc.codigosTurma
      : fallbackCodes.filter((c) => /^[A-Z][0-9]$/i.test(c.trim()))
    ).slice(0, 2);
    setEditingCodeDocKey(key);
    setEditingCodeValue(current.join(', '));
    setEditingCodeError(null);
  };

  const saveEditingDocenteCodes = (nomeRaw: string) => {
    const rawParts = editingCodeValue
      .split(/[,;/\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const validated = normalizeDocenteCodigosTurma(rawParts);
    if (validated.error) {
      setEditingCodeError(validated.error);
      return;
    }
    const targetDoc = findDocenteByNome(nomeRaw);
    if (!targetDoc) {
      setEditingCodeError('Docente não encontrado no Cadastro Mestre para vincular códigos.');
      return;
    }
    onCommitState?.(
      (prev) => ({
        ...prev,
        docentes: prev.docentes.map((d) =>
          d.id === targetDoc.id ? { ...d, codigosTurma: validated.codes } : d
        ),
      }),
      validated.codes.length
        ? `Códigos de turma de ${targetDoc.nome} atualizados para: ${validated.codes.join(', ')}.`
        : `Códigos de turma de ${targetDoc.nome} limpos.`
    );
    setEditingCodeDocKey(null);
    setEditingCodeError(null);
  };

  const suggestNextDocenteCode = (nomeRaw: string) => {
    const doc = findDocenteByNome(nomeRaw);
    if (!doc) return;
    const current = editingCodeValue
      .split(/[,;/\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (current.length >= 2) {
      setEditingCodeError('Limite atingido: cada docente pode ter no máximo 2 códigos.');
      return;
    }
    const used = [...getAllUsedTurmaCodes(doc.id), ...current];
    const nextCode = gerarCodigoTurmaOptativa({ ...doc, codigosTurma: [] }, used);
    setEditingCodeValue([...current, nextCode].join(', '));
    setEditingCodeError(null);
  };

  const resolveDisciplinaNome = (cod?: string, fallback?: string): string => {
    const c = String(cod || '').trim().toUpperCase();
    const f = String(fallback || '').trim();
    const fUp = f.toUpperCase().replace(/\s+/g, '');
    const fIsBad = !f || fUp === c || isDiscCode(f) || isTurmaCode(f);
    if (!fIsBad) return f;
    const lookup = isDiscCode(c) ? c : (isDiscCode(fUp) ? fUp : c);
    return (
      disciplinaNomeByCod.get(lookup) ||
      (lookup === 'SSN00303' ? 'Orientação de Trabalho de Conclusão de Curso (TCC)' : '') ||
      (lookup === 'SSN00304' ? 'Orientação de Trabalho de Conclusão de Curso I - A' : '') ||
      (lookup === 'SSN00305' ? 'Orientação de Trabalho de Conclusão de Curso II - A' : '') ||
      f ||
      lookup ||
      'Disciplina não informada'
    );
  };

  const getEmentaDisplayCodes = (e: EmentaRegistro): { cod: string; turma: string; nome: string } => {
    let cod = String(e.coddisc || '').trim().toUpperCase();
    let turma = String(e.turma || '').trim();
    let nome = String(e.nomedisc || '').trim();
    if (!isDiscCode(cod) && isDiscCode(nome)) {
      if (!turma && isTurmaCode(cod)) turma = cod;
      cod = nome.toUpperCase();
      nome = '';
    }
    return { cod, turma, nome: resolveDisciplinaNome(cod, nome) };
  };

  // Derived Ementas
  const ementaStatsPorSemestre = useMemo(() => {
    const map = new Map<string, { total: number; enviadas: number; conformes: number }>();
    for (const sem of ementaSemestres) {
      map.set(sem, { total: 0, enviadas: 0, conformes: 0 });
    }
    for (const e of state.ementas) {
      if (docenteFilter && e.docente.toLowerCase() !== docenteFilter.toLowerCase()) continue;
      const cur = map.get(e.semestre) || { total: 0, enviadas: 0, conformes: 0 };
      cur.total += 1;
      if (e.enviou === 'Sim') cur.enviadas += 1;
      if (e.enviou === 'Sim' && e.modelo === 'Sim') cur.conformes += 1;
      map.set(e.semestre, cur);
    }
    return map;
  }, [state.ementas, ementaSemestres, docenteFilter]);

  const ementasDoSemestre = useMemo(() => {
    return state.ementas
      .filter((e) => {
        if (e.semestre !== ementaSemestre) return false;
        if (docenteFilter && e.docente.toLowerCase() !== docenteFilter.toLowerCase()) return false;
        if (ementaStatusFilter === 'pendente') return e.enviou !== 'Sim';
        if (ementaStatusFilter === 'enviada') return e.enviou === 'Sim' && e.modelo === 'Sim';
        if (ementaStatusFilter === 'fora') return e.enviou === 'Sim' && e.modelo !== 'Sim';
        return true;
      })
      .sort((a, b) => {
        const da = canonicalizarNomeCadastro(nomeVisivelDocente(a.docente));
        const db = canonicalizarNomeCadastro(nomeVisivelDocente(b.docente));
        const cmpDoc = da.localeCompare(db, 'pt-BR');
        if (cmpDoc !== 0) return cmpDoc;
        const cmpCod = (a.coddisc || '').localeCompare(b.coddisc || '', 'pt-BR');
        if (cmpCod !== 0) return cmpCod;
        return (a.turma || '').localeCompare(b.turma || '', 'pt-BR');
      });
  }, [state.ementas, ementaSemestre, docenteFilter, ementaStatusFilter]);

  const ementasAgrupadas = useMemo(() => {
    const map = new Map<
      string,
      { docenteLabel: string; turmas: string[]; itens: EmentaRegistro[] }
    >();
    for (const e of ementasDoSemestre) {
      const docenteLabel = canonicalizarNomeCadastro(nomeVisivelDocente(e.docente)) || 'Docente não informado';
      const key = chaveNormalizada(docenteLabel);
      const entry = map.get(key) || { docenteLabel, turmas: [], itens: [] };
      const turmaTrim = (e.turma || '').trim();
      if (turmaTrim && !entry.turmas.includes(turmaTrim)) {
        entry.turmas.push(turmaTrim);
      }
      entry.itens.push(e);
      map.set(key, entry);
    }
    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        turmas: [...entry.turmas].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })),
      }))
      .sort((a, b) => a.docenteLabel.localeCompare(b.docenteLabel, 'pt-BR'));
  }, [ementasDoSemestre]);

  // Derived Funcional (ordem alfabética + cruzamento com respostas do Formulário)
  const currentYearStr = String(new Date().getFullYear());
  const funcStats = useMemo(() => computeFuncionalStats(state.funcional), [state.funcional]);
  const previsoesAnoCorrente = useMemo(
    () =>
      state.funcional.filter(
        (f) => f.vencimento !== 'TETO' && String(f.proximaProgr || '').endsWith(`/${currentYearStr}`)
      ).length,
    [state.funcional, currentYearStr]
  );

  const formAlertByDocente = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of state.respostasFormulario || []) {
      const k = chaveNormalizada(canonicalizarNomeCadastro(r.docenteNome, state.docenteAliasMap));
      if (!k) continue;
      if (r.licencaProxSem && r.licencaProxSem !== 'Não') {
        map.set(k, `Licença no Form (${r.semestre}): ${r.licencaProxSem}`);
      } else if (r.cargoTipo && r.cargoTipo !== 'Nenhum') {
        map.set(k, `Cargo no Form (${r.semestre}): ${r.cargoTipo}`);
      } else if (!map.has(k)) {
        map.set(k, `Respondido em ${r.semestre}`);
      }
    }
    for (const l of state.mapaLicencas || []) {
      const k = chaveNormalizada(canonicalizarNomeCadastro(l.docente, state.docenteAliasMap));
      if (!k) continue;
      map.set(k, `${l.modalidade} prevista (${l.ano})`);
    }
    return map;
  }, [state.respostasFormulario, state.mapaLicencas, state.docenteAliasMap]);

  const funcionalFiltrados = useMemo(() => {
    return state.funcional
      .filter((f) => {
        if (docenteFilter && f.nome.toLowerCase() !== docenteFilter.toLowerCase()) return false;
        if (vencFilter !== 'TODOS' && f.vencimento !== vencFilter) return false;
        if (catFilter !== 'TODAS' && !f.nivelAtual.toUpperCase().includes(catFilter)) return false;
        return true;
      })
      .sort((a, b) =>
        canonicalizarNomeCadastro(nomeVisivelDocente(a.nome)).localeCompare(
          canonicalizarNomeCadastro(nomeVisivelDocente(b.nome)),
          'pt-BR'
        )
      );
  }, [state.funcional, docenteFilter, vencFilter, catFilter]);

  const downloadCsv = (filename: string, rows: string[][]) => {
    const csv = rows.map((r) => r.map((c) => escapeCsvCell(c)).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(`Arquivo ${filename} exportado.`);
  };

  return (
    <div className="space-y-5">
      {/* Header & Sub-module Switcher */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-[var(--brand)]/10 text-[var(--accent-text)] dark:text-[var(--accent-text)]">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
              Ementas &amp; Carreira Funcional SSN
            </h2>
            <p className="text-xs text-[var(--ink-2)]">
              Controle semestral de entrega de ementas por turma e acompanhamento de progressões docentes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--paper-0)] border border-[var(--hairline)]">
            {[
              { id: 'ementas', label: 'Controle de Ementas' },
              { id: 'funcional', label: `Carreira Funcional (${state.funcional.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  tab === t.id
                    ? 'bg-[var(--brand)] text-white'
                    : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPrintPreviewOpen(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir A4</span>
          </button>
        </div>
      </div>

      {/* SUBTAB 1: CONTROLE DE EMENTAS */}
      {tab === 'ementas' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--paper-1)] border border-[var(--hairline)]">
                {ementaSemestres.map((sem) => {
                  const stats = ementaStatsPorSemestre.get(sem) || {
                    total: 0,
                    enviadas: 0,
                    conformes: 0,
                  };
                  return (
                    <button
                      key={sem}
                      type="button"
                      onClick={() => setEmentaSemestre(sem)}
                      className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer tabular-nums ${
                        ementaSemestre === sem
                          ? 'bg-[var(--brand)] text-white'
                          : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
                      }`}
                    >
                      {sem} ({stats.enviadas}/{stats.total})
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--paper-1)] border border-[var(--hairline)]">
                {[
                  { id: 'todos', label: 'Todas' },
                  { id: 'pendente', label: 'Pendentes' },
                  { id: 'enviada', label: 'Modelo OK' },
                  { id: 'fora', label: 'Fora do Modelo' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setEmentaStatusFilter(f.id as typeof ementaStatusFilter)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                      ementaStatusFilter === f.id
                        ? 'bg-[var(--paper-2)] text-[var(--ink-0)]'
                        : 'text-[var(--ink-2)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onCommitState && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const res = syncEmentasFromGrade(
                        state.ementas,
                        state.alocacoesGrade,
                        ementaSemestre,
                        state.docenteAliasMap,
                        state.disciplinasCatalogo
                      );
                      if (res.adicionadas === 0) {
                        onCommitState(
                          (prev) => ({
                            ...prev,
                            ementas: syncEmentasFromGrade(
                              prev.ementas,
                              prev.alocacoesGrade,
                              ementaSemestre,
                              prev.docenteAliasMap,
                              prev.disciplinasCatalogo
                            ).nextEmentas,
                          }),
                          `Disciplinas de ${ementaSemestre} verificadas e nomes atualizados (nenhum novo vínculo).`
                        );
                        return;
                      }
                      onCommitState(
                        (prev) => ({
                          ...prev,
                          ementas: syncEmentasFromGrade(
                            prev.ementas,
                            prev.alocacoesGrade,
                            ementaSemestre,
                            prev.docenteAliasMap,
                            prev.disciplinasCatalogo
                          ).nextEmentas,
                        }),
                        `${res.adicionadas} disciplina(s)/docente(s) sincronizada(s) da Grade de ${ementaSemestre} (status entregues preservados).`
                      );
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--brand)]/40 bg-[var(--brand-soft)] text-[var(--accent-text)] dark:bg-[var(--brand-soft)] dark:text-[var(--accent-text)] cursor-pointer"
                  >
                    Sincronizar Grade
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const destino =
                        state.semestreAtivo === ementaSemestre ? '2027.1' : state.semestreAtivo;
                      const res = replicarEmentasSemestre(state.ementas, ementaSemestre, destino);
                      onCommitState(
                        (prev) => ({ ...prev, ementas: res.nextEmentas }),
                        `${res.adicionadas} vínculo(s) replicados para ${destino}.`
                      );
                      setEmentaSemestre(destino);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] cursor-pointer"
                  >
                    Replicar Semestre
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddEmenta(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Vínculo</span>
                  </button>
                </>
              )}
              {onRequestPushEmentas && (
                <button
                  type="button"
                  onClick={onRequestPushEmentas}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--gold)] text-[#0C1A10] hover:opacity-90 cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Salvar no Sheets</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  downloadCsv(`ementas_${ementaSemestre}.csv`, [
                    ['Semestre', 'Turma', 'Docente', 'Código', 'Disciplina', 'Enviou', 'Modelo Padrão'],
                    ...ementasDoSemestre.map((e) => [
                      e.semestre,
                      e.turma,
                      nomeVisivelDocente(e.docente),
                      e.coddisc,
                      resolveDisciplinaNome(e.coddisc, e.nomedisc),
                      e.enviou,
                      e.modelo,
                    ]),
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-1)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)]/70 dark:bg-[var(--brand-soft)] px-3.5 py-2 text-[11px] text-[var(--accent-text)] dark:text-[var(--accent-text)] flex flex-wrap items-center justify-between gap-2">
            <span>
              Sincronizado automaticamente com a Grade Unificada de{' '}
              <strong className="font-semibold">{ementaSemestre}</strong> · agrupamento único por
              docente · status entregues (&quot;Enviou: Sim&quot;) preservados.
            </span>
            <span className="font-mono-code tabular-nums">
              {(() => {
                const s = ementaStatsPorSemestre.get(ementaSemestre) || {
                  total: 0,
                  enviadas: 0,
                  conformes: 0,
                };
                return `${s.enviadas}/${s.total} enviadas · ${s.conformes} no modelo · ${ementasAgrupadas.length} docente(s)`;
              })()}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ementasAgrupadas.map((grupo) => {
              const okCount = grupo.itens.filter((i) => i.enviou === 'Sim' && i.modelo === 'Sim').length;
              const docReg = findDocenteByNome(grupo.docenteLabel);
              const docKey = chaveNormalizada(
                canonicalizarNomeCadastro(nomeVisivelDocente(grupo.docenteLabel), state.docenteAliasMap)
              );
              const isEditingCodes = editingCodeDocKey === docKey;
              const savedCodes = docReg?.codigosTurma || [];
              return (
                <div
                  key={grupo.docenteLabel}
                  className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--hairline)] pb-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-[var(--ink-0)]">
                          {grupo.docenteLabel}
                        </span>
                        {savedCodes.length > 0 ? (
                          <span className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-[var(--brand-soft)] text-[var(--accent-text)] font-semibold">
                            Códigos: {savedCodes.join(' · ')}
                          </span>
                        ) : grupo.turmas.length > 0 ? (
                          <span className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-[var(--paper-2)] text-[var(--ink-2)]">
                            Turmas: {grupo.turmas.join(' · ')}
                          </span>
                        ) : null}
                        {onCommitState && docReg && !isEditingCodes && (
                          <button
                            type="button"
                            onClick={() => startEditingDocenteCodes(grupo.docenteLabel, grupo.turmas)}
                            title="Editar códigos de turma (máx. 2, dígito 0 a 9)"
                            aria-label={`Editar códigos de turma de ${grupo.docenteLabel}`}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[var(--hairline)] bg-[var(--paper-0)] text-[10px] font-semibold text-[var(--ink-2)] hover:text-[var(--ink-0)] cursor-pointer"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                            <span>Códigos</span>
                          </button>
                        )}
                      </div>
                      {isEditingCodes && (
                        <div className="space-y-1 pt-0.5">
                          <div className="flex flex-wrap items-center gap-1">
                            <input
                              type="text"
                              value={editingCodeValue}
                              onChange={(e) => {
                                setEditingCodeValue(e.target.value.toUpperCase());
                                setEditingCodeError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  saveEditingDocenteCodes(grupo.docenteLabel);
                                } else if (e.key === 'Escape') {
                                  setEditingCodeDocKey(null);
                                  setEditingCodeError(null);
                                }
                              }}
                              placeholder="Ex.: A0, A1"
                              className="w-28 rounded border border-[var(--brand)] bg-[var(--paper-0)] px-2 py-0.5 text-[11px] font-mono-code"
                            />
                            <button
                              type="button"
                              onClick={() => suggestNextDocenteCode(grupo.docenteLabel)}
                              title="Sugerir próximo código livre (0–9, S→X para substitutos)"
                              className="px-1.5 py-0.5 rounded border border-[var(--hairline)] bg-[var(--paper-2)] text-[10px] font-semibold cursor-pointer"
                            >
                              Auto
                            </button>
                            <button
                              type="button"
                              onClick={() => saveEditingDocenteCodes(grupo.docenteLabel)}
                              aria-label="Salvar códigos de turma"
                              className="p-1 rounded bg-[var(--brand)] text-white cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCodeDocKey(null);
                                setEditingCodeError(null);
                              }}
                              aria-label="Cancelar edição de códigos"
                              className="p-1 rounded border border-[var(--hairline)] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                          {editingCodeError && (
                            <div className="text-[10px] font-semibold text-[#B91C1C]">
                              {editingCodeError}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="text-[11px] font-semibold tabular-nums text-[var(--accent-text)] dark:text-[var(--accent-text)] shrink-0">
                      {okCount}/{grupo.itens.length} conformes
                    </div>
                  </div>
                  <div className="divide-y divide-[var(--hairline)]">
                    {grupo.itens.map((e) => {
                      const disp = getEmentaDisplayCodes(e);
                      return (
                        <div key={e.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-mono-code font-semibold text-[var(--ink-0)]">
                              {disp.cod}
                              {disp.turma ? ` · Turma ${disp.turma}` : ''}
                            </div>
                            <div className="text-[11px] text-[var(--ink-2)] truncate" title={disp.nome}>
                              {disp.nome}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (onCommitState) {
                                  onCommitState(
                                    (prev) => ({
                                      ...prev,
                                      ementas: prev.ementas.map((x) =>
                                        x.id === e.id ? toggleEmentaComRegra(x, 'enviou') : x
                                      ),
                                    }),
                                    'Status de envio atualizado.'
                                  );
                                } else {
                                  onToggleEmentaField(e.id, 'enviou');
                                }
                              }}
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                                e.enviou === 'Sim'
                                  ? 'bg-[var(--brand)] text-white'
                                  : 'bg-[var(--gold-soft)] text-[var(--gold-ink)] dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              Enviou: {e.enviou}
                            </button>
                            <button
                              type="button"
                              disabled={e.enviou !== 'Sim'}
                              onClick={() => {
                                if (onCommitState) {
                                  onCommitState(
                                    (prev) => ({
                                      ...prev,
                                      ementas: prev.ementas.map((x) =>
                                        x.id === e.id ? toggleEmentaComRegra(x, 'modelo') : x
                                      ),
                                    }),
                                    'Conformidade de modelo atualizada.'
                                  );
                                } else {
                                  onToggleEmentaField(e.id, 'modelo');
                                }
                              }}
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold ${
                                e.enviou !== 'Sim'
                                  ? 'opacity-45 cursor-not-allowed bg-[var(--paper-2)] text-[var(--ink-2)]'
                                  : e.modelo === 'Sim'
                                  ? 'bg-[var(--brand)] text-white cursor-pointer'
                                  : 'bg-[var(--paper-2)] text-[var(--ink-1)] cursor-pointer'
                              }`}
                            >
                              Modelo: {e.modelo}
                            </button>
                            {onCommitState && (
                              <button
                                type="button"
                                title="Excluir disciplina da conferência de ementas"
                                aria-label={`Excluir disciplina ${disp.cod} de ${grupo.docenteLabel}`}
                                onClick={() =>
                                  onCommitState(
                                    (prev) => ({
                                      ...prev,
                                      ementas: prev.ementas.filter((x) => x.id !== e.id),
                                    }),
                                    `Disciplina ${disp.cod} (${grupo.docenteLabel}) removida da conferência de ementas.`
                                  )
                                }
                                className="p-1.5 rounded-md text-[#B91C1C] hover:bg-red-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBTAB 2: CARREIRA FUNCIONAL */}
      {tab === 'funcional' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
              <div className="text-[11px] text-[var(--ink-2)]">Progressões Vencidas</div>
              <div className="font-serif-editorial text-xl font-semibold text-[#B91C1C] dark:text-[#FCA5A5] tabular-nums">
                {funcStats.vencidas}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
              <div className="text-[11px] text-[var(--ink-2)]">Em Andamento</div>
              <div className="font-serif-editorial text-xl font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)] tabular-nums">
                {funcStats.emAndamento}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
              <div className="text-[11px] text-[var(--ink-2)]">Titulares (Teto)</div>
              <div className="font-serif-editorial text-xl font-semibold text-[var(--ink-0)] tabular-nums">
                {funcStats.teto}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-3.5">
              <div className="text-[11px] text-[var(--ink-2)]">Previsões em {currentYearStr}</div>
              <div className="font-serif-editorial text-xl font-extrabold text-[var(--gold-ink)] tabular-nums">
                {previsoesAnoCorrente}
              </div>
              <div className="text-[11px] text-[var(--ink-2)] truncate mt-0.5">
                Mais antiga:{' '}
                {funcStats.maisAntigasVencidas[0]
                  ? `${nomeVisivelDocente(funcStats.maisAntigasVencidas[0].nome)} (${funcStats.maisAntigasVencidas[0].proximaProgr})`
                  : 'Nenhuma'}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--paper-0)] border border-[var(--hairline)]">
                  {(['TODAS', 'ASSISTENTE', 'ADJUNTO', 'ASSOCIADO', 'TITULAR'] as const).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCatFilter(cat)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                          catFilter === cat ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-2)]'
                        }`}
                      >
                        {cat}
                      </button>
                    )
                  )}
                </div>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--paper-0)] border border-[var(--hairline)]">
                  {(['TODOS', 'VENCIDA', 'EM ANDAMENTO', 'TETO'] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setVencFilter(v)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                        vencFilter === v
                          ? 'bg-[var(--paper-2)] text-[var(--ink-0)]'
                          : 'text-[var(--ink-2)]'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onRequestPushFuncional && (
                  <button
                    type="button"
                    onClick={onRequestPushFuncional}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--gold)] text-[#0C1A10] hover:opacity-90 cursor-pointer"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Salvar no Sheets</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv('acompanhamento_funcional_ssn.csv', [
                      ['Docente', 'Nível Atual', 'Próximo Nível', 'Última', 'Próxima', 'Situação'],
                      ...funcionalFiltrados.map((f) => [
                        nomeVisivelDocente(f.nome),
                        f.nivelAtual,
                        f.proximoNivel,
                        f.ultimaProgr,
                        f.proximaProgr,
                        f.vencimento,
                      ]),
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar CSV</span>
                </button>
              </div>
            </div>

            {onCommitState && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 text-xs items-center">
                <DocenteSelectField
                  value={novoFunc.nome}
                  onChange={(v) => setNovoFunc((f) => ({ ...f, nome: v }))}
                  docentes={state.docentes}
                  onlyEfetivos
                  compact
                  allowCustom
                  placeholder="— Selecionar docente —"
                  className="sm:col-span-4"
                />
                <select
                  value={novoFunc.nivelAtual}
                  onChange={(e) => setNovoFunc((f) => ({ ...f, nivelAtual: e.target.value }))}
                  className="sm:col-span-3 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1.5"
                >
                  {FUNCIONAL_NIVEL_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={novoFunc.proximaProgr}
                  onChange={(e) => setNovoFunc((f) => ({ ...f, proximaProgr: e.target.value }))}
                  placeholder="Próx. MM/AAAA"
                  className="sm:col-span-3 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5 font-mono-code"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!novoFunc.nome.trim()) return;
                    const prox = normalizarMesAno(novoFunc.proximaProgr);
                    if (!isValidMesAno(prox)) {
                      onNotify?.('Informe a data no formato MM/AAAA.');
                      return;
                    }
                    const novo: FuncionalRegistro = {
                      id: `FN-${Date.now()}`,
                      nome: nomeVisivelDocente(novoFunc.nome),
                      nivelAtual: novoFunc.nivelAtual,
                      proximoNivel: novoFunc.proximoNivel,
                      ultimaProgr: normalizarMesAno(novoFunc.ultimaProgr),
                      proximaProgr: prox,
                      vencimento: novoFunc.nivelAtual.includes('TITULAR') ? 'TETO' : 'EM ANDAMENTO',
                    };
                    onCommitState(
                      (prev) => ({ ...prev, funcional: [novo, ...prev.funcional] }),
                      `${novo.nome} incluído(a) no painel funcional.`
                    );
                    setNovoFunc((f) => ({ ...f, nome: '' }));
                  }}
                  className="sm:col-span-2 rounded-md bg-[var(--brand)] text-white font-semibold py-1.5 cursor-pointer"
                >
                  + Docente
                </button>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--hairline)] text-[var(--ink-2)]">
                    <th className="py-2 pr-3 font-semibold">Docente</th>
                    <th className="py-2 pr-3 font-semibold">Códigos (máx. 2)</th>
                    <th className="py-2 pr-3 font-semibold">Nível Atual</th>
                    <th className="py-2 pr-3 font-semibold">Próximo Nível</th>
                    <th className="py-2 pr-3 font-semibold">Última (MM/AAAA)</th>
                    <th className="py-2 pr-3 font-semibold">Próxima (MM/AAAA)</th>
                    <th className="py-2 pr-3 font-semibold">Situação</th>
                    <th className="py-2 pr-3 font-semibold">Alerta / Formulário</th>
                    <th className="py-2 text-right font-semibold">Remover</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]">
                  {funcionalFiltrados.map((f) => {
                    const docReg = findDocenteByNome(f.nome);
                    const fDocKey = chaveNormalizada(
                      canonicalizarNomeCadastro(nomeVisivelDocente(f.nome), state.docenteAliasMap)
                    );
                    const isEditingCodes = editingCodeDocKey === fDocKey;
                    const savedCodes = docReg?.codigosTurma || [];
                    return (
                    <tr key={f.id} className="hover:bg-[var(--paper-0)]">
                      <td className="py-2 pr-3 font-medium text-[var(--ink-0)]">
                        {nomeVisivelDocente(f.nome)}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {isEditingCodes ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={editingCodeValue}
                                onChange={(e) => {
                                  setEditingCodeValue(e.target.value.toUpperCase());
                                  setEditingCodeError(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    saveEditingDocenteCodes(f.nome);
                                  } else if (e.key === 'Escape') {
                                    setEditingCodeDocKey(null);
                                    setEditingCodeError(null);
                                  }
                                }}
                                placeholder="A0, A1"
                                className="w-24 rounded border border-[var(--brand)] bg-[var(--paper-0)] px-1.5 py-0.5 text-[11px] font-mono-code"
                              />
                              <button
                                type="button"
                                onClick={() => suggestNextDocenteCode(f.nome)}
                                title="Sugerir próximo código livre (0–9)"
                                className="px-1.5 py-0.5 rounded border border-[var(--hairline)] bg-[var(--paper-2)] text-[10px] font-semibold cursor-pointer"
                              >
                                Auto
                              </button>
                              <button
                                type="button"
                                onClick={() => saveEditingDocenteCodes(f.nome)}
                                aria-label="Salvar códigos"
                                className="p-1 rounded bg-[var(--brand)] text-white cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCodeDocKey(null);
                                  setEditingCodeError(null);
                                }}
                                aria-label="Cancelar"
                                className="p-1 rounded border border-[var(--hairline)] cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                            {editingCodeError && (
                              <div className="text-[10px] font-semibold text-[#B91C1C]">
                                {editingCodeError}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <span className="font-mono-code text-[11px] text-[var(--ink-1)]">
                              {savedCodes.length > 0 ? savedCodes.join(' · ') : '—'}
                            </span>
                            {onCommitState && docReg && (
                              <button
                                type="button"
                                onClick={() => startEditingDocenteCodes(f.nome)}
                                title="Editar códigos de turma (máx. 2, dígito 0 a 9)"
                                aria-label={`Editar códigos de ${nomeVisivelDocente(f.nome)}`}
                                className="p-0.5 rounded border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-2)] hover:text-[var(--ink-0)] cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        <select
                          aria-label={`Nível atual de ${f.nome}`}
                          value={f.nivelAtual}
                          onChange={(e) =>
                            onCommitState?.(
                              (prev) => ({
                                ...prev,
                                funcional: prev.funcional.map((x) =>
                                  x.id === f.id ? { ...x, nivelAtual: e.target.value } : x
                                ),
                              }),
                              'Nível atualizado.'
                            )
                          }
                          className="rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px]"
                        >
                          {!FUNCIONAL_NIVEL_OPTIONS.includes(
                            f.nivelAtual as (typeof FUNCIONAL_NIVEL_OPTIONS)[number]
                          ) && <option value={f.nivelAtual}>{f.nivelAtual}</option>}
                          {FUNCIONAL_NIVEL_OPTIONS.map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 pr-3">{f.proximoNivel}</td>
                      <td className="py-2 pr-3">
                        <input
                          type="text"
                          aria-label={`Última progressão de ${f.nome}`}
                          value={f.ultimaProgr}
                          onChange={(e) =>
                            onCommitState?.((prev) => ({
                              ...prev,
                              funcional: prev.funcional.map((x) =>
                                x.id === f.id
                                  ? { ...x, ultimaProgr: normalizarMesAno(e.target.value) }
                                  : x
                              ),
                            }))
                          }
                          placeholder="MM/AAAA"
                          className="w-24 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] font-mono-code"
                        />
                      </td>
                      <td className="py-2 pr-3">
                        <input
                          type="text"
                          aria-label={`Próxima progressão de ${f.nome}`}
                          value={f.proximaProgr}
                          onChange={(e) =>
                            onCommitState?.((prev) => ({
                              ...prev,
                              funcional: prev.funcional.map((x) =>
                                x.id === f.id
                                  ? { ...x, proximaProgr: normalizarMesAno(e.target.value) }
                                  : x
                              ),
                            }))
                          }
                          placeholder="MM/AAAA"
                          className={`w-24 rounded-md border px-2 py-1 text-[11px] font-mono-code ${
                            isValidMesAno(f.proximaProgr)
                              ? 'border-[var(--hairline)] bg-[var(--paper-0)]'
                              : 'border-red-500 bg-red-500/10'
                          }`}
                        />
                      </td>
                      <td className="py-2 pr-3">
                        <select
                          aria-label={`Situação de ${f.nome}`}
                          value={f.vencimento}
                          onChange={(e) =>
                            onCommitState?.((prev) => ({
                              ...prev,
                              funcional: prev.funcional.map((x) =>
                                x.id === f.id
                                  ? {
                                      ...x,
                                      vencimento: e.target.value as FuncionalRegistro['vencimento'],
                                    }
                                  : x
                              ),
                            }))
                          }
                          className={`rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] font-semibold ${
                            f.vencimento === 'VENCIDA'
                              ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                              : f.vencimento === 'EM ANDAMENTO'
                              ? 'text-[var(--accent-text)] dark:text-[var(--accent-text)]'
                              : 'text-[var(--ink-2)]'
                          }`}
                        >
                          <option value="EM ANDAMENTO">EM ANDAMENTO</option>
                          <option value="VENCIDA">VENCIDA</option>
                          <option value="TETO">TETO</option>
                        </select>
                      </td>
                      <td className="py-2 pr-3 min-w-[180px]">
                        {(() => {
                          const docKey = chaveNormalizada(canonicalizarNomeCadastro(f.nome, state.docenteAliasMap));
                          const formSignal = formAlertByDocente.get(docKey) || '';
                          return (
                            <div className="space-y-1">
                              <select
                                aria-label={`Alerta funcional de ${f.nome}`}
                                value={f.alertaEditavel || ''}
                                onChange={(e) =>
                                  onCommitState?.(
                                    (prev) => ({
                                      ...prev,
                                      funcional: prev.funcional.map((x) =>
                                        x.id === f.id ? { ...x, alertaEditavel: e.target.value } : x
                                      ),
                                    }),
                                    `Alerta de ${nomeVisivelDocente(f.nome)} atualizado.`
                                  )
                                }
                                className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-[11px] font-medium"
                              >
                                <option value="">Sem alerta</option>
                                <option value="Confirmado no Formulário">Confirmado no Formulário</option>
                                <option value="Em instrução SEI">Em instrução SEI</option>
                                <option value="Aguardando interstício">Aguardando interstício</option>
                                <option value="Afastamento / Licença prevista">Afastamento / Licença prevista</option>
                                <option value="Divergência a conferir">Divergência a conferir</option>
                                <option value="Teto Titular">Teto Titular</option>
                              </select>
                              {formSignal && (
                                <div className="text-[10.5px] text-[var(--gold-ink)] truncate">
                                  {formSignal}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-2 text-right">
                        {onCommitState && (
                          <button
                            type="button"
                            onClick={() =>
                              onCommitState(
                                (prev) => ({
                                  ...prev,
                                  funcional: prev.funcional.filter((x) => x.id !== f.id),
                                }),
                                `${f.nome} removido(a) do painel funcional.`
                              )
                            }
                            aria-label={`Remover ${f.nome}`}
                            className="p-1 rounded-md text-[#B91C1C] hover:bg-red-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Adicionar Vínculo Ementa */}
      {showAddEmenta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-5 space-y-3 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-serif-editorial text-base font-semibold">
                Adicionar Vínculo de Ementa ({ementaSemestre})
              </h4>
              <button
                type="button"
                onClick={() => setShowAddEmenta(false)}
                className="p-1 rounded-md border border-[var(--hairline)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={newEmenta.turma}
              onChange={(e) => setNewEmenta((f) => ({ ...f, turma: e.target.value }))}
              placeholder="Turma (ex.: A1)"
              className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5"
            />
            <div>
              <label className="block font-semibold mb-1 text-[var(--ink-1)]">Docente</label>
              <DocenteSelectField
                value={newEmenta.docente}
                onChange={(v) => setNewEmenta((f) => ({ ...f, docente: v }))}
                docentes={state.docentes}
                compact
                allowCustom
                allowCoDocencia
                placeholder="— Selecionar docente —"
              />
            </div>
            <DisciplinaAutocompleteField
              codigo={newEmenta.coddisc}
              nome={newEmenta.nomedisc}
              disciplinas={state.disciplinasCatalogo}
              compact
              onSelectDisciplina={(codigo, nome) =>
                setNewEmenta((f) => ({ ...f, coddisc: codigo, nomedisc: nome }))
              }
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddEmenta(false)}
                className="px-3 py-1.5 rounded-lg border border-[var(--hairline)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onCommitState?.(
                    (prev) => ({
                      ...prev,
                      ementas: [
                        {
                          id: `EM-${Date.now()}`,
                          semestre: ementaSemestre,
                          turma: newEmenta.turma,
                          docente: nomeVisivelDocente(newEmenta.docente),
                          coddisc: newEmenta.coddisc,
                          nomedisc: newEmenta.nomedisc,
                          enviou: 'Não',
                          modelo: 'Não',
                        },
                        ...prev.ementas,
                      ],
                    }),
                    'Novo vínculo de ementa adicionado.'
                  );
                  setShowAddEmenta(false);
                }}
                className="px-4 py-1.5 rounded-lg bg-[var(--brand)] text-white font-semibold cursor-pointer"
              >
                Adicionar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* A4 Print Preview Modal */}
      {printPreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="w-full max-w-5xl rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden my-4">
            <div className="px-5 py-3.5 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2 bg-[var(--paper-0)]">
              <div>
                <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Pré-visualização A4 ·{' '}
                  {tab === 'ementas'
                    ? `Controle de Ementas (${ementaSemestre})`
                    : 'Carreira Funcional Docente'}
                </h4>
                <p className="text-[11px] text-[var(--ink-2)]">
                  Formato oficial em tabela completa para conferência e impressão
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPrintPreviewOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-[var(--hairline)] text-xs font-semibold cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    executeElementPrint(
                      'ssn-colegiado-a4-sheet',
                      tab === 'ementas'
                        ? `Controle de Ementas ${ementaSemestre}`
                        : 'Carreira Funcional Docente SSN',
                      tab === 'ementas' ? 'portrait' : 'landscape'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[var(--brand)] text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir documento</span>
                </button>
              </div>
            </div>

            <div className="p-5 bg-[var(--paper-2)] overflow-auto max-h-[75vh]">
              <div id="ssn-colegiado-a4-sheet" className="ssn-pp bg-white p-6 rounded shadow-sm mx-auto">
                <div className="ssn-pp-h">
                  <div>
                    <div className="ssn-pp-t">
                      {tab === 'ementas'
                        ? `Controle Semestral de Ementas · ${ementaSemestre}`
                        : 'Acompanhamento de Carreira Funcional Docente'}
                    </div>
                    <div className="ssn-pp-s">
                      UFF · Escola de Serviço Social · Departamento de Serviço Social de Niterói (SSN)
                    </div>
                  </div>
                  <div className="ssn-pp-m">
                    <div>
                      <strong>Registros:</strong>{' '}
                      {tab === 'ementas' ? ementasDoSemestre.length : funcionalFiltrados.length}
                    </div>
                    <div>
                      <strong>Filtro:</strong> {docenteFilter || 'Todos os docentes'}
                    </div>
                  </div>
                </div>

                {tab === 'ementas' ? (
                  <table>
                    <thead>
                      <tr>
                        <th>Turma</th>
                        <th>Docente</th>
                        <th>Código</th>
                        <th>Disciplina</th>
                        <th>Enviou</th>
                        <th>Modelo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ementasDoSemestre.map((e) => (
                        <tr key={e.id}>
                          <td>{e.turma}</td>
                          <td className="font-semibold">{nomeVisivelDocente(e.docente)}</td>
                          <td>{e.coddisc}</td>
                          <td>{resolveDisciplinaNome(e.coddisc, e.nomedisc)}</td>
                          <td>{e.enviou}</td>
                          <td>{e.modelo}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>Docente</th>
                        <th>Nível Atual</th>
                        <th>Próximo Nível</th>
                        <th>Última</th>
                        <th>Próxima</th>
                        <th>Situação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {funcionalFiltrados.map((f) => (
                        <tr key={f.id}>
                          <td className="font-semibold">{nomeVisivelDocente(f.nome)}</td>
                          <td>{f.nivelAtual}</td>
                          <td>{f.proximoNivel}</td>
                          <td>{f.ultimaProgr}</td>
                          <td>{f.proximaProgr}</td>
                          <td className="font-semibold">{f.vencimento}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                <div className="ssn-pp-f">
                  <div>SSN · Ementas &amp; Carreira Funcional</div>
                  <div>Emitido via Plataforma Departamento SSN Integrado</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
