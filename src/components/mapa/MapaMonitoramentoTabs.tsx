import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  GitMerge,
  Plus,
  UserCheck,
} from 'lucide-react';
import { UnifiedOperationsState } from '../../domain/types';
import {
  computeMapaMetricas,
  detectMapaAlertas,
  MapaAlertaItem,
} from '../../domain/integration';
import { canonicalizarNomeCadastro } from '../../domain/unification';
import { chaveNormalizada, toCodCompleto } from '../../domain/normalization';

export const MapaMonitoramentoTabs: React.FC<{
  tab: 'pendencias' | 'entregas' | 'alertas' | 'historico';
  state: UnifiedOperationsState;
  semestre: string;
  searchQuery: string;
  onCommitState: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
  onNotify: (msg: string) => void;
}> = ({ tab, state, semestre, searchQuery, onCommitState, onNotify }) => {
  const [cargoValidar, setCargoValidar] = useState('Não exercendo cargo');
  const metricas = useMemo(() => computeMapaMetricas(state, semestre), [state, semestre]);
  const alertas = useMemo(() => detectMapaAlertas(state, semestre), [state, semestre]);
  const q = chaveNormalizada(searchQuery);

  const handleValidarManual = (docenteNome: string, cargo: string = 'Validado Manualmente') => {
    onCommitState(
      (prev) => ({
        ...prev,
        mapaEntregas: [
          ...(prev.mapaEntregas || []),
          {
            id: `MEN-MAN-${Date.now()}`,
            semestre,
            docenteNome,
            origem: 'Validacao Manual',
            cargo,
            dataRegistro: new Date().toISOString().slice(0, 10),
          },
        ],
        auditoriaMapa: [
          {
            id: `AUD-${Date.now()}`,
            timestamp: new Date().toISOString(),
            usuario: 'Gestão SSN',
            aba: 'Entregas',
            linha: docenteNome,
            campo: 'Validação Manual',
            valorAntigo: 'Pendente',
            valorNovo: `Validado (${cargo})`,
            operacao: 'CONFIRM_DOCENTE' as const,
          },
          ...(prev.auditoriaMapa || []),
        ].slice(0, 60),
      }),
      `Entrega de ${docenteNome} validada manualmente em ${semestre}.`
    );
  };

  const handleCopiarPendentes = async () => {
    const names = metricas.pendentesLista.map((d) => d.nome).join('\n');
    try {
      await navigator.clipboard.writeText(names);
      onNotify(`Lista com ${metricas.pendentesLista.length} docentes pendentes copiada.`);
    } catch {
      onNotify(`${metricas.pendentesLista.length} docentes pendentes listados.`);
    }
  };

  const handleResolveAlerta = (alerta: MapaAlertaItem) => {
    if (alerta.tipo === 'codigo_inexistente' && alerta.codigoPendente) {
      onCommitState(
        (prev) => ({
          ...prev,
          disciplinasCatalogo: [
            ...prev.disciplinasCatalogo,
            {
              codigo: toCodCompleto(alerta.codigoPendente!),
              nome: `Disciplina ${alerta.codigoPendente} (Incluída via Alertas)`,
              chSemanal: 4,
              tipo: 'obrigatoria',
            },
          ],
          alertasConferidos: [...prev.alertasConferidos, alerta.id],
          auditoriaMapa: [
            {
              id: `AUD-${Date.now()}`,
              timestamp: new Date().toISOString(),
              usuario: 'Gestão SSN',
              aba: 'Alertas',
              linha: alerta.codigoPendente!,
              campo: 'Catálogo',
              valorAntigo: 'Ausente',
              valorNovo: 'Incluída no Catálogo',
              operacao: 'VALIDATE_ALERT' as const,
            },
            ...(prev.auditoriaMapa || []),
          ].slice(0, 60),
        }),
        `Código ${alerta.codigoPendente} incluído no catálogo oficial.`
      );
      return;
    }

    if (alerta.tipo === 'docente_nao_cadastrado' && alerta.docenteNome) {
      const canon = canonicalizarNomeCadastro(alerta.docenteNome);
      onCommitState(
        (prev) => ({
          ...prev,
          docentes: [
            ...prev.docentes,
            {
              id: `DOC-AL-${Date.now()}`,
              nome: canon,
              vinculo: 'efetivo',
              depto: 'Serviço Social - SSN',
              cargoGestao: 'nenhum',
              ativo: true,
            },
          ],
          alertasConferidos: [...prev.alertasConferidos, alerta.id],
        }),
        `Docente ${canon} confirmado na Base de Docentes.`
      );
      return;
    }

    if (alerta.tipo === 'pesquisa_similar' && alerta.recordIds?.length) {
      const grpId = `GRP-PESQ-${Date.now()}`;
      onCommitState(
        (prev) => ({
          ...prev,
          mapaPesquisas: (prev.mapaPesquisas || []).map((p) =>
            alerta.recordIds!.includes(p.id)
              ? {
                  ...p,
                  grupoVisualId: grpId,
                  nucleoGrupo: alerta.grupoSugeridoNome || p.nucleoGrupo,
                }
              : p
          ),
          alertasConferidos: [...prev.alertasConferidos, alerta.id],
          auditoriaMapa: [
            {
              id: `AUD-${Date.now()}`,
              timestamp: new Date().toISOString(),
              usuario: 'Gestão SSN',
              aba: 'Alertas',
              linha: grpId,
              campo: 'Agrupamento Pesquisa',
              valorAntigo: 'Duplicado',
              valorNovo: alerta.grupoSugeridoNome || 'Agrupado em 1 linha',
              operacao: 'VALIDATE_ALERT' as const,
            },
            ...(prev.auditoriaMapa || []),
          ].slice(0, 60),
        }),
        'Núcleos de Pesquisa agrupados em 1 linha consolidada para relatórios e A4.'
      );
      return;
    }

    if (alerta.tipo === 'extensao_similar' && alerta.recordIds?.length) {
      const grpId = `GRP-EXT-${Date.now()}`;
      onCommitState(
        (prev) => ({
          ...prev,
          mapaExtensoes: (prev.mapaExtensoes || []).map((e) =>
            alerta.recordIds!.includes(e.id) ? { ...e, grupoVisualId: grpId } : e
          ),
          alertasConferidos: [...prev.alertasConferidos, alerta.id],
        }),
        'Ações de Extensão agrupadas em 1 linha consolidada.'
      );
      return;
    }

    onCommitState(
      (prev) => ({
        ...prev,
        alertasConferidos: [...prev.alertasConferidos, alerta.id],
      }),
      'Alerta marcado como conferido.'
    );
  };

  if (tab === 'pendencias') {
    const filtered = metricas.pendentesLista.filter(
      (d) => !q || chaveNormalizada(d.nome).includes(q)
    );
    return (
      <div className="space-y-4">
        <div className="rounded-xl bg-[var(--brand-2)] text-white p-4 sm:px-5 border-b-2 border-[var(--gold)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-editorial text-lg font-semibold">
              Pendências de Entrega · {semestre}
            </h3>
            <p className="text-xs text-[#DCE9DC]">
              {metricas.pendentesLista.length} docente(s) efetivo(s) ativo(s) aguardando envio ou validação manual (zero exposição de e-mail pessoal ou SIAPE).
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopiarPendentes}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gold)] text-[#111D13] px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copiar Lista de Pendentes</span>
          </button>
        </div>

        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
              <tr>
                <th className="py-2.5 px-4">Docente Efetivo Ativo</th>
                <th className="py-2.5 px-4">Cargo / Regra CH</th>
                <th className="py-2.5 px-4 text-right">Ação Direta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {filtered.map((d) => (
                <tr key={d.id} className="hover:bg-[var(--paper-0)]/60">
                  <td className="py-2.5 px-4 font-semibold text-[var(--ink-0)]">{d.nome}</td>
                  <td className="py-2.5 px-4 text-[var(--ink-2)]">
                    {d.cargoDescricao || 'Sem cargo administrativo (12h)'}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        handleValidarManual(d.nome, d.cargoDescricao || 'Não exercendo cargo')
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Validar Entrega Manual</span>
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-xs text-[var(--accent-text)] font-semibold">
                    Todos os docentes efetivos filtrados já entregaram ou foram validados em {semestre}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (tab === 'entregas') {
    const entregas = (state.mapaEntregas || [])
      .filter((e) => e.semestre === semestre)
      .filter((e) => !q || chaveNormalizada(`${e.docenteNome} ${e.cargo} ${e.origem}`).includes(q));

    return (
      <div className="space-y-4">
        <div className="rounded-xl bg-[var(--brand-2)] text-white p-4 sm:px-5 border-b-2 border-[var(--gold)]">
          <h3 className="font-serif-editorial text-lg font-semibold">
            Entregas Confirmadas & Cargos ({entregas.length}) · {semestre}
          </h3>
          <p className="text-xs text-[#DCE9DC]">
            Adesão consolidada: {metricas.percentualAdesao}% ({metricas.formEnvios} via formulário · {metricas.validadosManuais} manuais · {metricas.substitutosEntregues.length} substituto(s)).
          </p>
        </div>

        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
              <tr>
                <th className="py-2.5 px-4">Docente</th>
                <th className="py-2.5 px-4">Origem</th>
                <th className="py-2.5 px-4">Cargo / Administração (Editável)</th>
                <th className="py-2.5 px-4">Data Registro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {entregas.map((e) => (
                <tr key={e.id} className="hover:bg-[var(--paper-0)]/60">
                  <td className="py-2 px-4 font-semibold text-[var(--ink-0)]">{e.docenteNome}</td>
                  <td className="py-2 px-4">
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                        e.origem === 'Formulario'
                          ? 'bg-[var(--brand-soft)] text-[var(--accent-text)]'
                          : 'bg-[var(--gold-soft)] text-[#111D13]'
                      }`}
                    >
                      {e.origem}
                    </span>
                  </td>
                  <td className="py-2 px-4">
                    <input
                      aria-label={`Cargo de ${e.docenteNome}`}
                      value={e.cargo}
                      onChange={(ev) =>
                        onCommitState((prev) => ({
                          ...prev,
                          mapaEntregas: (prev.mapaEntregas || []).map((x) =>
                            x.id === e.id ? { ...x, cargo: ev.target.value } : x
                          ),
                        }))
                      }
                      className="w-64 rounded border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="py-2 px-4 text-[var(--ink-2)]">{e.dataRegistro}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (tab === 'alertas') {
    const visibleAlertas = alertas.filter(
      (a) => !q || chaveNormalizada(`${a.titulo} ${a.detalhe} ${a.aba}`).includes(q)
    );
    return (
      <div className="space-y-4">
        <div className="rounded-xl bg-[var(--brand-2)] text-white p-4 sm:px-5 border-b-2 border-[var(--gold)]">
          <h3 className="font-serif-editorial text-lg font-semibold">
            Alertas de Consistência ({visibleAlertas.length}) · {semestre}
          </h3>
          <p className="text-xs text-[#DCE9DC]">
            Inclua códigos no catálogo, confirme nomes da base ou agrupe núcleos/extensões parecidos em 1 linha única nos relatórios e impressão.
          </p>
        </div>

        {visibleAlertas.length === 0 ? (
          <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-8 text-center">
            <CheckCircle2 className="w-8 h-8 text-[var(--accent-text)] mx-auto mb-2" />
            <div className="text-sm font-semibold text-[var(--ink-0)]">
              Nenhum alerta pendente em {semestre}
            </div>
            <p className="text-xs text-[var(--ink-2)] mt-1">
              Todos os códigos, docentes e agrupamentos visuais estão consistentes.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleAlertas.map((al) => (
              <div
                key={al.id}
                className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${
                        al.severidade === 'alta' ? 'text-red-600' : 'text-[#D4A017]'
                      }`}
                    />
                    <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-2)]">
                      {al.aba}
                    </span>
                    <span className="text-sm font-semibold text-[var(--ink-0)]">{al.titulo}</span>
                  </div>
                  <p className="text-xs text-[var(--ink-1)] pl-6">{al.detalhe}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleResolveAlerta(al)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    {al.tipo === 'codigo_inexistente' ? (
                      <>
                        <Plus className="w-3.5 h-3.5" /> Incluir no Catálogo
                      </>
                    ) : al.tipo === 'docente_nao_cadastrado' ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" /> Confirmar Docente
                      </>
                    ) : (
                      <>
                        <GitMerge className="w-3.5 h-3.5" /> Agrupar em 1 Linha
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCommitState(
                        (prev) => ({
                          ...prev,
                          alertasConferidos: [...prev.alertasConferidos, al.id],
                        }),
                        'Alerta marcado como conferido.'
                      )
                    }
                    className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Validar / Dispensar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Histórico / Auditoria
  const logs = (state.auditoriaMapa || []).filter(
    (l) => !q || chaveNormalizada(`${l.usuario} ${l.aba} ${l.linha} ${l.campo} ${l.valorNovo}`).includes(q)
  );
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-[var(--brand-2)] text-white p-4 sm:px-5 border-b-2 border-[var(--gold)]">
        <h3 className="font-serif-editorial text-lg font-semibold">
          Histórico & Auditoria de Alterações ({logs.length})
        </h3>
        <p className="text-xs text-[#DCE9DC]">
          Registro imutável das edições no Mapa, unificações de cadastros e validações manuais.
        </p>
      </div>

      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs tabular-nums min-w-[760px]">
          <thead className="bg-[var(--paper-0)] border-b border-[var(--hairline)] text-[var(--ink-2)]">
            <tr>
              <th className="py-2.5 px-3">Data / Hora</th>
              <th className="py-2.5 px-3">Operação</th>
              <th className="py-2.5 px-3">Aba</th>
              <th className="py-2.5 px-3">Registro</th>
              <th className="py-2.5 px-3">Campo</th>
              <th className="py-2.5 px-3">Alteração</th>
              <th className="py-2.5 px-3">Autor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--hairline)]">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="py-2 px-3 text-[var(--ink-2)] whitespace-nowrap">
                  {new Date(l.timestamp).toLocaleString('pt-BR')}
                </td>
                <td className="py-2 px-3 font-mono-code font-semibold text-[var(--accent-text)]">
                  {l.operacao}
                </td>
                <td className="py-2 px-3">{l.aba}</td>
                <td className="py-2 px-3 font-medium">{l.linha}</td>
                <td className="py-2 px-3">{l.campo}</td>
                <td className="py-2 px-3">
                  <span className="text-[var(--ink-2)]">{l.valorAntigo}</span> →{' '}
                  <strong>{l.valorNovo}</strong>
                </td>
                <td className="py-2 px-3 text-[var(--ink-2)]">{l.usuario}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
