import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  Copy,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import {
  AlocacaoGrade,
  DiaSemana,
  OptativaCriterio,
  SalaRegistro,
  TurnoType,
  UnifiedOperationsState,
} from '../../domain/types';
import {
  avaliarCapacidadeAlocacao,
  gerarCodigoTurmaOptativa,
} from '../../domain/integration';
import { toCodCompleto } from '../../domain/normalization';
import { executeElementPrint } from '../../utils/printSheet';
import { DisciplinaAutocompleteField, DocenteSelectField } from '../shared/EntityPickers';

// 1. MODAL EDITAR / NOVA ALOCAÇÃO COM DEMANDA DO MAPA
export const AlocacaoEditModal: React.FC<{
  open: boolean;
  state: UnifiedOperationsState;
  semestre: string;
  initialAlocacao: AlocacaoGrade | null;
  preset?: { salaId?: string; dia?: DiaSemana; turno?: TurnoType; horario?: string } | null;
  onClose: () => void;
  onSave: (aloc: AlocacaoGrade, isNew: boolean) => void;
  onDelete: (id: string) => void;
  onDuplicate: (aloc: AlocacaoGrade) => void;
}> = ({
  open,
  state,
  semestre,
  initialAlocacao,
  preset,
  onClose,
  onSave,
  onDelete,
  onDuplicate,
}) => {
  const isNew = !initialAlocacao;
  const baseDraft: AlocacaoGrade = useMemo(() => {
    if (initialAlocacao) return { ...initialAlocacao };
    const firstSala = preset?.salaId || 'SEM-SALA';
    const turno = preset?.turno || 'Tarde';
    return {
      id: `AL-${Date.now()}`,
      semestre,
      docenteId: state.docentes[0]?.id || 'DOC-001',
      docenteNome: state.docentes[0]?.nome || '',
      disciplinaCodigo: 'SSN00291',
      disciplinaNome: 'Fundamentos Históricos e Teórico-Metodológicos do Serviço Social I-A',
      turma: '',
      dia: preset?.dia || 'Seg',
      horario: preset?.horario || (turno === 'Noite' ? '18-22' : '14-18'),
      turno,
      chSemanal: 4,
      salaId: firstSala,
      alunosPrevistos: 48,
      isOptativa: false,
      periodoCodigo: '2V',
    };
  }, [initialAlocacao, preset, semestre, state.salas, state.docentes]);

  const [draft, setDraft] = useState<AlocacaoGrade>(baseDraft);
  React.useEffect(() => {
    setDraft(baseDraft);
  }, [baseDraft, open]);

  const demandasMapa = useMemo(() => {
    const out: Array<{
      docenteNome: string;
      codigo: string;
      nome: string;
      turno: TurnoType | 'A critério da Comissão de Planejamento' | 'Ambas';
      diaPreferido: DiaSemana;
      horarioPreferido: string;
    }> = [];
    for (const r of state.respostasFormulario.filter((x) => x.semestre === semestre)) {
      for (const d of r.disciplinasSelecionadas) {
        if (d.codigo === 'DISPENSADO') continue;
        out.push({
          docenteNome: r.docenteNome,
          codigo: d.codigo,
          nome: d.nome,
          turno: d.turno,
          diaPreferido: d.diaPreferido,
          horarioPreferido: d.horarioPreferido,
        });
      }
    }
    return out.slice(0, 14);
  }, [state.respostasFormulario, semestre]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const aval = avaliarCapacidadeAlocacao(draft, state.salas);

  const handleSelectDisciplina = (
    codigo: string,
    nome: string,
    discFromCatalog?: (typeof state.disciplinasCatalogo)[number]
  ) => {
    const disc =
      discFromCatalog || state.disciplinasCatalogo.find((c) => c.codigo === codigo);
    setDraft((prev) => ({
      ...prev,
      disciplinaCodigo: codigo,
      disciplinaNome: disc ? disc.nome : nome,
      chSemanal: disc ? disc.chSemanal : prev.chSemanal,
      isOptativa: disc ? disc.tipo === 'optativa' : prev.isOptativa,
      isEvento: disc ? disc.tipo === 'evento' : prev.isEvento,
      periodoCodigo: disc
        ? disc.tipo === 'optativa'
          ? 'OP'
          : disc.tipo === 'evento'
          ? 'EV'
          : disc.periodoSugerido
          ? `${disc.periodoSugerido}${prev.turno === 'Noite' ? 'N' : 'V'}`
          : prev.periodoCodigo
        : prev.periodoCodigo,
    }));
  };

  const handleGerarTurmaOptativa = () => {
    const doc =
      state.docentes.find((d) => d.nome === draft.docenteNome) || state.docentes[0];
    if (!doc) return;
    const used = state.alocacoesGrade
      .filter((a) => a.semestre === semestre)
      .map((a) => a.turma);
    const code = gerarCodigoTurmaOptativa(doc, used);
    setDraft((prev) => ({ ...prev, turma: code, isOptativa: true, periodoCodigo: 'OP' }));
  };


  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label={isNew ? 'Nova Alocação na Grade' : 'Editar Alocação da Grade'}
      onClick={onClose}
    >
      <div
        className="animate-drawer-in w-full max-w-xl h-full overflow-y-auto border-l border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--gold)]/40 bg-[var(--brand-2)] px-5 py-3.5 text-white">
          <div>
            <h3 className="font-serif-editorial text-base font-semibold">
              {isNew ? 'Nova Alocação na Grade' : `Editar Alocação · ${draft.disciplinaCodigo}`}
            </h3>
            <div className="text-[11px] text-[#C2DBC9]">
              Semestre {semestre} · Gaveta lateral (Esc para fechar sem perder a rolagem)
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar gaveta de alocação"
            className="ssn-btn-press rounded-lg p-1.5 text-[#C2DBC9] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Demanda do Mapa Quick-Pick */}
          {demandasMapa.length > 0 && (
            <div className="rounded-xl border border-[var(--gold)]/40 bg-[var(--gold-soft)] p-3">
              <div className="font-semibold text-[#111D13] dark:text-[#F7ECC8] flex items-center gap-1.5 mb-2">
                <CalendarCheck2 className="w-3.5 h-3.5 text-[var(--gold-ink)]" />
                <span>Puxar Demanda do Mapa ({semestre}) — clique para preencher:</span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {demandasMapa.map((dem, idx) => (
                  <button
                    key={`${dem.codigo}-${dem.docenteNome}-${idx}`}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        docenteNome: dem.docenteNome,
                        disciplinaCodigo: toCodCompleto(dem.codigo),
                        disciplinaNome: dem.nome,
                        turno:
                          dem.turno === 'Ambas' ||
                          dem.turno === 'A critério da Comissão de Planejamento'
                            ? 'Noite'
                            : dem.turno,
                        dia: dem.diaPreferido,
                        horario: dem.turno === 'Tarde' ? '14-18' : '18-22',
                      }))
                    }
                    className="rounded-md border border-[var(--gold)]/50 bg-[var(--paper-1)] hover:bg-white px-2 py-1 text-[11px] text-[var(--ink-0)] cursor-pointer"
                  >
                    <strong>{dem.codigo}</strong> · {dem.docenteNome.split(' ')[0]} ({dem.turno})
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <DisciplinaAutocompleteField
                codigo={draft.disciplinaCodigo}
                nome={draft.disciplinaNome}
                disciplinas={state.disciplinasCatalogo}
                hideTcc={false}
                allowManualEdit={true}
                compact={true}
                label="Disciplina / Atividade do Catálogo (Código — Nome)"
                onSelectDisciplina={handleSelectDisciplina}
              />
            </div>

            <div>
              <DocenteSelectField
                label="Docente(s) (lista suspensa ou co-docência com /)"
                value={draft.docenteNome}
                onChange={(nome) => setDraft({ ...draft, docenteNome: nome })}
                docentes={state.docentes}
                includeSemDocente={true}
                allowCustom={true}
                allowCoDocencia={true}
                compact={true}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-[var(--ink-1)] mb-1">Turma</label>
                <div className="flex gap-1">
                  <input
                    aria-label="Código da turma"
                    value={draft.turma}
                    onChange={(e) => setDraft({ ...draft, turma: e.target.value.toUpperCase() })}
                    className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-2 text-xs font-semibold"
                  />
                  <button
                    type="button"
                    onClick={handleGerarTurmaOptativa}
                    title="Gerar código por inicial (Optativa)"
                    className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2 text-[10px] font-semibold hover:bg-[var(--paper-2)] cursor-pointer shrink-0"
                  >
                    Opt.
                  </button>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[var(--ink-1)] mb-1">
                  Período (1V..8N / OP / EV)
                </label>
                <input
                  aria-label="Período da alocação"
                  value={draft.periodoCodigo || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      periodoCodigo: e.target.value.toUpperCase(),
                      isOptativa: e.target.value.toUpperCase() === 'OP',
                      isEvento: e.target.value.toUpperCase() === 'EV',
                    })
                  }
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[var(--ink-1)] mb-1">Sala</label>
              <select
                aria-label="Sala da alocação"
                value={draft.salaId}
                onChange={(e) => setDraft({ ...draft, salaId: e.target.value })}
                className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-xs"
              >
                <option value="SEM-SALA">
                  Sala Virtual (Em espera — sem sala definida)
                </option>
                {state.salas.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.codigo} — {s.nome} ({s.modulacaoEspacoAvancado ?? s.capacidade} lug.)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-[var(--ink-1)] mb-1">Dia</label>
                <select
                  aria-label="Dia da semana"
                  value={draft.dia}
                  onChange={(e) => setDraft({ ...draft, dia: e.target.value as DiaSemana })}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-2 text-xs"
                >
                  {(['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as DiaSemana[]).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[var(--ink-1)] mb-1">Bloco / Horário</label>
                <select
                  aria-label="Horário da aula"
                  value={draft.horario}
                  onChange={(e) => {
                    const hor = e.target.value;
                    const turno: TurnoType = /^1[89]|^2[0-3]/.test(hor) ? 'Noite' : 'Tarde';
                    const ch = hor === '14-16' || hor === '16-18' || hor === '18-20' || hor === '20-22' ? 2 : 4;
                    setDraft({ ...draft, horario: hor, turno, chSemanal: ch });
                  }}
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-2 text-xs font-mono-code"
                >
                  {['14-16', '16-18', '14-18', '18-20', '20-22', '18-22'].map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                  {!['14-16', '16-18', '14-18', '18-20', '20-22', '18-22'].includes(draft.horario) && (
                    <option value={draft.horario}>{draft.horario}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[var(--ink-1)] mb-1">Alunos Prev.</label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  aria-label="Alunos previstos"
                  value={draft.alunosPrevistos}
                  onChange={(e) =>
                    setDraft({ ...draft, alunosPrevistos: Number(e.target.value) || 40 })
                  }
                  className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          {aval.avisosInfra.length > 0 && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:border-blue-800 dark:text-blue-200 px-3 py-2 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                <strong>Atenção (não-bloqueante):</strong> {aval.avisosInfra.join(' · ')}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] bg-[var(--paper-0)] px-5 py-3">
          <div className="flex items-center gap-2">
            {!isNew && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onDelete(draft.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDuplicate(draft);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] hover:bg-[var(--paper-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Duplicar</span>
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft, isNew);
                onClose();
              }}
              className="rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-4 py-1.5 text-xs font-semibold cursor-pointer"
            >
              {isNew ? 'Inserir na Grade' : 'Salvar Alterações'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// 2. MODAL CRITÉRIOS DA FILA DE OPTATIVAS
export const CriteriosFilaModal: React.FC<{
  open: boolean;
  criterios: OptativaCriterio[];
  onClose: () => void;
  onSaveAll: (next: OptativaCriterio[]) => void;
}> = ({ open, criterios, onClose, onSaveAll }) => {
  const [drafts, setDrafts] = useState<OptativaCriterio[]>(criterios);
  React.useEffect(() => {
    setDrafts(criterios);
  }, [criterios, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Critérios da Fila de Optativas"
    >
      <div className="animate-modal-settle w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between bg-[var(--brand-2)] px-5 py-3.5 text-white">
          <div>
            <h3 className="font-serif-editorial text-base font-semibold">
              Critérios da Fila de Optativas · Departamento SSN
            </h3>
            <div className="text-[11px] text-[#A9C78B]">
              Vigente (VIG), Gestão (GES), Pontuação (PTS), SSN/Comissão e Minuta Art. 1º–3º
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar critérios"
            className="rounded-lg p-1.5 text-[#A9C78B] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3 text-xs">
          {drafts.map((c, idx) => (
            <div
              key={c.id}
              className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-0)] p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  aria-label={`Código critério ${c.id}`}
                  value={c.codigo}
                  onChange={(e) =>
                    setDrafts((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, codigo: e.target.value } : x))
                    )
                  }
                  className="w-24 rounded border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1 font-mono-code font-semibold"
                />
                <select
                  aria-label={`Categoria critério ${c.id}`}
                  value={c.categoria}
                  onChange={(e) =>
                    setDrafts((prev) =>
                      prev.map((x, i) =>
                        i === idx
                          ? { ...x, categoria: e.target.value as OptativaCriterio['categoria'] }
                          : x
                      )
                    )
                  }
                  className="rounded border border-[var(--hairline)] bg-[var(--paper-1)] px-2 py-1"
                >
                  {['Vigente', 'Gestão', 'Pontuação', 'SSN/Comissão', 'Minuta'].map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <input
                  aria-label={`Título critério ${c.id}`}
                  value={c.titulo}
                  onChange={(e) =>
                    setDrafts((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, titulo: e.target.value } : x))
                    )
                  }
                  className="flex-1 rounded border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1 font-semibold"
                />
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={c.ativo}
                    onChange={(e) =>
                      setDrafts((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, ativo: e.target.checked } : x))
                      )
                    }
                  />
                  <span>Ativo</span>
                </label>
              </div>
              <textarea
                rows={2}
                aria-label={`Descrição critério ${c.id}`}
                value={c.descricao}
                onChange={(e) =>
                  setDrafts((prev) =>
                    prev.map((x, i) => (i === idx ? { ...x, descricao: e.target.value } : x))
                  )
                }
                className="w-full rounded border border-[var(--hairline)] bg-[var(--paper-1)] px-2.5 py-1.5"
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] bg-[var(--paper-0)] px-5 py-3">
          <button
            type="button"
            onClick={() =>
              setDrafts((prev) => [
                ...prev,
                {
                  id: `CRIT-${Date.now()}`,
                  codigo: `SSN-${prev.length + 1}`,
                  categoria: 'Gestão',
                  titulo: 'Novo Critério Departamental',
                  descricao: '',
                  ativo: true,
                },
              ])
            }
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar Critério</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="button"
              onClick={() => {
                onSaveAll(drafts);
                onClose();
              }}
              className="rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-4 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Salvar Critérios
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// 3. MODAL PRÉ-VISUALIZAÇÃO & IMPRESSÃO A4 PAISAGEM (GRADE UNIFICADA + QUADRO ORDENADO + ENSALAMENTO)
const DIAS_PRINT: Array<{ dia: DiaSemana; label: string }> = [
  { dia: 'Seg', label: '2ª FEIRA' },
  { dia: 'Ter', label: '3ª FEIRA' },
  { dia: 'Qua', label: '4ª FEIRA' },
  { dia: 'Qui', label: '5ª FEIRA' },
  { dia: 'Sex', label: '6ª FEIRA' },
];

export const PlanejamentoPrintModal: React.FC<{
  open: boolean;
  semestre: string;
  alocacoesOrdenadas: AlocacaoGrade[];
  salas: UnifiedOperationsState['salas'];
  turnoView?: 'Vespertino' | 'Noturno' | 'Todos';
  defaultLayout?: 'matriz' | 'lista' | 'ensalamento';
  onClose: () => void;
}> = ({
  open,
  semestre,
  alocacoesOrdenadas,
  salas,
  turnoView = 'Vespertino',
  defaultLayout = 'matriz',
  onClose,
}) => {
  const [layout, setLayout] = useState<'matriz' | 'lista' | 'ensalamento'>(defaultLayout);
  const [turnoPrint, setTurnoPrint] = useState<'Vespertino' | 'Noturno' | 'Todos'>(turnoView);

  React.useEffect(() => {
    if (open) {
      setLayout(defaultLayout);
      setTurnoPrint(turnoView);
    }
  }, [open, defaultLayout, turnoView]);

  const salasMap = useMemo(() => new Map(salas.map((s) => [s.id, s])), [salas]);

  const alocacoesTurno = useMemo(() => {
    return alocacoesOrdenadas.filter((a) => {
      if (turnoPrint === 'Vespertino') {
        return a.turno === 'Tarde' || /^1[46]/.test(a.horario);
      }
      if (turnoPrint === 'Noturno') {
        return a.turno === 'Noite' || /^18|^20/.test(a.horario);
      }
      return true;
    });
  }, [alocacoesOrdenadas, turnoPrint]);

  const salasOrdenadas = useMemo<SalaRegistro[]>(() => {
    const activeIds = new Set(alocacoesTurno.map((a) => a.salaId));
    return [...salas]
      .filter((s) =>
        activeIds.size === 0
          ? true
          : activeIds.has(s.id) ||
            ['201', '203', '205', '207', '214', '216', '218', '303', '401', '414', 'AV'].includes(
              s.codigo
            )
      )
      .sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }));
  }, [salas, alocacoesTurno]);

  if (!open) return null;

  const tituloDoc =
    layout === 'matriz'
      ? `Grade Unificada (${turnoPrint}) · ${semestre}`
      : layout === 'ensalamento'
      ? `Ensalamento & Infraestrutura (${turnoPrint}) · ${semestre}`
      : `Quadro Ordenado de Horários · ${semestre}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pré-visualização de Impressão A4 Paisagem"
    >
      <div className="animate-modal-settle w-full max-w-6xl max-h-[92vh] flex flex-col rounded-2xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--brand-2)] px-5 py-3.5 text-white">
          <div>
            <h3 className="font-serif-editorial text-base font-semibold">
              Pré-visualização A4 Paisagem · {tituloDoc}
            </h3>
            <div className="text-[11px] text-[#A9C78B]">
              Grade Unificada (Sala × 2ª–6ª), Quadro Ordenado ou Ensalamento · Rodapé dourado · Zero PII
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Modo de layout de impressão"
              value={layout}
              onChange={(e) => setLayout(e.target.value as 'matriz' | 'lista' | 'ensalamento')}
              className="rounded-lg border border-white/25 bg-[var(--brand-2)] text-white px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="matriz">Grade Unificada (Matriz Sala × Dias)</option>
              <option value="lista">Quadro Ordenado (Lista)</option>
              <option value="ensalamento">Ensalamento &amp; Infraestrutura</option>
            </select>

            <select
              aria-label="Turno de impressão"
              value={turnoPrint}
              onChange={(e) => setTurnoPrint(e.target.value as 'Vespertino' | 'Noturno' | 'Todos')}
              className="rounded-lg border border-white/25 bg-[var(--brand-2)] text-white px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="Vespertino">Vespertino (14h–18h)</option>
              <option value="Noturno">Noturno (18h–22h)</option>
              <option value="Todos">Todos os turnos</option>
            </select>

            <button
              type="button"
              onClick={() =>
                executeElementPrint('ssn-planejamento-a4-sheet', tituloDoc, 'landscape')
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gold)] hover:opacity-90 text-[#111D13] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir documento</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar pré-visualização"
              className="rounded-lg p-1.5 text-[#A9C78B] hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-[var(--brand-soft)] p-5">
          <div
            id="ssn-planejamento-a4-sheet"
            className="ssn-pp mx-auto max-w-[1100px] rounded-xl bg-white p-6 text-[#111D13] shadow-sm border border-[#CFD8CC]"
          >
            <div className="ssn-pp-h">
              <div>
                <div className="ssn-pp-t">{tituloDoc}</div>
                <div className="ssn-pp-s">
                  Universidade Federal Fluminense · Escola de Serviço Social · Departamento SSN
                </div>
              </div>
              <div className="ssn-pp-m">
                <div>
                  <strong>Alocações:</strong> {layout === 'lista' ? alocacoesOrdenadas.length : alocacoesTurno.length} ·{' '}
                  <strong>Salas:</strong> {salasOrdenadas.length}
                </div>
                <div>Emitido em {new Date().toLocaleDateString('pt-BR')} · Tolerância +8 lug.</div>
              </div>
            </div>

            {layout === 'matriz' ? (
              <table>
                <thead>
                  <tr>
                    <th style={{ width: '11%' }}>Sala / Cap.</th>
                    {DIAS_PRINT.map((d) => (
                      <th key={d.dia} style={{ width: '17.8%' }}>
                        {d.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {salasOrdenadas.map((sala) => {
                    const cap = sala.modulacaoEspacoAvancado ?? sala.capacidade;
                    const rowAlocs = alocacoesTurno.filter((a) => a.salaId === sala.id);
                    return (
                      <tr key={sala.id}>
                        <td>
                          <div style={{ fontWeight: 700, fontSize: '11px' }}>{sala.codigo}</div>
                          <div style={{ fontSize: '9px', color: '#4B5563' }}>{cap} lug.</div>
                          {(!sala.arCondicionado || sala.datashowSemHdmi) && (
                            <div style={{ fontSize: '8px', color: '#1D4ED8', marginTop: '2px' }}>
                              Atenção: {sala.arCondicionado ? 's/ HDMI' : 'Sem AC'}
                            </div>
                          )}
                        </td>
                        {DIAS_PRINT.map(({ dia }) => {
                          const items = rowAlocs
                            .filter((a) => a.dia === dia)
                            .sort((a, b) => a.horario.localeCompare(b.horario));
                          return (
                            <td key={`${sala.id}-${dia}`}>
                              {items.map((item) => {
                                const isEv = item.isEvento || item.periodoCodigo === 'EV';
                                const aval = avaliarCapacidadeAlocacao(item, salas);
                                return (
                                  <div
                                    key={item.id}
                                    style={{
                                      marginBottom: '4px',
                                      padding: '4px 5px',
                                      borderRadius: '4px',
                                      border: isEv ? '1px solid #D4A017' : '1px solid #CFD8CC',
                                      backgroundColor: isEv ? '#F7ECC8' : '#F8FAF7',
                                    }}
                                  >
                                    <div style={{ fontWeight: 700, fontSize: '9.5px' }}>
                                      {item.disciplinaCodigo}
                                      {item.turma ? ` ${item.turma}` : ''} ·{' '}
                                      {item.periodoCodigo || (item.isOptativa ? 'OP' : '—')} ·{' '}
                                      {item.horario}
                                    </div>
                                    <div style={{ fontSize: '9px', lineHeight: 1.25 }}>
                                      {item.disciplinaNome}
                                    </div>
                                    <div style={{ fontSize: '8.5px', color: '#374151', marginTop: '1px' }}>
                                      {item.docenteNome || 'Sem docente'}
                                      {aval.excesso > 0 ? ` (+${aval.excesso} lug.)` : ''}
                                    </div>
                                  </div>
                                );
                              })}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="ssn-pp-tot">
                    <td colSpan={4}>Total na Grade Unificada ({turnoPrint} · {semestre})</td>
                    <td colSpan={2} className="num">
                      {alocacoesTurno.length} alocação(ões) · {salasOrdenadas.length} sala(s)
                    </td>
                  </tr>
                </tfoot>
              </table>
            ) : layout === 'ensalamento' ? (
              <table>
                <thead>
                  <tr>
                    <th style={{ width: '10%' }}>Sala</th>
                    <th style={{ width: '10%' }}>Cap.</th>
                    <th style={{ width: '25%' }}>Infraestrutura</th>
                    <th style={{ width: '55%' }}>Disciplinas Alocadas ({turnoPrint})</th>
                  </tr>
                </thead>
                <tbody>
                  {salasOrdenadas.map((sala) => {
                    const cap = sala.modulacaoEspacoAvancado ?? sala.capacidade;
                    const items = alocacoesTurno.filter((a) => a.salaId === sala.id);
                    return (
                      <tr key={sala.id}>
                        <td style={{ fontWeight: 700 }}>{sala.codigo}</td>
                        <td>{cap} lug.</td>
                        <td>{sala.infraResumo || 'Infraestrutura padrão ESS'}</td>
                        <td>
                          {items.length === 0
                            ? 'Sem alocações no turno selecionado'
                            : items
                                .map(
                                  (a) =>
                                    `${a.dia} ${a.horario} · ${a.disciplinaCodigo} (${a.periodoCodigo || a.turma || '—'}) — ${a.docenteNome || 'Sem docente'}`
                                )
                                .join(' | ')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="ssn-pp-tot">
                    <td colSpan={3}>Totais do Ensalamento ({turnoPrint})</td>
                    <td className="num">
                      {salasOrdenadas.length} sala(s) · {alocacoesTurno.length} alocação(ões)
                    </td>
                  </tr>
                </tfoot>
              </table>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Turma</th>
                    <th>Período</th>
                    <th>Disciplina / Evento</th>
                    <th>Docente(s)</th>
                    <th>Dia / Horário</th>
                    <th>Sala (Cap.)</th>
                  </tr>
                </thead>
                <tbody>
                  {alocacoesOrdenadas.map((a) => {
                    const s = salasMap.get(a.salaId);
                    return (
                      <tr key={a.id}>
                        <td style={{ fontWeight: 700 }}>{a.disciplinaCodigo}</td>
                        <td style={{ fontWeight: 700 }}>{a.turma || '—'}</td>
                        <td>{a.periodoCodigo || (a.isOptativa ? 'OP' : '—')}</td>
                        <td>{a.disciplinaNome}</td>
                        <td>{a.docenteNome || 'Sem docente'}</td>
                        <td>
                          {a.dia} · {a.horario} ({a.turno})
                        </td>
                        <td>
                          {s ? `${s.codigo} (${s.modulacaoEspacoAvancado ?? s.capacidade} lug.)` : a.salaId}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="ssn-pp-tot">
                    <td colSpan={5}>Totais do Quadro ({semestre})</td>
                    <td colSpan={2} className="num">
                      {alocacoesOrdenadas.length} turma(s)/atividade(s) · {salas.length} salas oficiais
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}

            <div className="ssn-pp-f">
              <div>SSN · Planejamento &amp; Salas ({semestre})</div>
              <div>EV destacado em dourado · Tolerância de +8 cadeiras não-bloqueante</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
