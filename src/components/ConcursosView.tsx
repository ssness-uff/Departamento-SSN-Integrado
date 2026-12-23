import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, Award, FileText } from 'lucide-react';
import { SsnCrossModuleDraft, UnifiedOperationsState } from '../domain/types';
import {
  calcularMediaCandidato,
  createDefaultConcursoCertame,
} from '../domain/legacyModules';
import { ConcursosPanel } from './ConcursosPanel';

interface ConcursosViewProps {
  state: UnifiedOperationsState;
  onCommitState: (
    updater: (prev: UnifiedOperationsState) => UnifiedOperationsState,
    toastMsg?: string
  ) => void;
  onSendCrossDraft: (draft: SsnCrossModuleDraft) => void;
}

export const ConcursosView: React.FC<ConcursosViewProps> = ({
  state,
  onCommitState,
  onSendCrossDraft,
}) => {
  const certames =
    state.concursosCertames !== undefined
      ? state.concursosCertames
      : [createDefaultConcursoCertame()];

  const [selectedCertameId, setSelectedCertameId] = useState<string>(certames[0]?.id || '');

  const certameAtivo = useMemo(
    () => certames.find((c) => c.id === selectedCertameId) || certames[0] || null,
    [certames, selectedCertameId]
  );

  const handlePrepararListaLa1 = () => {
    if (!certameAtivo) return;
    const itens = certameAtivo.candidatos.map((c) => ({
      nome: c.nome,
      cargo: `Inscrição ${c.inscricao}`,
      ausente: c.situacao === 'Ausente',
    }));
    onSendCrossDraft({
      id: `CROSS-CONC-LA1-${Date.now()}`,
      sourceModule: 'concursos',
      targetModule: 'gedoc',
      operation: 'concurso-to-gedoc',
      createdAt: new Date().toISOString(),
      summary: `Lista de Presença LA-1 — ${certameAtivo.edital}`,
      payload: {
        gedocEspecie: 'lista_presenca',
        numero: `LA-1 · ${certameAtivo.edital}`,
        data: new Date().toISOString().slice(0, 10),
        assunto: `Lista de Presença de Candidatos (LA-1) — ${certameAtivo.edital} (${certameAtivo.area})`,
        interessado: `Banca Examinadora · ${certameAtivo.edital}`,
        seiRef: certameAtivo.processoSei,
        itensLista: itens,
      },
    });
  };

  const handlePrepararDtsBanca = () => {
    if (!certameAtivo) return;
    onSendCrossDraft({
      id: `CROSS-CONC-DTS-${Date.now()}`,
      sourceModule: 'concursos',
      targetModule: 'gedoc',
      operation: 'concurso-to-gedoc',
      createdAt: new Date().toISOString(),
      summary: `Minuta de DTS de Banca Examinadora — ${certameAtivo.edital}`,
      payload: {
        gedocEspecie: 'dts',
        numero: `DTS Banca · ${certameAtivo.edital}`,
        data: new Date().toISOString().slice(0, 10),
        assunto: `Designa Banca Examinadora — ${certameAtivo.edital} (${certameAtivo.area})`,
        interessado: 'Departamento de Serviço Social de Niterói (SSN/ESS/UFF)',
        seiRef: certameAtivo.processoSei,
        corpo:
          `O CHEFE DO DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI, no uso de suas atribuições, resolve:\n\n` +
          `Art. 1º Designar a Banca Examinadora referente ao ${certameAtivo.edital} (${certameAtivo.modalidade === 'substituto' ? 'Professor Substituto' : 'Professor Efetivo'}), área de "${certameAtivo.area}", processo SEI nº ${certameAtivo.processoSei}, ${certameAtivo.vagas} vaga(s).\n\n` +
          `Art. 2º Critérios de avaliação: Prova Escrita (peso ${certameAtivo.pesoPe}), Prova Didática (peso ${certameAtivo.pesoDi}) e Análise de Títulos/Barema (peso ${certameAtivo.pesoTi}).`,
      },
    });
  };

  const handlePrepararAtaFinal = () => {
    if (!certameAtivo) return;
    const linhasClassif = certameAtivo.candidatos
      .map((cand) => ({ cand, ...calcularMediaCandidato(cand, certameAtivo) }))
      .sort((a, b) => (b.media ?? -1) - (a.media ?? -1))
      .map(
        ({ cand, media, habilitado }, i) =>
          `${i + 1}º ${cand.nome} (Inscr. ${cand.inscricao}) — Média: ${
            media !== null ? media.toFixed(2) : 'Pendente'
          } · ${media === null ? 'Aguardando' : habilitado ? 'Habilitado(a)' : 'Não habilitado(a)'}`
      )
      .join('\n');

    onSendCrossDraft({
      id: `CROSS-CONC-ATA-${Date.now()}`,
      sourceModule: 'concursos',
      targetModule: 'gedoc',
      operation: 'concurso-to-gedoc',
      createdAt: new Date().toISOString(),
      summary: `Ata Final & Homologação — ${certameAtivo.edital}`,
      payload: {
        gedocEspecie: 'ata',
        numero: `Ata Final · ${certameAtivo.edital}`,
        data: new Date().toISOString().slice(0, 10),
        assunto: `Ata Final de Resultado e Encerramento — ${certameAtivo.edital} (${certameAtivo.area})`,
        interessado: 'Plenária Departamental SSN / PROGEPE / CPD',
        seiRef: certameAtivo.processoSei,
        corpo:
          `Ata de encerramento dos trabalhos da Banca Examinadora do ${certameAtivo.edital}, processo SEI nº ${certameAtivo.processoSei}, área de "${certameAtivo.area}".\n\n` +
          `Quadro de Classificação Final:\n${linhasClassif || 'Nenhum candidato registrado.'}\n\n` +
          `Ocorrências certificadas: ${
            certameAtivo.noOccurrences
              ? 'Sem ocorrências registradas em ata.'
              : `${certameAtivo.ocorrencias.length} ocorrência(s) lavrada(s).`
          }`,
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Header exclusivo do módulo Concursos & Seleções + Pontes GEDOC */}
      <div className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-[var(--brand)]/10 text-[var(--accent-text)] dark:text-[var(--accent-text)]">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
              Concursos &amp; Seleções Docentes SSN
            </h2>
            <p className="text-xs text-[var(--ink-2)]">
              8 fases do certame, notas ponderadas, matriz barema 4/3/2/1, ocorrências e encaminhamento direto para o Gerador de Documentos
            </p>
          </div>
        </div>

        {certameAtivo && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrepararListaLa1}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--gold)]/60 bg-[var(--gold-soft)] text-[var(--gold-ink)] hover:bg-[#F5DF95] cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Preparar Lista LA-1 no Gerador</span>
            </button>
            <button
              type="button"
              onClick={handlePrepararDtsBanca}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] hover:bg-[var(--paper-2)] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span>Preparar DTS de Banca no Gerador</span>
            </button>
            <button
              type="button"
              onClick={handlePrepararAtaFinal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Preparar Ata Final no Gerador</span>
            </button>
          </div>
        )}
      </div>

      <ConcursosPanel
        state={state}
        onCommitState={onCommitState}
        selectedCertameId={certameAtivo?.id}
        onSelectedCertameIdChange={setSelectedCertameId}
      />
    </div>
  );
};
