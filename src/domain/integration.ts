import {
  AfastamentoRegistro,
  AlocacaoGrade,
  AuditLogEntry,
  ChecklistItem,
  CrossAlert,
  DiaSemana,
  DisciplinaCatalogo,
  DocenteRegraCH,
  DocenteRegistro,
  DtsPublicacaoRegistro,
  EmentaRegistro,
  FilaOptativaItem,
  FormRespostaMapa,
  LivingManualSection,
  MapaEntregaValidacao,
  MapaExtensaoAcao,
  MapaLicencaRegistro,
  MapaOptativaRegistro,
  MapaOrientacaoRegistro,
  MapaPesquisaProjeto,
  MapaSugestaoRegistro,
  PlenariaAno,
  PlenariaReuniaoPreparacao,
  PredictiveGradeSuggestion,
  ProjecaoTurma,
  SalaRegistro,
  SeiProcesso,
  SsnCrossModuleDraft,
  TurnoType,
  UnifiedOperationsState,
} from './types';
import {
  capitalizarPtBr,
  chaveNormalizada,
  isDisciplinaOcultaGraduacao,
  isDisciplinaOcultaTcc,
  isSemestreSegundo,
  normalizarCodigoDisciplina,
  normalizarNomeDisciplina,
  toCodCompleto,
  toCodCurto,
} from './normalization';
import { canonicalizarNomeCadastro } from './unification';
import {
  MAX_CODIGOS_TURMA_POR_DOCENTE,
  avaliarCapacidadeAlocacao,
  computeProjecaoStatus,
  duracaoHorasHorario,
  gerarCodigoTurmaOptativa,
  getCargaHorariaEsperada,
  getDisciplinasGraduacaoFormulario,
  getDisciplinasVisiveisCatalogo,
  getDocentesElegiveisFormulario,
  horariosOverlap,
  isDocentePlaceholderLabel,
  isValidCodigoTurma,
  normalizeDocenteCodigosTurma,
  parseHorarioMinutos,
  splitDocentesCoDocencia,
} from './gradeRules';
export type { AvaliacaoSalaResult } from './gradeRules';
export {
  MAX_CODIGOS_TURMA_POR_DOCENTE,
  avaliarCapacidadeAlocacao,
  computeProjecaoStatus,
  duracaoHorasHorario,
  gerarCodigoTurmaOptativa,
  getCargaHorariaEsperada,
  getDisciplinasGraduacaoFormulario,
  getDisciplinasVisiveisCatalogo,
  getDocentesElegiveisFormulario,
  horariosOverlap,
  isDocentePlaceholderLabel,
  isValidCodigoTurma,
  normalizeDocenteCodigosTurma,
  parseHorarioMinutos,
  splitDocentesCoDocencia,
};

export interface GradeConflictPair {
  tipo: 'sala' | 'docente' | 'periodo';
  label: string;
  aId: string;
  bId: string;
  aLabel: string;
  bLabel: string;
}

