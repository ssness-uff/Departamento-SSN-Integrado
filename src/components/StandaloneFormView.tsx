import React, { useMemo, useRef, useState } from 'react';
import { resolveAppAsset } from '../utils/assets';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Info,
  ListChecks,
  ListOrdered,
  Plus,
  Printer,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  DiaSemana,
  FormRespostaMapa,
  RouteMode,
  TurnoType,
  UnifiedOperationsState,
} from '../domain/types';
import {
  getDisciplinasGraduacaoFormulario,
  getDocentesElegiveisFormulario,
  isFormSubmissionLate,
  validateDualFormEmails,
} from '../domain/integration';
import { chaveNormalizada, isSemestreSegundo } from '../domain/normalization';
import { executeElementPrint } from '../utils/printSheet';

interface StandaloneFormViewProps {
  state: UnifiedOperationsState;
  onSubmit: (payload: Omit<FormRespostaMapa, 'id' | 'enviadoEm'>) => void;
  onBackToHub: (mode: RouteMode) => void;
  canReturnToHub?: boolean;
  activeRoleLabel?: string;
  cloudUserEmail?: string | null;
  isAuthLoading?: boolean;
  onGoogleSignIn?: () => void;
}

interface PesquisaDraft {
  tipoPesquisa: 'Grupo' | 'Projeto Isolado';
  nucleo: string;
  pesq: string[];
  externos: string;
  linhas: string;
  possuiBolsistas: '' | 'Sim' | 'Não';
  qtdBolsistas: '' | '1' | '2' | '3 ou mais';
  tipoBolsa: string;
  nomesBolsistas: string;
  possuiNaoBolsistas: '' | 'Sim' | 'Não';
  qtdNaoBolsistas: '' | '1' | '2' | '3 ou mais';
}

interface ExtensaoDraft {
  tipo: '' | 'Curso' | 'Programa' | 'Projeto';
  titulo: string;
  coordenacao: string[];
  externos: string;
  periodo: string;
  possuiBolsistas: '' | 'Sim' | 'Não';
  tipoBolsa: string;
}

const NIVEL_OPTIONS = [
  'Substituto',
  'Assistente I',
  'Adjunto I',
  'Adjunto II',
  'Adjunto III',
  'Adjunto IV',
  'Associado I',
  'Associado II',
  'Associado III',
  'Associado IV',
  'Titular',
];

const CARGO_OPTIONS = [
  'Não exercendo cargo',
  'Direção ESS',
  'Vice-Direção ESS',
  'Chefia de Departamento SSN',
  'Subchefia de Departamento SSN',
  'Coordenação de Curso ESS',
  'Subcoordenação de Curso ESS',
  'Coordenação de Estágio',
  'Coordenação de Extensão',
  'Coordenação de Pós-Graduação',
  'Vice-Coordenação de Pós-Graduação',
  'Na Proad (Administração)',
  'Na Proaes (Assuntos Estudantis)',
  'Na Proex (Extensão)',
  'Na Progepe (Gestão de Pessoas)',
  'Na Prograd (Graduação)',
  'Na Proppi (Pesquisa, Pós-graduação e Inovação)',
  'Na Proplan (Planejamento)',
  'Na Reitoria (Eleito ou Indicado para...)',
  'Outro Cargo UFF limitante de hora em Sala de Aula',
];

const CARGOS_PRO_REITORIA = [
  'Na Proad (Administração)',
  'Na Proaes (Assuntos Estudantis)',
  'Na Proex (Extensão)',
  'Na Progepe (Gestão de Pessoas)',
  'Na Prograd (Graduação)',
  'Na Proppi (Pesquisa, Pós-graduação e Inovação)',
  'Na Proplan (Planejamento)',
];

const CARGOS_COM_ESPECIFICACAO = [
  'Na Reitoria (Eleito ou Indicado para...)',
  'Outro Cargo UFF limitante de hora em Sala de Aula',
];

const CARGO_FUNCAO_OPTIONS = [
  'Pró-Reitor(a)',
  'Pró-Reitor(a) adjunto(a)',
  'Coordenador(a)',
  'Secretária(o) Administrativa(o)',
];

const DIAS_PREF_OPTS = [
  'Seg',
  'Ter',
  'Qua',
  'Qui',
  'Sex',
  'A critério da Comissão de Planejamento',
] as const;
const CRITERIO_COMISSAO_LBL = 'A critério da Comissão de Planejamento';

const OPT_NUCLEOS = [
  'Não tenho interesse.',
  'Vida Social e Formação Social Brasileira.',
  'Políticas Sociais e Serviço Social.',
  'Serviço Social, geração e classes sociais.',
  'Fundamentos do Serviço Social.',
  'Outro (adicionar opção)',
];

const OPT_TURNOS = [
  'Vespertino',
  'Noturno',
  'A critério da Comissão de Planejamento',
] as const;
const ORI_QTD = ['Nenhum', '1', '2', '3'] as const;
const ORI_ATUAL = ['Nenhum', '1', '2', '3', '4', '5', 'Mais de 5'] as const;
const TIPOS_EXT: Array<'Curso' | 'Programa' | 'Projeto'> = ['Curso', 'Programa', 'Projeto'];

const createEmptyPesquisa = (): PesquisaDraft => ({
  tipoPesquisa: 'Grupo',
  nucleo: '',
  pesq: [],
  externos: '',
  linhas: '',
  possuiBolsistas: '',
  qtdBolsistas: '',
  tipoBolsa: '',
  nomesBolsistas: '',
  possuiNaoBolsistas: '',
  qtdNaoBolsistas: '',
});

const createEmptyExtensao = (periodo: string): ExtensaoDraft => ({
  tipo: '',
  titulo: '',
  coordenacao: [''],
  externos: '',
  periodo,
  possuiBolsistas: '',
  tipoBolsa: '',
});

function emailInstitucionalValido(em: string): boolean {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return false;
  const dom = em.split('@')[1].toLowerCase();
  return ['uff.br', 'id.uff.br'].some(
    (d) => dom === d || dom.slice(-(d.length + 1)) === `.${d}`
  );
}

function mapQtdBolsista(q: '' | '1' | '2' | '3 ou mais'): '0' | '1' | '2' | '3+' {
  if (q === '1') return '1';
  if (q === '2') return '2';
  if (q === '3 ou mais') return '3+';
  return '0';
}

