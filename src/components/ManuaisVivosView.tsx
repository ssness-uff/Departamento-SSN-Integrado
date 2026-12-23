import React, { useMemo, useState } from 'react';
import { CheckSquare, ExternalLink, FileText, Printer, Square, X } from 'lucide-react';
import {
  ChecklistItem,
  LivingManualSection,
  ModuloHubId,
  RouteMode,
  UnifiedOperationsState,
} from '../domain/types';
import { computeChecklistDashboardStats } from '../domain/integration';
import { executeElementPrint } from '../utils/printSheet';

interface ManuaisVivosViewProps {
  state: UnifiedOperationsState;
  onToggleChecklist: (id: string) => void;
  onNavigateModule: (mod: ModuloHubId) => void;
  onSwitchRouteMode: (mode: RouteMode) => void;
  onExportManualToDoc: (manual: LivingManualSection, itens: ChecklistItem[]) => void;
}

export const ManuaisVivosView: React.FC<ManuaisVivosViewProps> = ({
  state,
  onToggleChecklist,
  onNavigateModule,
  onSwitchRouteMode,
  onExportManualToDoc,
}) => {
  const [catFilter, setCatFilter] = useState<'Todas' | LivingManualSection['categoria']>('Todas');
  const [selectedManualId, setSelectedManualId] = useState<string>(
    state.manuaisVivos[0]?.id || 'man-form-docente'
  );
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);

  const stats = useMemo(
    () => computeChecklistDashboardStats(state.checklists, state.manuaisVivos),
    [state.checklists, state.manuaisVivos]
  );

  const filteredManuals = useMemo(
    () =>
      state.manuaisVivos.filter((m) =>
        catFilter === 'Todas' ? true : m.categoria === catFilter
      ),
    [state.manuaisVivos, catFilter]
  );

  const manualAtivo =
    filteredManuals.find((m) => m.id === selectedManualId) ||
    filteredManuals[0] ||
    state.manuaisVivos[0];

  const itensManual = state.checklists.filter((c) => c.manualId === manualAtivo?.id);

  const categories: Array<{ id: 'Todas' | LivingManualSection['categoria']; label: string }> = [
    { id: 'Todas', label: 'Todas' },
    { id: 'formulario', label: 'Formulário & Mapa' },
    { id: 'planejamento', label: 'Planejamento & Salas' },
    { id: 'processos', label: 'Processos SEI & SCDP' },
    { id: 'dts', label: 'DTS & Comissões' },
    { id: 'colegiado', label: 'Plenárias & Colegiado' },
    { id: 'concursos', label: 'Concursos' },
    { id: 'gedoc', label: 'Gerador de Documentos' },
    { id: 'patrimonio', label: 'Patrimônio' },
    { id: 'workspace', label: 'Workspace & Sistemas' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
            Manuais Vivos &amp; Checklists Operacionais · {state.semestreAtivo}
          </h3>
          <p className="text-xs text-[var(--ink-2)]">
            Guias práticos de todas as abas e funcionalidades da plataforma, conectados ao estado em tempo real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {manualAtivo && (
            <button
              type="button"
              onClick={() => onExportManualToDoc(manualAtivo, itensManual)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Exportar para Google Docs</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onSwitchRouteMode('gestao-manual')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[var(--gold)] text-[#111D13] hover:opacity-90 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Dashboard Exclusivo de Gestores</span>
          </button>
          <button
            type="button"
            onClick={() => setPrintPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-1)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir Manual A4</span>
          </button>
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--paper-1)] border border-[var(--hairline)] w-fit">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCatFilter(cat.id)}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
              catFilter === cat.id ? 'bg-[var(--brand)] text-white' : 'text-[var(--ink-2)]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Manual List */}
        <div className="lg:col-span-4 space-y-2.5">
          {filteredManuals.map((m) => {
            const mStat = stats.porManual.find((p) => p.manualId === m.id);
            const active = m.id === manualAtivo?.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedManualId(m.id)}
                className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--brand)] bg-[var(--paper-1)]'
                    : 'border-[var(--hairline)] bg-[var(--paper-1)] hover:border-[var(--brand)]/40'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-[var(--ink-2)] tabular-nums">
                  <span className="font-mono-code font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                    {m.codigo} · {m.versao}
                  </span>
                  <span>{mStat?.percentual ?? 100}%</span>
                </div>
                <div className="mt-1 text-sm font-semibold text-[var(--ink-0)]">
                  {m.titulo}
                </div>
                <div className="mt-1 text-xs text-[var(--ink-2)]">
                  {m.publicoAlvo} · {m.indicadorVivo}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Living Manual Detail & Live Checklist */}
        {manualAtivo && (
          <div className="lg:col-span-8 space-y-5">
            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-mono-code font-semibold text-[#3F7A2E] dark:text-[var(--accent-text)]">
                    {manualAtivo.codigo} · {manualAtivo.categoria} · {manualAtivo.publicoAlvo} · Atualizado em {manualAtivo.atualizadoEm}
                  </div>
                  <h4 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)] mt-1">
                    {manualAtivo.titulo}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateModule(manualAtivo.moduloDestino)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-1)] hover:bg-[var(--paper-2)] cursor-pointer"
                >
                  Ir ao Módulo →
                </button>
              </div>

              <p className="text-sm text-[var(--ink-1)] leading-relaxed">
                {manualAtivo.resumo}
              </p>

              {manualAtivo.regrasSemestre2 && (
                <div className="rounded-lg border border-[var(--gold)]/50 bg-[var(--gold-soft)] p-3.5 text-xs text-[var(--ink-0)]">
                  <span className="font-semibold">Regra Operacional &amp; Semestral: </span>
                  {manualAtivo.regrasSemestre2}
                </div>
              )}

              <div>
                <div className="text-xs font-semibold text-[var(--ink-0)] mb-2">
                  Procedimentos Operacionais Padronizados
                </div>
                <ol className="space-y-2 text-xs text-[var(--ink-1)] list-decimal pl-4">
                  {manualAtivo.passos.map((passo, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {passo}
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h5 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Checklist Vivo de Execução ({itensManual.filter((i) => i.concluido).length}/{itensManual.length})
                </h5>
                <span className="text-xs text-[var(--ink-2)]">
                  Sincronizado em tempo real com o Dashboard dos Gestores
                </span>
              </div>

              {itensManual.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--hairline)] p-4 text-xs text-[var(--ink-2)]">
                  Este manual operacional serve como guia de referência contínua do módulo. Você pode criar tarefas vinculadas a ele pelo Dashboard Exclusivo de Gestores.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {itensManual.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onToggleChecklist(item.id)}
                      className="w-full text-left rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 hover:border-[var(--brand)]/50 transition-colors flex items-start gap-3 cursor-pointer"
                    >
                      {item.concluido ? (
                        <CheckSquare className="w-4 h-4 text-[var(--accent-text)] dark:text-[var(--accent-text)] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-[var(--ink-2)] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-sm font-semibold ${
                            item.concluido
                              ? 'line-through text-[var(--ink-2)]'
                              : 'text-[var(--ink-0)]'
                          }`}
                        >
                          {item.titulo}
                        </div>
                        <div className="text-xs text-[var(--ink-2)] mt-0.5">
                          {item.descricao}
                        </div>
                        <div className="mt-1.5 text-[11px] text-[var(--ink-2)] tabular-nums">
                          {item.setor} · Responsável: {item.responsavel} · Prazo: {item.prazo} · Prioridade: {item.prioridade}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* A4 Print Preview Modal */}
      {printPreviewOpen && manualAtivo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden my-4">
            <div className="px-5 py-3.5 border-b border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2 bg-[var(--paper-0)]">
              <div>
                <h4 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                  Pré-visualização A4 · {manualAtivo.codigo} — {manualAtivo.titulo}
                </h4>
                <p className="text-[11px] text-[var(--ink-2)]">
                  Manual Vivo completo com procedimentos passo a passo e checklist atualizado
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPrintPreviewOpen(false)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--hairline)] text-xs font-semibold cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Fechar</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    executeElementPrint(
                      'ssn-manual-a4-sheet',
                      `${manualAtivo.codigo} — ${manualAtivo.titulo}`,
                      'portrait'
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
              <div id="ssn-manual-a4-sheet" className="ssn-pp bg-white p-6 rounded shadow-sm mx-auto max-w-[820px]">
                <div className="ssn-pp-h">
                  <div>
                    <div className="ssn-pp-t">
                      {manualAtivo.codigo} · {manualAtivo.titulo}
                    </div>
                    <div className="ssn-pp-s">
                      UFF · Escola de Serviço Social · Manuais Vivos SSN · Semestre {state.semestreAtivo}
                    </div>
                  </div>
                  <div className="ssn-pp-m">
                    <div>
                      <strong>Versão:</strong> {manualAtivo.versao} · <strong>Atualizado:</strong>{' '}
                      {manualAtivo.atualizadoEm}
                    </div>
                    <div>
                      <strong>Público-alvo:</strong> {manualAtivo.publicoAlvo}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] leading-relaxed mb-3">{manualAtivo.resumo}</p>

                {manualAtivo.regrasSemestre2 && (
                  <div className="rounded border border-[var(--gold)] bg-[var(--gold-soft)] p-2.5 text-[10px] mb-3">
                    <strong>Regra Operacional:</strong> {manualAtivo.regrasSemestre2}
                  </div>
                )}

                <div className="ssn-pp-sec-title">Procedimentos Operacionais Padronizados</div>
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: '40px' }}>#</th>
                      <th>Passo Operacional</th>
                    </tr>
                  </thead>
                  <tbody>
                    {manualAtivo.passos.map((p, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td>{p}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {itensManual.length > 0 && (
                  <>
                    <div className="ssn-pp-sec-title">Checklist Vivo Associado</div>
                    <table>
                      <thead>
                        <tr>
                          <th>Status</th>
                          <th>Item</th>
                          <th>Setor</th>
                          <th>Prazo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {itensManual.map((it) => (
                          <tr key={it.id}>
                            <td className="font-semibold">{it.concluido ? 'Concluído' : 'Pendente'}</td>
                            <td>{it.titulo}</td>
                            <td>{it.setor}</td>
                            <td>{it.prazo}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}

                <div className="ssn-pp-f">
                  <div>SSN · Manual Vivo Operacional ({manualAtivo.codigo})</div>
                  <div>{manualAtivo.indicadorVivo}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