export function computeGradeConflicts(
  alocacoes: AlocacaoGrade[],
  aliasMap?: Record<string, string>
): {
  conflitosDocente: string[];
  conflitosSala: string[];
  conflitosPeriodo: string[];
  conflictingIds: string[];
  conflictPairs: GradeConflictPair[];
  uniquePairsCount: number;
  byTipoCounts: { sala: number; docente: number; periodo: number };
} {
  const conflitosDocente: string[] = [];
  const conflitosSala: string[] = [];
  const conflitosPeriodo: string[] = [];
  const conflictPairs: GradeConflictPair[] = [];
  const conflictIdSet = new Set<string>();
  const seenPairs = new Set<string>();
  const uniquePairKeys = new Set<string>();

  const formatAlocLabel = (x: AlocacaoGrade) =>
    `${x.disciplinaCodigo}${x.turma ? ` (${x.turma})` : ''} · ${x.docenteNome}`;

  const registerUniquePair = (aId: string, bId: string) => {
    const pairKey = aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`;
    uniquePairKeys.add(pairKey);
  };

  for (let i = 0; i < alocacoes.length; i++) {
    for (let j = i + 1; j < alocacoes.length; j++) {
      const a = alocacoes[i];
      const b = alocacoes[j];
      if (a.semestre !== b.semestre || a.dia !== b.dia) continue;
      if (!horariosOverlap(a.horario, b.horario)) continue;

      // 1. Sala collision (ignore SEM-SALA / empty)
      const salaA = chaveNormalizada(a.salaId || '').replace(/[\s_-]+/g, '');
      const salaB = chaveNormalizada(b.salaId || '').replace(/[\s_-]+/g, '');
      if (salaA && salaB && salaA !== 'semsala' && salaA === salaB) {
        conflictIdSet.add(a.id);
        conflictIdSet.add(b.id);
        registerUniquePair(a.id, b.id);
        const key = `sala|${a.id}|${b.id}`;
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          const label = `Sala ${a.salaId} ocupada simultaneamente em ${a.dia} ${a.horario} (${a.disciplinaCodigo} × ${b.disciplinaCodigo})`;
          conflitosSala.push(label);
          conflictPairs.push({
            tipo: 'sala',
            label,
            aId: a.id,
            bId: b.id,
            aLabel: formatAlocLabel(a),
            bLabel: formatAlocLabel(b),
          });
        }
      }

      // 2. Docente collision (ignore placeholders & eventos, canonicalize with aliasMap)
      if (!a.isEvento && !b.isEvento) {
        const docsA = splitDocentesCoDocencia(a.docenteNome).map((n) =>
          chaveNormalizada(canonicalizarNomeCadastro(n, aliasMap))
        );
        const docsB = splitDocentesCoDocencia(b.docenteNome).map((n) =>
          chaveNormalizada(canonicalizarNomeCadastro(n, aliasMap))
        );
        const sharedDoc = docsA.find((d) => d && docsB.includes(d));
        if (sharedDoc) {
          conflictIdSet.add(a.id);
          conflictIdSet.add(b.id);
          registerUniquePair(a.id, b.id);
          const key = `doc|${a.id}|${b.id}`;
          if (!seenPairs.has(key)) {
            seenPairs.add(key);
            const label = `${a.docenteNome}: choque em ${a.dia} ${a.horario} (${a.turma || a.disciplinaCodigo} × ${b.turma || b.disciplinaCodigo})`;
            conflitosDocente.push(label);
            conflictPairs.push({
              tipo: 'docente',
              label,
              aId: a.id,
              bId: b.id,
              aLabel: formatAlocLabel(a),
              bLabel: formatAlocLabel(b),
            });
          }
        }
      }

      // 3. Obligatory period collision (1V..8N only — OP, EX, EV, SAE I/II/III excluded)
      const perA = String(a.periodoCodigo || '').trim().toUpperCase();
      const perB = String(b.periodoCodigo || '').trim().toUpperCase();
      const isSae = (x: AlocacaoGrade) =>
        ['SSN00317', 'SSN00318', 'SSN00319'].includes(toCodCompleto(x.disciplinaCodigo)) ||
        /\bsae\s*(i|ii|iii)\b/i.test(x.disciplinaNome || '');
      if (
        !isSae(a) &&
        !isSae(b) &&
        /^\d{1,2}[VN]$/.test(perA) &&
        perA === perB &&
        toCodCurto(a.disciplinaCodigo) !== toCodCurto(b.disciplinaCodigo)
      ) {
        conflictIdSet.add(a.id);
        conflictIdSet.add(b.id);
        registerUniquePair(a.id, b.id);
        const key = `per|${a.id}|${b.id}`;
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          const label = `Período ${perA} em ${a.dia} ${a.horario}: ${a.disciplinaCodigo} × ${b.disciplinaCodigo}`;
          conflitosPeriodo.push(label);
          conflictPairs.push({
            tipo: 'periodo',
            label,
            aId: a.id,
            bId: b.id,
            aLabel: formatAlocLabel(a),
            bLabel: formatAlocLabel(b),
          });
        }
      }
    }
  }

  return {
    conflitosDocente,
    conflitosSala,
    conflitosPeriodo,
    conflictingIds: Array.from(conflictIdSet),
    conflictPairs,
    uniquePairsCount: uniquePairKeys.size,
    byTipoCounts: {
      sala: conflitosSala.length,
      docente: conflitosDocente.length,
      periodo: conflitosPeriodo.length,
    },
  };
}

export function isAfastamentoAtivoInSemestre(
  afast: AfastamentoRegistro,
  semestre: string
): boolean {
  const anoSem = Number(String(semestre || '').split('.')[0]);
  if (afast.status === 'Cancelado') return false;
  if (afast.ano === anoSem && (afast.status === 'Ativo' || afast.status === 'Programado')) {
    return true;
  }
  const iniYear = Number(String(afast.inicio || '').slice(0, 4));
  const fimYear = Number(String(afast.termino || '').slice(0, 4));
  if (iniYear && fimYear && anoSem >= iniYear && anoSem <= fimYear && afast.status === 'Ativo') {
    return true;
  }
  return false;
}

export interface DocenteCargaGradeRow {
  docente: DocenteRegistro;
  cargoExibicao: string;
  chEsperada: number;
  chAlocada: number;
  turmas: AlocacaoGrade[];
  afastadoAtivo: boolean;
  ocultoNoSemestre: boolean;
  situacao: 'em_aula' | 'sem_turmas' | 'acima_limite' | 'afastado' | 'oculto';
}

export function computeDocentesCargaGrade(
  state: UnifiedOperationsState,
  semestre: string
): DocenteCargaGradeRow[] {
  const aliases = state.docenteAliasMap;
  const rowsSem = state.alocacoesGrade.filter((a) => a.semestre === semestre);
  const ocultosSet = new Set((state.docentesOcultosSemestre?.[semestre] || []).map(chaveNormalizada));
  const afastadosSet = new Set(
    state.afastamentos
      .filter((af) => isAfastamentoAtivoInSemestre(af, semestre))
      .map((af) => chaveNormalizada(canonicalizarNomeCadastro(af.docenteNome, aliases)))
  );
  const entregasMap = new Map<string, string>();
  for (const ent of state.mapaEntregas || []) {
    if (ent.semestre === semestre && ent.cargo && !/não exercendo/i.test(ent.cargo)) {
      entregasMap.set(chaveNormalizada(canonicalizarNomeCadastro(ent.docenteNome, aliases)), ent.cargo);
    }
  }

  return state.docentes
    .filter((d) => d.ativo)
    .map((doc) => {
      const kDoc = chaveNormalizada(canonicalizarNomeCadastro(doc.nome, aliases));
      const turmas = rowsSem.filter((a) =>
        splitDocentesCoDocencia(a.docenteNome).some(
          (p) => chaveNormalizada(canonicalizarNomeCadastro(p, aliases)) === kDoc
        )
      );
      const chAlocada = turmas.reduce(
        (acc, a) => acc + duracaoHorasHorario(a.horario, a.chSemanal || 4),
        0
      );
      const chEsperada = getCargaHorariaEsperada(doc, state.regrasCH);
      const cargoExibicao =
        entregasMap.get(kDoc) ||
        doc.cargoDescricao ||
        (doc.vinculo === 'substituto' ? 'Substituto' : 'Padrão (12h)');
      const afastadoAtivo = afastadosSet.has(kDoc);
      const ocultoNoSemestre = ocultosSet.has(kDoc);

      let situacao: DocenteCargaGradeRow['situacao'] = 'em_aula';
      if (ocultoNoSemestre) situacao = 'oculto';
      else if (afastadoAtivo && turmas.length > 0) situacao = 'afastado';
      else if (chAlocada > chEsperada) situacao = 'acima_limite';
      else if (turmas.length === 0) situacao = 'sem_turmas';

      return {
        docente: doc,
        cargoExibicao,
        chEsperada,
        chAlocada,
        turmas,
        afastadoAtivo,
        ocultoNoSemestre,
        situacao,
      };
    })
    .sort((a, b) => a.docente.nome.localeCompare(b.docente.nome, 'pt-BR'));
}

export function replicateSemestreGrade(
  state: UnifiedOperationsState,
  origemSem: string,
  destinoSem: string
): { nextState: UnifiedOperationsState; addedCount: number } {
  const source = state.alocacoesGrade.filter((a) => a.semestre === origemSem);
  const existingKeys = new Set(
    state.alocacoesGrade
      .filter((a) => a.semestre === destinoSem)
      .map((a) => `${toCodCurto(a.disciplinaCodigo)}|${a.dia}|${a.horario}|${a.salaId}|${a.turma}`)
  );

  const clones: AlocacaoGrade[] = [];
  for (const item of source) {
    const k = `${toCodCurto(item.disciplinaCodigo)}|${item.dia}|${item.horario}|${item.salaId}|${item.turma}`;
    if (!existingKeys.has(k)) {
      clones.push({
        ...item,
        id: `AL-${destinoSem.replace('.', '')}-${Date.now()}-${clones.length + 1}`,
        semestre: destinoSem,
      });
    }
  }

  return {
    addedCount: clones.length,
    nextState: {
      ...state,
      alocacoesGrade: [...state.alocacoesGrade, ...clones],
      semestreStatus: {
        ...(state.semestreStatus || {}),
        [destinoSem]: state.semestreStatus?.[destinoSem] || 'rascunho',
      },
      atividadesRecentes: [
        {
          id: `ACT-REP-${Date.now()}`,
          timestamp: new Date().toISOString(),
          regra: `Replicação de Grade (${origemSem} → ${destinoSem})`,
          detalhe: `${clones.length} alocação(ões) replicada(s) para ${destinoSem} em rascunho.`,
          ator: 'Planejamento SSN',
          modulo: 'planejamento' as const,
        },
        ...state.atividadesRecentes,
      ].slice(0, 30),
    },
  };
}

export function aggregateSemestreLacunas(
  state: UnifiedOperationsState,
  origemSem: string,
  destinoSem: string
): { nextState: UnifiedOperationsState; addedCount: number } {
  const source = state.alocacoesGrade.filter((a) => a.semestre === origemSem);
  const destRows = state.alocacoesGrade.filter((a) => a.semestre === destinoSem);
  const coveredKeys = new Set(
    destRows.map((a) => `${toCodCurto(a.disciplinaCodigo)}|${a.turno}|${a.periodoCodigo || ''}`)
  );

  const lacunas: AlocacaoGrade[] = [];
  for (const item of source) {
    const key = `${toCodCurto(item.disciplinaCodigo)}|${item.turno}|${item.periodoCodigo || ''}`;
    if (!coveredKeys.has(key)) {
      coveredKeys.add(key);
      lacunas.push({
        ...item,
        id: `AL-LAC-${Date.now()}-${lacunas.length + 1}`,
        semestre: destinoSem,
      });
    }
  }

  return {
    addedCount: lacunas.length,
    nextState: {
      ...state,
      alocacoesGrade: [...state.alocacoesGrade, ...lacunas],
      atividadesRecentes: [
        {
          id: `ACT-LAC-${Date.now()}`,
          timestamp: new Date().toISOString(),
          regra: `Agregar Lacunas (${origemSem} → ${destinoSem})`,
          detalhe: `${lacunas.length} lacuna(s) importada(s) sem duplicar turmas já preenchidas em ${destinoSem}.`,
          ator: 'Planejamento SSN',
          modulo: 'planejamento' as const,
        },
        ...state.atividadesRecentes,
      ].slice(0, 30),
    },
  };
}

export function moveFilaOptativa(
  fila: FilaOptativaItem[],
  itemId: string,
  direction: -1 | 1
): FilaOptativaItem[] {
  const sorted = [...fila].sort((a, b) => a.ordem - b.ordem);
  const idx = sorted.findIndex((i) => i.id === itemId);
  if (idx < 0) return fila;
  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= sorted.length) return fila;

  const swapped = [...sorted];
  const temp = swapped[idx];
  swapped[idx] = swapped[targetIdx];
  swapped[targetIdx] = temp;

  return swapped.map((item, i) => ({
    ...item,
    ordem: i + 1,
  }));
}

export function computeCrossProjectAlerts(state: UnifiedOperationsState): CrossAlert[] {
  const alerts: CrossAlert[] = [];

  for (const s of state.scdp) {
    if (s.docForaPadrao || s.status === 'Pendente') {
      const linkedSei = state.sei.find((p) => p.numero === s.numeroSei);
      alerts.push({
        id: `scdp-${s.id}`,
        severidade: s.docForaPadrao ? 'critica' : 'atencao',
        categoria: 'SCDP × SEI',
        titulo: `${s.docenteNome} · PCDP ${s.pcdp}`,
        detalhe: s.docForaPadrao
          ? s.docForaPadraoMotivo || 'Documentação fora do padrão aguardando correção'
          : linkedSei
          ? `SEI ${linkedSei.numero}: ${linkedSei.pendencia}`
          : s.pendencia,
        modulo: 'sei-scdp',
      });
    }
  }

  for (const p of state.sei) {
    if (p.situacao !== 'Concluído' && (!p.vistoSSN || !p.cienciaChefia)) {
      alerts.push({
        id: `sei-${p.id}`,
        severidade: !p.vistoSSN ? 'atencao' : 'info',
        categoria: 'Fluxo SEI',
        titulo: `${p.numero} · ${p.interessado !== '—' ? p.interessado : p.assunto}`,
        detalhe: `${p.pendencia || p.situacao} → Destino: ${p.unidadeEncaminhar || 'A definir'}`,
        modulo: 'sei-scdp',
      });
    }
  }

  const aliases = state.docenteAliasMap;
  const afastadosNomes = new Set(
    state.afastamentos
      .filter((a) => isAfastamentoAtivoInSemestre(a, state.semestreAtivo))
      .map((a) => chaveNormalizada(canonicalizarNomeCadastro(a.docenteNome, aliases)))
  );
  for (const aloc of state.alocacoesGrade.filter((x) => x.semestre === state.semestreAtivo)) {
    const matchedDoc = splitDocentesCoDocencia(aloc.docenteNome).find((n) =>
      afastadosNomes.has(chaveNormalizada(canonicalizarNomeCadastro(n, aliases)))
    );
    if (matchedDoc) {
      alerts.push({
        id: `afast-grade-${aloc.id}`,
        severidade: 'critica',
        categoria: 'Grade × Afastamento',
        titulo: `${matchedDoc} em afastamento ativo`,
        detalhe: `Disciplina ${aloc.disciplinaCodigo} (${aloc.turma}) alocada em ${aloc.dia} ${aloc.horario}.`,
        modulo: 'planejamento',
      });
    }
  }

  for (const aloc of state.alocacoesGrade.filter((x) => x.semestre === state.semestreAtivo)) {
    const aval = avaliarCapacidadeAlocacao(aloc, state.salas);
    if (aval.avisosInfra.length > 0) {
      alerts.push({
        id: `sala-${aloc.id}`,
        severidade: aval.statusCapacidade === 'critica' ? 'atencao' : 'info',
        categoria: 'Ensalamento (Atenção)',
        titulo: `${aloc.disciplinaCodigo} (${aloc.turma || 'EV'}) · ${aloc.salaId}`,
        detalhe: aval.avisosInfra.join(' · '),
        modulo: 'planejamento',
        naoBloqueante: true,
      });
    }
  }

  for (const proj of state.projecoes) {
    const st = computeProjecaoStatus(proj);
    if (st.status === 'segunda-turma') {
      alerts.push({
        id: `proj-${proj.id}`,
        severidade: 'atencao',
        categoria: 'Projeção Coordenação',
        titulo: `${proj.disciplinaCodigo} · ${proj.turno}`,
        detalhe: st.mensagem,
        modulo: 'planejamento',
      });
    }
  }

  const vencidas = state.funcional.filter((f) => f.vencimento === 'VENCIDA');
  if (vencidas.length > 0) {
    alerts.push({
      id: 'funcional-vencidas',
      severidade: 'atencao',
      categoria: 'Carreira Docente',
      titulo: `${vencidas.length} docentes com progressão vencida`,
      detalhe: 'Verificar abertura de processo de progressão funcional no SEI.',
      modulo: 'colegiado',
    });
  }

  const tardias = state.respostasFormulario.filter(
    (r) => r.semestre === state.semestreAtivo && r.submissaoTardia
  );
  for (const r of tardias) {
    alerts.push({
      id: `form-tardio-${r.id}`,
      severidade: 'atencao',
      categoria: 'formulário-tardio',
      titulo: `Formulário tardio em semestre confirmado · ${r.docenteNome}`,
      detalhe: `Enviado em ${r.semestre} já confirmado. Grade manual preservada sem sobrescrita; revise o ensalamento caso necessário.`,
      modulo: 'planejamento',
      naoBloqueante: true,
    });
  }

  const emailIrreg = state.respostasFormulario.filter(
    (r) => r.semestre === state.semestreAtivo && Boolean(r.irregularidadeEmail)
  );
  for (const r of emailIrreg) {
    alerts.push({
      id: `form-email-${r.id}`,
      severidade: 'info',
      categoria: 'Irregularidade de E-mail',
      titulo: `${r.docenteNome} · Conferir e-mail informado`,
      detalhe: r.irregularidadeEmail || 'Divergência entre e-mail institucional e pessoal.',
      modulo: 'mapa-form',
      naoBloqueante: true,
    });
  }

  return alerts;
}

export function buildLivingManualSections(
  semestre: string,
  state: UnifiedOperationsState
): LivingManualSection[] {
  const isSecond = isSemestreSegundo(semestre);
  const pendentesSei = state.sei.filter((s) => s.situacao !== 'Concluído').length;
  const ementasSem = state.ementas.filter((e) => e.semestre === semestre);
  const ementasPendentes = ementasSem.filter(
    (e) => e.enviou === 'Não' || e.modelo === 'Não'
  ).length;
  const salasAtivas = state.salas.length;
  const alocSem = state.alocacoesGrade.filter((a) => a.semestre === semestre).length;
  const dtsCount = (state.dtsPublicacoes || []).length;
  const concCount = (state.concursosCertames || []).length;
  const concAtivos = (state.concursosCertames || []).filter((c) => c.status !== 'finalizado').length;
  const gedocCount = (state.gedocDocumentos || []).length;
  const patPend = (state.patrimonioCompras || []).filter((c) => c.statusEntrega !== 'Completo').length;
  const sistemasCount = (state.sistemasUffLinks || []).length;
  const revisaoData = '2026-12-28';

  return [
    {
      id: 'man-form-docente',
      codigo: 'MV-01',
      titulo: `Mapa de Produção & Formulário Docente (${semestre})`,
      categoria: 'formulario',
      publicoAlvo: 'Docentes e Gestão',
      versao: `Semestre ${semestre}`,
      atualizadoEm: revisaoData,
      resumo:
        'Guia passo a passo para quem chega ao departamento: como o docente envia o formulário semestral (em nova aba) e como a equipe confere e imprime cada parte do Mapa de Produção.',
      passos: [
        '1. Abrir o Formulário em nova aba: todo link de formulário abre em outra guia do navegador (?mode=form&perfil=respondente), sem sair da tela de gestão. O docente preenche identificação, disciplinas, optativas, orientação, pesquisa, extensão e sugestões.',
        '2. Regras automáticas do Formulário: disciplinas de TCC (SSN00303–305) e optativas genéricas ficam ocultas na lista regular. Quem tem cargo de chefia ou licença no próximo semestre pode usar dispensa automática.',
        '3. Conferir no Mapa de Produção: os dados do formulário chegam aqui primeiro. A equipe pode revisar cada aba (Disciplinas, Optativas, Orientação, Pesquisa, Extensão e Licenças) e corrigir direto na tabela.',
        '4. Impressões separadas de Orientação: escolha na hora se quer imprimir apenas quem marcou interesse em orientar OU apenas quem não tem interesse (com justificativa). Os dois grupos nunca são misturados.',
        '5. Impressão de Programação de Licenças: ao imprimir, o sistema seleciona automaticamente só quem programou licença (capacitação, pós-doc/especialização ou outro tipo).',
      ],
      regrasSemestre2: isSecond
        ? 'Regra ativa para semestre .2: a etapa 07 (Programação de Licenças) fica oculta automaticamente no Formulário público, reduzindo o fluxo para 7 etapas.'
        : 'Em semestre .1, a etapa 07 exibe a programação anual de licenças para o exercício seguinte.',
      indicadorVivo: `${state.respostasFormulario.length} respostas · ${isSecond ? 'Modo .2 ativo' : 'Modo .1 ativo'}`,
      moduloDestino: 'mapa-form',
    },
    {
      id: 'man-overview',
      codigo: 'MV-02',
      titulo: 'Visão Geral do Departamento (Início)',
      categoria: 'workspace',
      publicoAlvo: 'Docentes e Gestão',
      versao: `v${semestre}`,
      atualizadoEm: revisaoData,
      resumo:
        'Primeira tela do sistema. Reúne os números do semestre, atalhos rápidos para o trabalho diário e avisos que pedem atenção da equipe.',
      passos: [
        '1. Leia os indicadores no topo para ter uma foto rápida do semestre ativo: turmas alocadas, respostas recebidas, processos abertos e ementas pendentes.',
        '2. Use os cartões clicáveis para ir direto à aba correspondente sem precisar procurar no menu lateral.',
        '3. Na faixa de atalhos, copie o link do Formulário Docente (ou abra em nova aba) e acesse o Painel de Gestores.',
        '4. Sempre que precisar voltar um passo, use o botão Desfazer (Ctrl+Z) no topo da página.',
      ],
      indicadorVivo: `${alocSem} turmas · ${pendentesSei} processos abertos`,
      moduloDestino: 'overview',
    },
    {
      id: 'man-ensalamento',
      codigo: 'MV-03',
      titulo: 'Planejamento e Salas (Grade Unificada)',
      categoria: 'planejamento',
      publicoAlvo: 'Docentes e Gestão',
      versao: `v${semestre}`,
      atualizadoEm: revisaoData,
      resumo:
        'Explica como montar e revisar a grade de horários, alocar salas, acompanhar a carga horária, gerenciar a fila de optativas e manter o padrão de nomes e códigos.',
      passos: [
        '1. Hierarquia dos dados: o Formulário alimenta o Mapa, e o Mapa alimenta o Planejamento. Dentro do Planejamento, o nome de cada docente define a Grade Unificada — e a Grade Unificada prevalece sobre o Mapa e o Formulário.',
        '2. Padrão de nomes e códigos: códigos de disciplina ficam sempre em MAIÚSCULAS (ex.: SSN00291). Nomes de disciplina são comparados sem acentos, espaços extras ou diferença de maiúsculas, e exibidos em Título (ex.: "Cálculo II", com "de, da, do, e, em" minúsculos e algarismos romanos em maiúsculas).',
        '3. Limites do período: nenhum docente pode ter mais de 4 turmas na Grade. A quantidade esperada de disciplinas por professor é editável de 0 a 5.',
        `4. Abas sempre visíveis: todas as abas (Grade Unificada, Ensalamento, Docentes & CH, Lista Editável, Afastamentos, Fila de Optativas, Projeção & Pendências e Cadastros Mestres) ficam visíveis direto na barra, sem menu escondido.`,
        '5. Fila de Optativas: o teto semestral vai de 5 a 15 disciplinas. Use as setas ↑/↓ ou gire a fila após confirmar a oferta na Grade.',
        '6. Afastamentos (possibilidades): mostra apenas intenções do formulário voltadas para capacitação ou pós-doc (especialização), separadas dos afastamentos oficiais.',
      ],
      regrasSemestre2: isSecond
        ? 'No 2º semestre (.2), revise a aba Afastamentos para planejar substituições do ano seguinte.'
        : undefined,
      indicadorVivo: `${salasAtivas} salas · ${alocSem} turmas · meta ${Math.min(15, Math.max(5, state.qtdOptativasPlanejada ?? 7))} optativas`,
      moduloDestino: 'planejamento',
    },
    {
      id: 'man-sei-scdp',
      codigo: 'MV-04',
      titulo: 'Processos SEI, SCDP e Afastamentos',
      categoria: 'processos',
      publicoAlvo: 'Apenas Gestores',
      versao: 'Fluxo Integrado 2026',
      atualizadoEm: revisaoData,
      resumo:
        'Acompanha processos do SEI, viagens no SCDP e o histórico oficial de Afastamentos & Licenças com inclusão, edição e impressão por ano.',
      passos: [
        '1. Em Processos SEI, clique nos botões de etapa da linha para registrar Visto, Ciência da Chefia, Ciência do Interessado e Encaminhamento.',
        '2. Use "Importar Lote" ou "Comparar Caixa SEI" para atualizar rapidamente vários números de processo.',
        '3. Em SCDP, marque "Doc. fora do padrão" quando faltar assinatura ou anexo — isso cria um aviso automático para a equipe.',
        '4. Em Afastamentos e Licenças, use "+ Adicionar afastamento" para novos registros, clique em Editar para corrigir datas/status e use "Imprimir por ano" informando o ano inicial desejado.',
      ],
      indicadorVivo: `${pendentesSei} processos SEI abertos · ${state.afastamentos.length} afastamentos registrados`,
      moduloDestino: 'sei-scdp',
    },
    {
      id: 'man-plenarias',
      codigo: 'MV-05',
      titulo: 'Plenárias e Preparação de Reuniões',
      categoria: 'colegiado',
      publicoAlvo: 'Apenas Gestores',
      versao: 'Gestão docente 2026',
      atualizadoEm: revisaoData,
      resumo:
        'Controle de presença anual nas plenárias departamentais e preparação rápida de convocação, pauta, lista de presença e ata.',
      passos: [
        '1. Escolha o ano no topo da aba Plenárias para consultar ou lançar presenças, faltas e justificativas.',
        '2. Clique na data da coluna se precisar corrigir ou remover uma reunião antiga.',
        '3. Na aba de Preparação, preencha os pontos de pauta e envie direto para o Gerador de Documentos.',
        '4. Dados pessoais sensíveis (como número SIAPE) não aparecem na lista pública de presença.',
      ],
      indicadorVivo: `${Object.keys(state.plenarias).length} exercícios · ${(state.plenariaPreparacoes || []).length} reuniões preparadas`,
      moduloDestino: 'plenarias',
    },
    {
      id: 'man-ementas-funcional',
      codigo: 'MV-06',
      titulo: 'Ementas e Carreira Funcional',
      categoria: 'colegiado',
      publicoAlvo: 'Apenas Gestores',
      versao: 'Gestão docente 2026',
      atualizadoEm: revisaoData,
      resumo:
        'Acompanha o envio de ementas do semestre (sem duplicatas) e as datas de progressão funcional dos docentes.',
      passos: [
        '1. Em Controle de Ementas, clique em "Auto-mapear & Normalizar" para puxar as disciplinas da Grade já com código em maiúsculas, nome padronizado e sem registros repetidos.',
        '2. Cada docente mantém no máximo 2 códigos de turma vinculados na aba Ementas.',
        '3. O indicador de ementas a entregar é calculado apenas sobre a Grade normalizada e sem duplicatas.',
        '4. Em Carreira Funcional, confira o nível atual, a próxima progressão (MM/AAAA) e o campo de alerta/observação. A coluna de códigos e a opção "Afastamento / Licença prevista" foram removidas desta tabela para evitar poluição visual.',
      ],
      indicadorVivo: `${ementasPendentes} ementas pendentes · ${state.funcional.filter((f) => f.vencimento === 'VENCIDA').length} progressões vencidas`,
      moduloDestino: 'colegiado',
    },
    {
      id: 'man-dts',
      codigo: 'MV-07',
      titulo: 'DTSs e Comissões Departamentais',
      categoria: 'dts',
      publicoAlvo: 'Apenas Gestores',
      versao: 'Normativa SSN 2026',
      atualizadoEm: revisaoData,
      resumo:
        'Cadastro e acompanhamento das Determinações de Serviço (DTS) e das comissões do departamento, com ponte pronta para o Gerador de Documentos.',
      passos: [
        '1. Clique em "Nova DTS" para escolher assunto e membros da comissão.',
        '2. Atualize a situação entre EM CONSTRUÇÃO, ENVIADA e PUBLICADA direto na tabela.',
        '3. Use "Preparar DTS no Gerador de Documentos" para gerar o texto oficial pronto para conferência e impressão.',
      ],
      indicadorVivo: `${dtsCount} DTSs catalogadas`,
      moduloDestino: 'dts',
    },
    {
      id: 'man-concursos',
      codigo: 'MV-08',
      titulo: 'Concursos e Seleções Docentes',
      categoria: 'concursos',
      publicoAlvo: 'Apenas Gestores',
      versao: 'v3.5 (8 Fases + Drive)',
      atualizadoEm: revisaoData,
      resumo:
        'Checklist completo das 8 fases de um concurso ou seleção, matriz de documentos, notas, ocorrências, pasta no Google Drive e arquivo de certames finalizados.',
      passos: [
        '1. Selecione ou crie um certame no topo. Cada certame percorre 8 fases cronológicas do pré-certame ao encerramento:',
        '   Fase 1 — Abertura e Edital · Fase 2 — Inscrições e Isenções · Fase 3 — Banca Examinadora e DTS · Fase 4 — Homologação e Recursos.',
        '   Fase 5 — Instalação e Sorteio de Pontos · Fase 6 — Provas Escrita, Didática e Títulos · Fase 7 — Notas, Ata Final e Classificação · Fase 8 — Homologação, Encerramento e Arquivo.',
        '2. Use o botão "Criar pasta no Drive" (ou abrir pasta existente) para centralizar todos os PDFs, editais e atas do certame.',
        '3. Quando o certame terminar, marque como "Finalizado". Use o filtro do painel para alternar entre certames em andamento e finalizados.',
        '4. Gere Lista de Presença LA-1, DTS de Banca e Ata Final direto no Gerador de Documentos.',
      ],
      indicadorVivo: `${concAtivos} em andamento · ${concCount - concAtivos} finalizado(s)`,
      moduloDestino: 'concursos',
    },
    {
      id: 'man-gedoc',
      codigo: 'MV-09',
      titulo: 'Gerador de Documentos Oficiais',
      categoria: 'gedoc',
      publicoAlvo: 'Apenas Gestores',
      versao: 'IN 26/2022 & Manual UFF',
      atualizadoEm: revisaoData,
      resumo:
        'Monta 18 modelos oficiais da UFF (ofícios, atas, DTS, declarações e listas) com brasão e formatação institucional prontos para imprimir ou exportar.',
      passos: [
        '1. Escolha o tipo de documento. O cabeçalho oficial e o espaçamento se ajustam automaticamente ao padrão da UFF.',
        '2. Preencha os campos da esquerda e acompanhe a prévia A4 em tempo real.',
        '3. Revise os avisos de conferência antes de clicar em Imprimir A4, Baixar HTML ou Exportar Google Docs.',
      ],
      indicadorVivo: `${gedocCount} documento(s) salvo(s)`,
      moduloDestino: 'gedoc',
    },
    {
      id: 'man-patrimonio',
      codigo: 'MV-10',
      titulo: 'Patrimônio e Pedidos de Compras',
      categoria: 'patrimonio',
      publicoAlvo: 'Apenas Gestores',
      versao: 'Inventário SSN',
      atualizadoEm: revisaoData,
      resumo:
        'Registro dos bens das salas 516 e Chefia SSN e controle dos pedidos anuais de material.',
      passos: [
        '1. Filtre por sala para conferir o estado de cada bem (Em Uso, Para Manutenção, Obsoleto ou Inutilizado).',
        '2. Na aba de Compras, acompanhe a quantidade pedida × recebida (em Unidade ou Caixa/Pacote).',
        '3. Use "Enviar Pendentes à Plenária" para levar faltas e urgências para a próxima pauta.',
      ],
      indicadorVivo: `${(state.patrimonioBens || []).length} bens · ${patPend} compra(s) pendente(s)`,
      moduloDestino: 'patrimonio',
    },
    {
      id: 'man-sistemas-uff',
      codigo: 'MV-11',
      titulo: 'Sistemas UFF (Atalhos Institucionais)',
      categoria: 'sistemas',
      publicoAlvo: 'Docentes e Gestão',
      versao: 'Atalhos 2026',
      atualizadoEm: revisaoData,
      resumo:
        'Catálogo único com os portais mais usados pela UFF e pelo departamento. Todos abrem em nova guia para você não perder o trabalho em aberto.',
      passos: [
        '1. Os 12 sistemas principais da UFF (Boletim, CITSmart, STI-Id.UFF, Quadro de Horários, Petrvs, SEI, SCDP, RAD, SisAd, CPD, FEC e Velti) ficam reunidos na categoria "Sistemas UFF".',
        '2. Clique em qualquer cartão para abrir o portal em uma nova aba do navegador.',
        '3. Use a busca para encontrar rapidamente pelo nome ou função do portal.',
      ],
      indicadorVivo: `${sistemasCount} portais ativos`,
      moduloDestino: 'sistemas-uff',
    },
    {
      id: 'man-sistemas-workspace',
      codigo: 'MV-12',
      titulo: 'Google Workspace e Controle de Acesso',
      categoria: 'workspace',
      publicoAlvo: 'Apenas Gestores',
      versao: 'Workspace API v2',
      atualizadoEm: revisaoData,
      resumo:
        'Conecta a conta @id.uff.br para ler e salvar planilhas do departamento, consultar arquivos no Drive e gerenciar permissões de acesso.',
      passos: [
        '1. Clique em Conectar com Google para autenticar usando a conta institucional @id.uff.br (a senha/token fica só na memória do navegador).',
        '2. Antes de gravar qualquer mudança nas planilhas, o sistema sempre mostra uma janela de confirmação.',
        '3. Use a seção de Perfis para controlar o que cada papel (Departamento/Chefia, Comissão de Planejamento ou Banca Temporária) pode editar.',
      ],
      indicadorVivo: `${state.checklists.filter((c) => !c.concluido).length} tarefas pendentes`,
      moduloDestino: 'workspace',
    },
    {
      id: 'man-painel-gestores',
      codigo: 'MV-13',
      titulo: 'Manual Vivo do Painel de Gestores',
      categoria: 'workspace',
      publicoAlvo: 'Apenas Gestores',
      versao: 'Revisão 12/2026',
      atualizadoEm: revisaoData,
      resumo:
        'Guia completo em 7 seções para acompanhar pendências, prazos da semana e certames em andamento dos dois setores do departamento: Secretaria SSN e Chefia Departamental.',
      passos: [
        'Seção 1 — Para que serve o painel e quem o usa: este painel reúne em uma única tela tudo o que precisa de atenção imediata no departamento. É usado pela Secretaria SSN e pela Chefia Departamental para acompanhar pendências, prazos próximos e concursos sem precisar abrir planilhas soltas.',
        'Seção 2 — Como ler o resumo do topo e o que significa cada cor: os três números grandes do topo mostram Pendências abertas, Prazos desta semana e Certames em andamento. As cores funcionam como um semáforo: Verde = em dia / concluído; Amarelo = atenção / prazo próximo; Vermelho = urgente ou atrasado e precisa de ação.',
        'Seção 3 — Passo a passo das tarefas mais comuns: (a) Ver pendências: abra o painel — os itens que exigem ação aparecem primeiro. (b) Filtrar por setor ou período: use a barra fixa no topo para escolher Secretaria SSN ou Chefia Departamental e o período desejado. (c) Abrir um item: clique no título da linha para expandir detalhes e ir direto à aba do sistema onde a tarefa é resolvida. (d) Atalhos: use os botões rápidos para Afastamentos, Orientação e Concursos. (e) Visão de leitura: ative o botão "Visão de leitura" para esconder botões de edição durante reuniões.',
        'Seção 4 — Perguntas frequentes e erros comuns: "Por que um botão de editar sumiu?" — verifique se a "Visão de leitura" está ativa. "Não vejo uma tarefa antiga" — confira o filtro de setor e período no topo ou se ela já foi marcada como concluída. "O número de pendências não baixou" — clique para abrir o item e marque como concluído após resolver na aba correspondente.',
        'Seção 5 — Glossário dos termos e siglas: SSN = Departamento de Serviço Social de Niterói; ESS = Escola de Serviço Social; SEI = Sistema Eletrônico de Informações (processos oficiais); SCDP = Sistema de Concessão de Diárias e Passagens (viagens); DTS = Determinação de Serviço (designação de comissões); Certame = concurso público ou seleção simplificada; Pendência = tarefa aberta que aguarda conclusão.',
        'Seção 6 — Quem procurar em caso de dúvida e como pedir uma melhoria: para dúvidas operacionais do dia a dia, procure a Secretaria SSN (ssn.ess@id.uff.br). Para decisões, prioridades e prazos, procure a Chefia Departamental. Para pedir ajustes ou melhorias nesta tela, envie uma mensagem para ssn.ess@id.uff.br com o assunto "Melhoria no Sistema SSN" descrevendo a tela e o que deseja facilitar.',
        `Seção 7 — Data da última revisão do manual: este manual foi revisado em ${revisaoData.split('-').reverse().join('/')}.`,
      ],
      indicadorVivo: `2 setores ativos · revisado em ${revisaoData.split('-').reverse().join('/')}`,
      moduloDestino: 'overview',
    },
  ];
}

export function computeChecklistDashboardStats(
  checklists: ChecklistItem[],
  manuais: LivingManualSection[]
) {
  const total = checklists.length;
  const concluidos = checklists.filter((c) => c.concluido).length;
  const pendentes = total - concluidos;
  const criticosPendentes = checklists.filter(
    (c) => !c.concluido && c.prioridade === 'critica'
  ).length;
  const percentualGeral = total > 0 ? Math.round((concluidos / total) * 100) : 0;

  const porSetorMap = new Map<
    string,
    { setor: string; total: number; concluidos: number; criticos: number }
  >();
  for (const item of checklists) {
    const entry = porSetorMap.get(item.setor) || {
      setor: item.setor,
      total: 0,
      concluidos: 0,
      criticos: 0,
    };
    entry.total += 1;
    if (item.concluido) entry.concluidos += 1;
    if (!item.concluido && item.prioridade === 'critica') entry.criticos += 1;
    porSetorMap.set(item.setor, entry);
  }

  const porManual = manuais.map((m) => {
    const items = checklists.filter((c) => c.manualId === m.id);
    const done = items.filter((c) => c.concluido).length;
    return {
      manualId: m.id,
      codigo: m.codigo,
      titulo: m.titulo,
      total: items.length,
      concluidos: done,
      percentual: items.length > 0 ? Math.round((done / items.length) * 100) : 100,
    };
  });

  return {
    total,
    concluidos,
    pendentes,
    criticosPendentes,
    percentualGeral,
    porSetor: Array.from(porSetorMap.values()),
    porManual,
  };
}

export function validateDualFormEmails(
  emailInstitucional: string = '',
  emailPessoal: string = ''
): { valid: boolean; irregularidadeEmail?: string; warnings: string[] } {
  const inst = emailInstitucional.trim();
  const pess = emailPessoal.trim();
  const warnings: string[] = [];
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!inst || !emailRegex.test(inst)) {
    warnings.push('E-mail institucional inválido ou ausente.');
  } else if (!/@(id\.)?uff\.br$/i.test(inst)) {
    warnings.push('E-mail institucional fora do domínio oficial @id.uff.br / @uff.br.');
  }

  if (!pess || !emailRegex.test(pess)) {
    warnings.push('E-mail pessoal inválido ou não informado.');
  } else {
    if (inst && pess.toLowerCase() === inst.toLowerCase()) {
      warnings.push('E-mail pessoal idêntico ao institucional (informe um endereço alternativo).');
    }
    if (/@(id\.)?uff\.br$/i.test(pess)) {
      warnings.push('Campo de e-mail pessoal preenchido com endereço @uff.br.');
    }
  }

  return {
    valid: warnings.length === 0,
    irregularidadeEmail: warnings.length > 0 ? warnings.join(' ') : undefined,
    warnings,
  };
}

export function isFormSubmissionLate(
  state: UnifiedOperationsState,
  semestre: string
): boolean {
  return state.semestreStatus?.[semestre] === 'confirmado';
}

export function filterOptativasInteressados(
  optativas: MapaOptativaRegistro[] = []
): MapaOptativaRegistro[] {
  return optativas.filter((o) => {
    const nucleo = (o.nucleo || '').trim();
    if (!nucleo) return false;
    return !/n[aã]o\s+tenho\s+interesse/i.test(nucleo);
  });
}

export function applyFormularioSubmission(
  state: UnifiedOperationsState,
  submission: Omit<FormRespostaMapa, 'id' | 'enviadoEm'>
): UnifiedOperationsState {
  const aliases = state.docenteAliasMap;
  const canonDocenteNome =
    canonicalizarNomeCadastro(submission.docenteNome, aliases) || submission.docenteNome;
  const isSecond = isSemestreSegundo(submission.semestre);
  const safeDisciplinas = submission.disciplinasSelecionadas.filter(
    (d) => !isDisciplinaOcultaGraduacao(d.codigo)
  );
  const emailValidation = validateDualFormEmails(
    submission.emailInstitucional || '',
    submission.emailPessoal || ''
  );
  const isLate = Boolean(submission.submissaoTardia || isFormSubmissionLate(state, submission.semestre));

  const newResposta: FormRespostaMapa = {
    ...submission,
    docenteNome: canonDocenteNome,
    pesquisa: submission.pesquisa
      ? {
          ...submission.pesquisa,
          pesquisadores: (submission.pesquisa.pesquisadores || []).map(
            (p) => canonicalizarNomeCadastro(p, aliases) || p
          ),
        }
      : undefined,
    extensaoCoordenacao: submission.extensaoCoordenacao?.map(
      (c) => canonicalizarNomeCadastro(c, aliases) || c
    ),
    emailPessoal: submission.emailPessoal?.trim() || undefined,
    irregularidadeEmail:
      submission.irregularidadeEmail || emailValidation.irregularidadeEmail || undefined,
    submissaoTardia: isLate,
    disciplinasSelecionadas: safeDisciplinas,
    programacaoLicenca: isSecond ? undefined : submission.programacaoLicenca,
    licencaModalidade: isSecond ? undefined : submission.licencaModalidade,
    licencaAno: isSecond ? undefined : submission.licencaAno,
    licencaEspecificacao: isSecond ? undefined : submission.licencaEspecificacao,
    id: `RESP-${Date.now()}`,
    enviadoEm: new Date().toISOString(),
  };

  const existingAlocKeys = new Set(
    state.alocacoesGrade.map(
      (a) =>
        `${a.semestre}|${chaveNormalizada(canonicalizarNomeCadastro(a.docenteNome, aliases))}|${toCodCompleto(a.disciplinaCodigo)}`
    )
  );
  const novasAlocacoes: AlocacaoGrade[] = [];
  if (!isLate) {
    for (const disc of safeDisciplinas) {
      const cod = toCodCompleto(disc.codigo);
      if (!cod || cod === 'DISPENSADO') continue;
      const key = `${submission.semestre}|${chaveNormalizada(canonDocenteNome)}|${cod}`;
      if (!existingAlocKeys.has(key)) {
        const docenteObj = state.docentes.find(
          (d) =>
            d.id === submission.docenteId ||
            chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases)) ===
              chaveNormalizada(canonDocenteNome)
        ) || {
          id: submission.docenteId || 'DOC-EXT',
          nome: canonDocenteNome,
          vinculo: submission.isSubstituto ? ('substituto' as const) : ('efetivo' as const),
          depto: 'Serviço Social - SSN',
          ativo: true,
        };
        // Não inventar códigos sintéticos (C44, J95, L123): deixar em branco para a comissão definir
        // conforme a capacidade específica do período (.2 tem mais ingressantes que .1).
        novasAlocacoes.push({
          id: `ALOC-${Date.now()}-${cod}`,
          semestre: submission.semestre,
          docenteId: docenteObj.id,
          docenteNome: canonDocenteNome,
          disciplinaCodigo: cod,
          disciplinaNome: disc.nome,
          turma: '',
          dia: disc.diaPreferido,
          horario: disc.horarioPreferido,
          turno:
            disc.turno === 'Ambas' || disc.turno === 'A critério da Comissão de Planejamento'
              ? 'Noite'
              : disc.turno,
          chSemanal: 4,
          salaId: 'SEM-SALA',
          alunosPrevistos: isSecond ? 58 : 48,
          isOptativa: false,
          observacaoEnsalamento: isSecond
            ? 'Semestre .2 (maior volume de ingressantes — conferir vagas e código de turma)'
            : 'Aguardando distribuição automática de sala e código de turma',
        });
      }
    }
  }

  const nextEntregas = [...(state.mapaEntregas || [])];
  const deliveryIdx = nextEntregas.findIndex(
    (e) =>
      e.semestre === submission.semestre &&
      chaveNormalizada(canonicalizarNomeCadastro(e.docenteNome, aliases)) ===
        chaveNormalizada(canonDocenteNome)
  );
  const resolvedCargo = submission.isSubstituto
    ? 'Substituto'
    : submission.cargoTipo || 'Não exercendo cargo';
  if (deliveryIdx >= 0) {
    nextEntregas[deliveryIdx] = {
      ...nextEntregas[deliveryIdx],
      docenteNome: canonDocenteNome,
      cargo: resolvedCargo,
      cargoFuncao: submission.cargoFuncao,
      cargoOutro: submission.cargoOutro,
      licencaProxSemestre: submission.licencaProxSem,
      dataRegistro: new Date().toISOString().slice(0, 10),
    };
  } else {
    nextEntregas.push({
      id: `MEN-${Date.now()}`,
      semestre: submission.semestre,
      docenteNome: canonDocenteNome,
      origem: 'Formulario',
      cargo: resolvedCargo,
      cargoFuncao: submission.cargoFuncao,
      cargoOutro: submission.cargoOutro,
      licencaProxSemestre: submission.licencaProxSem,
      dataRegistro: new Date().toISOString().slice(0, 10),
    });
  }

  const nextOptativas = [...(state.mapaOptativas || [])];
  if (submission.interesseOptativa) {
    nextOptativas.unshift({
      id: `MOP-${Date.now()}`,
      semestre: submission.semestre,
      docente: canonDocenteNome,
      nucleo: submission.optativaNucleo || 'Optativa SSN',
      outro: submission.optativaOutro,
      disciplinaOptativa: submission.optativaTema || 'Tema a definir',
      turno: submission.optativaTurno || 'Vespertino',
      confirmado: 'Não',
    });
  }

  const nextOrientacoes = [...(state.mapaOrientacoes || [])];
  if (submission.orientacaoVagas !== undefined) {
    const existingOriIdx = nextOrientacoes.findIndex(
      (o) =>
        o.semestre === submission.semestre &&
        chaveNormalizada(canonicalizarNomeCadastro(o.docente, aliases)) ===
          chaveNormalizada(canonDocenteNome)
    );
    const oriRecord: MapaOrientacaoRegistro = {
      id: existingOriIdx >= 0 ? nextOrientacoes[existingOriIdx].id : `MOR-${Date.now()}`,
      semestre: submission.semestre,
      docente: canonDocenteNome,
      vagasProximoPeriodo: submission.orientacaoVagas || '0',
      orientandosGraduacao: submission.orientacaoAtuaisGrad || 0,
      orientandosPos: submission.orientacaoAtuaisPos || 0,
      temas: submission.orientacaoTemas || '',
      justificativa: submission.orientacaoJustificativa || '',
    };
    if (existingOriIdx >= 0) nextOrientacoes[existingOriIdx] = oriRecord;
    else nextOrientacoes.unshift(oriRecord);
  }

  const nextPesquisas = [...(state.mapaPesquisas || [])];
  if (submission.pesquisa && submission.pesquisa.titulo.trim()) {
    nextPesquisas.unshift({
      id: `MPQ-${Date.now()}`,
      semestre: submission.semestre,
      modalidade:
        submission.pesquisa.modalidade === 'Projeto Isolado'
          ? 'Projeto Isolado'
          : 'Grupo / Núcleo',
      nucleoGrupo: submission.pesquisa.titulo.trim(),
      pesquisadores:
        submission.pesquisa.pesquisadores && submission.pesquisa.pesquisadores.length > 0
          ? submission.pesquisa.pesquisadores.map((p) => canonicalizarNomeCadastro(p, aliases) || p)
          : [canonDocenteNome],
      docentesExternos: submission.pesquisa.docentesExternos || [],
      linhasPesquisa: submission.pesquisa.linhasPesquisa || '',
      possuiBolsistas: submission.pesquisa.bolsistasQtd !== '0' ? 'Sim' : 'Não',
      tipoBolsa: submission.pesquisa.bolsistasNomes
        ? `${submission.pesquisa.bolsistasQtd} (${submission.pesquisa.bolsistasNomes})`
        : '',
    });
  }

  const nextExtensoes = [...(state.mapaExtensoes || [])];
  if (submission.extensaoTitulo && submission.extensaoTitulo.trim()) {
    nextExtensoes.unshift({
      id: `MEX-${Date.now()}`,
      semestre: submission.semestre,
      tipo: submission.extensaoTipo || 'Projeto',
      tituloAcao: submission.extensaoTitulo.trim(),
      coordenacao:
        submission.extensaoCoordenacao && submission.extensaoCoordenacao.length > 0
          ? submission.extensaoCoordenacao.map((c) => canonicalizarNomeCadastro(c, aliases) || c)
          : [canonDocenteNome],
      docentesExternos: submission.extensaoExternos || [],
      periodoAcao: submission.extensaoPeriodo || submission.semestre,
      possuiBolsistas:
        submission.extensaoBolsistasQtd && submission.extensaoBolsistasQtd !== '0' ? 'Sim' : 'Não',
      tipoBolsa: submission.extensaoBolsistasNomes || '',
    });
  }

  const nextLicencas = [...(state.mapaLicencas || [])];
  if (!isSecond && (submission.licencaModalidade || submission.programacaoLicenca)) {
    nextLicencas.unshift({
      id: `MLC-${Date.now()}`,
      semestre: submission.semestre,
      docente: canonDocenteNome,
      modalidade: submission.licencaModalidade || 'Licença / Afastamento',
      ano: submission.licencaAno || submission.semestre.split('.')[0],
      especificacao: submission.licencaEspecificacao || submission.programacaoLicenca || '',
    });
  }

  const nextSugestoes = [...(state.mapaSugestoes || [])];
  if (submission.sugestaoTexto && submission.sugestaoTexto.trim()) {
    nextSugestoes.unshift({
      id: `MSU-${Date.now()}`,
      semestre: submission.semestre,
      docente: canonDocenteNome,
      sugestao: submission.sugestaoTexto.trim(),
    });
  }

  const updatedAutomacoes = state.automacoes.map((rule) =>
    rule.id === 'AUTO-FORM-GRADE'
      ? { ...rule, execucoes: rule.execucoes + 1, ultimaExecucao: new Date().toISOString() }
      : rule
  );

  const novoLog = {
    id: `LOG-${Date.now()}`,
    timestamp: new Date().toISOString(),
    regra: isLate ? 'formulário-tardio · Alerta à Comissão' : 'Formulário → Grade & Mapa Completo',
    detalhe: isLate
      ? `${submission.docenteNome} enviou formulário tardio para semestre confirmado ${submission.semestre}. Grade manual preservada; revisar necessidade de ajuste.`
      : `${submission.docenteNome} enviou ${safeDisciplinas.length} disciplina(s) e produção docente para ${submission.semestre}.`,
    ator: submission.docenteNome,
    modulo: isLate ? ('planejamento' as const) : ('mapa-form' as const),
  };

  return {
    ...state,
    respostasFormulario: [newResposta, ...state.respostasFormulario],
    alocacoesGrade: [...state.alocacoesGrade, ...novasAlocacoes],
    mapaEntregas: nextEntregas,
    mapaOptativas: nextOptativas,
    mapaOrientacoes: nextOrientacoes,
    mapaPesquisas: nextPesquisas,
    mapaExtensoes: nextExtensoes,
    mapaLicencas: nextLicencas,
    mapaSugestoes: nextSugestoes,
    automacoes: updatedAutomacoes,
    atividadesRecentes: [novoLog, ...state.atividadesRecentes].slice(0, 30),
  };
}

export function upsertDtsFromCrossDraft(
  existing: DtsPublicacaoRegistro[],
  draft: SsnCrossModuleDraft
): { nextList: DtsPublicacaoRegistro[]; created: boolean } {
  const epigrafe =
    draft.payload.dtsEpigrafe?.trim() ||
    (draft.payload.numero
      ? `DTS SSN nº ${draft.payload.numero}/${(draft.payload.data || new Date().toISOString().slice(0, 10)).slice(0, 4)}`
      : `DTS SSN nº ${existing.length + 14}/${new Date().getFullYear()}`);
  const normEp = chaveNormalizada(epigrafe);
  const idx = existing.findIndex(
    (d) =>
      chaveNormalizada(d.dts) === normEp ||
      (draft.payload.numero &&
        d.numero === draft.payload.numero &&
        chaveNormalizada(d.assunto) === chaveNormalizada(draft.payload.assunto || ''))
  );
  if (idx >= 0) {
    const updated = existing.map((d, i) =>
      i === idx
        ? {
            ...d,
            assunto: draft.payload.assunto || d.assunto,
            interessado: draft.payload.interessado || d.interessado,
            membros: draft.payload.membros || d.membros,
          }
        : d
    );
    return { nextList: updated, created: false };
  }
  const maxOrdem = existing.reduce((acc, item, idx) => {
    const ord = typeof item.ordemRegistro === 'number' ? item.ordemRegistro : idx + 1;
    return Math.max(acc, ord);
  }, existing.length);
  const novo: DtsPublicacaoRegistro = {
    id: `DTS-${Date.now()}`,
    dts: epigrafe,
    numero: draft.payload.dtsNumero || draft.payload.numero || String(existing.length + 14),
    data: draft.payload.dtsData || draft.payload.data || new Date().toISOString().slice(0, 10),
    assunto: draft.payload.assunto || 'Determinação de Serviço SSN',
    interessado: draft.payload.interessado || 'Departamento de Serviço Social de Niterói (SSN)',
    membros: draft.payload.membros || '',
    controle: draft.payload.dtsControle || 'ENVIADA',
    tipo: 'comissao',
    ordemRegistro: maxOrdem + 1,
  };
  return { nextList: [...existing, novo], created: true };
}

export function appendPautaFromCrossDraft(
  pautaAtual: string,
  addendum: string
): { nextPauta: string; added: boolean } {
  const clean = addendum.trim();
  if (!clean) return { nextPauta: pautaAtual, added: false };
  if (chaveNormalizada(pautaAtual).includes(chaveNormalizada(clean))) {
    return { nextPauta: pautaAtual, added: false };
  }
  return {
    nextPauta: pautaAtual.trim() ? `${pautaAtual.trim()}\n${clean}` : clean,
    added: true,
  };
}

export function advanceSeiWorkflow(
  state: UnifiedOperationsState,
  processoId: number,
  field: 'vistoSSN' | 'cienciaChefia' | 'cienciaInteressado' | 'encaminhado',
  actor: string
): UnifiedOperationsState {
  const today = new Date().toISOString().slice(0, 10);
  let changedNumero = '';

  const updatedSei = state.sei.map((proc): SeiProcesso => {
    if (proc.id !== processoId) return proc;
    changedNumero = proc.numero;
    const next = { ...proc, [field]: !proc[field] };
    if (field === 'encaminhado' && next.encaminhado) {
      next.dataEncaminhamento = today;
      next.situacao = 'Concluído';
      next.pendencia = '';
    } else if (next.vistoSSN && next.cienciaChefia && !next.encaminhado) {
      next.situacao = next.cienciaInteressado
        ? 'Para encaminhar'
        : 'Concluir após ciência do Interessado';
    }
    const labelMap = {
      vistoSSN: 'Visto SSN',
      cienciaChefia: 'Ciência da Chefia',
      cienciaInteressado: 'Ciência do Interessado',
      encaminhado: `Encaminhado para ${proc.unidadeEncaminhar || 'unidade destino'}`,
    };
    next.historico = [
      ...proc.historico,
      {
        data: today,
        desc: `${labelMap[field]} ${next[field] ? 'registrado(a)' : 'removido(a)'} na plataforma`,
        autor: actor,
      },
    ];
    return next;
  });

  const updatedAutomacoes = state.automacoes.map((rule) =>
    rule.id === 'AUTO-SEI-CHECKLIST'
      ? { ...rule, execucoes: rule.execucoes + 1, ultimaExecucao: new Date().toISOString() }
      : rule
  );

  return {
    ...state,
    sei: updatedSei,
    automacoes: updatedAutomacoes,
    atividadesRecentes: [
      {
        id: `LOG-${Date.now()}`,
        timestamp: new Date().toISOString(),
        regra: 'Tramitação SEI Automatizada',
        detalhe: `Etapa "${field}" atualizada no processo ${changedNumero}.`,
        ator: actor,
        modulo: 'sei-scdp' as const,
      },
      ...state.atividadesRecentes,
    ].slice(0, 30),
  };
}

// =========================================================================
// MAPA DE PRODUÇÃO DOCENTE — MÉTRICAS, ALERTAS E 6 RELATÓRIOS ANALÍTICOS
// =========================================================================

export interface MapaAlertaItem {
  id: string;
  tipo: 'codigo_inexistente' | 'docente_nao_cadastrado' | 'pesquisa_similar' | 'extensao_similar';
  severidade: 'alta' | 'media';
  aba: 'Disciplinas' | 'Pesquisa' | 'Extensao' | 'Entregas';
  titulo: string;
  detalhe: string;
  codigoPendente?: string;
  docenteNome?: string;
  recordIds?: string[];
  grupoSugeridoNome?: string;
}

function jaccardTokenSim(a: string, b: string): number {
  const toksA = new Set(
    chaveNormalizada(a)
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
  const toksB = new Set(
    chaveNormalizada(b)
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
  if (toksA.size === 0 || toksB.size === 0) return 0;
  let inter = 0;
  toksA.forEach((t) => {
    if (toksB.has(t)) inter++;
  });
  return inter / (toksA.size + toksB.size - inter);
}

export function detectMapaAlertas(
  state: UnifiedOperationsState,
  semestre: string
): MapaAlertaItem[] {
  const aliases = state.docenteAliasMap;
  const alerts: MapaAlertaItem[] = [];
  const conferred = new Set(state.alertasConferidos || []);
  const catCodes = new Set(state.disciplinasCatalogo.map((c) => toCodCompleto(c.codigo)));
  const knownDocs = new Set(
    state.docentes.map((d) => chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases)))
  );

  // 1. Disciplinas fora do catálogo (vindas de respostas)
  for (const resp of state.respostasFormulario.filter((r) => r.semestre === semestre)) {
    const docKey = chaveNormalizada(canonicalizarNomeCadastro(resp.docenteNome, aliases));
    if (!knownDocs.has(docKey)) {
      const id = `AL-DOC-${docKey}`;
      if (!conferred.has(id)) {
        alerts.push({
          id,
          tipo: 'docente_nao_cadastrado',
          severidade: 'alta',
          aba: 'Entregas',
          titulo: `Docente fora da base oficial: ${resp.docenteNome}`,
          detalhe: 'Nome enviado no formulário não consta na Base de Docentes SSN.',
          docenteNome: resp.docenteNome,
        });
      }
    }
    for (const d of resp.disciplinasSelecionadas) {
      const full = toCodCompleto(d.codigo);
      if (full && full !== 'DISPENSADO' && !catCodes.has(full)) {
        const id = `AL-COD-${full}`;
        if (!conferred.has(id) && !alerts.some((x) => x.id === id)) {
          alerts.push({
            id,
            tipo: 'codigo_inexistente',
            severidade: 'alta',
            aba: 'Disciplinas',
            titulo: `Código não catalogado: ${full}`,
            detalhe: `Informado por ${resp.docenteNome} (${d.nome}). Incluir no catálogo de disciplinas?`,
            codigoPendente: full,
          });
        }
      }
    }
  }

  // 2. Pesquisas parecidas (para agrupar em 1 linha na impressão)
  const pesqSem = (state.mapaPesquisas || []).filter(
    (p) => p.semestre === semestre && !p.grupoVisualId
  );
  for (let i = 0; i < pesqSem.length; i++) {
    for (let j = i + 1; j < pesqSem.length; j++) {
      const a = pesqSem[i];
      const b = pesqSem[j];
      const sim = jaccardTokenSim(a.nucleoGrupo, b.nucleoGrupo);
      if (sim >= 0.45) {
        const id = `AL-PESQ-${a.id}-${b.id}`;
        if (!conferred.has(id)) {
          alerts.push({
            id,
            tipo: 'pesquisa_similar',
            severidade: 'media',
            aba: 'Pesquisa',
            titulo: `Núcleos de Pesquisa parecidos (${Math.round(sim * 100)}% similaridade)`,
            detalhe: `"${a.nucleoGrupo}" × "${b.nucleoGrupo}"`,
            recordIds: [a.id, b.id],
            grupoSugeridoNome: a.nucleoGrupo.length >= b.nucleoGrupo.length ? a.nucleoGrupo : b.nucleoGrupo,
          });
        }
      }
    }
  }

  // 3. Extensões parecidas
  const extSem = (state.mapaExtensoes || []).filter(
    (e) => e.semestre === semestre && !e.grupoVisualId
  );
  for (let i = 0; i < extSem.length; i++) {
    for (let j = i + 1; j < extSem.length; j++) {
      const a = extSem[i];
      const b = extSem[j];
      const sim = jaccardTokenSim(a.tituloAcao, b.tituloAcao);
      if (sim >= 0.45) {
        const id = `AL-EXT-${a.id}-${b.id}`;
        if (!conferred.has(id)) {
          alerts.push({
            id,
            tipo: 'extensao_similar',
            severidade: 'media',
            aba: 'Extensao',
            titulo: `Ações de Extensão parecidas (${Math.round(sim * 100)}% similaridade)`,
            detalhe: `"${a.tituloAcao}" × "${b.tituloAcao}"`,
            recordIds: [a.id, b.id],
            grupoSugeridoNome: a.tituloAcao,
          });
        }
      }
    }
  }

  return alerts;
}

export interface MapaMetricasSemestre {
  semestre: string;
  efetivosAtivos: number;
  entregasTotais: number;
  formEnvios: number;
  validadosManuais: number;
  percentualAdesao: number;
  pendentesLista: DocenteRegistro[];
  substitutosEntregues: MapaEntregaValidacao[];
  disciplinasTotal: number;
  dispensasCount: number;
  codigosDistintos: number;
  optativasInteressados: number;
  orientacaoComVaga: number;
  orientacaoIndisponiveis: number;
  vagasOrientacaoSomadas: number;
  orientandosGradPos: number;
  pesquisaUnicos: number;
  extensaoUnicos: number;
  licencasCount: number;
  cargosLista: MapaEntregaValidacao[];
  sugestoesCount: number;
}

export function computeMapaMetricas(
  state: UnifiedOperationsState,
  semestre: string
): MapaMetricasSemestre {
  const aliases = state.docenteAliasMap;
  const efetivosAtivosList = state.docentes.filter((d) => d.ativo && d.vinculo === 'efetivo');
  const isPlaceholderNome = (raw?: string): boolean => {
    const k = chaveNormalizada(raw || '');
    return !k || k === 'adefinir' || k === 'semdocente' || k === 'semprofessor' || k === 'naoinformado';
  };
  const entregasSem = (state.mapaEntregas || []).filter((e) => e.semestre === semestre);
  const entregasByKey = new Map<string, MapaEntregaValidacao>();
  for (const ent of entregasSem) {
    if (isPlaceholderNome(ent.docenteNome)) continue;
    entregasByKey.set(chaveNormalizada(canonicalizarNomeCadastro(ent.docenteNome, aliases)), ent);
  }
  for (const resp of state.respostasFormulario.filter((r) => r.semestre === semestre)) {
    if (isPlaceholderNome(resp.docenteNome)) continue;
    const k = chaveNormalizada(canonicalizarNomeCadastro(resp.docenteNome, aliases));
    if (!entregasByKey.has(k)) {
      entregasByKey.set(k, {
        id: `AUTO-ENT-${resp.id}`,
        semestre,
        docenteNome: resp.docenteNome,
        origem: 'Formulario',
        cargo: resp.isSubstituto ? 'Substituto' : 'Não exercendo cargo',
        dataRegistro: resp.enviadoEm.slice(0, 10),
      });
    }
  }

  const allEntregas = Array.from(entregasByKey.values());
  const formEnvios = allEntregas.filter((e) => e.origem === 'Formulario').length;
  const validadosManuais = allEntregas.filter((e) => e.origem === 'Validacao Manual').length;

  const deliveredKeys = new Set(entregasByKey.keys());
  const pendentesLista = efetivosAtivosList
    .filter((d) => !deliveredKeys.has(chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases))))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const subNames = new Set(
    state.docentes
      .filter((d) => d.vinculo === 'substituto')
      .map((d) => chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases)))
  );
  const substitutosEntregues = allEntregas.filter(
    (e) =>
      subNames.has(chaveNormalizada(canonicalizarNomeCadastro(e.docenteNome, aliases))) ||
      /substitut/i.test(e.cargo)
  );

  const efetivosDeliveredCount = efetivosAtivosList.length - pendentesLista.length;
  const percentualAdesao =
    efetivosAtivosList.length > 0
      ? Math.round((efetivosDeliveredCount / efetivosAtivosList.length) * 100)
      : 0;

  const respsSem = state.respostasFormulario.filter((r) => r.semestre === semestre);
  const discLines = respsSem.flatMap((r) => r.disciplinasSelecionadas);
  const dispensasCount = discLines.filter(
    (d) => toCodCompleto(d.codigo) === 'DISPENSADO'
  ).length;
  const codigosDistintos = new Set(
    discLines.map((d) => toCodCompleto(d.codigo)).filter((c) => c && c !== 'DISPENSADO')
  ).size;

  const optsSem = (state.mapaOptativas || []).filter((o) => o.semestre === semestre);
  const orisSem = (state.mapaOrientacoes || []).filter((o) => o.semestre === semestre);
  const comVaga = orisSem.filter((o) => /^\d+$/.test(o.vagasProximoPeriodo) && Number(o.vagasProximoPeriodo) > 0);
  const indisponiveis = orisSem.filter((o) => !/^\d+$/.test(o.vagasProximoPeriodo) || Number(o.vagasProximoPeriodo) === 0);
  const vagasOrientacaoSomadas = comVaga.reduce((s, o) => s + (Number(o.vagasProximoPeriodo) || 0), 0);
  const orientandosGradPos = orisSem.reduce(
    (s, o) => s + (o.orientandosGraduacao || 0) + (o.orientandosPos || 0),
    0
  );

  const pesqsSem = (state.mapaPesquisas || []).filter((p) => p.semestre === semestre);
  const extsSem = (state.mapaExtensoes || []).filter((e) => e.semestre === semestre);
  const licsSem = (state.mapaLicencas || []).filter((l) => l.semestre === semestre);
  const sugsSem = (state.mapaSugestoes || []).filter((s) => s.semestre === semestre);
  const cargosLista = allEntregas.filter(
    (e) => e.cargo && !/não exercendo|substituto/i.test(e.cargo)
  );

  return {
    semestre,
    efetivosAtivos: efetivosAtivosList.length,
    entregasTotais: allEntregas.length,
    formEnvios,
    validadosManuais,
    percentualAdesao,
    pendentesLista,
    substitutosEntregues,
    disciplinasTotal: discLines.length,
    dispensasCount,
    codigosDistintos,
    optativasInteressados: optsSem.length,
    orientacaoComVaga: comVaga.length,
    orientacaoIndisponiveis: indisponiveis.length,
    vagasOrientacaoSomadas,
    orientandosGradPos,
    pesquisaUnicos: new Set(pesqsSem.map((p) => p.grupoVisualId || chaveNormalizada(p.nucleoGrupo))).size,
    extensaoUnicos: new Set(extsSem.map((e) => e.grupoVisualId || chaveNormalizada(e.tituloAcao))).size,
    licencasCount: licsSem.length,
    cargosLista,
    sugestoesCount: sugsSem.length,
  };
}

export function computeMapaRelatorioAlocacao(
  state: UnifiedOperationsState,
  semestre: string,
  docenteFilter: string = '',
  query: string = ''
) {
  const aliases = state.docenteAliasMap;
  const qNorm = chaveNormalizada(query);
  const dNorm = chaveNormalizada(canonicalizarNomeCadastro(docenteFilter, aliases));
  const resps = state.respostasFormulario.filter(
    (r) =>
      r.semestre === semestre &&
      (!dNorm || chaveNormalizada(canonicalizarNomeCadastro(r.docenteNome, aliases)) === dNorm)
  );

  const catMap = new Map(state.disciplinasCatalogo.map((c) => [toCodCompleto(c.codigo), c.nome]));
  const mapGrupos = new Map<
    string,
    { codigo: string; disciplina: string; turno: string; docentes: string[] }
  >();
  let totalEscolhas = 0;
  let dispensas = 0;

  for (const r of resps) {
    for (const d of r.disciplinasSelecionadas) {
      const cod = toCodCompleto(d.codigo) || '—';
      const nome = d.nome || catMap.get(cod) || cod;
      const hay = chaveNormalizada(`${cod} ${nome} ${d.turno} ${r.docenteNome}`);
      if (qNorm && !hay.includes(qNorm)) continue;
      totalEscolhas++;
      if (cod === 'DISPENSADO') dispensas++;
      const key = `${cod}|${chaveNormalizada(String(d.turno))}`;
      const existing = mapGrupos.get(key) || {
        codigo: cod,
        disciplina: nome,
        turno: String(d.turno),
        docentes: [],
      };
      if (!existing.docentes.includes(r.docenteNome)) existing.docentes.push(r.docenteNome);
      mapGrupos.set(key, existing);
    }
  }

  const grupos = Array.from(mapGrupos.values()).sort((a, b) => {
    if (a.codigo === 'DISPENSADO' && b.codigo !== 'DISPENSADO') return 1;
    if (b.codigo === 'DISPENSADO' && a.codigo !== 'DISPENSADO') return -1;
    return a.disciplina.localeCompare(b.disciplina, 'pt-BR');
  });
  grupos.forEach((g) => g.docentes.sort((a, b) => a.localeCompare(b, 'pt-BR')));

  const impactosMap = new Map<
    string,
    { docente: string; cargo: string; licenca: string; observacao: string }
  >();
  for (const ent of (state.mapaEntregas || []).filter((e) => e.semestre === semestre)) {
    if (!ent.cargo || /não exercendo|substituto/i.test(ent.cargo)) continue;
    const k = chaveNormalizada(canonicalizarNomeCadastro(ent.docenteNome, aliases));
    if (dNorm && k !== dNorm) continue;
    if (qNorm && !chaveNormalizada(`${ent.docenteNome} ${ent.cargo}`).includes(qNorm)) continue;
    impactosMap.set(k, {
      docente: ent.docenteNome,
      cargo: ent.cargoFuncao || ent.cargo,
      licenca: '',
      observacao: `Cargo de gestão (${ent.origem})`,
    });
  }
  for (const lic of (state.mapaLicencas || []).filter((l) => l.semestre === semestre)) {
    const k = chaveNormalizada(canonicalizarNomeCadastro(lic.docente, aliases));
    if (dNorm && k !== dNorm) continue;
    const licTxt = [lic.modalidade, lic.ano, lic.especificacao].filter(Boolean).join(' · ');
    const prev = impactosMap.get(k);
    if (prev) {
      prev.licenca = licTxt;
      prev.observacao = 'Cargo + Licença programada';
    } else {
      impactosMap.set(k, {
        docente: lic.docente,
        cargo: '—',
        licenca: licTxt,
        observacao: 'Afastamento / Licença prevista',
      });
    }
  }

  return {
    totalEscolhas,
    codigosDistintos: new Set(grupos.filter((g) => g.codigo !== 'DISPENSADO').map((g) => g.codigo)).size,
    concorrentes: grupos.filter((g) => g.codigo !== 'DISPENSADO' && g.docentes.length > 1).length,
    dispensas,
    grupos,
    impactos: Array.from(impactosMap.values()).sort((a, b) =>
      a.docente.localeCompare(b.docente, 'pt-BR')
    ),
  };
}

export function computeMapaRelatorioCobertura(
  state: UnifiedOperationsState,
  semestre: string,
  docenteFilter: string = '',
  query: string = '',
  statusFilter: 'todas' | 'sem' | 'multiplo' | 'simples' = 'todas'
) {
  const aliases = state.docenteAliasMap;
  const qNorm = chaveNormalizada(query);
  const dNorm = chaveNormalizada(canonicalizarNomeCadastro(docenteFilter, aliases));
  const obrigatorias = state.disciplinasCatalogo.filter(
    (d) =>
      (d.tipo === 'obrigatoria' || d.tipo === 'estagio') &&
      !isDisciplinaOcultaTcc(d.codigo)
  );

  const byCod = new Map<string, { docentes: string[]; turnos: string[] }>();
  for (const r of state.respostasFormulario.filter((x) => x.semestre === semestre)) {
    if (dNorm && chaveNormalizada(canonicalizarNomeCadastro(r.docenteNome, aliases)) !== dNorm) continue;
    for (const d of r.disciplinasSelecionadas) {
      const cod = toCodCompleto(d.codigo);
      if (!cod || cod === 'DISPENSADO') continue;
      const cur = byCod.get(cod) || { docentes: [], turnos: [] };
      if (!cur.docentes.includes(r.docenteNome)) cur.docentes.push(r.docenteNome);
      if (d.turno && !cur.turnos.includes(String(d.turno))) cur.turnos.push(String(d.turno));
      byCod.set(cod, cur);
    }
  }
  // Complementa com alocações já confirmadas na grade quando houver
  for (const al of state.alocacoesGrade.filter((a) => a.semestre === semestre && !a.isOptativa && !a.isEvento)) {
    if (dNorm && !chaveNormalizada(al.docenteNome).includes(dNorm)) continue;
    const cod = toCodCompleto(al.disciplinaCodigo);
    const cur = byCod.get(cod) || { docentes: [], turnos: [] };
    if (al.docenteNome && !cur.docentes.includes(al.docenteNome)) cur.docentes.push(al.docenteNome);
    if (al.turno && !cur.turnos.includes(al.turno)) cur.turnos.push(al.turno);
    byCod.set(cod, cur);
  }

  const allItens = obrigatorias.map((disc) => {
    const info = byCod.get(toCodCompleto(disc.codigo)) || { docentes: [], turnos: [] };
    info.docentes.sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const qtd = info.docentes.length;
    const statusKey: 'sem' | 'simples' | 'multiplo' =
      qtd === 0 ? 'sem' : qtd === 1 ? 'simples' : 'multiplo';
    const statusLbl =
      qtd === 0 ? 'Sem indicação' : qtd === 1 ? '1 docente' : `${qtd} docentes (concorrência)`;
    return {
      codigo: disc.codigo,
      nome: disc.nome,
      qtd,
      docentes: info.docentes,
      turnos: info.turnos,
      statusKey,
      statusLbl,
    };
  });

  const cobertas = allItens.filter((x) => x.qtd > 0).length;
  const semInd = allItens.filter((x) => x.qtd === 0).length;
  const simples = allItens.filter((x) => x.qtd === 1).length;
  const multiplas = allItens.filter((x) => x.qtd > 1).length;
  const pctCob = allItens.length ? Math.round((cobertas / allItens.length) * 100) : 0;

  let itens = allItens.filter((x) => statusFilter === 'todas' || x.statusKey === statusFilter);
  if (qNorm) {
    itens = itens.filter((x) =>
      chaveNormalizada(`${x.codigo} ${x.nome} ${x.docentes.join(' ')} ${x.turnos.join(' ')}`).includes(
        qNorm
      )
    );
  }
  const orderRank = { sem: 0, multiplo: 1, simples: 2 };
  itens.sort(
    (a, b) => orderRank[a.statusKey] - orderRank[b.statusKey] || a.nome.localeCompare(b.nome, 'pt-BR')
  );

  return { totalObr: allItens.length, cobertas, semInd, simples, multiplas, pctCob, itens };
}

export function computeMapaRelatorioOrientacao(
  state: UnifiedOperationsState,
  semestre: string,
  docenteFilter: string = '',
  query: string = ''
) {
  const aliases = state.docenteAliasMap;
  const qNorm = chaveNormalizada(query);
  const dNorm = chaveNormalizada(canonicalizarNomeCadastro(docenteFilter, aliases));
  const rows = (state.mapaOrientacoes || [])
    .filter(
      (r) =>
        r.semestre === semestre &&
        (!dNorm || chaveNormalizada(canonicalizarNomeCadastro(r.docente, aliases)) === dNorm) &&
        (!qNorm ||
          chaveNormalizada(`${r.docente} ${r.temas} ${r.justificativa}`).includes(qNorm))
    )
    .sort((a, b) => a.docente.localeCompare(b.docente, 'pt-BR'));

  const comV = rows.filter(
    (r) => /^\d+$/.test(r.vagasProximoPeriodo) && Number(r.vagasProximoPeriodo) > 0
  );
  const indisp = rows.filter(
    (r) => !/^\d+$/.test(r.vagasProximoPeriodo) || Number(r.vagasProximoPeriodo) === 0
  );
  const vagasTot = comV.reduce((s, r) => s + (Number(r.vagasProximoPeriodo) || 0), 0);
  const gradTot = rows.reduce((s, r) => s + (r.orientandosGraduacao || 0), 0);
  const posTot = rows.reduce((s, r) => s + (r.orientandosPos || 0), 0);

  const temaMap = new Map<string, { tema: string; docentes: string[]; vagas: number }>();
  for (const r of comV) {
    const vN = Number(r.vagasProximoPeriodo) || 0;
    const parts = (r.temas || '')
      .split(/\s*(?:\||;|\/|,|\n)\s*/)
      .map((t) => t.trim())
      .filter(Boolean);
    const list = parts.length > 0 ? parts : ['Tema livre / A combinar'];
    for (const tema of list) {
      const k = chaveNormalizada(tema);
      const entry = temaMap.get(k) || { tema: capitalizarPtBr(tema), docentes: [], vagas: 0 };
      if (!entry.docentes.includes(r.docente)) {
        entry.docentes.push(r.docente);
        entry.vagas += vN;
      }
      temaMap.set(k, entry);
    }
  }

  const temasPorDocente = comV
    .map((r) => {
      const parts = (r.temas || '')
        .split(/\s*(?:\||;|\/|\n)\s*/)
        .map((t) => t.trim())
        .filter(Boolean);
      return {
        docente: r.docente,
        vagas: r.vagasProximoPeriodo,
        comVaga: true,
        temasLine: parts.length > 0 ? parts.join('; ') : 'Tema livre / A combinar',
        justificativa: r.justificativa || '',
      };
    })
    .sort((a, b) => a.docente.localeCompare(b.docente, 'pt-BR'));

  return {
    rows,
    comV,
    indisp,
    vagasTot,
    gradTot,
    posTot,
    temasPorDocente,
    temas: Array.from(temaMap.values()).sort(
      (a, b) => b.docentes.length - a.docentes.length || a.tema.localeCompare(b.tema, 'pt-BR')
    ),
  };
}

export function computeMapaRelatorioDossie(
  state: UnifiedOperationsState,
  semestre: string,
  docenteFilter: string = '',
  query: string = ''
) {
  const aliases = state.docenteAliasMap;
  const qNorm = chaveNormalizada(query);
  const dNorm = chaveNormalizada(canonicalizarNomeCadastro(docenteFilter, aliases));

  const rawPesq = (state.mapaPesquisas || []).filter(
    (p) =>
      p.semestre === semestre &&
      (!dNorm ||
        p.pesquisadores.some((n) => chaveNormalizada(canonicalizarNomeCadastro(n, aliases)) === dNorm)) &&
      (!qNorm ||
        chaveNormalizada(
          `${p.nucleoGrupo} ${p.pesquisadores.join(' ')} ${p.linhasPesquisa} ${p.tipoBolsa}`
        ).includes(qNorm))
  );

  // Consolida grupos visuais validados em 1 linha sem duplicidade
  const pesqGroups = new Map<string, MapaPesquisaProjeto>();
  for (const p of rawPesq) {
    const key = p.grupoVisualId || `RAW-${p.id}`;
    const existing = pesqGroups.get(key);
    const modResolved: 'Grupo / Núcleo' | 'Projeto Isolado' =
      p.modalidade === 'Projeto Isolado' || /projeto isolado/i.test(p.nucleoGrupo)
        ? 'Projeto Isolado'
        : 'Grupo / Núcleo';
    if (!existing) {
      pesqGroups.set(key, {
        ...p,
        modalidade: modResolved,
        pesquisadores: [...p.pesquisadores],
        docentesExternos: [...p.docentesExternos],
      });
    } else {
      if (modResolved === 'Grupo / Núcleo') existing.modalidade = 'Grupo / Núcleo';
      for (const pes of p.pesquisadores) {
        if (!existing.pesquisadores.includes(pes)) existing.pesquisadores.push(pes);
      }
      for (const ext of p.docentesExternos) {
        if (!existing.docentesExternos.includes(ext)) existing.docentesExternos.push(ext);
      }
      if (p.linhasPesquisa && !existing.linhasPesquisa.includes(p.linhasPesquisa)) {
        existing.linhasPesquisa = `${existing.linhasPesquisa}; ${p.linhasPesquisa}`;
      }
      if (p.possuiBolsistas === 'Sim') existing.possuiBolsistas = 'Sim';
    }
  }
  const pesquisasConsolidadas = Array.from(pesqGroups.values())
    .map((p) => ({
      ...p,
      pesquisadores: [...p.pesquisadores].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    }))
    .sort((a, b) => {
      const rankA = a.modalidade === 'Projeto Isolado' ? 1 : 0;
      const rankB = b.modalidade === 'Projeto Isolado' ? 1 : 0;
      if (rankA !== rankB) return rankA - rankB;
      const docA = a.pesquisadores[0] || '';
      const docB = b.pesquisadores[0] || '';
      const byDoc = docA.localeCompare(docB, 'pt-BR');
      if (byDoc !== 0) return byDoc;
      return a.nucleoGrupo.localeCompare(b.nucleoGrupo, 'pt-BR');
    });

  const rawExt = (state.mapaExtensoes || []).filter(
    (e) =>
      e.semestre === semestre &&
      (!dNorm ||
        e.coordenacao.some((n) => chaveNormalizada(canonicalizarNomeCadastro(n, aliases)) === dNorm)) &&
      (!qNorm ||
        chaveNormalizada(
          `${e.tipo} ${e.tituloAcao} ${e.coordenacao.join(' ')} ${e.periodoAcao}`
        ).includes(qNorm))
  );
  const extGroups = new Map<string, MapaExtensaoAcao>();
  for (const e of rawExt) {
    const key = e.grupoVisualId || `RAW-${e.id}`;
    const existing = extGroups.get(key);
    if (!existing) {
      extGroups.set(key, {
        ...e,
        coordenacao: [...e.coordenacao],
        docentesExternos: [...e.docentesExternos],
      });
    } else {
      for (const c of e.coordenacao) {
        if (!existing.coordenacao.includes(c)) existing.coordenacao.push(c);
      }
    }
  }
  const tipoOrd: Record<MapaExtensaoAcao['tipo'], number> = { Programa: 0, Projeto: 1, Curso: 2 };
  const extensoesConsolidadas = Array.from(extGroups.values())
    .map((e) => ({
      ...e,
      coordenacao: [...e.coordenacao].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    }))
    .sort((a, b) => {
      const docA = a.coordenacao[0] || '';
      const docB = b.coordenacao[0] || '';
      const byDoc = docA.localeCompare(docB, 'pt-BR');
      if (byDoc !== 0) return byDoc;
      return (
        (tipoOrd[a.tipo] ?? 3) - (tipoOrd[b.tipo] ?? 3) ||
        a.tituloAcao.localeCompare(b.tituloAcao, 'pt-BR')
      );
    });

  const pesqDocs = new Set(
    pesquisasConsolidadas.flatMap((p) => p.pesquisadores.map((n) => chaveNormalizada(n)))
  );
  const extDocs = new Set(
    extensoesConsolidadas.flatMap((e) => e.coordenacao.map((n) => chaveNormalizada(n)))
  );

  return {
    pesquisas: pesquisasConsolidadas,
    extensoes: extensoesConsolidadas,
    pesqDocsCount: pesqDocs.size,
    extDocsCount: extDocs.size,
    gruposVisuaisAtivos:
      new Set([
        ...rawPesq.map((p) => p.grupoVisualId).filter(Boolean),
        ...rawExt.map((e) => e.grupoVisualId).filter(Boolean),
      ]).size,
  };
}

export function computeMapaRelatorioComparacao(
  state: UnifiedOperationsState,
  semAtual: string,
  semAnterior: string
) {
  if (!semAnterior || semAnterior === semAtual) {
    return {
      temComp: false,
      semAtual,
      semAnterior,
      linhasInd: [] as Array<{ indicador: string; ant: number; atual: number; deltaTxt: string; cls: 'ok' | 'warn' | 'neu' }>,
      mudancas: [] as Array<{ docente: string; dimensao: string; anterior: string; atual: string }>,
    };
  }

  const mAnt = computeMapaMetricas(state, semAnterior);
  const mAt = computeMapaMetricas(state, semAtual);

  const rawRows: Array<[string, number, number]> = [
    ['Entregas contabilizadas (form. + val. manual)', mAnt.entregasTotais, mAt.entregasTotais],
    ['Escolhas de disciplinas (linhas)', mAnt.disciplinasTotal, mAt.disciplinasTotal],
    ['Disciplinas distintas escolhidas', mAnt.codigosDistintos, mAt.codigosDistintos],
    ['Dispensas (chefia / licença)', mAnt.dispensasCount, mAt.dispensasCount],
    ['Interessados em optativas', mAnt.optativasInteressados, mAt.optativasInteressados],
    ['Docentes c/ vagas de orientação', mAnt.orientacaoComVaga, mAt.orientacaoComVaga],
    ['Total de novas vagas de orientação', mAnt.vagasOrientacaoSomadas, mAt.vagasOrientacaoSomadas],
    ['Orientandos atuais (Grad. + Pós)', mAnt.orientandosGradPos, mAt.orientandosGradPos],
    ['Docentes indisponíveis em orientação', mAnt.orientacaoIndisponiveis, mAt.orientacaoIndisponiveis],
    ['Núcleos/projetos de pesquisa distintos', mAnt.pesquisaUnicos, mAt.pesquisaUnicos],
    ['Ações de extensão distintas', mAnt.extensaoUnicos, mAt.extensaoUnicos],
    ['Docentes programando licença', mAnt.licencasCount, mAt.licencasCount],
    ['Docentes em cargos de gestão', mAnt.cargosLista.length, mAt.cargosLista.length],
    ['Sugestões enviadas', mAnt.sugestoesCount, mAt.sugestoesCount],
  ];

  const linhasInd = rawRows.map(([indicador, ant, atual]) => {
    const d = atual - ant;
    const deltaTxt = d > 0 ? `+${d}` : String(d);
    const cls: 'ok' | 'warn' | 'neu' = d > 0 ? 'ok' : d < 0 ? 'warn' : 'neu';
    return { indicador, ant, atual, deltaTxt, cls };
  });

  const mudancas: Array<{ docente: string; dimensao: string; anterior: string; atual: string }> = [];
  const oriAnt = new Map<string, string>();
  (state.mapaOrientacoes || [])
    .filter((o) => o.semestre === semAnterior)
    .forEach((o) => oriAnt.set(chaveNormalizada(o.docente), o.vagasProximoPeriodo));
  (state.mapaOrientacoes || [])
    .filter((o) => o.semestre === semAtual)
    .forEach((o) => {
      const ant = oriAnt.get(chaveNormalizada(o.docente));
      if (ant && ant !== o.vagasProximoPeriodo) {
        mudancas.push({
          docente: o.docente,
          dimensao: 'Orientação (vagas)',
          anterior: ant,
          atual: o.vagasProximoPeriodo,
        });
      }
    });

  return { temComp: true, semAtual, semAnterior, linhasInd, mudancas };
}

export function computeMapaRelatorioAta(
  state: UnifiedOperationsState,
  semestre: string,
  docenteFilter: string = '',
  query: string = ''
) {
  const aliases = state.docenteAliasMap;
  const m = computeMapaMetricas(state, semestre);
  const qNorm = chaveNormalizada(query);
  const dNorm = chaveNormalizada(canonicalizarNomeCadastro(docenteFilter, aliases));
  const sugs = (state.mapaSugestoes || [])
    .filter(
      (s) =>
        s.semestre === semestre &&
        (!dNorm || chaveNormalizada(canonicalizarNomeCadastro(s.docente, aliases)) === dNorm) &&
        (!qNorm || chaveNormalizada(`${s.docente} ${s.sugestao}`).includes(qNorm))
    )
    .sort((a, b) => a.docente.localeCompare(b.docente, 'pt-BR'));
  const alertasAbertos = detectMapaAlertas(state, semestre).length;
  return { metricas: m, sugestoes: sugs, alertasAbertos };
}

// ---------------------------------------------------------------------------
// 11. Fila de Optativas (Validação na Grade & Giro), Ementas Auto-Sync e Plenárias
// ---------------------------------------------------------------------------

export function findDocenteOptativaNaGrade(
  alocacoesGrade: AlocacaoGrade[],
  semestre: string,
  docenteNome: string,
  aliasMap?: Record<string, string>
): AlocacaoGrade | undefined {
  const targetKey = chaveNormalizada(canonicalizarNomeCadastro(docenteNome, aliasMap));
  if (!targetKey) return undefined;
  return alocacoesGrade.find((a) => {
    if (a.semestre !== semestre) return false;
    const isOpt = a.isOptativa || String(a.periodoCodigo || '').trim().toUpperCase() === 'OP';
    if (!isOpt) return false;
    return splitDocentesCoDocencia(a.docenteNome).some(
      (n) => chaveNormalizada(canonicalizarNomeCadastro(n, aliasMap)) === targetKey
    );
  });
}

export function validarEGirarFilaOptativas(
  state: UnifiedOperationsState,
  semestre: string,
  itemId?: string
): { nextState: UnifiedOperationsState; movidos: string[] } {
  const ordered = [...state.filaOptativas].sort((a, b) => a.ordem - b.ordem);
  const toRotate: FilaOptativaItem[] = [];
  const keep: FilaOptativaItem[] = [];
  const movidos: string[] = [];

  for (const item of ordered) {
    if (itemId && item.id !== itemId) {
      keep.push(item);
      continue;
    }
    const matched = findDocenteOptativaNaGrade(
      state.alocacoesGrade,
      semestre,
      item.docenteNome,
      state.docenteAliasMap
    );
    if (matched) {
      movidos.push(item.docenteNome);
      toRotate.push({
        ...item,
        historicoPrioridade: `Ministrada em ${semestre} (${toCodCompleto(matched.disciplinaCodigo)} ${matched.turma || ''}) — movido ao fim`.trim(),
        observacao: item.observacao
          ? `${item.observacao} · Validado em ${semestre}`
          : `Oferta validada na Grade ${semestre}`,
      });
    } else {
      keep.push(item);
    }
  }

  if (toRotate.length === 0) {
    return { nextState: state, movidos: [] };
  }

  const reordered = [...keep, ...toRotate].map((item, idx) => ({
    ...item,
    ordem: idx + 1,
  }));

  const newLog = {
    id: `ACT-FILA-${Date.now()}`,
    timestamp: new Date().toISOString(),
    regra: 'Fila de Optativas · Giro de Ciclo',
    detalhe: `${movidos.length} docente(s) validado(s) na Grade (${semestre}) e movido(s) para o final da fila: ${movidos.join(', ')}.`,
    ator: 'Planejamento SSN',
    modulo: 'planejamento' as const,
  };

  return {
    nextState: {
      ...state,
      filaOptativas: reordered,
      atividadesRecentes: [newLog, ...state.atividadesRecentes].slice(0, 40),
    },
    movidos,
  };
}

export function filtrarLicencasPossibilidades(
  licencas: MapaLicencaRegistro[]
): MapaLicencaRegistro[] {
  return (licencas || []).filter((l) => {
    const key = chaveNormalizada(`${l.modalidade || ''} ${l.especificacao || ''}`);
    if (!key) return false;
    return (
      key.includes('capacita') ||
      key.includes('pos doc') ||
      key.includes('posdoc') ||
      key.includes('pos doutor') ||
      key.includes('especializa') ||
      key.includes('doutor')
    );
  });
}

export function analisarGradeNormalizacao(
  alocacoesGrade: AlocacaoGrade[],
  semestre: string
): {
  duplicatasNomes: Array<{ chave: string; variacoes: string[]; nomePadrao: string }>;
  docentesAcimaLimite: Array<{ docenteNome: string; totalTurmas: number; codigos: string[] }>;
} {
  const alocSem = alocacoesGrade.filter(
    (a) => a.semestre === semestre && !a.isEvento && String(a.periodoCodigo || '').toUpperCase() !== 'EV'
  );
  const nomeMap = new Map<string, Set<string>>();
  const docMap = new Map<string, { nome: string; turmas: string[] }>();

  for (const al of alocSem) {
    const rawName = String(al.disciplinaNome || '').trim();
    const normKey = chaveNormalizada(rawName);
    if (normKey) {
      const set = nomeMap.get(normKey) || new Set<string>();
      set.add(rawName);
      nomeMap.set(normKey, set);
    }
    const rawDoc = String(al.docenteNome || '').trim();
    const docKeyCheck = chaveNormalizada(rawDoc);
    if (!docKeyCheck || docKeyCheck === 'adefinir' || docKeyCheck === 'semdocente') continue;
    for (const d of splitDocentesCoDocencia(rawDoc)) {
      const dk = chaveNormalizada(d);
      if (!dk) continue;
      const entry = docMap.get(dk) || { nome: d, turmas: [] };
      entry.turmas.push(`${normalizarCodigoDisciplina(al.disciplinaCodigo)} (${al.turma || 'A1'})`);
      docMap.set(dk, entry);
    }
  }

  const duplicatasNomes: Array<{ chave: string; variacoes: string[]; nomePadrao: string }> = [];
  for (const [chave, vars] of nomeMap.entries()) {
    if (vars.size > 1) {
      const lista = Array.from(vars);
      duplicatasNomes.push({
        chave,
        variacoes: lista,
        nomePadrao: normalizarNomeDisciplina(lista[0]),
      });
    }
  }

  const docentesAcimaLimite: Array<{ docenteNome: string; totalTurmas: number; codigos: string[] }> = [];
  for (const entry of docMap.values()) {
    if (entry.turmas.length > 4) {
      docentesAcimaLimite.push({
        docenteNome: entry.nome,
        totalTurmas: entry.turmas.length,
        codigos: entry.turmas,
      });
    }
  }
  docentesAcimaLimite.sort((a, b) => b.totalTurmas - a.totalTurmas);

  return { duplicatasNomes, docentesAcimaLimite };
}

export function syncEmentasFromGrade(
  ementas: EmentaRegistro[],
  alocacoesGrade: AlocacaoGrade[],
  semestre: string,
  aliasMap?: Record<string, string>,
  disciplinasCatalogo?: Array<{ codigo: string; nome: string }>
): { nextEmentas: EmentaRegistro[]; adicionadas: number } {
  const mapped = automapearEmentasNormalizadas(
    ementas,
    alocacoesGrade,
    semestre,
    aliasMap,
    disciplinasCatalogo
  );
  return {
    nextEmentas: mapped.nextEmentas,
    adicionadas: mapped.adicionadas,
  };
}

export function automapearEmentasNormalizadas(
  ementas: EmentaRegistro[],
  alocacoesGrade: AlocacaoGrade[],
  semestre: string,
  aliasMap?: Record<string, string>,
  disciplinasCatalogo?: Array<{ codigo: string; nome: string }>
): {
  nextEmentas: EmentaRegistro[];
  adicionadas: number;
  duplicatasRemovidas: number;
  nomesNormalizados: number;
  totalGradeUnico: number;
} {
  if (!semestre) {
    return {
      nextEmentas: ementas,
      adicionadas: 0,
      duplicatasRemovidas: 0,
      nomesNormalizados: 0,
      totalGradeUnico: 0,
    };
  }

  const catNameByCod = new Map<string, string>();
  (disciplinasCatalogo || []).forEach((d) => {
    const c = normalizarCodigoDisciplina(d.codigo);
    const nm = normalizarNomeDisciplina(d.nome || '');
    if (c && nm && nm.toUpperCase() !== c) {
      catNameByCod.set(c, nm);
    }
  });
  for (const al of alocacoesGrade) {
    const c = normalizarCodigoDisciplina(al.disciplinaCodigo);
    const nm = normalizarNomeDisciplina(al.disciplinaNome || '');
    if (c && nm && nm.toUpperCase() !== c && !catNameByCod.has(c)) {
      catNameByCod.set(c, nm);
    }
  }
  const resolveNome = (cod: string, fallback?: string): string => {
    const f = normalizarNomeDisciplina(fallback || '');
    if (f && f.toUpperCase() !== cod && normalizarCodigoDisciplina(f) !== cod) return f;
    return catNameByCod.get(cod) || f || cod;
  };

  let duplicatasRemovidas = 0;
  let nomesNormalizados = 0;

  // Deduplica registros existentes do semestre alvo preservando 'Sim' e normalizando código/nome
  const byKey = new Map<string, EmentaRegistro>();
  const otherSemestres: EmentaRegistro[] = [];

  for (const e of ementas) {
    const cod = normalizarCodigoDisciplina(e.coddisc);
    const turmaNorm = (e.turma || 'A1').trim().toUpperCase() || 'A1';
    const docCanon = canonicalizarNomeCadastro(e.docente, aliasMap);
    const nomeNorm = resolveNome(cod, e.nomedisc);
    if (nomeNorm !== e.nomedisc || cod !== e.coddisc) {
      nomesNormalizados += 1;
    }
    const cleanRec: EmentaRegistro = {
      ...e,
      coddisc: cod,
      turma: turmaNorm,
      docente: docCanon,
      nomedisc: nomeNorm,
    };
    if (e.semestre !== semestre) {
      otherSemestres.push(cleanRec);
      continue;
    }
    const dedupKey = `${e.semestre}|${cod}|${chaveNormalizada(turmaNorm)}|${chaveNormalizada(docCanon)}`;
    const prev = byKey.get(dedupKey);
    if (!prev) {
      byKey.set(dedupKey, cleanRec);
    } else {
      duplicatasRemovidas += 1;
      byKey.set(dedupKey, {
        ...prev,
        enviou: prev.enviou === 'Sim' || cleanRec.enviou === 'Sim' ? 'Sim' : 'Não',
        modelo: prev.modelo === 'Sim' || cleanRec.modelo === 'Sim' ? 'Sim' : 'Não',
        nomedisc: prev.nomedisc && prev.nomedisc !== prev.coddisc ? prev.nomedisc : cleanRec.nomedisc,
      });
    }
  }

  const gradeKeys = new Set<string>();
  const additions: EmentaRegistro[] = [];
  for (const al of alocacoesGrade) {
    if (al.semestre !== semestre) continue;
    if (al.isEvento || String(al.periodoCodigo || '').trim().toUpperCase() === 'EV') continue;
    const cod = normalizarCodigoDisciplina(al.disciplinaCodigo);
    if (!cod || isDisciplinaOcultaTcc(cod)) continue;
    const rawDocName = String(al.docenteNome || '').trim();
    const normDocCheck = chaveNormalizada(rawDocName);
    if (!normDocCheck || normDocCheck === 'adefinir' || normDocCheck === 'semdocente') continue;
    const docentesSplit = splitDocentesCoDocencia(rawDocName);
    if (docentesSplit.length === 0) continue;
    const turma = (al.turma || 'A1').trim().toUpperCase() || 'A1';

    for (const rawDoc of docentesSplit) {
      const docenteCanon = canonicalizarNomeCadastro(rawDoc, aliasMap);
      const dedupKey = `${semestre}|${cod}|${chaveNormalizada(turma)}|${chaveNormalizada(docenteCanon)}`;
      gradeKeys.add(dedupKey);
      if (byKey.has(dedupKey)) {
        const existing = byKey.get(dedupKey)!;
        const resolvedName = resolveNome(cod, al.disciplinaNome || existing.nomedisc);
        if (resolvedName !== existing.nomedisc) {
          byKey.set(dedupKey, { ...existing, nomedisc: resolvedName });
        }
        continue;
      }
      const newRec: EmentaRegistro = {
        id: `EM-SYNC-${semestre.replace('.', '')}-${cod}-${chaveNormalizada(turma)}-${additions.length + 1}-${Date.now().toString().slice(-4)}`,
        semestre,
        turma,
        docente: docenteCanon,
        coddisc: cod,
        nomedisc: resolveNome(cod, al.disciplinaNome),
        enviou: 'Não',
        modelo: 'Não',
      };
      byKey.set(dedupKey, newRec);
      additions.push(newRec);
    }
  }

  return {
    nextEmentas: [...otherSemestres, ...Array.from(byKey.values())],
    adicionadas: additions.length,
    duplicatasRemovidas,
    nomesNormalizados,
    totalGradeUnico: gradeKeys.size,
  };
}

export function renamePlenariaData(
  plenaria: PlenariaAno,
  oldDate: string,
  newDate: string
): { ok: boolean; error?: string; nextPlenaria: PlenariaAno } {
  const cleanNew = newDate.trim().toUpperCase();
  if (!cleanNew) {
    return { ok: false, error: 'Informe uma data válida para a coluna.', nextPlenaria: plenaria };
  }
  if (cleanNew === oldDate) {
    return { ok: true, nextPlenaria: plenaria };
  }
  if (plenaria.datas.some((d) => d.trim().toUpperCase() === cleanNew)) {
    return { ok: false, error: `A data "${cleanNew}" já existe neste ano.`, nextPlenaria: plenaria };
  }
  return {
    ok: true,
    nextPlenaria: {
      ...plenaria,
      datas: plenaria.datas.map((d) => (d === oldDate ? cleanNew : d)),
      docentes: plenaria.docentes.map((doc) => {
        const nextPresencas = { ...doc.presencas };
        if (Object.prototype.hasOwnProperty.call(nextPresencas, oldDate)) {
          nextPresencas[cleanNew] = nextPresencas[oldDate];
          delete nextPresencas[oldDate];
        }
        return { ...doc, presencas: nextPresencas };
      }),
    },
  };
}

export function computeSugestoesAlocacaoGrade(
  state: UnifiedOperationsState,
  semestre: string
): PredictiveGradeSuggestion[] {
  const aliases = state.docenteAliasMap;
  const alocsSem = state.alocacoesGrade.filter((a) => a.semestre === semestre);
  const existingKeys = new Set(
    alocsSem.map(
      (a) =>
        `${chaveNormalizada(canonicalizarNomeCadastro(a.docenteNome, aliases))}|${toCodCompleto(a.disciplinaCodigo)}`
    )
  );
  const diasDisponiveis: DiaSemana[] = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'];
  const salasElegiveis = state.salas.filter((s) => s.capacidade >= 35);
  const occupiedSlots = new Set<string>();
  const occupiedDocSlots = new Set<string>();

  for (const a of alocsSem) {
    occupiedSlots.add(`${a.salaId}|${a.dia}|${a.turno}`);
    for (const n of splitDocentesCoDocencia(a.docenteNome)) {
      occupiedDocSlots.add(`${chaveNormalizada(canonicalizarNomeCadastro(n, aliases))}|${a.dia}|${a.turno}`);
    }
  }

  const usedTurmas = [...alocsSem.map((a) => a.turma)];
  const suggestions: PredictiveGradeSuggestion[] = [];

  for (const resp of state.respostasFormulario.filter((r) => r.semestre === semestre)) {
    const docCanon = canonicalizarNomeCadastro(resp.docenteNome, aliases);
    const docKey = chaveNormalizada(docCanon);
    const docObj = state.docentes.find(
      (d) => chaveNormalizada(canonicalizarNomeCadastro(d.nome, aliases)) === docKey
    );

    for (const disc of resp.disciplinasSelecionadas || []) {
      const cod = toCodCompleto(disc.codigo);
      if (!cod || cod === 'DISPENSADO' || isDisciplinaOcultaGraduacao(cod)) continue;
      const pairKey = `${docKey}|${cod}`;
      if (existingKeys.has(pairKey)) continue;
      existingKeys.add(pairKey);

      const turnoSugerido: TurnoType =
        disc.turno === 'Tarde' ? 'Tarde' : 'Noite';
      const horarioSugerido = turnoSugerido === 'Tarde' ? '14-18' : '18-22';

      const diasCandidatos: DiaSemana[] = [
        disc.diaPreferido,
        ...(resp.diasPreferenciais || []),
        ...diasDisponiveis,
      ].filter((d, i, arr) => diasDisponiveis.includes(d) && arr.indexOf(d) === i);

      let chosenDia: DiaSemana = diasCandidatos[0] || 'Seg';
      let chosenSala: SalaRegistro | undefined;

      for (const dia of diasCandidatos) {
        if (occupiedDocSlots.has(`${docKey}|${dia}|${turnoSugerido}`)) continue;
        const freeRoom = salasElegiveis.find(
          (s) => !occupiedSlots.has(`${s.id}|${dia}|${turnoSugerido}`)
        );
        if (freeRoom) {
          chosenDia = dia;
          chosenSala = freeRoom;
          break;
        }
      }

      const chosenSalaId = chosenSala ? chosenSala.id : 'SEM-SALA';
      if (chosenSala) {
        occupiedSlots.add(`${chosenSala.id}|${chosenDia}|${turnoSugerido}`);
      }
      occupiedDocSlots.add(`${docKey}|${chosenDia}|${turnoSugerido}`);

      const prefix = docObj?.vinculo === 'substituto' || resp.isSubstituto ? 'S' : docCanon.charAt(0).toUpperCase() || 'T';
      const turmaSugerida = `${prefix}${usedTurmas.length + suggestions.length + 1}`;
      usedTurmas.push(turmaSugerida);

      const catItem = state.disciplinasCatalogo.find(
        (c) => toCodCompleto(c.codigo) === cod
      );

      suggestions.push({
        id: `SUG-${semestre}-${cod}-${docKey}`,
        docenteNome: docCanon,
        disciplinaCodigo: cod,
        disciplinaNome: disc.nome || catItem?.nome || cod,
        turmaSugerida,
        turno: turnoSugerido,
        dia: chosenDia,
        horario: horarioSugerido,
        salaId: chosenSalaId,
        salaLabel: chosenSala ? `${chosenSala.codigo} (${chosenSala.capacidade} lug.)` : 'Sala Virtual (Em espera)',
        chSemanal: catItem?.chSemanal || 4,
        alunosPrevistos: chosenSala ? Math.min(chosenSala.capacidade, 48) : 48,
        motivo: resp.submissaoTardia
          ? `Formulário tardio pendente de inserção manual (${chosenDia} · ${turnoSugerido === 'Tarde' ? 'Vespertino' : 'Noturno'})`
          : `Demanda do Mapa sem choque de docente/sala (${chosenDia} · ${turnoSugerido === 'Tarde' ? 'Vespertino' : 'Noturno'})`,
      });
    }
  }

  return suggestions;
}