function parseOrientandosCount(val: string): number {
  if (!val || val === 'Nenhum') return 0;
  if (val === 'Mais de 5') return 6;
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export const StandaloneFormView: React.FC<StandaloneFormViewProps> = ({
  state,
  onSubmit,
  onBackToHub,
  canReturnToHub = true,
  activeRoleLabel,
  cloudUserEmail,
  isAuthLoading = false,
  onGoogleSignIn,
}) => {
  const [semestre, setSemestre] = useState<string>(state.semestreAtivo);

  // 01 Identificação
  const [email, setEmail] = useState('');
  const [emailPessoal, setEmailPessoal] = useState('');
  const [nomeSel, setNomeSel] = useState('');
  const [nivel, setNivel] = useState('');
  const [substNome, setSubstNome] = useState('');
  const [substSiape, setSubstSiape] = useState('');
  const [cress, setCress] = useState('');
  const [cargo, setCargo] = useState('');
  const [cargoFuncao, setCargoFuncao] = useState('');
  const [cargoOutro, setCargoOutro] = useState('');
  const [licencaProxSem, setLicencaProxSem] = useState<'' | 'Sim' | 'Não'>('');

  // 02 Disciplinas
  const [dispensadoChefia, setDispensadoChefia] = useState(false);
  const [dispensadoLicenca, setDispensadoLicenca] = useState(false);
  const [discDias, setDiscDias] = useState<string[]>([]);
  const [disciplinasSel, setDisciplinasSel] = useState<
    Record<string, 'Vespertino' | 'Noturno' | 'A critério da Comissão de Planejamento' | null>
  >({});

  // 03 Optativas
  const [optNucleo, setOptNucleo] = useState('');
  const [optOutro, setOptOutro] = useState('');
  const [optDisciplina, setOptDisciplina] = useState('');
  const [optTurno, setOptTurno] = useState('');
  const [optDias, setOptDias] = useState<string[]>([]);
  const [optConfirmed, setOptConfirmed] = useState(false);

  // 04 Orientação
  const [oriQtd, setOriQtd] = useState('');
  const [oriJustif, setOriJustif] = useState('');
  const [oriAtual, setOriAtual] = useState('');
  const [oriPosAtual, setOriPosAtual] = useState('');
  const [temas, setTemas] = useState<string[]>([]);
  const [temaInput, setTemaInput] = useState('');

  // 05 Pesquisa & 06 Extensão
  const [pesquisas, setPesquisas] = useState<PesquisaDraft[]>([createEmptyPesquisa()]);
  const [extensoes, setExtensoes] = useState<ExtensaoDraft[]>([
    createEmptyExtensao(state.semestreAtivo),
  ]);

  // 07 Licença & 08 Sugestões
  const [licencaResp, setLicencaResp] = useState('');
  const [licencaOutro, setLicencaOutro] = useState('');
  const [sugestoesTxt, setSugestoesTxt] = useState('');

  // UI & Modals
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [filaModalOpen, setFilaModalOpen] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewedOnce, setReviewedOnce] = useState(false);
  const [clearArmed, setClearArmed] = useState(false);
  const [invalidPanel, setInvalidPanel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    docente: string;
    email: string;
    semestre: string;
    qtd: number;
    dispensado: boolean;
    protocolo: string;
    timestamp: string;
  } | null>(null);
  const [activeNavId, setActiveNavId] = useState('identificacao');

  const clearTimerRef = useRef<number | null>(null);

  const efetivosElegiveis = useMemo(
    () =>
      [...getDocentesElegiveisFormulario(state.docentes)].sort((a, b) =>
        a.nome.localeCompare(b.nome, 'pt-BR')
      ),
    [state.docentes]
  );

  const disciplinasVisiveis = useMemo(
    () =>
      [...getDisciplinasGraduacaoFormulario(state.disciplinasCatalogo)].sort((a, b) =>
        a.nome.localeCompare(b.nome, 'pt-BR')
      ),
    [state.disciplinasCatalogo]
  );

  const optativasCatalogo = useMemo(
    () => state.disciplinasCatalogo.filter((d) => d.tipo === 'optativa'),
    [state.disciplinasCatalogo]
  );

  const isSegundoSemestre = isSemestreSegundo(semestre);
  const licYear = useMemo(() => {
    const [anoStr, semStr] = semestre.split('.');
    const ano = Number(anoStr) || 2027;
    return semStr === '1' ? ano + 1 : ano + 2;
  }, [semestre]);

  const licOptions = useMemo(
    () => [
      `Não tenho interesse ou possibilidade de licença para o ano de ${licYear}`,
      'Capacitação',
      'Pós-Doc',
      'Outro',
    ],
    [licYear]
  );

  const temCargoChefia = Boolean(cargo && cargo !== 'Não exercendo cargo');
  const temLicencaProxSem = licencaProxSem === 'Sim';
  const motivoDispensa: '' | 'chefia' | 'licenca' =
    dispensadoLicenca && temLicencaProxSem
      ? 'licenca'
      : dispensadoChefia && temCargoChefia
      ? 'chefia'
      : '';
  const estaDispensado = Boolean(motivoDispensa);

  const stepsOrder = useMemo(() => {
    const base = [
      { id: 'identificacao', label: 'Identificação' },
      { id: 'disciplinas', label: 'Disciplinas da Graduação' },
      { id: 'optativas', label: 'Interesse em Optativas' },
      { id: 'orientacao', label: 'Orientação' },
      { id: 'pesquisa', label: 'Projetos de Pesquisa' },
      { id: 'extensao', label: 'Ações de Extensão' },
    ];
    if (!isSegundoSemestre) {
      base.push({ id: 'licenca', label: 'Programação de Licença' });
    }
    base.push({ id: 'sugestoes', label: 'Sugestões' });
    return base;
  }, [isSegundoSemestre]);

  const stepStatus = useMemo(() => {
    const idOk = Boolean(email && nomeSel && nivel && cargo && licencaProxSem);
    const discCount = Object.keys(disciplinasSel).length;
    const discOk = estaDispensado || discCount >= 4;
    const discPartial = !estaDispensado && discCount > 0 && discCount < 4;
    const optOk = Boolean(optNucleo);
    const qtdTemas = temas.length + (temaInput.trim() ? 1 : 0);
    const oriOk = Boolean(qtdTemas || oriQtd || oriAtual || oriPosAtual);
    const pesqCount = pesquisas.filter(
      (p) => p.nucleo.trim() || p.pesq.length > 0 || p.externos.trim() || p.linhas.trim()
    ).length;
    const extCount = extensoes.filter(
      (ex) => ex.titulo.trim() || ex.coordenacao.some(Boolean)
    ).length;
    const licOk = Boolean(licencaResp);
    const sugOk = Boolean(sugestoesTxt.trim());

    return {
      identificacao: { n: idOk ? '1' : '0', full: idOk, partial: false },
      disciplinas: {
        n: estaDispensado ? 'Disp.' : String(discCount),
        full: discOk,
        partial: discPartial,
      },
      optativas: { n: optOk ? '1' : '0', full: optOk, partial: false },
      orientacao: {
        n: String(qtdTemas || (oriOk ? 1 : 0)),
        full: oriOk,
        partial: false,
      },
      pesquisa: { n: String(pesqCount), full: pesqCount > 0, partial: false },
      extensao: { n: String(extCount), full: extCount > 0, partial: false },
      licenca: { n: licOk ? '1' : '0', full: licOk, partial: false },
      sugestoes: { n: sugOk ? '1' : '0', full: sugOk, partial: false },
    } as Record<string, { n: string; full: boolean; partial: boolean }>;
  }, [
    email,
    nomeSel,
    nivel,
    cargo,
    licencaProxSem,
    disciplinasSel,
    estaDispensado,
    optNucleo,
    temas.length,
    temaInput,
    oriQtd,
    oriAtual,
    oriPosAtual,
    pesquisas,
    extensoes,
    licencaResp,
    sugestoesTxt,
  ]);

  const completedStepsCount = useMemo(
    () => stepsOrder.filter((st) => stepStatus[st.id]?.full).length,
    [stepsOrder, stepStatus]
  );
  const progressPct = Math.round((completedStepsCount / stepsOrder.length) * 100);

  const scrollToPanel = (id: string) => {
    setActiveNavId(id);
    const el = document.getElementById(`panel-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const toggleDayPref = (current: string[], val: string): string[] => {
    if (val === CRITERIO_COMISSAO_LBL) {
      return current.includes(CRITERIO_COMISSAO_LBL) ? [] : [CRITERIO_COMISSAO_LBL];
    }
    const withoutCrit = current.filter((d) => d !== CRITERIO_COMISSAO_LBL);
    return withoutCrit.includes(val)
      ? withoutCrit.filter((d) => d !== val)
      : [...withoutCrit, val];
  };

  const commitTemaInput = (override?: string) => {
    const bruto = (override ?? temaInput).trim();
    if (!bruto) return temas;
    const partes = bruto
      .split(/\s*[;\r\n]+\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    const next = [...temas];
    partes.forEach((p) => {
      if (!next.some((existing) => chaveNormalizada(existing) === chaveNormalizada(p))) {
        next.push(p);
      }
    });
    setTemas(next);
    setTemaInput('');
    return next;
  };

  const resetarFormulario = () => {
    setEmail('');
    setEmailPessoal('');
    setReviewedOnce(false);
    setNomeSel('');
    setNivel('');
    setSubstNome('');
    setSubstSiape('');
    setCress('');
    setCargo('');
    setCargoFuncao('');
    setCargoOutro('');
    setLicencaProxSem('');
    setDispensadoChefia(false);
    setDispensadoLicenca(false);
    setDiscDias([]);
    setDisciplinasSel({});
    setOptNucleo('');
    setOptOutro('');
    setOptDisciplina('');
    setOptTurno('');
    setOptDias([]);
    setOptConfirmed(false);
    setOriQtd('');
    setOriJustif('');
    setOriAtual('');
    setOriPosAtual('');
    setTemas([]);
    setTemaInput('');
    setPesquisas([createEmptyPesquisa()]);
    setExtensoes([createEmptyExtensao(semestre)]);
    setLicencaResp('');
    setLicencaOutro('');
    setSugestoesTxt('');
    setInvalidPanel(null);
    setErrorMsg(null);
    setReceipt(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleArmClear = () => {
    if (!clearArmed) {
      setClearArmed(true);
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = window.setTimeout(() => setClearArmed(false), 3500);
      return;
    }
    if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    setClearArmed(false);
    resetarFormulario();
  };

  const resolvedDocenteName = useMemo(() => {
    if (nomeSel === 'Substituto' || nomeSel === 'Novo docente') {
      return substNome.trim() || nomeSel;
    }
    return nomeSel;
  }, [nomeSel, substNome]);

  const dualEmailStatus = useMemo(
    () => validateDualFormEmails(email, emailPessoal),
    [email, emailPessoal]
  );
  const lateSubmission = useMemo(
    () => isFormSubmissionLate(state, semestre),
    [state, semestre]
  );

  const validateAll = (): { target: string; msg: string } | null => {
    const em = email.trim();
    if (!em) return { target: 'identificacao', msg: 'Informe seu e-mail institucional.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
      return {
        target: 'identificacao',
        msg: 'Informe um endereço de e-mail sintaticamente válido.',
      };
    }
    if (!nomeSel) {
      return { target: 'identificacao', msg: 'Selecione seu nome ou uma opção de cadastro.' };
    }
    if (!nivel) return { target: 'identificacao', msg: 'Selecione o nível do docente.' };
    if (nomeSel === 'Substituto' || nomeSel === 'Novo docente') {
      const rot = nomeSel === 'Novo docente' ? 'do docente' : 'do(a) substituto(a)';
      if (!substNome.trim()) {
        return { target: 'identificacao', msg: `Informe o nome completo ${rot}.` };
      }
      const digits = substSiape.replace(/\D+/g, '');
      if (!/^\d{6,10}$/.test(digits)) {
        return {
          target: 'identificacao',
          msg: `Informe um SIAPE válido (6 a 10 dígitos) ${rot}.`,
        };
      }
    }
    if (!cargo) {
      return {
        target: 'identificacao',
        msg: 'Selecione a atividade de administração/chefia.',
      };
    }
    if (CARGOS_COM_ESPECIFICACAO.includes(cargo) && !cargoOutro.trim()) {
      return { target: 'identificacao', msg: 'Especifique o cargo selecionado (até 40 caracteres).' };
    }
    if (CARGOS_PRO_REITORIA.includes(cargo) && !cargoFuncao) {
      return { target: 'identificacao', msg: 'Selecione o Cargo/Função na Pró-Reitoria.' };
    }
    if (!licencaProxSem) {
      return {
        target: 'identificacao',
        msg: 'Informe se entrará em licença no próximo semestre.',
      };
    }

    if (!estaDispensado) {
      const keys = Object.keys(disciplinasSel);
      if (keys.length < 4) {
        return {
          target: 'disciplinas',
          msg: 'Selecione ao menos 4 disciplinas diferentes (ou marque dispensa por cargo de chefia ou licença, se aplicável).',
        };
      }
      if (keys.some((k) => !disciplinasSel[k])) {
        return {
          target: 'disciplinas',
          msg: 'Escolha o turno de cada disciplina marcada na Etapa 02.',
        };
      }
    }

    if (!optNucleo) {
      return { target: 'optativas', msg: 'Escolha uma opção em Interesse em Optativas.' };
    }
    if (optNucleo !== 'Não tenho interesse.') {
      if (optNucleo === 'Outro (adicionar opção)' && !optOutro.trim()) {
        return { target: 'optativas', msg: 'Descreva o núcleo em "Outro".' };
      }
      if (!optDisciplina.trim()) {
        return {
          target: 'optativas',
          msg: 'Informe o nome da disciplina optativa que deseja propor.',
        };
      }
      if (!optTurno) {
        return { target: 'optativas', msg: 'Escolha o turno da disciplina optativa.' };
      }
      if (!optConfirmed) {
        return {
          target: 'optativas',
          msg: 'Confirme ciência da fila de optativas clicando em "Estou ciente e confirmo".',
        };
      }
    }

    if (oriQtd === 'Nenhum' && !oriJustif.trim()) {
      return { target: 'orientacao', msg: 'Justifique a ausência de vagas de orientação.' };
    }

    for (let i = 0; i < pesquisas.length; i++) {
      const p = pesquisas[i];
      if ((p.pesq.length > 0 || p.externos.trim() || p.linhas.trim()) && !p.nucleo.trim()) {
        return {
          target: 'pesquisa',
          msg: `Informe o núcleo/título do projeto de pesquisa ${i + 1}.`,
        };
      }
      const bolsistasLista = p.nomesBolsistas
        .split(';')
        .map((n) => n.trim())
        .filter(Boolean);
      if (bolsistasLista.length > 20) {
        return {
          target: 'pesquisa',
          msg: `No projeto de pesquisa ${i + 1}, informe no máximo 20 nomes de bolsistas separados por "; ".`,
        };
      }
    }
    for (let i = 0; i < extensoes.length; i++) {
      const ex = extensoes[i];
      if ((ex.tipo || ex.externos.trim() || ex.coordenacao.some(Boolean)) && !ex.titulo.trim()) {
        return {
          target: 'extensao',
          msg: `Informe o título da ação de extensão ${i + 1}.`,
        };
      }
    }

    if (!isSegundoSemestre && !licencaResp) {
      return {
        target: 'licenca',
        msg: 'Escolha uma opção em Programação de Licença.',
      };
    }

    return null;
  };

  const handleOpenReview = (e: React.FormEvent) => {
    e.preventDefault();
    setReviewedOnce(true);
    const mergedTemas = commitTemaInput();
    const err = validateAll();
    if (err) {
      setInvalidPanel(err.target);
      setErrorMsg(err.msg);
      scrollToPanel(err.target);
      return;
    }
    setTemas(mergedTemas);
    setInvalidPanel(null);
    setErrorMsg(null);
    setReviewModalOpen(true);
  };

  const handleConfirmSubmission = () => {
    const mergedTemas = commitTemaInput();
    const matchedDoc = state.docentes.find(
      (d) => chaveNormalizada(d.nome) === chaveNormalizada(resolvedDocenteName)
    );
    const isSubOrNew = nomeSel === 'Substituto' || nomeSel === 'Novo docente';

    const diasSelected = discDias.filter((d) =>
      ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'].includes(d)
    ) as DiaSemana[];
    const defaultDia: DiaSemana = diasSelected[0] || 'Seg';

    const selectedDisciplinasList = estaDispensado
      ? []
      : Object.entries(disciplinasSel).map(([codigo, turno]) => {
          const found = disciplinasVisiveis.find((d) => d.codigo === codigo);
          const resolvedTurno: TurnoType | 'A critério da Comissão de Planejamento' =
            turno === 'Vespertino'
              ? 'Tarde'
              : turno === 'Noturno'
              ? 'Noite'
              : 'A critério da Comissão de Planejamento';
          return {
            codigo,
            nome: found?.nome || codigo,
            turno: resolvedTurno,
            diaPreferido: defaultDia,
            horarioPreferido: resolvedTurno === 'Tarde' ? '14:00–18:00' : '18:00–22:00',
          };
        });

    const firstPesq = pesquisas.find(
      (p) => p.nucleo.trim() || p.pesq.length > 0 || p.externos.trim() || p.linhas.trim()
    );
    const firstExt = extensoes.find((ex) => ex.titulo.trim());

    const optTurnoMapped:
      | 'Vespertino'
      | 'Noturno'
      | 'A critério da Comissão de Planejamento'
      | undefined =
      optTurno === 'Vespertino'
        ? 'Vespertino'
        : optTurno === 'Noturno'
        ? 'Noturno'
        : optTurno
        ? 'A critério da Comissão de Planejamento'
        : undefined;

    const payload: Omit<FormRespostaMapa, 'id' | 'enviadoEm'> = {
      semestre,
      docenteId: matchedDoc?.id || `DOC-${Date.now()}`,
      docenteNome: resolvedDocenteName,
      emailInstitucional: email.trim(),
      emailPessoal: emailPessoal.trim() || undefined,
      irregularidadeEmail: dualEmailStatus.irregularidadeEmail,
      submissaoTardia: lateSubmission,
      isSubstituto: isSubOrNew,
      substitutoNome: isSubOrNew ? substNome.trim() : undefined,
      cargoTipo: cargo,
      cargoFuncao: cargoFuncao || undefined,
      cargoOutro: cargoOutro.trim() || undefined,
      licencaProxSem: licencaProxSem || undefined,
      dispensaMotivo: motivoDispensa,
      diasPreferenciais: diasSelected,
      disciplinasSelecionadas: selectedDisciplinasList,
      interesseOptativa: Boolean(optNucleo && optNucleo !== 'Não tenho interesse.'),
      optativaNucleo: optNucleo || undefined,
      optativaOutro: optOutro.trim() || undefined,
      optativaTema: optDisciplina.trim() || optOutro.trim() || undefined,
      optativaTurno: optTurnoMapped,
      orientacaoVagas: oriQtd || undefined,
      orientacaoJustificativa: oriJustif.trim() || undefined,
      orientacaoAtuaisGrad: parseOrientandosCount(oriAtual),
      orientacaoAtuaisPos: parseOrientandosCount(oriPosAtual),
      orientacaoTemas: mergedTemas.join('; '),
      programacaoLicenca: isSegundoSemestre
        ? undefined
        : licencaResp === 'Outro'
        ? `Outro: ${licencaOutro.trim()}`
        : licencaResp || undefined,
      licencaModalidade: isSegundoSemestre ? undefined : licencaResp || undefined,
      licencaAno: isSegundoSemestre ? undefined : String(licYear),
      licencaEspecificacao: isSegundoSemestre ? undefined : licencaOutro.trim() || undefined,
      pesquisa: firstPesq
        ? {
            modalidade:
              firstPesq.tipoPesquisa === 'Projeto Isolado' ? 'Projeto Isolado' : 'Grupo / Núcleo',
            titulo: firstPesq.nucleo.trim() || 'Grupo / Projeto sem título',
            bolsistasQtd: mapQtdBolsista(firstPesq.qtdBolsistas),
            bolsistasNomes: firstPesq.nomesBolsistas
              .split(';')
              .map((n) => n.trim())
              .filter(Boolean)
              .slice(0, 20)
              .join('; '),
            naoBolsistasQtd: mapQtdBolsista(firstPesq.qtdNaoBolsistas),
            pesquisadores:
              firstPesq.pesq.length > 0 ? firstPesq.pesq : [resolvedDocenteName],
            docentesExternos: firstPesq.externos
              .split(/\s*[;\n]+\s*/)
              .map((s) => s.trim())
              .filter(Boolean),
            linhasPesquisa: firstPesq.linhas.trim(),
          }
        : undefined,
      extensaoTitulo: firstExt?.titulo.trim() || undefined,
      extensaoTipo: (firstExt?.tipo as 'Curso' | 'Programa' | 'Projeto') || undefined,
      extensaoCoordenacao: firstExt?.coordenacao.filter(Boolean),
      extensaoPeriodo: firstExt?.periodo.trim() || semestre,
      extensaoExternos: firstExt?.externos
        .split(/\s*[;\n]+\s*/)
        .map((s) => s.trim())
        .filter(Boolean),
      extensaoBolsistasQtd: firstExt?.possuiBolsistas === 'Sim' ? '1' : '0',
      extensaoBolsistasNomes: firstExt?.tipoBolsa.trim() || undefined,
      sugestaoTexto: sugestoesTxt.trim() || undefined,
      observacoes: [
        cargo !== 'Não exercendo cargo' ? `Cargo: ${cargo}` : '',
        motivoDispensa ? `Dispensa: ${motivoDispensa}` : '',
        sugestoesTxt.trim(),
      ]
        .filter(Boolean)
        .join(' | '),
      origem: 'formulario-publico',
    };

    onSubmit(payload);
    setReviewModalOpen(false);
    setReceipt({
      docente: resolvedDocenteName,
      email: email.trim(),
      semestre,
      qtd: selectedDisciplinasList.length,
      dispensado: estaDispensado,
      protocolo: `SSN-${semestre.replace('.', '')}-${String(Date.now()).slice(-5)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
    });
  };

  const handleDownloadFilaTxt = () => {
    const linhas = [
      'DEPARTAMENTO DE SERVIÇO SOCIAL DE NITERÓI (SSN/ESS/UFF)',
      `FILA DE OPTATIVAS & CRITÉRIOS DO DEPARTAMENTO — ${semestre}`,
      'Observação: O Departamento SSN e a Comissão de Planejamento definem o quantitativo semestral de disciplinas optativas ofertadas.',
      '',
      'CRITÉRIOS ATIVOS:',
      ...(state.criteriosOptativas || [])
        .filter((c) => c.ativo)
        .map((c) => `- [${c.codigo}] ${c.titulo}: ${c.descricao}`),
      '',
      `FILA ATUAL (${state.filaOptativas.length}):`,
      ...state.filaOptativas.map(
        (f) =>
          `#${f.ordem} | ${f.docenteNome} | ${f.historicoPrioridade || f.status}${
            f.observacao ? ` | ${f.observacao}` : ''
          }`
      ),
    ];
    const blob = new Blob([linhas.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Fila_Optativas_Criterios_SSN_${semestre.replace('.', '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1000);
  };

  const minhaPosicaoFila = useMemo(() => {
    if (!nomeSel || nomeSel === 'Substituto' || nomeSel === 'Novo docente') return null;
    return state.filaOptativas.find(
      (f) => chaveNormalizada(f.docenteNome) === chaveNormalizada(nomeSel)
    );
  }, [nomeSel, state.filaOptativas]);

  return (
    <div className="min-h-screen bg-[#F6F7F4] dark:bg-[var(--paper-0)] text-[var(--ink-0)]">
      {/* Comunicado institucional da Comissão de Planejamento */}
      <div
        role="region"
        aria-label="Comunicado da Comissão de Planejamento"
        className="bg-[var(--gold-soft)] dark:bg-[#2F2508] border-b border-[var(--gold)] dark:border-[#7E5D08] px-4 sm:px-8 py-3.5"
      >
        <div className="mx-auto max-w-[1320px] flex items-start gap-3">
          <Info className="w-4 h-4 text-[var(--gold-ink)] dark:text-[var(--gold-ink)] shrink-0 mt-0.5" />
          <div className="text-xs sm:text-[13px] leading-relaxed text-[var(--ink-1)] space-y-1">
            <p className="font-semibold text-[var(--accent-text)] dark:text-[#F5DF95]">
              Prezadas/os docentes,
            </p>
            <p>
              Este levantamento tem como objetivo alimentar o planejamento do próximo semestre do
              Departamento de Serviço Social de Niterói (SSN).
            </p>
            <p>
              Solicitamos que o preencham com atenção às informações de oferta e disponibilidades.
            </p>
            <p>
              Atenciosamente,{' '}
              <strong className="text-[var(--accent-text)] dark:text-[#F5DF95]">
                Comissão de Planejamento – SSN
              </strong>
            </p>
          </div>
        </div>
      </div>

      {/* Cabeçalho Institucional Projeto 1 */}
      <header
        className="text-[#F2F7F3] border-b-[3px] px-4 sm:px-8 py-5"
        style={{
          background: 'linear-gradient(120deg, #1B4332 0%, #245740 60%, #2F6B4F 100%)',
          borderColor: 'var(--gold)',
        }}
      >
        <div className="mx-auto max-w-[1320px] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="ssn-brand-icon-frame w-12 h-12 shadow-sm">
              <img
                src={resolveAppAsset('ssn_app_icon')}
                alt="Identidade visual do Departamento SSN/UFF"
                className="w-full h-full object-cover"
                width={48}
                height={48}
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="min-w-0">
              <div className="text-[10.5px] font-bold tracking-[0.08em] uppercase text-[#FBEFC9]">
                UFF · Escola de Serviço Social · SSN
              </div>
              <h1 className="font-serif-editorial text-xl sm:text-2xl font-semibold text-white leading-tight">
                Formulário de Planejamento Docente
              </h1>
              <p className="text-xs text-[#DCEFE2] mt-0.5">
                Departamento de Serviço Social de Niterói · Planejamento <span className="font-mono-code font-semibold">{semestre}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="form-semestre-header" className="sr-only">
              Semestre de Referência
            </label>
            <select
              id="form-semestre-header"
              value={semestre}
              onChange={(e) => setSemestre(e.target.value)}
              className="rounded-md border border-[var(--gold)]/50 bg-[var(--brand-2)] px-3 py-2 text-xs font-semibold text-[#FBF4DB]"
            >
              <option value="2026.2">2026.2 (2º Semestre · 7 etapas)</option>
              <option value="2027.1">2027.1 (1º Semestre · 8 etapas)</option>
            </select>

            <button
              type="button"
              onClick={() => setManualModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-[var(--gold)] bg-[var(--gold-soft)] text-[var(--accent-text)] text-xs font-semibold hover:bg-[#F4E4AD] cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Manual de Instruções (PDF)</span>
            </button>

            {!cloudUserEmail && onGoogleSignIn && (
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={isAuthLoading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--gold)]/60 bg-white/10 text-white text-xs font-semibold hover:bg-white/20 disabled:opacity-60 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#DFC67A]" />
                <span>{isAuthLoading ? 'Conectando...' : 'Conectar @id.uff.br (Nuvem)'}</span>
              </button>
            )}

            {canReturnToHub ? (
              <button
                type="button"
                onClick={() => onBackToHub('hub')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-white/25 bg-white/10 text-white text-xs font-semibold hover:bg-white/20 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Plataforma Central</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-white/20 bg-white/10 text-[#E4EFE8] text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-[#DFC67A]" />
                <span>
                  {cloudUserEmail ? cloudUserEmail : activeRoleLabel || 'Modo Respondente · Formulário'}
                </span>
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Subbar Sticky com Progresso */}
      <div className="sticky top-0 z-30 bg-[var(--paper-1)] border-b border-[var(--hairline)] px-4 sm:px-8 py-2.5">
        <div className="mx-auto max-w-[1320px] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--ink-2)]">
            <span>
              Planejamento <strong className="font-mono-code text-[#153827] dark:text-[var(--accent-text)]">{semestre}</strong>
            </span>
            <span className="border-l border-[var(--hairline)] pl-4">
              Etapas <strong className="font-mono-code text-[#153827] dark:text-[var(--accent-text)]">{stepsOrder.length}</strong>
            </span>
            <span className="border-l border-[var(--hairline)] pl-4">
              {receipt ? 'Formulário finalizado e sincronizado' : 'Preenchimento em sessão ativa'}
            </span>
          </div>
          <div className="flex items-center gap-3 min-w-[200px]">
            <div className="flex-1 h-1.5 rounded-full bg-[var(--paper-2)] overflow-hidden">
              <div
                className="h-full bg-[var(--brand)] transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="font-mono-code text-xs font-semibold text-[#153827] dark:text-[var(--accent-text)] tabular-nums">
              {progressPct}%
            </span>
          </div>
        </div>
      </div>

      {/* Layout Principal: Sidebar de Etapas + 8 Painéis */}
      <div className="mx-auto max-w-[1320px] px-4 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-[272px_1fr] gap-6 items-start">
        <aside className="lg:sticky lg:top-16 rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden shadow-xs">
          <div className="px-4 py-3 bg-[var(--paper-2)] border-b border-[var(--hairline)] flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
            <span>Etapas do formulário</span>
            <span className="font-mono-code text-[#153827] dark:text-[var(--accent-text)] tabular-nums">
              {completedStepsCount}/{stepsOrder.length}
            </span>
          </div>
          <div className="divide-y divide-[var(--hairline)]">
            {stepsOrder.map((st, idx) => {
              const info = stepStatus[st.id] || { n: '0', full: false, partial: false };
              const isActive = activeNavId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => scrollToPanel(st.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--brand-soft)] dark:bg-[#1C3D28] text-[#153827] dark:text-white font-semibold'
                      : 'text-[var(--ink-2)] hover:bg-[var(--paper-2)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`inline-flex items-center justify-center w-5 h-5 rounded font-mono-code text-[10px] font-semibold shrink-0 border ${
                        info.full
                          ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                          : info.partial
                          ? 'bg-[var(--gold-soft)] border-[var(--gold)] text-[var(--gold-ink)]'
                          : 'bg-[var(--paper-2)] border-[var(--hairline)] text-[var(--ink-2)]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="truncate">{st.label}</span>
                  </span>
                  <span
                    className={`font-mono-code text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${
                      info.full
                        ? 'bg-[var(--brand-soft)] border-[var(--brand)] text-[#153827]'
                        : 'bg-[var(--paper-2)] border-[var(--hairline)] text-[var(--ink-2)]'
                    }`}
                  >
                    {info.n}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="px-4 py-3 bg-[var(--paper-2)] border-t border-[var(--hairline)] text-[11px] text-[var(--ink-2)]">
            Confira todas as etapas antes de clicar em <strong>Revisar e enviar</strong>.
          </div>
        </aside>

        <main className="min-w-0 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-red-400 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-xs font-semibold text-red-800 dark:text-red-200 flex items-center justify-between gap-3"
            >
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="p-1 cursor-pointer"
                aria-label="Fechar alerta"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {receipt && (
            <section
              role="status"
              aria-live="polite"
              className="rounded-xl border border-[var(--brand)] bg-[var(--brand-soft)] dark:bg-[var(--brand-2)] p-5 flex items-start gap-4"
            >
              <div className="w-9 h-9 rounded-md bg-[var(--brand)] text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="flex-1 space-y-2">
                <h2 className="font-serif-editorial text-base font-semibold text-[var(--accent-text)] dark:text-white">
                  O formulário foi finalizado e enviado para o Departamento SSN
                </h2>
                <p className="text-xs text-[var(--ink-1)] dark:text-[#E4EFE8]">
                  Protocolo <strong>{receipt.protocolo}</strong> · {receipt.docente} ({receipt.email}) ·
                  Planejamento <strong>{receipt.semestre}</strong> ·{' '}
                  {receipt.dispensado ? 'Dispensado(a)' : `${receipt.qtd} disciplina(s)`} ·{' '}
                  {receipt.timestamp}. Dados sincronizados automaticamente com Grade Horária e Mapa de
                  Produção Docente.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      executeElementPrint(
                        'ssn-form-print-area',
                        `Comprovante — Planejamento ${semestre}`,
                        'portrait'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--brand)] bg-white text-[var(--accent-text)] text-xs font-semibold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Imprimir / Salvar comprovante (PDF)</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetarFormulario}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--brand-2)] text-white text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Novo envio</span>
                  </button>
                </div>
              </div>
            </section>
          )}

          <form onSubmit={handleOpenReview} noValidate className="space-y-5">
            {/* 01 IDENTIFICAÇÃO */}
            <section
              id="panel-identificacao"
              className={`rounded-xl border bg-[var(--paper-1)] overflow-hidden ${
                invalidPanel === 'identificacao'
                  ? 'border-[#B03A3A] ring-2 ring-[#F9E5E5]'
                  : 'border-[var(--hairline)]'
              }`}
            >
              <div className="px-5 py-4 border-b border-[var(--hairline)] flex items-baseline gap-2.5">
                <span className="font-mono-code text-xs font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  01
                </span>
                <div>
                  <h2 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                    Identificação
                  </h2>
                  <p className="text-xs text-[var(--ink-2)]">Preencha seus dados de identificação</p>
                </div>
              </div>
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="form-email" className="block text-xs font-semibold mb-1">
                      E-mail institucional (@id.uff.br / @uff.br){' '}
                      <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="form-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="docente@id.uff.br"
                      className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="form-email-pessoal" className="block text-xs font-semibold mb-1">
                      E-mail pessoal (alternativo){' '}
                      <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="form-email-pessoal"
                      type="email"
                      value={emailPessoal}
                      onChange={(e) => setEmailPessoal(e.target.value)}
                      placeholder="docente.pessoal@gmail.com"
                      className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="form-nome" className="block text-xs font-semibold mb-1">
                    Nome do docente <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="form-nome"
                    value={nomeSel}
                    onChange={(e) => setNomeSel(e.target.value)}
                    className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-sm"
                  >
                    <option value="">Selecione...</option>
                    {efetivosElegiveis.map((d) => (
                      <option key={d.id} value={d.nome}>
                        {d.nome}
                      </option>
                    ))}
                    <option value="Substituto">Sou substituto(a) — informar meus dados</option>
                    <option value="Novo docente">
                      Sou docente e não estou na lista — cadastrar
                    </option>
                  </select>
                </div>

                {(nomeSel === 'Substituto' || nomeSel === 'Novo docente') && (
                  <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-2)] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="form-subst-nome" className="block text-xs font-semibold mb-1">
                        {nomeSel === 'Novo docente'
                          ? 'Nome completo do docente'
                          : 'Nome completo do(a) Substituto(a)'}{' '}
                        <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="form-subst-nome"
                        value={substNome}
                        onChange={(e) => setSubstNome(e.target.value)}
                        placeholder="Nome completo"
                        className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="form-subst-siape" className="block text-xs font-semibold mb-1">
                        {nomeSel === 'Novo docente'
                          ? 'SIAPE do novo docente'
                          : 'SIAPE do(a) Substituto(a)'}{' '}
                        <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="form-subst-siape"
                        value={substSiape}
                        onChange={(e) => setSubstSiape(e.target.value)}
                        inputMode="numeric"
                        placeholder="Número do SIAPE (6 a 10 dígitos)"
                        className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="form-nivel" className="block text-xs font-semibold mb-1">
                    Em qual nível o docente se encontra? <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="form-nivel"
                    value={nivel}
                    onChange={(e) => setNivel(e.target.value)}
                    className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-sm"
                  >
                    <option value="">Selecione...</option>
                    {NIVEL_OPTIONS.map((nv) => (
                      <option key={nv} value={nv}>
                        {nv}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="form-cress" className="block text-xs font-semibold mb-1">
                      Nº CRESS-RJ (opcional)
                    </label>
                    <input
                      id="form-cress"
                      value={cress}
                      onChange={(e) => setCress(e.target.value)}
                      placeholder="Resposta curta"
                      className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="form-cargo" className="block text-xs font-semibold mb-1">
                      Atividade de Administração / Chefia <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="form-cargo"
                      value={cargo}
                      onChange={(e) => {
                        const next = e.target.value;
                        setCargo(next);
                        if (!CARGOS_PRO_REITORIA.includes(next)) setCargoFuncao('');
                        if (!CARGOS_COM_ESPECIFICACAO.includes(next)) setCargoOutro('');
                        if (!next || next === 'Não exercendo cargo') setDispensadoChefia(false);
                      }}
                      className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-sm"
                    >
                      <option value="">Selecione...</option>
                      {CARGO_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {CARGOS_PRO_REITORIA.includes(cargo) && (
                  <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-2)] p-3.5">
                    <label htmlFor="form-cargo-funcao" className="block text-xs font-semibold mb-1">
                      Cargo/Função <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="form-cargo-funcao"
                      value={cargoFuncao}
                      onChange={(e) => setCargoFuncao(e.target.value)}
                      className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-sm"
                    >
                      <option value="">Selecione...</option>
                      {CARGO_FUNCAO_OPTIONS.map((cf) => (
                        <option key={cf} value={cf}>
                          {cf}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {CARGOS_COM_ESPECIFICACAO.includes(cargo) && (
                  <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-2)] p-3.5">
                    <label htmlFor="form-cargo-outro" className="block text-xs font-semibold mb-1">
                      Especifique o cargo <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="form-cargo-outro"
                      maxLength={40}
                      value={cargoOutro}
                      onChange={(e) => setCargoOutro(e.target.value)}
                      placeholder="Especifique em até 40 caracteres"
                      className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="form-licenca-prox" className="block text-xs font-semibold mb-1">
                    Entrará em Licença no próximo semestre? <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="form-licenca-prox"
                    value={licencaProxSem}
                    onChange={(e) => {
                      const v = e.target.value as '' | 'Sim' | 'Não';
                      setLicencaProxSem(v);
                      if (v !== 'Sim') setDispensadoLicenca(false);
                    }}
                    className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-sm"
                  >
                    <option value="">Selecione...</option>
                    <option value="Sim">Sim</option>
                    <option value="Não">Não</option>
                  </select>
                </div>
              </div>
            </section>

            {/* 02 DISCIPLINAS DA GRADUAÇÃO */}
            <section
              id="panel-disciplinas"
              className={`rounded-xl border bg-[var(--paper-1)] overflow-hidden ${
                invalidPanel === 'disciplinas'
                  ? 'border-[#B03A3A] ring-2 ring-[#F9E5E5]'
                  : 'border-[var(--hairline)]'
              }`}
            >
              <div className="px-5 py-4 border-b border-[var(--hairline)] flex items-baseline gap-2.5">
                <span className="font-mono-code text-xs font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  02
                </span>
                <div>
                  <h2 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                    Disciplinas da Graduação
                  </h2>
                  <p className="text-xs text-[var(--ink-2)]">
                    Selecione as disciplinas que deseja ministrar no próximo semestre (TCC é tratado
                    na Etapa 04)
                  </p>
                </div>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs text-[var(--ink-0)]">
                    Disciplinas Obrigatórias (mín. 4 opções em ordem alfabética)
                  </strong>
                  <span
                    className={`font-mono-code text-xs font-semibold px-2 py-0.5 rounded border ${
                      estaDispensado || Object.keys(disciplinasSel).length >= 4
                        ? 'bg-[var(--brand-soft)] border-[var(--brand)] text-[#153827]'
                        : 'bg-[var(--paper-2)] border-[var(--hairline)] text-[var(--ink-2)]'
                    }`}
                  >
                    {estaDispensado ? 'Dispensado' : `${Object.keys(disciplinasSel).length}/4`}
                  </span>
                </div>

                {/* Dispensa por Cargo de Chefia */}
                <div
                  className={`rounded-lg border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                    dispensadoChefia && temCargoChefia
                      ? 'bg-[var(--brand-soft)] border-[var(--brand)]'
                      : temCargoChefia
                      ? 'bg-[var(--gold-soft)] border-[var(--gold)]'
                      : 'bg-[var(--paper-2)] border-[var(--hairline)]'
                  }`}
                >
                  <div className="flex-1 min-w-[220px]">
                    <strong className="block text-xs text-[var(--ink-0)]">
                      Dispensa por Cargo de Chefia
                    </strong>
                    <span className="text-xs text-[var(--ink-2)]">
                      {!temCargoChefia
                        ? 'Disponível apenas quando um cargo de administração/chefia é selecionado na Etapa 01.'
                        : dispensadoChefia
                        ? `Cargo informado ("${cargo}"). Dispensado(a) de escolher disciplinas obrigatórias.`
                        : `Cargo informado ("${cargo}"). Clique ao lado caso deseje dispensa das obrigatórias.`}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={!temCargoChefia}
                    onClick={() => {
                      const next = !dispensadoChefia;
                      setDispensadoChefia(next);
                      if (next) {
                        setDispensadoLicenca(false);
                        setDisciplinasSel({});
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      dispensadoChefia && temCargoChefia
                        ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                        : 'bg-[var(--paper-1)] border-[var(--hairline)] text-[var(--ink-0)]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Dispensado por cargo de chefia</span>
                  </button>
                </div>

                {/* Dispensa por Licença */}
                {temLicencaProxSem && (
                  <div
                    className={`rounded-lg border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                      dispensadoLicenca
                        ? 'bg-[var(--brand-soft)] border-[var(--brand)]'
                        : 'bg-[var(--gold-soft)] border-[var(--gold)]'
                    }`}
                  >
                    <div className="flex-1 min-w-[220px]">
                      <strong className="block text-xs text-[var(--ink-0)]">
                        Dispensa por Licença
                      </strong>
                      <span className="text-xs text-[var(--ink-2)]">
                        Licença para o próximo semestre informada na Etapa 01. Caso deseje dispensa
                        das disciplinas obrigatórias, ative ao lado.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !dispensadoLicenca;
                        setDispensadoLicenca(next);
                        if (next) {
                          setDispensadoChefia(false);
                          setDisciplinasSel({});
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-semibold cursor-pointer ${
                        dispensadoLicenca
                          ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                          : 'bg-[var(--paper-1)] border-[var(--hairline)] text-[var(--ink-0)]'
                      }`}
                    >
                      <CalendarCheck className="w-3.5 h-3.5" />
                      <span>Dispensado por licença</span>
                    </button>
                  </div>
                )}

                {/* Dias Preferenciais */}
                <div
                  className={`rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 ${
                    estaDispensado ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  <span className="block text-xs font-semibold mb-2 text-[var(--ink-1)]">
                    Dias da semana preferenciais (opcional)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {DIAS_PREF_OPTS.map((dia) => {
                      const on = discDias.includes(dia);
                      return (
                        <button
                          key={dia}
                          type="button"
                          onClick={() => setDiscDias((prev) => toggleDayPref(prev, dia))}
                          className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                            on
                              ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                              : 'bg-[var(--paper-1)] border-[var(--hairline)] text-[var(--ink-1)]'
                          }`}
                        >
                          {dia}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Lista Alfabética com Segmented Turno */}
                <div
                  className={`divide-y divide-[var(--hairline)] rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] ${
                    estaDispensado ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  {disciplinasVisiveis.map((disc) => {
                    const checked = Object.prototype.hasOwnProperty.call(
                      disciplinasSel,
                      disc.codigo
                    );
                    const turnoVal = disciplinasSel[disc.codigo];
                    return (
                      <div
                        key={disc.codigo}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-[240px]">
                          <input
                            type="checkbox"
                            disabled={estaDispensado}
                            checked={checked}
                            onChange={(e) => {
                              const on = e.target.checked;
                              setDisciplinasSel((prev) => {
                                const next = { ...prev };
                                if (on) next[disc.codigo] = null;
                                else delete next[disc.codigo];
                                return next;
                              });
                            }}
                            className="w-4 h-4 accent-[var(--brand)] cursor-pointer"
                          />
                          <span className="text-xs text-[var(--ink-0)]">{disc.nome}</span>
                          <span className="font-mono-code text-[11px] text-[var(--ink-2)]">
                            {disc.codigo}
                          </span>
                        </label>
                        {checked && (
                          <div className="inline-flex flex-wrap gap-0.5 rounded-md border border-[var(--hairline)] bg-[var(--paper-2)] p-0.5">
                            {(
                              [
                                'Vespertino',
                                'Noturno',
                                'A critério da Comissão de Planejamento',
                              ] as const
                            ).map((t) => (
                              <button
                                key={t}
                                type="button"
                                onClick={() =>
                                  setDisciplinasSel((prev) => ({ ...prev, [disc.codigo]: t }))
                                }
                                className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                  turnoVal === t
                                    ? 'bg-[var(--brand)] text-white'
                                    : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
                                }`}
                              >
                                {t}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 03 INTERESSE EM OPTATIVAS */}
            <section
              id="panel-optativas"
              className={`rounded-xl border bg-[var(--paper-1)] overflow-hidden ${
                invalidPanel === 'optativas'
                  ? 'border-[#B03A3A] ring-2 ring-[#F9E5E5]'
                  : 'border-[var(--hairline)]'
              }`}
            >
              <div className="px-5 py-4 border-b border-[var(--hairline)] flex items-baseline gap-2.5">
                <span className="font-mono-code text-xs font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  03
                </span>
                <div>
                  <h2 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                    Interesse em Optativas
                  </h2>
                  <p className="text-xs text-[var(--ink-2)]">
                    Núcleo de fundamentação de interesse para ministrar disciplina optativa
                  </p>
                </div>
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <span className="block text-xs font-semibold mb-2">
                    Núcleo de Fundamentação (escolha única)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {OPT_NUCLEOS.map((nuc) => (
                      <button
                        key={nuc}
                        type="button"
                        onClick={() => {
                          setOptNucleo(nuc);
                          setOptConfirmed(false);
                        }}
                        className={`px-3 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                          optNucleo === nuc
                            ? 'bg-[var(--brand)] border-[var(--brand)] text-white font-semibold'
                            : 'bg-[var(--paper-0)] border-[var(--hairline)] text-[var(--ink-1)]'
                        }`}
                      >
                        {nuc}
                      </button>
                    ))}
                  </div>
                </div>

                {optNucleo === 'Outro (adicionar opção)' && (
                  <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-2)] p-3.5">
                    <label htmlFor="form-opt-outro" className="block text-xs font-semibold mb-1">
                      Especifique a opção
                    </label>
                    <input
                      id="form-opt-outro"
                      value={optOutro}
                      onChange={(e) => {
                        setOptOutro(e.target.value);
                        setOptConfirmed(false);
                      }}
                      placeholder="Descreva o núcleo/tema de interesse"
                      className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
                    />
                  </div>
                )}

                {optNucleo && optNucleo !== 'Não tenho interesse.' && (
                  <div className="space-y-3 rounded-lg border border-[var(--hairline)] bg-[var(--paper-2)] p-4">
                    <div>
                      <label htmlFor="form-opt-disc-select" className="block text-xs font-semibold mb-1">
                        Nome da Disciplina Optativa (Código — Nome ou Título Personalizado)
                      </label>
                      <select
                        id="form-opt-disc-select"
                        value={
                          optativasCatalogo.some((op) => op.nome === optDisciplina)
                            ? optDisciplina
                            : ''
                        }
                        onChange={(e) => {
                          if (!e.target.value) return;
                          setOptDisciplina(e.target.value);
                          setOptConfirmed(false);
                        }}
                        className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs mb-1.5"
                      >
                        <option value="">— Selecionar optativa do catálogo (Código — Nome) —</option>
                        {optativasCatalogo.map((op) => (
                          <option key={op.codigo} value={op.nome}>
                            {op.codigo} — {op.nome}
                          </option>
                        ))}
                      </select>
                      <input
                        id="form-opt-disc"
                        list="ssn-opt-catalog"
                        value={optDisciplina}
                        onChange={(e) => {
                          setOptDisciplina(e.target.value);
                          setOptConfirmed(false);
                        }}
                        placeholder="Ou digite o título da disciplina que deseja propor/ministrar"
                        className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
                      />
                      <datalist id="ssn-opt-catalog">
                        {optativasCatalogo.map((op) => (
                          <option key={op.codigo} value={op.nome}>
                            {op.codigo} — {op.nome}
                          </option>
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <span className="block text-xs font-semibold mb-1.5">Turno</span>
                      <div className="flex flex-wrap gap-1.5">
                        {OPT_TURNOS.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setOptTurno(t)}
                            className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                              optTurno === t
                                ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                                : 'bg-[var(--paper-1)] border-[var(--hairline)] text-[var(--ink-1)]'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-semibold mb-1.5">
                        Dias da semana preferenciais (opcional)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {DIAS_PREF_OPTS.map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setOptDias((prev) => toggleDayPref(prev, d))}
                            className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                              optDias.includes(d)
                                ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                                : 'bg-[var(--paper-1)] border-[var(--hairline)] text-[var(--ink-1)]'
                            }`}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[var(--hairline)] space-y-2">
                      <p className="text-[11px] text-[var(--ink-2)]">
                        Apresentado o interesse, o docente fica ciente de que vai para uma fila
                        originada em pedidos de semestres anteriores, relação entregue à Comissão
                        de Planejamento.
                      </p>
                      <button
                        type="button"
                        onClick={() => setOptConfirmed((v) => !v)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border text-xs font-semibold cursor-pointer ${
                          optConfirmed
                            ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                            : 'bg-[var(--paper-1)] border-[var(--hairline)] text-[var(--ink-0)]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{optConfirmed ? 'Confirmado' : 'Estou ciente e confirmo'}</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[var(--ink-2)]">
                    <strong>Fila de Optativas:</strong> O Departamento SSN e a Comissão de
                    Planejamento definem o quantitativo semestral de disciplinas optativas ofertadas
                    (previsão atual: <strong>{state.qtdOptativasPlanejada ?? 7} optativas</strong>).
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setFilaModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] text-xs font-semibold cursor-pointer"
                    >
                      <ListOrdered className="w-3.5 h-3.5" />
                      <span>Ver Fila &amp; Critérios</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadFilaTxt}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Baixar Resumo da Fila</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* 04 ORIENTAÇÃO */}
            <section
              id="panel-orientacao"
              className={`rounded-xl border bg-[var(--paper-1)] overflow-hidden ${
                invalidPanel === 'orientacao'
                  ? 'border-[#B03A3A] ring-2 ring-[#F9E5E5]'
                  : 'border-[var(--hairline)]'
              }`}
            >
              <div className="px-5 py-4 border-b border-[var(--hairline)] flex items-baseline gap-2.5">
                <span className="font-mono-code text-xs font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  04
                </span>
                <div>
                  <h2 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                    Possibilidades de Orientação e Temas de Interesse
                  </h2>
                  <p className="text-xs text-[var(--ink-2)]">
                    Panorama de orientação na graduação (TCC) e pós-graduação
                  </p>
                </div>
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <span className="block text-xs font-semibold mb-1.5">
                    Possibilidades de Orientação para o próximo período
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ORI_QTD.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setOriQtd(q)}
                        className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                          oriQtd === q
                            ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                            : 'bg-[var(--paper-0)] border-[var(--hairline)] text-[var(--ink-1)]'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                {oriQtd === 'Nenhum' && (
                  <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-2)] p-3.5">
                    <label htmlFor="form-ori-justif" className="block text-xs font-semibold mb-1">
                      Justifique
                    </label>
                    <textarea
                      id="form-ori-justif"
                      rows={2}
                      value={oriJustif}
                      onChange={(e) => setOriJustif(e.target.value)}
                      placeholder="Explique o motivo de não ter vagas de orientação no momento"
                      className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
                    />
                  </div>
                )}

                <div>
                  <span className="block text-xs font-semibold mb-1.5">
                    Quantidade de Orientandos de Graduação no período corrente
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ORI_ATUAL.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setOriAtual(q)}
                        className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                          oriAtual === q
                            ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                            : 'bg-[var(--paper-0)] border-[var(--hairline)] text-[var(--ink-1)]'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="form-temas-input" className="block text-xs font-semibold mb-1.5">
                    Temas de pesquisa disponíveis para orientação de alunos
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] p-2">
                    {temas.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1.5 rounded bg-[var(--brand-soft)] border border-[#C2D6C8] text-[#153827] px-2 py-1 text-xs font-semibold"
                      >
                        <span>{t}</span>
                        <button
                          type="button"
                          onClick={() => setTemas((prev) => prev.filter((x) => x !== t))}
                          aria-label={`Remover tema ${t}`}
                          className="opacity-70 hover:opacity-100 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    <input
                      id="form-temas-input"
                      value={temaInput}
                      onChange={(e) => setTemaInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitTemaInput();
                        }
                      }}
                      onBlur={() => commitTemaInput()}
                      placeholder="Ex.: Gênero, raça e classe"
                      className="flex-1 min-w-[160px] bg-transparent text-xs px-1 py-1 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => commitTemaInput()}
                      className="inline-flex items-center gap-1 rounded border border-[var(--hairline)] bg-[var(--paper-2)] px-2.5 py-1 text-[11px] font-semibold text-[#153827] dark:text-[var(--ink-0)] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Adicionar</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-[var(--ink-2)] mt-1">
                    Você pode digitar um ou mais temas (separados por Enter ou ponto e vírgula
                    <code>;</code>).
                  </p>
                </div>

                <div>
                  <span className="block text-xs font-semibold mb-1.5">
                    Quantidade de Orientandos de Pós-Graduação no período corrente
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ORI_ATUAL.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setOriPosAtual(q)}
                        className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                          oriPosAtual === q
                            ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                            : 'bg-[var(--paper-0)] border-[var(--hairline)] text-[var(--ink-1)]'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* 05 PROJETOS DE PESQUISA */}
            <section
              id="panel-pesquisa"
              className={`rounded-xl border bg-[var(--paper-1)] overflow-hidden ${
                invalidPanel === 'pesquisa'
                  ? 'border-[#B03A3A] ring-2 ring-[#F9E5E5]'
                  : 'border-[var(--hairline)]'
              }`}
            >
              <div className="px-5 py-4 border-b border-[var(--hairline)] flex items-baseline gap-2.5">
                <span className="font-mono-code text-xs font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  05
                </span>
                <div>
                  <h2 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                    Projetos de Pesquisa
                  </h2>
                  <p className="text-xs text-[var(--ink-2)]">
                    Núcleos/grupos que você integra, pesquisadores e linhas envolvidas
                  </p>
                </div>
              </div>
              <div className="p-5 space-y-4">
                {pesquisas.map((r, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                        Registro {i + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPesquisas((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        className="text-xs font-semibold text-[#B03A3A] hover:underline cursor-pointer"
                      >
                        Remover
                      </button>
                    </div>

                    <div>
                      <span className="block text-xs font-semibold mb-1.5">
                        Modalidade da Pesquisa
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['Grupo', 'Grupo / Núcleo de Pesquisa'],
                            ['Projeto Isolado', 'Projeto Isolado (individual ou inicial)'],
                          ] as const
                        ).map(([val, lbl]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              setPesquisas((prev) =>
                                prev.map((it, idx) =>
                                  idx === i ? { ...it, tipoPesquisa: val } : it
                                )
                              )
                            }
                            className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                              r.tipoPesquisa === val
                                ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                                : 'bg-[var(--paper-1)] border-[var(--hairline)] text-[var(--ink-1)]'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {r.tipoPesquisa === 'Projeto Isolado'
                          ? 'Título do Projeto Isolado'
                          : 'Núcleo / Grupo de Pesquisa'}
                      </label>
                      <input
                        value={r.nucleo}
                        onChange={(e) =>
                          setPesquisas((prev) =>
                            prev.map((it, idx) =>
                              idx === i ? { ...it, nucleo: e.target.value } : it
                            )
                          )
                        }
                        placeholder={
                          r.tipoPesquisa === 'Projeto Isolado'
                            ? 'Título do projeto individual ou inicial'
                            : 'Nome ou sigla do núcleo/grupo'
                        }
                        className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Pesquisadoras/es do SSN
                      </label>
                      {r.pesq.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {r.pesq.map((nome) => (
                            <span
                              key={nome}
                              className="inline-flex items-center gap-1 rounded bg-[var(--brand-soft)] border border-[#C2D6C8] text-[#153827] px-2 py-0.5 text-xs font-semibold"
                            >
                              {nome}
                              <button
                                type="button"
                                onClick={() =>
                                  setPesquisas((prev) =>
                                    prev.map((it, idx) =>
                                      idx === i
                                        ? { ...it, pesq: it.pesq.filter((x) => x !== nome) }
                                        : it
                                    )
                                  )
                                }
                                className="cursor-pointer"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <select
                        value=""
                        onChange={(e) => {
                          const v = e.target.value;
                          if (!v) return;
                          setPesquisas((prev) =>
                            prev.map((it, idx) =>
                              idx === i && !it.pesq.includes(v)
                                ? { ...it, pesq: [...it.pesq, v] }
                                : it
                            )
                          );
                        }}
                        className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
                      >
                        <option value="">+ Adicionar docente do SSN…</option>
                        {efetivosElegiveis.map((d) => (
                          <option key={d.id} value={d.nome}>
                            {d.nome}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-[var(--ink-2)] mt-1">
                        Você é incluído(a) automaticamente — não precisa se adicionar.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Pesquisadoras/es externos ao SSN (separe com ponto e vírgula)
                      </label>
                      <input
                        value={r.externos}
                        onChange={(e) =>
                          setPesquisas((prev) =>
                            prev.map((it, idx) =>
                              idx === i ? { ...it, externos: e.target.value } : it
                            )
                          )
                        }
                        placeholder="Ex.: Prof. Dr. Silva (USP); Dra. Joana (UFRJ)"
                        className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Linhas de Pesquisa
                      </label>
                      <textarea
                        rows={2}
                        value={r.linhas}
                        onChange={(e) =>
                          setPesquisas((prev) =>
                            prev.map((it, idx) =>
                              idx === i ? { ...it, linhas: e.target.value } : it
                            )
                          )
                        }
                        className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <span className="block text-xs font-semibold mb-1.5">
                          Possui bolsistas de graduação?
                        </span>
                        <div className="flex gap-1.5">
                          {(['Sim', 'Não'] as const).map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() =>
                                setPesquisas((prev) =>
                                  prev.map((it, idx) =>
                                    idx === i
                                      ? {
                                          ...it,
                                          possuiBolsistas: v,
                                          qtdBolsistas: v === 'Sim' ? it.qtdBolsistas : '',
                                          tipoBolsa: v === 'Sim' ? it.tipoBolsa : '',
                                          nomesBolsistas: v === 'Sim' ? it.nomesBolsistas : '',
                                        }
                                      : it
                                  )
                                )
                              }
                              className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                                r.possuiBolsistas === v
                                  ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                                  : 'bg-[var(--paper-1)] border-[var(--hairline)] text-[var(--ink-1)]'
                              }`}
                            >
                              {v}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="block text-xs font-semibold mb-1.5">
                          Existem alunos de graduação não-bolsistas?
                        </span>
                        <div className="flex gap-1.5">
                          {(['Sim', 'Não'] as const).map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() =>
                                setPesquisas((prev) =>
                                  prev.map((it, idx) =>
                                    idx === i
                                      ? {
                                          ...it,
                                          possuiNaoBolsistas: v,
                                          qtdNaoBolsistas:
                                            v === 'Sim' ? it.qtdNaoBolsistas : '',
                                        }
                                      : it
                                  )
                                )
                              }
                              className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                                r.possuiNaoBolsistas === v
                                  ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                                  : 'bg-[var(--paper-1)] border-[var(--hairline)] text-[var(--ink-1)]'
                              }`}
                            >
                              {v}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {r.possuiBolsistas === 'Sim' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] p-3">
                        <div>
                          <span className="block text-xs font-semibold mb-1">
                            Quantos bolsistas?
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {(['1', '2', '3 ou mais'] as const).map((q) => (
                              <button
                                key={q}
                                type="button"
                                onClick={() =>
                                  setPesquisas((prev) =>
                                    prev.map((it, idx) =>
                                      idx === i ? { ...it, qtdBolsistas: q } : it
                                    )
                                  )
                                }
                                className={`px-2.5 py-1 rounded border text-xs font-semibold cursor-pointer ${
                                  r.qtdBolsistas === q
                                    ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                                    : 'bg-[var(--paper-0)] border-[var(--hairline)]'
                                }`}
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            Tipo de bolsa (máx. 60)
                          </label>
                          <input
                            maxLength={60}
                            value={r.tipoBolsa}
                            onChange={(e) =>
                              setPesquisas((prev) =>
                                prev.map((it, idx) =>
                                  idx === i ? { ...it, tipoBolsa: e.target.value } : it
                                )
                              )
                            }
                            placeholder="PIBIC, PIBIT, FAPERJ..."
                            className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            Nomes dos bolsistas (até 20 separados por ;)
                          </label>
                          <input
                            value={r.nomesBolsistas}
                            onChange={(e) =>
                              setPesquisas((prev) =>
                                prev.map((it, idx) =>
                                  idx === i ? { ...it, nomesBolsistas: e.target.value } : it
                                )
                              )
                            }
                            placeholder="Maria Silva; João Pereira; ..."
                            className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    )}

                    {r.possuiNaoBolsistas === 'Sim' && (
                      <div className="rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] p-3">
                        <span className="block text-xs font-semibold mb-1">
                          Quantidade de alunos não-bolsistas
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {(['1', '2', '3 ou mais'] as const).map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() =>
                                setPesquisas((prev) =>
                                  prev.map((it, idx) =>
                                    idx === i ? { ...it, qtdNaoBolsistas: q } : it
                                  )
                                )
                              }
                              className={`px-3 py-1 rounded border text-xs font-semibold cursor-pointer ${
                                r.qtdNaoBolsistas === q
                                  ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                                  : 'bg-[var(--paper-0)] border-[var(--hairline)]'
                              }`}
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => setPesquisas((prev) => [...prev, createEmptyPesquisa()])}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-md border border-dashed border-[var(--hairline)] text-xs font-semibold text-[#153827] dark:text-[var(--accent-text)] hover:bg-[var(--brand-soft)] dark:hover:bg-[var(--brand-2)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {pesquisas.length ? 'Adicionar' : 'Informar'} Grupo ou Projeto Isolado
                  </span>
                </button>
              </div>
            </section>

            {/* 06 AÇÕES DE EXTENSÃO */}
            <section
              id="panel-extensao"
              className={`rounded-xl border bg-[var(--paper-1)] overflow-hidden ${
                invalidPanel === 'extensao'
                  ? 'border-[#B03A3A] ring-2 ring-[#F9E5E5]'
                  : 'border-[var(--hairline)]'
              }`}
            >
              <div className="px-5 py-4 border-b border-[var(--hairline)] flex items-baseline gap-2.5">
                <span className="font-mono-code text-xs font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  06
                </span>
                <div>
                  <h2 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                    Ações de Extensão
                  </h2>
                  <p className="text-xs text-[var(--ink-2)]">
                    Cursos, programas ou projetos de extensão que você coordena ou coparticipa
                  </p>
                </div>
              </div>
              <div className="p-5 space-y-4">
                {extensoes.map((ex, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                        Ação {i + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExtensoes((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        className="text-xs font-semibold text-[#B03A3A] hover:underline cursor-pointer"
                      >
                        Remover
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold mb-1">Tipo</label>
                        <select
                          value={ex.tipo}
                          onChange={(e) =>
                            setExtensoes((prev) =>
                              prev.map((it, idx) =>
                                idx === i
                                  ? {
                                      ...it,
                                      tipo: e.target.value as ExtensaoDraft['tipo'],
                                    }
                                  : it
                              )
                            )
                          }
                          className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
                        >
                          <option value="">Selecione...</option>
                          {TIPOS_EXT.map((tp) => (
                            <option key={tp} value={tp}>
                              {tp}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold mb-1">Título da Ação</label>
                        <input
                          value={ex.titulo}
                          onChange={(e) =>
                            setExtensoes((prev) =>
                              prev.map((it, idx) =>
                                idx === i ? { ...it, titulo: e.target.value } : it
                              )
                            )
                          }
                          className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Coordenação (docentes do SSN)
                      </label>
                      <div className="space-y-1.5">
                        {ex.coordenacao.map((cVal, cIdx) => (
                          <div key={cIdx} className="flex gap-1.5">
                            <select
                              value={cVal}
                              onChange={(e) =>
                                setExtensoes((prev) =>
                                  prev.map((it, idx) =>
                                    idx === i
                                      ? {
                                          ...it,
                                          coordenacao: it.coordenacao.map((v, k) =>
                                            k === cIdx ? e.target.value : v
                                          ),
                                        }
                                      : it
                                  )
                                )
                              }
                              className="flex-1 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
                            >
                              <option value="">Selecione...</option>
                              {efetivosElegiveis.map((d) => (
                                <option key={d.id} value={d.nome}>
                                  {d.nome}
                                </option>
                              ))}
                            </select>
                            {ex.coordenacao.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExtensoes((prev) =>
                                    prev.map((it, idx) =>
                                      idx === i
                                        ? {
                                            ...it,
                                            coordenacao: it.coordenacao.filter(
                                              (_, k) => k !== cIdx
                                            ),
                                          }
                                        : it
                                    )
                                  )
                                }
                                aria-label="Remover coordenador"
                                className="px-2.5 rounded border border-[var(--hairline)] bg-[var(--paper-1)] text-[#B03A3A] cursor-pointer"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExtensoes((prev) =>
                            prev.map((it, idx) =>
                              idx === i
                                ? { ...it, coordenacao: [...it.coordenacao, ''] }
                                : it
                            )
                          )
                        }
                        className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--hairline)] bg-[var(--paper-1)] text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Incluir mais docentes</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Docentes externos ao SSN (ponto e vírgula)
                        </label>
                        <input
                          value={ex.externos}
                          onChange={(e) =>
                            setExtensoes((prev) =>
                              prev.map((it, idx) =>
                                idx === i ? { ...it, externos: e.target.value } : it
                              )
                            )
                          }
                          placeholder="Ex.: Prof. Dr. Souza (UFRJ); Dra. Maria"
                          className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Período</label>
                        <input
                          value={ex.periodo}
                          onChange={(e) =>
                            setExtensoes((prev) =>
                              prev.map((it, idx) =>
                                idx === i ? { ...it, periodo: e.target.value } : it
                              )
                            )
                          }
                          className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                      <div>
                        <span className="block text-xs font-semibold mb-1.5">
                          Possui bolsistas de graduação?
                        </span>
                        <div className="flex gap-1.5">
                          {(['Sim', 'Não'] as const).map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() =>
                                setExtensoes((prev) =>
                                  prev.map((it, idx) =>
                                    idx === i
                                      ? {
                                          ...it,
                                          possuiBolsistas: v,
                                          tipoBolsa: v === 'Sim' ? it.tipoBolsa : '',
                                        }
                                      : it
                                  )
                                )
                              }
                              className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                                ex.possuiBolsistas === v
                                  ? 'bg-[var(--brand)] border-[var(--brand)] text-white'
                                  : 'bg-[var(--paper-1)] border-[var(--hairline)] text-[var(--ink-1)]'
                              }`}
                            >
                              {v}
                            </button>
                          ))}
                        </div>
                      </div>
                      {ex.possuiBolsistas === 'Sim' && (
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            Qual tipo de bolsa? (máx. 60)
                          </label>
                          <input
                            maxLength={60}
                            value={ex.tipoBolsa}
                            onChange={(e) =>
                              setExtensoes((prev) =>
                                prev.map((it, idx) =>
                                  idx === i ? { ...it, tipoBolsa: e.target.value } : it
                                )
                              )
                            }
                            placeholder="Ex.: PROEX, PIBEX..."
                            className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-1.5 text-xs"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    setExtensoes((prev) => [...prev, createEmptyExtensao(semestre)])
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-md border border-dashed border-[var(--hairline)] text-xs font-semibold text-[#153827] dark:text-[var(--accent-text)] hover:bg-[var(--brand-soft)] dark:hover:bg-[var(--brand-2)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar ação de extensão</span>
                </button>
              </div>
            </section>

            {/* 07 PROGRAMAÇÃO DE LICENÇA (oculto em .2) */}
            {!isSegundoSemestre && (
              <section
                id="panel-licenca"
                className={`rounded-xl border bg-[var(--paper-1)] overflow-hidden ${
                  invalidPanel === 'licenca'
                    ? 'border-[#B03A3A] ring-2 ring-[#F9E5E5]'
                    : 'border-[var(--hairline)]'
                }`}
              >
                <div className="px-5 py-4 border-b border-[var(--hairline)] flex items-baseline gap-2.5">
                  <span className="font-mono-code text-xs font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                    07
                  </span>
                  <div>
                    <h2 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                      Programação de Licença
                    </h2>
                    <p className="text-xs text-[var(--ink-2)]">
                      Solicitação de licença para o ano de <strong>{licYear}</strong>
                    </p>
                  </div>
                </div>
                <div className="p-5 space-y-3">
                  <p className="text-xs text-[var(--ink-2)]">
                    Marque a opção que melhor se aplica ao seu planejamento de licença para{' '}
                    <strong>{licYear}</strong>.
                  </p>
                  <div className="space-y-1.5">
                    {licOptions.map((op) => (
                      <button
                        key={op}
                        type="button"
                        onClick={() => {
                          setLicencaResp(op);
                          if (op !== 'Outro') setLicencaOutro('');
                        }}
                        className={`w-full text-left px-3.5 py-2.5 rounded-md border text-xs font-medium cursor-pointer ${
                          licencaResp === op
                            ? 'bg-[var(--brand)] border-[var(--brand)] text-white font-semibold'
                            : 'bg-[var(--paper-0)] border-[var(--hairline)] text-[var(--ink-1)]'
                        }`}
                      >
                        {op}
                      </button>
                    ))}
                  </div>
                  {licencaResp === 'Outro' && (
                    <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-2)] p-3.5">
                      <label htmlFor="form-lic-outro" className="block text-xs font-semibold mb-1">
                        Especifique (máximo 20 caracteres)
                      </label>
                      <input
                        id="form-lic-outro"
                        maxLength={20}
                        value={licencaOutro}
                        onChange={(e) => setLicencaOutro(e.target.value)}
                        placeholder="Resposta curta"
                        className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] px-3 py-2 text-xs"
                      />
                      <span className="text-[11px] text-[var(--ink-2)]">
                        Limite de 20 caracteres. {licencaOutro.length}/20
                      </span>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* 08 (ou 07 em .2) SUGESTÕES */}
            <section
              id="panel-sugestoes"
              className="rounded-xl border border-[var(--hairline)] bg-[var(--paper-1)] overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[var(--hairline)] flex items-baseline gap-2.5">
                <span className="font-mono-code text-xs font-semibold text-[var(--accent-text)] dark:text-[var(--accent-text)]">
                  {isSegundoSemestre ? '07' : '08'}
                </span>
                <div>
                  <h2 className="font-serif-editorial text-base font-semibold text-[var(--ink-0)]">
                    Sugestões
                  </h2>
                  <p className="text-xs text-[var(--ink-2)]">
                    Espaço para sugestões ou informações importantes para o planejamento
                  </p>
                </div>
              </div>
              <div className="p-5">
                <textarea
                  rows={4}
                  value={sugestoesTxt}
                  onChange={(e) => setSugestoesTxt(e.target.value)}
                  placeholder="Escreva aqui suas sugestões ou outras informações relevantes..."
                  className="w-full rounded-md border border-[var(--hairline)] bg-[var(--paper-0)] px-3 py-2 text-xs"
                />
              </div>
            </section>

            {/* Banner inferior de validação de e-mail e semestre confirmado */}
            {(lateSubmission ||
              (!dualEmailStatus.valid && (reviewedOnce || Boolean(email.trim() && emailPessoal.trim())))) && (
              <div
                id="form-bottom-warning-banner"
                role="status"
                className="rounded-xl border border-amber-400 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-950 dark:text-amber-100 space-y-1.5"
              >
                <div className="font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
                  <span>Aviso de Conferência antes do Envio ({semestre})</span>
                </div>
                {lateSubmission && (
                  <p>
                    <strong>Semestre já confirmado:</strong> o planejamento {semestre} consta como
                    confirmado na Grade. Este envio será registrado como{' '}
                    <span className="font-mono-code font-semibold">formulário-tardio</span> para análise
                    da Comissão, sem alterar alocações já confirmadas.
                  </p>
                )}
                {!dualEmailStatus.valid && (
                  <ul className="list-disc pl-5 space-y-0.5">
                    {dualEmailStatus.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Barra de ações do formulário */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleArmClear}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border text-xs font-semibold cursor-pointer ${
                    clearArmed
                      ? 'bg-[#B03A3A] border-[#B03A3A] text-white'
                      : 'bg-[var(--paper-1)] border-[var(--hairline)] text-[var(--ink-1)]'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{clearArmed ? 'Confirmar limpeza?' : 'Apagar respostas'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    executeElementPrint(
                      'ssn-form-print-area',
                      `Respostas — Planejamento ${semestre}`,
                      'portrait'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] text-xs font-semibold text-[var(--ink-1)] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir / PDF das respostas</span>
                </button>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[var(--brand)] hover:bg-[var(--brand-2)] text-white text-xs font-semibold cursor-pointer"
              >
                <ListChecks className="w-4 h-4" />
                <span>Revisar e enviar</span>
              </button>
            </div>
          </form>
        </main>
      </div>

      {/* Área Oculta A4 para Impressão das Respostas / Comprovante */}
      <div id="ssn-form-print-area" className="hidden print:block p-6 bg-white text-black space-y-4">
        <div className="ssn-pp-head">
          <h2>Respostas do Planejamento Docente — SSN/UFF · {semestre}</h2>
          <p>Departamento de Serviço Social de Niterói · Escola de Serviço Social</p>
        </div>
        <div className="border border-slate-300 rounded p-3 text-xs space-y-1">
          <div>
            <strong>Docente:</strong> {resolvedDocenteName || '—'} ·{' '}
            <strong>E-mail institucional:</strong> {email || '—'} ·{' '}
            <strong>E-mail pessoal:</strong> {emailPessoal || '—'}
          </div>
          <div>
            <strong>Nível:</strong> {nivel || '—'} · <strong>CRESS-RJ:</strong> {cress || '—'} ·{' '}
            <strong>Cargo/Chefia:</strong> {cargo || '—'}
            {cargoFuncao ? ` — ${cargoFuncao}` : ''}
            {cargoOutro ? ` — ${cargoOutro}` : ''}
          </div>
          <div>
            <strong>Licença no próximo semestre:</strong> {licencaProxSem || '—'} ·{' '}
            <strong>Situação Disciplinas:</strong>{' '}
            {estaDispensado
              ? `Dispensado (${motivoDispensa})`
              : `${Object.keys(disciplinasSel).length} disciplina(s)`}
          </div>
        </div>
        {!estaDispensado && Object.keys(disciplinasSel).length > 0 && (
          <table className="ssn-pp">
            <thead>
              <tr>
                <th>Código</th>
                <th>Disciplina</th>
                <th>Turno</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(disciplinasSel).map(([cod, turno]) => {
                const found = disciplinasVisiveis.find((d) => d.codigo === cod);
                return (
                  <tr key={cod}>
                    <td>{cod}</td>
                    <td>{found?.nome || cod}</td>
                    <td>{turno || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <div className="border border-slate-300 rounded p-3 text-xs space-y-1">
          <div>
            <strong>Optativas:</strong> {optNucleo || '—'}
            {optDisciplina ? ` · ${optDisciplina} (${optTurno || '—'})` : ''}
          </div>
          <div>
            <strong>Orientação:</strong> Vagas: {oriQtd || '—'} · Graduação: {oriAtual || '—'} ·
            Pós-Grad.: {oriPosAtual || '—'} · Temas: {temas.join('; ') || '—'}
          </div>
          {!isSegundoSemestre && (
            <div>
              <strong>Programação de Licença ({licYear}):</strong> {licencaResp || '—'}
              {licencaOutro ? ` (${licencaOutro})` : ''}
            </div>
          )}
          <div>
            <strong>Sugestões:</strong> {sugestoesTxt || '—'}
          </div>
        </div>
      </div>

      {/* Modal de Revisão ("Confira suas respostas") */}
      {reviewModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
        >
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-[var(--hairline)] border-t-[3px] border-t-[#B6860E] bg-[var(--paper-1)] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--hairline)] flex items-start justify-between gap-3">
              <div>
                <h3
                  id="review-modal-title"
                  className="font-serif-editorial text-lg font-semibold flex items-center gap-2"
                >
                  <ClipboardCheck className="w-5 h-5 text-[var(--accent-text)]" />
                  <span>Confira suas respostas</span>
                </h3>
                <p className="text-xs text-[var(--ink-2)] mt-0.5">
                  Revise as informações abaixo antes de enviar. Você pode voltar e ajustar qualquer
                  bloco.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                className="p-1.5 rounded hover:bg-[var(--paper-2)] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 text-xs">
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 space-y-1">
                <div className="font-bold uppercase tracking-wider text-[11px] text-[#153827] dark:text-[var(--accent-text)] border-b border-[var(--hairline)] pb-1">
                  Identificação
                </div>
                <div>
                  <strong>Nome:</strong> {resolvedDocenteName} ·{' '}
                  <strong>E-mail institucional:</strong> {email} ·{' '}
                  <strong>E-mail pessoal:</strong> {emailPessoal || '—'}
                </div>
                {(lateSubmission || !dualEmailStatus.valid) && (
                  <div className="mt-1.5 rounded border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900 space-y-0.5">
                    {lateSubmission && (
                      <div>
                        • <strong>Formulário tardio:</strong> semestre {semestre} já confirmado (alerta
                        será enviado à Comissão sem alterar a Grade manual).
                      </div>
                    )}
                    {!dualEmailStatus.valid && (
                      <div>
                        • <strong>Conferência de e-mail:</strong> {dualEmailStatus.irregularidadeEmail}
                      </div>
                    )}
                  </div>
                )}
                <div>
                  <strong>Nível:</strong> {nivel} · <strong>Cargo:</strong> {cargo}
                  {cargoFuncao ? ` — ${cargoFuncao}` : ''}
                  {cargoOutro ? ` — ${cargoOutro}` : ''}
                </div>
                <div>
                  <strong>Licença próximo semestre:</strong> {licencaProxSem}
                </div>
              </div>

              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 space-y-1.5">
                <div className="font-bold uppercase tracking-wider text-[11px] text-[#153827] dark:text-[var(--accent-text)] border-b border-[var(--hairline)] pb-1">
                  Disciplinas da Graduação (
                  {estaDispensado ? 'Dispensado' : Object.keys(disciplinasSel).length})
                </div>
                {estaDispensado ? (
                  <p className="font-semibold text-[#153827] dark:text-[var(--accent-text)]">
                    Dispensado(a) por {motivoDispensa === 'licenca' ? 'licença' : 'cargo de chefia'}.
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {Object.entries(disciplinasSel).map(([cod, turno]) => {
                      const found = disciplinasVisiveis.find((d) => d.codigo === cod);
                      return (
                        <li key={cod}>
                          <span className="font-mono-code font-semibold">{cod}</span> ·{' '}
                          {found?.nome || cod} — <strong>{turno}</strong>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 space-y-1">
                <div className="font-bold uppercase tracking-wider text-[11px] text-[#153827] dark:text-[var(--accent-text)] border-b border-[var(--hairline)] pb-1">
                  Optativas &amp; Orientação
                </div>
                <div>
                  <strong>Optativas:</strong> {optNucleo}
                  {optDisciplina ? ` · ${optDisciplina} (${optTurno})` : ''}
                </div>
                <div>
                  <strong>Orientação:</strong> {oriQtd || '—'} vagas · Grad.: {oriAtual || '—'} ·
                  Pós: {oriPosAtual || '—'}
                  {temas.length > 0 ? ` · Temas: ${temas.join('; ')}` : ''}
                </div>
              </div>

              {!isSegundoSemestre && (
                <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5">
                  <strong>Programação de Licença ({licYear}):</strong> {licencaResp}
                  {licencaOutro ? ` — ${licencaOutro}` : ''}
                </div>
              )}

              {sugestoesTxt.trim() && (
                <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5">
                  <strong>Sugestões:</strong> {sugestoesTxt}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[var(--hairline)] bg-[var(--paper-2)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                className="px-4 py-2 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] text-xs font-semibold cursor-pointer"
              >
                Voltar e editar
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmission}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[var(--brand)] text-white text-xs font-semibold hover:bg-[var(--brand-2)] cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Confirmar envio</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Manual de Instruções (PDF) */}
      {manualModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manual-form-title"
        >
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-[var(--hairline)] border-t-[3px] border-t-[#B6860E] bg-[var(--paper-1)] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--hairline)] flex items-start justify-between gap-3">
              <div>
                <h3 id="manual-form-title" className="font-serif-editorial text-lg font-semibold">
                  Manual de Instruções do Formulário
                </h3>
                <p className="text-xs text-[var(--ink-2)]">
                  Guia rápido das {stepsOrder.length} etapas para consulta ou impressão em PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="p-1.5 rounded hover:bg-[var(--paper-2)] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div id="ssn-form-manual-print" className="p-5 overflow-y-auto space-y-3 text-xs">
              <div className="rounded-lg bg-[var(--brand-2)] text-white p-4 border-b-[3px] border-[#B6860E]">
                <div className="text-[10px] uppercase tracking-wider text-[#DFC67A] font-bold">
                  Universidade Federal Fluminense · Escola de Serviço Social · SSN
                </div>
                <h4 className="font-serif-editorial text-base font-semibold mt-1">
                  Manual de Instruções — Formulário de Planejamento Docente ({semestre})
                </h4>
              </div>
              <div className="rounded-lg border border-[#C2D6C8] bg-[var(--brand-soft)] text-[#153827] p-3">
                <strong>Antes de começar:</strong> Tenha em mãos seu e-mail institucional (@uff.br
                ou @id.uff.br), número SIAPE (se substituto/novo docente), ao menos 4 disciplinas
                obrigatórias (salvo dispensa por cargo ou licença) e dados de pesquisa/extensão.
              </div>
              <div className="space-y-2">
                <div className="font-bold border-b-2 border-[var(--brand)] pb-1">1. Identificação</div>
                <p>
                  Informe e-mail @uff.br/@id.uff.br, selecione seu nome, nível e informe cargo de
                  administração/chefia e previsão de licença no próximo semestre.
                </p>
                <div className="font-bold border-b-2 border-[var(--brand)] pb-1">
                  2. Disciplinas da Graduação
                </div>
                <p>
                  Marque ao menos 4 disciplinas diferentes e escolha o turno (Vespertino, Noturno ou
                  A critério da Comissão de Planejamento), ou acione Dispensa por Cargo de Chefia /
                  Dispensa por Licença. Orientações de TCC e optativas são ocultadas desta lista.
                </p>
                <div className="font-bold border-b-2 border-[var(--brand)] pb-1">
                  3. Optativas &amp; 4. Orientação
                </div>
                <p>
                  Em Optativas, consulte a Fila &amp; Critérios SSN e confirme ciência caso informe
                  interesse. Em Orientação, informe vagas, orientandos atuais e temas de pesquisa.
                </p>
                <div className="font-bold border-b-2 border-[var(--brand)] pb-1">
                  {isSegundoSemestre
                    ? '5. Pesquisa, 6. Extensão & 7. Sugestões'
                    : '5. Pesquisa, 6. Extensão, 7. Licença & 8. Sugestões'}
                </div>
                <p>
                  Registre grupos/projetos de pesquisa, ações de extensão e sugestões.{' '}
                  {isSegundoSemestre
                    ? 'Em semestres .2, a etapa Programação de Licença é ocultada automaticamente.'
                    : `Em semestres .1, informe a programação de licença para ${licYear}.`}
                </p>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-[var(--hairline)] bg-[var(--paper-2)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="px-4 py-2 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] text-xs font-semibold cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() =>
                  executeElementPrint(
                    'ssn-form-manual-print',
                    `Manual de Instruções — Formulário SSN (${semestre})`,
                    'portrait'
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[var(--brand)] text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir / Salvar como PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Fila de Optativas & Critérios */}
      {filaModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fila-opt-title"
        >
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-[var(--hairline)] border-t-[3px] border-t-[#B6860E] bg-[var(--paper-1)] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--hairline)] flex items-start justify-between gap-3">
              <div>
                <h3 id="fila-opt-title" className="font-serif-editorial text-lg font-semibold">
                  Fila de Optativas &amp; Critérios SSN
                </h3>
                <p className="text-xs text-[var(--ink-2)] mt-0.5">
                  {minhaPosicaoFila
                    ? `Sua posição registrada na Fila de Optativas: #${minhaPosicaoFila.ordem} (${
                        minhaPosicaoFila.historicoPrioridade || minhaPosicaoFila.status
                      }).`
                    : 'Consulta transparente ao posicionamento e critérios definidos pelo Departamento SSN e Comissão de Planejamento.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFilaModalOpen(false)}
                className="p-1.5 rounded hover:bg-[var(--paper-2)] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] p-3.5 space-y-1.5">
                <div className="font-bold uppercase tracking-wider text-[11px] text-[#153827] dark:text-[var(--accent-text)]">
                  Critérios Ativos ({(state.criteriosOptativas || []).filter((c) => c.ativo).length})
                </div>
                {(state.criteriosOptativas || [])
                  .filter((c) => c.ativo)
                  .map((c) => (
                    <div key={c.id} className="border-t border-[var(--hairline)] pt-1.5">
                      <span className="font-mono-code font-semibold text-[#153827] dark:text-[var(--accent-text)]">
                        [{c.codigo}]
                      </span>{' '}
                      <strong>{c.titulo}:</strong> {c.descricao}
                    </div>
                  ))}
              </div>
              <div className="rounded-lg border border-[var(--hairline)] bg-[var(--paper-0)] overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[var(--paper-2)] font-bold uppercase tracking-wider text-[11px] text-[#153827] dark:text-[var(--accent-text)] flex items-center justify-between">
                  <span>Posicionamento Atual na Fila ({state.filaOptativas.length} docentes)</span>
                  <span>Previsão: {state.qtdOptativasPlanejada ?? 7} vagas no semestre</span>
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[var(--paper-2)] text-[var(--ink-2)]">
                      <th className="p-2">#</th>
                      <th className="p-2">Docente</th>
                      <th className="p-2">Histórico / Prioridade</th>
                      <th className="p-2">Observação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.filaOptativas.map((f) => {
                      const isMe = minhaPosicaoFila?.id === f.id;
                      const dentro = f.ordem <= (state.qtdOptativasPlanejada ?? 7);
                      return (
                        <tr
                          key={f.id}
                          className={`border-t border-[var(--hairline)] ${
                            isMe
                              ? 'bg-[var(--brand-soft)] dark:bg-[var(--brand-2)] font-semibold'
                              : dentro
                              ? 'bg-[var(--gold-soft)]/40 dark:bg-[#2F2508]/30'
                              : ''
                          }`}
                        >
                          <td className="p-2 font-mono-code">
                            {f.ordem}
                            {dentro ? ' ★' : ''}
                          </td>
                          <td className="p-2">
                            {f.docenteNome}
                            {isMe ? ' (Você)' : ''}
                          </td>
                          <td className="p-2">{f.historicoPrioridade || f.status}</td>
                          <td className="p-2">{f.observacao || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-[var(--hairline)] bg-[var(--paper-2)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFilaModalOpen(false)}
                className="px-4 py-2 rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] text-xs font-semibold cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={handleDownloadFilaTxt}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[var(--brand)] text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar Resumo (TXT)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
