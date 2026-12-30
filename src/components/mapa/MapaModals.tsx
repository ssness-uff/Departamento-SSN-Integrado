import React, { useMemo, useState } from 'react';
import { Printer, X } from 'lucide-react';
import {
  DiaSemana,
  TurnoType,
  UnifiedOperationsState,
} from '../../domain/types';
import {
  computeMapaMetricas,
  computeMapaRelatorioAlocacao,
  computeMapaRelatorioAta,
  computeMapaRelatorioCobertura,
  computeMapaRelatorioComparacao,
  computeMapaRelatorioDossie,
  computeMapaRelatorioOrientacao,
  detectMapaAlertas,
  filterOptativasInteressados,
} from '../../domain/integration';
import { toCodCompleto } from '../../domain/normalization';
import { executeElementPrint } from '../../utils/printSheet';
import { MapaRelatorioId } from './MapaRelatorios6Section';

export const ColarLinhasMapaModal: React.FC<{
  open: boolean;
  semestre: string;
  defaultTarget: 'disciplinas' | 'optativas' | 'pesquisa' | 'extensao';
  onClose: () => void;
  onImport: (
    target: 'disciplinas' | 'optativas' | 'pesquisa' | 'extensao',
    rows: string[][]
  ) => void;
}> = ({ open, semestre, defaultTarget, onClose, onImport }) => {
  const [target, setTarget] = useState<'disciplinas' | 'optativas' | 'pesquisa' | 'extensao'>(
    defaultTarget
  );
  const [rawText, setRawText] = useState('');

  if (!open) return null;

  const parsedRows = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(l.includes('\t') ? '\t' : ';').map((c) => c.trim()));

  const placeholders: Record<typeof target, string> = {
    disciplinas:
      'Adriana Ramos\tSSN00291\tFUNDAMENTOS HISTÓRICOS I-A\tNoite\tSeg\nFábio Simas\tSSN00295\tÉTICA PROFISSIONAL\tTarde\tQui',
    optativas: 'Valeria Rosa Bicudo\tFundamentos\tTópicos em Políticas Sociais\tVespertino',
    pesquisa: 'Núcleo de Estudos sobre Questão Social\tAdriana Ramos; Tatiana Reis\tEstado e Sociedade\tSim\tPIBIC',
    extensao: 'Programa\tObservatório Social da UFF\tLeticia Batista; Juliano Zancanelo\t2026.2\tSim\tPROEX',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Colar linhas em lote no Mapa"
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/55 p-4 pt-8 sm:pt-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[var(--brand-2)] text-white flex items-center justify-between">
          <div>
            <h3 className="font-serif-editorial text-base font-semibold">
              Colar Linhas em Lote · Mapa {semestre}
            </h3>
            <p className="text-[11px] text-[#DCE9DC]">
              Cole linhas separadas por TAB (Google Sheets/Excel) ou ponto-e-vírgula (;).
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="font-semibold text-[var(--ink-0)]">
              Aba de destino:
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value as typeof target)}
                className="ml-2 rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5"
              >
                <option value="disciplinas">Disciplinas da Graduação</option>
                <option value="optativas">Optativas</option>
                <option value="pesquisa">Pesquisa</option>
                <option value="extensao">Extensão</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => setRawText(placeholders[target])}
              className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              Preencher exemplo
            </button>
          </div>

          <textarea
            rows={7}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={placeholders[target]}
            className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3 font-mono-code text-xs"
          />

          <div className="text-[11px] text-[var(--ink-2)]">
            {parsedRows.length} linha(s) pronta(s) para importação no semestre {semestre}.
          </div>
        </div>

        <div className="px-5 py-3 bg-[var(--paper-0)] border-t border-[var(--hairline)] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--hairline)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={parsedRows.length === 0}
            onClick={() => {
              onImport(target, parsedRows);
              setRawText('');
              onClose();
            }}
            className="rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            Importar {parsedRows.length} linha(s)
          </button>
        </div>
      </div>
    </div>
  );
};

