export interface PesquisaDraft {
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

export interface ExtensaoDraft {
  tipo: '' | 'Curso' | 'Programa' | 'Projeto';
  titulo: string;
  coordenacao: string[];
  externos: string;
  periodo: string;
  possuiBolsistas: '' | 'Sim' | 'Não';
  tipoBolsa: string;
}

export const NIVEL_OPTIONS = [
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

export const CARGO_OPTIONS = [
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

export const CARGOS_PRO_REITORIA = [
  'Na Proad (Administração)',
  'Na Proaes (Assuntos Estudantis)',
  'Na Proex (Extensão)',
  'Na Progepe (Gestão de Pessoas)',
  'Na Prograd (Graduação)',
  'Na Proppi (Pesquisa, Pós-graduação e Inovação)',
  'Na Proplan (Planejamento)',
];

export const CARGOS_COM_ESPECIFICACAO = [
  'Na Reitoria (Eleito ou Indicado para...)',
  'Outro Cargo UFF limitante de hora em Sala de Aula',
];

export const CARGO_FUNCAO_OPTIONS = [
  'Pró-Reitor(a)',
  'Pró-Reitor(a) adjunto(a)',
  'Coordenador(a)',
  'Secretária(o) Administrativa(o)',
];

export const DIAS_PREF_OPTS = [
  'Seg',
  'Ter',
  'Qua',
  'Qui',
  'Sex',
  'A critério da Comissão de Planejamento',
] as const;

export const CRITERIO_COMISSAO_LBL = 'A critério da Comissão de Planejamento';

export const OPT_NUCLEOS = [
  'Não tenho interesse.',
  'Vida Social e Formação Social Brasileira.',
  'Políticas Sociais e Serviço Social.',
  'Serviço Social, geração e classes sociais.',
  'Fundamentos do Serviço Social.',
  'Outro (adicionar opção)',
];

export const OPT_TURNOS = [
  'Vespertino',
  'Noturno',
  'A critério da Comissão de Planejamento',
] as const;

export const ORI_QTD = ['Nenhum', '1', '2', '3'] as const;
export const ORI_ATUAL = ['Nenhum', '1', '2', '3', '4', '5', 'Mais de 5'] as const;
export const TIPOS_EXT: Array<'Curso' | 'Programa' | 'Projeto'> = ['Curso', 'Programa', 'Projeto'];

export const createEmptyPesquisa = (): PesquisaDraft => ({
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

export const createEmptyExtensao = (periodo: string): ExtensaoDraft => ({
  tipo: '',
  titulo: '',
  coordenacao: [''],
  externos: '',
  periodo,
  possuiBolsistas: '',
  tipoBolsa: '',
});

export function emailInstitucionalValido(em: string): boolean {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return false;
  const dom = em.split('@')[1].toLowerCase();
  return ['uff.br', 'id.uff.br'].some(
    (d) => dom === d || dom.slice(-(d.length + 1)) === `.${d}`
  );
}

export function mapQtdBolsista(q: '' | '1' | '2' | '3 ou mais'): '0' | '1' | '2' | '3+' {
  if (q === '1') return '1';
  if (q === '2') return '2';
  if (q === '3 ou mais') return '3+';
  return '0';
}

export function parseOrientandosCount(val: string): number {
  if (!val || val === 'Nenhum') return 0;
  if (val === 'Mais de 5') return 6;
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}