export const BaseDocentesMapaModal: React.FC<{
  open: boolean;
  state: UnifiedOperationsState;
  onClose: () => void;
  onToggleAtivo: (docId: string) => void;
}> = ({ open, state, onClose, onToggleAtivo }) => {
  const [filtro, setFiltro] = useState('');
  if (!open) return null;

  const list = state.docentes.filter(
    (d) => !filtro || d.nome.toLowerCase().includes(filtro.toLowerCase())
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Base de Docentes SSN (Zero PII)"
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/55 p-4 pt-8 sm:pt-4 overflow-y-auto"
    >
      <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[var(--brand-2)] text-white flex items-center justify-between">
          <div>
            <h3 className="font-serif-editorial text-base font-semibold">
              Base Oficial de Docentes · Efetivos & Substitutos ({state.docentes.length})
            </h3>
            <p className="text-[11px] text-[#DCE9DC]">
              Proteção LGPD ativa: sem exibição de CPF, SIAPE ou e-mails pessoais.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-[var(--hairline)]">
          <input
            type="search"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder="Filtrar docente pelo nome..."
            className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-1.5 text-xs"
          />
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--hairline)]">
          {list.map((d) => (
            <div key={d.id} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold text-[var(--ink-0)]">{d.nome}</div>
                <div className="text-[11px] text-[var(--ink-2)]">
                  {d.vinculo === 'efetivo' ? 'Efetivo SSN' : 'Substituto'} ·{' '}
                  {d.cargoDescricao || 'Sem cargo administrativo'}
                  {!d.ativo && (d.motivoInativacao || d.inativoEm)
                    ? ` · Inativo (${[d.motivoInativacao, d.inativoEm].filter(Boolean).join(' · ')})`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleAtivo(d.id)}
                className={`rounded px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  d.ativo
                    ? 'bg-[var(--brand-soft)] text-[var(--accent-text)]'
                    : 'bg-red-100 text-red-700'
                }`}
              >
                {d.ativo ? 'Ativo' : 'Inativo'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const MapaPrintPreviewModal: React.FC<{
  open: boolean;
  mode: 'aba-atual' | 'docente' | 'mapa' | 'manual' | 'relatorio' | 'todos-relatorios';
  reportId: MapaRelatorioId;
  activeSection?: string;
  docenteFilter?: string;
  initialOrientacaoFilter?: 'todos' | 'com_vagas' | 'sem_vagas';
  initialDossieFilter?: 'todos' | 'pesquisa' | 'extensao';
  state: UnifiedOperationsState;
  semestre: string;
  compareSemestre: string;
  onClose: () => void;
}> = ({
  open,
  mode,
  reportId,
  activeSection = 'disciplinas',
  docenteFilter = '',
  initialOrientacaoFilter = 'todos',
  initialDossieFilter = 'todos',
  state,
  semestre,
  compareSemestre,
  onClose,
}) => {
  const [scope, setScope] = useState<typeof mode>(mode);
  const [selectedDocente, setSelectedDocente] = useState<string>(docenteFilter);
  const [orientacaoFilter, setOrientacaoFilter] = useState<'todos' | 'com_vagas' | 'sem_vagas'>(
    initialOrientacaoFilter
  );
  const [dossieFilter, setDossieFilter] = useState<'todos' | 'pesquisa' | 'extensao'>(
    initialDossieFilter
  );

  React.useEffect(() => {
    if (open) {
      setScope(mode);
      setSelectedDocente(docenteFilter);
      setOrientacaoFilter(
        initialOrientacaoFilter === 'todos' ? 'com_vagas' : initialOrientacaoFilter
      );
      setDossieFilter(initialDossieFilter);
    }
  }, [open, mode, docenteFilter, initialOrientacaoFilter, initialDossieFilter]);

  const metricas = useMemo(() => computeMapaMetricas(state, semestre), [state, semestre]);
  const alertas = useMemo(() => detectMapaAlertas(state, semestre), [state, semestre]);
  const aloc = useMemo(() => computeMapaRelatorioAlocacao(state, semestre), [state, semestre]);
  const cob = useMemo(() => computeMapaRelatorioCobertura(state, semestre), [state, semestre]);
  const ori = useMemo(() => computeMapaRelatorioOrientacao(state, semestre), [state, semestre]);
  const dossie = useMemo(() => computeMapaRelatorioDossie(state, semestre), [state, semestre]);
  const comp = useMemo(
    () =>
      computeMapaRelatorioComparacao(
        state,
        semestre,
        compareSemestre || (semestre === '2026.2' ? '2027.1' : '2026.2')
      ),
    [state, semestre, compareSemestre]
  );
  const ata = useMemo(() => computeMapaRelatorioAta(state, semestre), [state, semestre]);

  if (!open) return null;

  const sectionLabels: Record<string, string> = {
    disciplinas: 'Disciplinas da Graduação',
    optativas: 'Optativas Solicitadas',
    orientacao: 'Orientação Docente',
    pesquisa: 'Pesquisa (Núcleos & Grupos)',
    extensao: 'Extensão (Programas, Projetos & Cursos)',
    licencas: 'Programação de Licenças',
    sugestoes: 'Sugestões & Encaminhamentos',
    pendencias: 'Docentes Pendentes',
    entregas: 'Entregas Validadas',
    alertas: 'Alertas & Cruzamentos',
    relatorios: 'Relatórios & Análises',
    historico: 'Histórico de Auditoria',
  };

  const titleLabel =
    scope === 'manual'
      ? `Manual Vivo do Formulário & Mapa SSN · ${semestre}`
      : scope === 'aba-atual'
      ? `Mapa Docente · ${sectionLabels[activeSection] || activeSection} (${semestre})`
      : scope === 'docente'
      ? `Dossiê Individual · ${selectedDocente || 'Todos os Docentes'} (${semestre})`
      : scope === 'todos-relatorios'
      ? `Relatórios Consolidados do Mapa de Produção Docente · ${semestre}`
      : scope === 'relatorio'
      ? `Relatório Analítico (${
          reportId === 'orientacao' && orientacaoFilter === 'com_vagas'
            ? '3A · DISPONÍVEIS PARA ORIENTAÇÃO'
            : reportId === 'orientacao' && orientacaoFilter === 'sem_vagas'
            ? '3B · INDISPONÍVEIS & JUSTIFICATIVAS'
            : reportId === 'dossie' && dossieFilter === 'pesquisa'
            ? '4A · DOSSIÊ DE PESQUISA'
            : reportId === 'dossie' && dossieFilter === 'extensao'
            ? '4B · DOSSIÊ DE EXTENSÃO'
            : reportId.toUpperCase()
        }) · ${semestre}`
      : `Relatório Geral do Mapa de Produção Docente · ${semestre}`;

  const docMatch = (name: string) =>
    !selectedDocente || name.toLowerCase().includes(selectedDocente.toLowerCase());

  const renderSection = (id: MapaRelatorioId) => {
    if (id === 'alocacao') {
      return (
        <section className="space-y-2">
          <h3 className="ssn-pp-sec-title">
            1. Alocação de Disciplinas &amp; Dispensas ({aloc.totalEscolhas} escolhas)
          </h3>
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Disciplina</th>
                <th>Turno</th>
                <th>Docentes</th>
              </tr>
            </thead>
            <tbody>
              {aloc.grupos.map((g, idx) => (
                <tr key={idx}>
                  <td style={{ fontWeight: 700 }}>{g.codigo}</td>
                  <td>{g.disciplina}</td>
                  <td>{g.turno}</td>
                  <td>{g.docentes.join(', ')}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="ssn-pp-tot">
                <td colSpan={3}>Total de grupos alocados</td>
                <td className="num">{aloc.grupos.length}</td>
              </tr>
            </tfoot>
          </table>
        </section>
      );
    }
    if (id === 'cobertura') {
      return (
        <section className="space-y-2">
          <h3 className="ssn-pp-sec-title">
            2. Cobertura da Grade Obrigatória ({cob.pctCob}% coberta · {cob.semInd} sem indicação)
          </h3>
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Disciplina</th>
                <th>Situação</th>
                <th>Docentes</th>
              </tr>
            </thead>
            <tbody>
              {cob.itens.map((it) => (
                <tr key={it.codigo}>
                  <td style={{ fontWeight: 700 }}>{it.codigo}</td>
                  <td>{it.nome}</td>
                  <td>{it.statusLbl}</td>
                  <td>{it.docentes.join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      );
    }
    if (id === 'orientacao') {
      const scopeLabel =
        orientacaoFilter === 'com_vagas'
          ? '3a. Docentes Disponíveis para Orientação'
          : orientacaoFilter === 'sem_vagas'
          ? '3b. Docentes Indisponíveis & Justificativas'
          : '3. Orientação (Com e sem vagas)';
      return (
        <section className="space-y-2">
          <h3 className="ssn-pp-sec-title">
            {scopeLabel} ({ori.vagasTot} vagas · {ori.comV.length} disponíveis / {ori.indisp.length} indisponíveis)
          </h3>
          <div
            className={`grid ${
              orientacaoFilter === 'todos' ? 'grid-cols-2' : 'grid-cols-1'
            } gap-3`}
          >
            {orientacaoFilter !== 'sem_vagas' && (
              <table>
                <thead>
                  <tr>
                    <th>Docente (Com Vaga)</th>
                    <th className="num">Vagas</th>
                    <th>Temas (1 linha por docente)</th>
                  </tr>
                </thead>
                <tbody>
                  {ori.temasPorDocente.map((item) => (
                    <tr key={item.docente}>
                      <td style={{ fontWeight: 700 }}>{item.docente}</td>
                      <td className="num">{item.vagas}</td>
                      <td>{item.temasLine}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {orientacaoFilter !== 'com_vagas' && (
              <table>
                <thead>
                  <tr>
                    <th>Sem Vagas (Indisponível)</th>
                    <th>Justificativa Preenchida</th>
                  </tr>
                </thead>
                <tbody>
                  {ori.indisp.map((r) => (
                    <tr key={r.id}>
                      <td style={{ fontWeight: 700 }}>{r.docente}</td>
                      <td>{r.justificativa || 'Sem vagas no período'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      );
    }
    if (id === 'dossie') {
      const dossieHeading =
        dossieFilter === 'pesquisa'
          ? '4a. Dossiê de Pesquisa (Grupo/Núcleo antes de Projeto Isolado · A–Z)'
          : dossieFilter === 'extensao'
          ? '4b. Dossiê de Extensão (A–Z)'
          : '4. Pesquisa (Grupo/Núcleo antes de Projeto Isolado · A–Z) & Extensão (A–Z)';
      return (
        <section id="print-anchor-pesquisa" className="space-y-2">
          <h3 className="ssn-pp-sec-title">{dossieHeading}</h3>
          {dossieFilter !== 'extensao' && (
            <table>
              <thead>
                <tr>
                  <th>Modalidade</th>
                  <th>Núcleo / Grupo ou Projeto</th>
                  <th>Pesquisadoras/es SSN (A–Z)</th>
                  <th>Linhas</th>
                </tr>
              </thead>
              <tbody>
                {dossie.pesquisas.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 700 }}>{p.modalidade || 'Grupo / Núcleo'}</td>
                    <td style={{ fontWeight: 700 }}>{p.nucleoGrupo}</td>
                    <td>{p.pesquisadores.join(', ')}</td>
                    <td>{p.linhasPesquisa}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {dossieFilter !== 'pesquisa' && (
            <table>
              <thead>
                <tr>
                  <th>Coordenação SSN (A–Z)</th>
                  <th>Tipo</th>
                  <th>Ação de Extensão</th>
                </tr>
              </thead>
              <tbody>
                {dossie.extensoes.map((e) => (
                  <tr key={e.id}>
                    <td style={{ fontWeight: 700 }}>{e.coordenacao.join(', ')}</td>
                    <td style={{ fontWeight: 700 }}>{e.tipo}</td>
                    <td>{e.tituloAcao}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      );
    }
    if (id === 'comparacao') {
      return (
        <section className="space-y-2">
          <h3 className="ssn-pp-sec-title">
            5. Comparação Semestral ({comp.semAnterior} → {comp.semAtual})
          </h3>
          {comp.temComp && (
            <table>
              <thead>
                <tr>
                  <th>Indicador</th>
                  <th className="num">{comp.semAnterior}</th>
                  <th className="num">{comp.semAtual}</th>
                  <th className="num">Variação</th>
                </tr>
              </thead>
              <tbody>
                {comp.linhasInd.map((l) => (
                  <tr key={l.indicador}>
                    <td>{l.indicador}</td>
                    <td className="num">{l.ant}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{l.atual}</td>
                    <td className="num">{l.deltaTxt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      );
    }
    return (
      <section className="space-y-2">
        <h3 className="ssn-pp-sec-title">
          6. Síntese para Ata Departamental &amp; Sugestões
        </h3>
        <p className="text-[10px]">
          Adesão: {ata.metricas.percentualAdesao}% ({ata.metricas.entregasTotais}/{ata.metricas.efetivosAtivos}). Sugestões ({ata.sugestoes.length}):{' '}
          {ata.sugestoes.map((s) => `${s.docente}: ${s.sugestao}`).join(' | ') || 'Nenhuma.'}
        </p>
      </section>
    );
  };

  const renderAbaAtual = () => {
    const respsSem = state.respostasFormulario.filter(
      (r) => r.semestre === semestre && docMatch(r.docenteNome)
    );
    const optativas = (state.mapaOptativas || []).filter(
      (o) => o.semestre === semestre && docMatch(o.docente)
    );
    const orientacoes = (state.mapaOrientacoes || []).filter(
      (o) => o.semestre === semestre && docMatch(o.docente)
    );
    const pesquisas = (state.mapaPesquisas || []).filter(
      (p) =>
        p.semestre === semestre &&
        (!selectedDocente || p.pesquisadores.some((x) => docMatch(x)))
    );
    const extensoes = (state.mapaExtensoes || []).filter(
      (e) =>
        e.semestre === semestre &&
        (!selectedDocente || e.coordenacao.some((x) => docMatch(x)))
    );
    const licencas = (state.mapaLicencas || []).filter((l) => {
      if (l.semestre !== semestre || !docMatch(l.docente)) return false;
      const mod = String(l.modalidade || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
      if (!mod || mod === 'nao' || mod === 'nenhuma' || mod.includes('sem previsao') || mod.includes('nao pretendo') || mod.includes('nao program')) {
        return false;
      }
      return (
        mod.includes('capacita') ||
        mod.includes('pos') ||
        mod.includes('especializa') ||
        mod.includes('outro') ||
        mod.includes('doutor') ||
        mod.length > 0
      );
    });
    const sugestoes = (state.mapaSugestoes || []).filter(
      (s) => s.semestre === semestre && docMatch(s.docente)
    );
    const entregas = (state.mapaEntregas || []).filter(
      (e) => e.semestre === semestre && docMatch(e.docenteNome)
    );

    switch (activeSection) {
      case 'disciplinas':
        return (
          <table>
            <thead>
              <tr>
                <th>Docente</th>
                <th>Código</th>
                <th>Disciplina / Indicação</th>
                <th>Turno</th>
                <th>Dia / Horário</th>
              </tr>
            </thead>
            <tbody>
              {respsSem.flatMap((r) =>
                r.disciplinasSelecionadas.map((d, i) => (
                  <tr key={`${r.id}-${i}`}>
                    <td style={{ fontWeight: 700 }}>{r.docenteNome}</td>
                    <td>{d.codigo}</td>
                    <td>{d.nome}</td>
                    <td>{d.turno}</td>
                    <td>
                      {d.diaPreferido} · {d.horarioPreferido}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="ssn-pp-tot">
                <td colSpan={4}>Total de escolhas de disciplinas ({semestre})</td>
                <td className="num">
                  {respsSem.reduce((acc, r) => acc + r.disciplinasSelecionadas.length, 0)} registro(s)
                </td>
              </tr>
            </tfoot>
          </table>
        );

      case 'optativas': {
        const optativasInteressados = filterOptativasInteressados(optativas);
        return (
          <table>
            <thead>
              <tr>
                <th>Docente</th>
                <th>Núcleo / Eixo</th>
                <th>Título da Optativa</th>
                <th>Turno</th>
                <th>Confirmado</th>
              </tr>
            </thead>
            <tbody>
              {optativasInteressados.map((o) => (
                <tr key={o.id}>
                  <td style={{ fontWeight: 700 }}>{o.docente}</td>
                  <td>{o.nucleo}</td>
                  <td>{o.disciplinaOptativa}</td>
                  <td>{o.turno}</td>
                  <td>{o.confirmado}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="ssn-pp-tot">
                <td colSpan={4}>Total de optativas com interesse declarado</td>
                <td className="num">{optativasInteressados.length}</td>
              </tr>
            </tfoot>
          </table>
        );
      }

      case 'orientacao': {
        const filteredOri = orientacoes
          .filter((o) => {
            const hasV = /^\d+$/.test(o.vagasProximoPeriodo) && Number(o.vagasProximoPeriodo) > 0;
            if (orientacaoFilter === 'com_vagas') return hasV;
            if (orientacaoFilter === 'sem_vagas') return !hasV;
            return true;
          })
          .sort((a, b) => a.docente.localeCompare(b.docente, 'pt-BR'));
        return (
          <table>
            <thead>
              <tr>
                <th>Docente</th>
                <th>Grad. Atuais</th>
                <th>Pós Atuais</th>
                <th>Vagas Próx. Período</th>
                <th>Temas (1 linha) / Justificativa</th>
              </tr>
            </thead>
            <tbody>
              {filteredOri.map((o) => {
                const consolidatedThemes = (o.temas || '')
                  .split(/\s*(?:\||;|\/|\n)\s*/)
                  .map((t) => t.trim())
                  .filter(Boolean)
                  .join('; ');
                return (
                  <tr key={o.id}>
                    <td style={{ fontWeight: 700 }}>{o.docente}</td>
                    <td className="num">{o.orientandosGraduacao}</td>
                    <td className="num">{o.orientandosPos}</td>
                    <td className="num">{o.vagasProximoPeriodo}</td>
                    <td>
                      {orientacaoFilter === 'sem_vagas'
                        ? o.justificativa || 'Sem novas vagas no período'
                        : consolidatedThemes || o.justificativa || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="ssn-pp-tot">
                <td colSpan={3}>Total de vagas disponibilizadas</td>
                <td className="num">
                  {filteredOri.reduce(
                    (acc, o) => acc + (Number(o.vagasProximoPeriodo) || 0),
                    0
                  )}
                </td>
                <td>{filteredOri.length} docente(s)</td>
              </tr>
            </tfoot>
          </table>
        );
      }

      case 'pesquisa':
        return (
          <table>
            <thead>
              <tr>
                <th>Núcleo / Grupo de Pesquisa</th>
                <th>Pesquisadoras/es SSN</th>
                <th>Externos</th>
                <th>Linhas de Pesquisa</th>
                <th>Bolsistas</th>
              </tr>
            </thead>
            <tbody>
              {pesquisas.map((p) => (
                <tr key={p.id}>
                  <td style={{ fontWeight: 700 }}>{p.nucleoGrupo}</td>
                  <td>{p.pesquisadores.join(', ')}</td>
                  <td>{p.docentesExternos.join(', ') || '—'}</td>
                  <td>{p.linhasPesquisa}</td>
                  <td>{p.possuiBolsistas === 'Sim' ? p.tipoBolsa || 'Sim' : 'Não'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="ssn-pp-tot">
                <td colSpan={4}>Total de núcleos/grupos de pesquisa</td>
                <td className="num">{pesquisas.length}</td>
              </tr>
            </tfoot>
          </table>
        );

      case 'extensao':
        return (
          <table>
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Título da Ação</th>
                <th>Coordenação SSN</th>
                <th>Período</th>
                <th>Bolsistas</th>
              </tr>
            </thead>
            <tbody>
              {[...extensoes]
                .sort((a, b) => a.tipo.localeCompare(b.tipo, 'pt-BR'))
                .map((e) => (
                  <tr key={e.id}>
                    <td style={{ fontWeight: 700 }}>{e.tipo}</td>
                    <td>{e.tituloAcao}</td>
                    <td>{e.coordenacao.join(', ')}</td>
                    <td>{e.periodoAcao}</td>
                    <td>{e.possuiBolsistas === 'Sim' ? e.tipoBolsa || 'Sim' : 'Não'}</td>
                  </tr>
                ))}
            </tbody>
            <tfoot>
              <tr className="ssn-pp-tot">
                <td colSpan={4}>Total de ações de extensão</td>
                <td className="num">{extensoes.length}</td>
              </tr>
            </tfoot>
          </table>
        );

      case 'licencas':
        return (
          <table>
            <thead>
              <tr>
                <th>Docente</th>
                <th>Modalidade</th>
                <th>Ano</th>
                <th>Especificação / Observação</th>
              </tr>
            </thead>
            <tbody>
              {licencas.map((l) => (
                <tr key={l.id}>
                  <td style={{ fontWeight: 700 }}>{l.docente}</td>
                  <td>{l.modalidade}</td>
                  <td>{l.ano}</td>
                  <td>{l.especificacao || '—'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="ssn-pp-tot">
                <td colSpan={3}>Total de licenças programadas</td>
                <td className="num">{licencas.length}</td>
              </tr>
            </tfoot>
          </table>
        );

      case 'sugestoes':
        return (
          <table>
            <thead>
              <tr>
                <th>Docente</th>
                <th>Sugestão / Encaminhamento</th>
                <th>Semestre</th>
              </tr>
            </thead>
            <tbody>
              {sugestoes.map((s) => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 700 }}>{s.docente}</td>
                  <td>{s.sugestao}</td>
                  <td>{s.semestre}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="ssn-pp-tot">
                <td colSpan={2}>Total de sugestões registradas</td>
                <td className="num">{sugestoes.length}</td>
              </tr>
            </tfoot>
          </table>
        );

      case 'pendencias':
        return (
          <table>
            <thead>
              <tr>
                <th>Docente Efetivo Pendente</th>
                <th>Cargo / Situação</th>
                <th>Departamento</th>
              </tr>
            </thead>
            <tbody>
              {metricas.pendentesLista.map((d) => (
                <tr key={d.id}>
                  <td style={{ fontWeight: 700 }}>{d.nome}</td>
                  <td>{d.cargoDescricao || d.cargoGestao}</td>
                  <td>{d.depto}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="ssn-pp-tot">
                <td colSpan={2}>Total de docentes pendentes ({semestre})</td>
                <td className="num">{metricas.pendentesLista.length}</td>
              </tr>
            </tfoot>
          </table>
        );

      case 'entregas':
        return (
          <table>
            <thead>
              <tr>
                <th>Docente</th>
                <th>Origem</th>
                <th>Cargo</th>
                <th>Data de Registro</th>
              </tr>
            </thead>
            <tbody>
              {entregas.map((e) => (
                <tr key={e.id}>
                  <td style={{ fontWeight: 700 }}>{e.docenteNome}</td>
                  <td>{e.origem}</td>
                  <td>{e.cargo}</td>
                  <td>{e.dataRegistro}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="ssn-pp-tot">
                <td colSpan={3}>Total de entregas validadas</td>
                <td className="num">{entregas.length}</td>
              </tr>
            </tfoot>
          </table>
        );

      case 'alertas':
        return (
          <table>
            <thead>
              <tr>
                <th>Severidade</th>
                <th>Título</th>
                <th>Detalhe</th>
              </tr>
            </thead>
            <tbody>
              {alertas.map((a) => (
                <tr key={a.id}>
                  <td style={{ fontWeight: 700 }}>{a.severidade}</td>
                  <td>{a.titulo}</td>
                  <td>{a.detalhe}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="ssn-pp-tot">
                <td colSpan={2}>Total de alertas cruzados</td>
                <td className="num">{alertas.length}</td>
              </tr>
            </tfoot>
          </table>
        );

      case 'historico':
        return (
          <table>
            <thead>
              <tr>
                <th>Data/Hora</th>
                <th>Aba</th>
                <th>Registro</th>
                <th>Campo</th>
                <th>Novo Valor</th>
              </tr>
            </thead>
            <tbody>
              {(state.auditoriaMapa || []).slice(0, 40).map((h) => (
                <tr key={h.id}>
                  <td>{new Date(h.timestamp).toLocaleString('pt-BR')}</td>
                  <td>{h.aba}</td>
                  <td style={{ fontWeight: 700 }}>{h.linha}</td>
                  <td>{h.campo}</td>
                  <td>{h.valorNovo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        );

      default:
        return renderSection('alocacao');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pré-visualização de Impressão do Mapa A4"
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/60 p-4 pt-6 sm:pt-4 overflow-y-auto"
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--hairline)] bg-[var(--paper-1)] shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[var(--brand-2)] text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-editorial text-base font-semibold">{titleLabel}</h3>
            <p className="text-[11px] text-[#DCE9DC]">
              Impressão aba por aba, por docente ou relatório consolidado · Rodapé dourado · Zero PII
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Escopo de impressão do Mapa"
              value={scope}
              onChange={(e) => setScope(e.target.value as typeof scope)}
              className="rounded-lg border border-white/25 bg-[var(--brand-2)] text-white px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="aba-atual">Aba Atual ({sectionLabels[activeSection] || activeSection})</option>
              <option value="docente">Por Docente (Dossiê Individual)</option>
              <option value="mapa">Relatório Geral Consolidado</option>
              <option value="todos-relatorios">Todos os Relatórios</option>
              <option value="manual">Manual de Instruções</option>
            </select>

            {(scope === 'aba-atual' && activeSection === 'orientacao') ||
            (scope === 'relatorio' && reportId === 'orientacao') ||
            scope === 'todos-relatorios' ||
            scope === 'mapa' ? (
              <select
                aria-label="Divisão de Orientação na impressão"
                value={orientacaoFilter}
                onChange={(e) =>
                  setOrientacaoFilter(e.target.value as 'todos' | 'com_vagas' | 'sem_vagas')
                }
                className="rounded-lg border border-white/25 bg-[var(--brand-2)] text-white px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="com_vagas">1. Apenas com interesse em orientar</option>
                <option value="sem_vagas">2. Apenas sem interesse + justificativa</option>
              </select>
            ) : null}

            {(scope === 'relatorio' && reportId === 'dossie') ||
            scope === 'todos-relatorios' ||
            scope === 'mapa' ? (
              <select
                aria-label="Divisão do Dossiê na impressão"
                value={dossieFilter}
                onChange={(e) =>
                  setDossieFilter(e.target.value as 'todos' | 'pesquisa' | 'extensao')
                }
                className="rounded-lg border border-white/25 bg-[var(--brand-2)] text-white px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="todos">4. Dossiê: Geral (4a + 4b)</option>
                <option value="pesquisa">4a. Dossiê de Pesquisa</option>
                <option value="extensao">4b. Dossiê de Extensão</option>
              </select>
            ) : null}

            {(scope === 'aba-atual' || scope === 'docente') && (
              <select
                aria-label="Filtrar docente na impressão"
                value={selectedDocente}
                onChange={(e) => setSelectedDocente(e.target.value)}
                className="rounded-lg border border-white/25 bg-[var(--brand-2)] text-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Todos os docentes</option>
                {state.docentes.map((d) => (
                  <option key={d.id} value={d.nome}>
                    {d.nome}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => executeElementPrint('ssn-mapa-print-sheet', titleLabel, 'portrait')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gold)] hover:opacity-90 text-[#111D13] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir documento</span>
            </button>
            <button type="button" onClick={onClose} aria-label="Fechar" className="p-1.5 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 bg-[#E7ECE5]">
          <div
            id="ssn-mapa-print-sheet"
            className="ssn-pp bg-white text-black p-6 rounded shadow-sm space-y-5 text-[11px]"
          >
            <div className="ssn-pp-h">
              <div>
                <div className="ssn-pp-t">{titleLabel}</div>
                <div className="ssn-pp-s">
                  Universidade Federal Fluminense · Escola de Serviço Social · SSN
                </div>
              </div>
              <div className="ssn-pp-m">
                <div>
                  Adesão: {metricas.percentualAdesao}% ({metricas.entregasTotais}/{metricas.efetivosAtivos})
                </div>
                <div>Emitido em {new Date().toLocaleDateString('pt-BR')}</div>
              </div>
            </div>

            {scope === 'manual' ? (
              <div className="space-y-4">
                {state.manuaisVivos.map((m) => (
                  <div key={m.id} className="border border-gray-300 rounded p-3 space-y-1.5">
                    <div className="font-bold text-xs text-[var(--accent-text)]">
                      {m.codigo} · {m.titulo} ({m.publicoAlvo})
                    </div>
                    <p className="text-[11px] text-gray-700">{m.resumo}</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-[10px]">
                      {m.passos.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                    {m.regrasSemestre2 && (
                      <div className="text-[10px] font-semibold text-[var(--gold-ink)] bg-amber-50 p-1.5 rounded">
                        {m.regrasSemestre2}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : scope === 'aba-atual' ? (
              renderAbaAtual()
            ) : scope === 'docente' ? (
              <div className="space-y-4">
                {state.respostasFormulario
                  .filter((r) => r.semestre === semestre && docMatch(r.docenteNome))
                  .map((r) => (
                    <div key={r.id} className="border border-[var(--gold)] rounded p-3 space-y-2">
                      <div className="font-bold text-xs text-[var(--accent-text)]">
                        {r.docenteNome} · {r.cargoFuncao || 'Sem cargo administrativo'}
                      </div>
                      <div className="text-[10px]">
                        <strong>Disciplinas ({r.disciplinasSelecionadas.length}):</strong>{' '}
                        {r.disciplinasSelecionadas
                          .map((d) => `${d.codigo} ${d.nome} (${d.turno} · ${d.diaPreferido})`)
                          .join(' | ')}
                      </div>
                      {r.interesseOptativa && (
                        <div className="text-[10px]">
                          <strong>Optativa:</strong> {r.optativaTema || 'A definir'} ({r.optativaNucleo})
                        </div>
                      )}
                      {r.pesquisa && (
                        <div className="text-[10px]">
                          <strong>Pesquisa:</strong> {r.pesquisa.titulo}
                          {r.pesquisa.linhasPesquisa ? ` · ${r.pesquisa.linhasPesquisa}` : ''}
                        </div>
                      )}
                      {r.extensaoTitulo && (
                        <div className="text-[10px]">
                          <strong>Extensão:</strong> {r.extensaoTitulo} ({r.extensaoTipo || 'Ação'})
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            ) : scope === 'relatorio' ? (
              renderSection(reportId)
            ) : scope === 'todos-relatorios' ? (
              <div className="space-y-5">
                {renderSection('alocacao')}
                {renderSection('cobertura')}
                {renderSection('orientacao')}
                {renderSection('dossie')}
                {renderSection('comparacao')}
                {renderSection('ata')}
              </div>
            ) : (
              <div className="space-y-5">
                {renderSection('alocacao')}
                {renderSection('orientacao')}
                {renderSection('dossie')}
                <section className="space-y-1">
                  <h3 className="ssn-pp-sec-title">
                    Optativas Solicitadas &amp; Programação de Licenças ({semestre})
                  </h3>
                  <div className="text-[10px]">
                    {(() => {
                      const optInteressados = filterOptativasInteressados(
                        (state.mapaOptativas || []).filter((o) => o.semestre === semestre)
                      );
                      return (
                        <>
                          <strong>Optativas com interesse ({optInteressados.length}):</strong>{' '}
                          {optInteressados
                            .map((o) => `${o.docente} (${o.disciplinaOptativa} · ${o.turno})`)
                            .join('; ') || 'Nenhuma.'}
                        </>
                      );
                    })()}
                  </div>
                  <div className="text-[10px]">
                    <strong>Licenças ({(state.mapaLicencas || []).filter((l) => l.semestre === semestre).length}):</strong>{' '}
                    {(state.mapaLicencas || [])
                      .filter((l) => l.semestre === semestre)
                      .map((l) => `${l.docente} — ${l.modalidade} ${l.ano}`)
                      .join('; ') || 'Nenhuma programada.'}
                  </div>
                </section>
              </div>
            )}

            <div className="ssn-pp-f">
              <div>Departamento SSN Integrado · Mapa de Produção Docente ({semestre})</div>
              <div>Documento impresso sem dados sensíveis (zero SIAPE/CPF)</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export function buildImportedMapaRows(
  state: UnifiedOperationsState,
  semestre: string,
  target: 'disciplinas' | 'optativas' | 'pesquisa' | 'extensao',
  rows: string[][]
): UnifiedOperationsState {
  const next = { ...state };
  if (target === 'disciplinas') {
    const nextResps = [...next.respostasFormulario];
    rows.forEach((cols, idx) => {
      const docenteNome = cols[0] || 'Docente';
      const codigo = toCodCompleto(cols[1] || 'SSN00291');
      const nome = cols[2] || codigo;
      const turno =
        (cols[3] as TurnoType | 'A critério da Comissão de Planejamento' | 'Ambas') || 'Noite';
      const diaPreferido = (cols[4] as DiaSemana) || 'Seg';
      const existingIdx = nextResps.findIndex(
        (r) => r.semestre === semestre && r.docenteNome.toLowerCase() === docenteNome.toLowerCase()
      );
      if (existingIdx >= 0) {
        nextResps[existingIdx] = {
          ...nextResps[existingIdx],
          disciplinasSelecionadas: [
            ...nextResps[existingIdx].disciplinasSelecionadas,
            { codigo, nome, turno, diaPreferido, horarioPreferido: turno === 'Noite' ? '18:00–22:00' : '14:00–18:00' },
          ],
        };
      } else {
        nextResps.unshift({
          id: `RESP-IMP-${Date.now()}-${idx}`,
          semestre,
          docenteId: 'DOC-IMP',
          docenteNome,
          isSubstituto: false,
          disciplinasSelecionadas: [
            { codigo, nome, turno, diaPreferido, horarioPreferido: turno === 'Noite' ? '18:00–22:00' : '14:00–18:00' },
          ],
          interesseOptativa: false,
          observacoes: 'Importado em lote no Mapa',
          enviadoEm: new Date().toISOString(),
          origem: 'simulador-interno',
        });
      }
    });
    next.respostasFormulario = nextResps;
  } else if (target === 'optativas') {
    const add = rows.map((cols, idx) => ({
      id: `MOP-IMP-${Date.now()}-${idx}`,
      semestre,
      docente: cols[0] || 'Docente',
      nucleo: cols[1] || 'Fundamentos',
      disciplinaOptativa: cols[2] || 'Tópicos Variáveis',
      turno:
        (cols[3] as 'Vespertino' | 'Noturno' | 'A critério da Comissão de Planejamento' | 'Ambas') ||
        'Vespertino',
      confirmado: 'Não' as const,
    }));
    next.mapaOptativas = [...add, ...(next.mapaOptativas || [])];
  } else if (target === 'pesquisa') {
    const add = rows.map((cols, idx) => ({
      id: `MPQ-IMP-${Date.now()}-${idx}`,
      semestre,
      nucleoGrupo: cols[0] || 'Novo Núcleo',
      pesquisadores: (cols[1] || '').split(/\s*;\s*/).filter(Boolean),
      docentesExternos: [],
      linhasPesquisa: cols[2] || '',
      possuiBolsistas: (/sim/i.test(cols[3] || '') ? 'Sim' : 'Não') as 'Sim' | 'Não',
      tipoBolsa: cols[4] || '',
    }));
    next.mapaPesquisas = [...add, ...(next.mapaPesquisas || [])];
  } else {
    const add = rows.map((cols, idx) => ({
      id: `MEX-IMP-${Date.now()}-${idx}`,
      semestre,
      tipo: (/prog/i.test(cols[0] || '') ? 'Programa' : /cur/i.test(cols[0] || '') ? 'Curso' : 'Projeto') as 'Programa' | 'Projeto' | 'Curso',
      tituloAcao: cols[1] || 'Nova Ação',
      coordenacao: (cols[2] || '').split(/\s*;\s*/).filter(Boolean),
      docentesExternos: [],
      periodoAcao: cols[3] || semestre,
      possuiBolsistas: (/sim/i.test(cols[4] || '') ? 'Sim' : 'Não') as 'Sim' | 'Não',
      tipoBolsa: cols[5] || '',
    }));
    next.mapaExtensoes = [...add, ...(next.mapaExtensoes || [])];
  }
  return next;
}
