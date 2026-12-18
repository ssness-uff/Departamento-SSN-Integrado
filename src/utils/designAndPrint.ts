import type { UnifiedOperationsState } from '../domain/types';

export type DesignVariantId = 'botanico' | 'papel' | 'grade';

export interface DesignVariantMeta {
  id: DesignVariantId;
  code: 'A' | 'B' | 'C';
  name: string;
  shortName: string;
  tagline: string;
  reference: string;
  swatches: [string, string, string];
}

export const DESIGN_VARIANTS: DesignVariantMeta[] = [
  {
    id: 'botanico',
    code: 'A',
    name: 'Botânico UFF',
    shortName: 'Botânico',
    tagline: 'Verde institucional sereno e ouro discreto em totais',
    reference: 'Campus UFF · Caderno de gestão',
    swatches: ['#15381A', '#245A1F', '#F3F6F1'],
  },
  {
    id: 'papel',
    code: 'B',
    name: 'Papel Oficial',
    shortName: 'Papel',
    tagline: 'Autoridade de dossiê, arquivo e despacho universitário',
    reference: 'Livros-ata · Imprensa institucional',
    swatches: ['#222D28', '#8C6D1F', '#FAF9F6'],
  },
  {
    id: 'grade',
    code: 'C',
    name: 'Grade Técnica',
    shortName: 'Grade',
    tagline: 'Linhas finas neutras e alta densidade tabular',
    reference: 'Planilhas e quadros de horários',
    swatches: ['#1F5137', '#334155', '#F7F8FA'],
  },
];

export const DESIGN_VARIANT_STORAGE_KEY = 'ssn_design_variant_v1';

export function isValidDesignVariant(raw: unknown): raw is DesignVariantId {
  return raw === 'botanico' || raw === 'papel' || raw === 'grade';
}

export function resolveDesignVariant(raw: unknown): DesignVariantId {
  return isValidDesignVariant(raw) ? raw : 'botanico';
}

export type PrintScope = 'atual' | 'selecionados' | 'filtrados';
export type PrintPaperSize = 'A4' | 'Letter';
export type PrintOrientation = 'portrait' | 'landscape';
export type PrintMarginPreset = 'compacta' | 'padrao' | 'ampla';
export type PrintColorMode = 'color' | 'grayscale';

export interface FlexiblePrintSettings {
  paperSize: PrintPaperSize;
  orientation: PrintOrientation;
  margin: PrintMarginPreset;
  scalePct: number;
  colorMode: PrintColorMode;
  repeatHeaders: boolean;
  includeHeader: boolean;
  includeFooter: boolean;
  scope: PrintScope;
  sortBy: 'padrao' | 'alfabetica' | 'recente';
}

export interface PrintPreset {
  id: string;
  label: string;
  description: string;
  settings: FlexiblePrintSettings;
  isBuiltin?: boolean;
}

export const DEFAULT_PRINT_SETTINGS: FlexiblePrintSettings = {
  paperSize: 'A4',
  orientation: 'portrait',
  margin: 'padrao',
  scalePct: 100,
  colorMode: 'color',
  repeatHeaders: true,
  includeHeader: false,
  includeFooter: true,
  scope: 'filtrados',
  sortBy: 'padrao',
};

export const BUILTIN_PRINT_PRESETS: PrintPreset[] = [
  {
    id: 'oficial-a4',
    label: 'Oficial A4',
    description: 'Retrato colorido, margens padrão (12mm)',
    isBuiltin: true,
    settings: { ...DEFAULT_PRINT_SETTINGS },
  },
  {
    id: 'economico-pb',
    label: 'Econômico P&B',
    description: 'Tons de cinza, margem compacta (8mm), escala 90%',
    isBuiltin: true,
    settings: {
      ...DEFAULT_PRINT_SETTINGS,
      margin: 'compacta',
      scalePct: 90,
      colorMode: 'grayscale',
    },
  },
  {
    id: 'grade-larga',
    label: 'Anexo Paisagem',
    description: 'A4 paisagem, escala 92% para tabelas largas',
    isBuiltin: true,
    settings: {
      ...DEFAULT_PRINT_SETTINGS,
      orientation: 'landscape',
      margin: 'compacta',
      scalePct: 92,
    },
  },
  {
    id: 'ata-leitura',
    label: 'Leitura Ampla',
    description: 'Margens generosas (18mm) para revisão e assinatura',
    isBuiltin: true,
    settings: {
      ...DEFAULT_PRINT_SETTINGS,
      margin: 'ampla',
      scalePct: 100,
    },
  },
];

export const PRINT_MARGIN_MM: Record<PrintMarginPreset, string> = {
  compacta: '8mm',
  padrao: '12mm',
  ampla: '18mm',
};

export function clampPrintScale(raw: number): number {
  if (!Number.isFinite(raw)) return 100;
  return Math.max(70, Math.min(115, Math.round(raw)));
}

export function normalizePrintSettings(
  partial?: Partial<FlexiblePrintSettings>
): FlexiblePrintSettings {
  return {
    paperSize: partial?.paperSize === 'Letter' ? 'Letter' : 'A4',
    orientation: partial?.orientation === 'landscape' ? 'landscape' : 'portrait',
    margin:
      partial?.margin === 'compacta' || partial?.margin === 'ampla'
        ? partial.margin
        : 'padrao',
    scalePct: clampPrintScale(partial?.scalePct ?? 100),
    colorMode: partial?.colorMode === 'grayscale' ? 'grayscale' : 'color',
    repeatHeaders: partial?.repeatHeaders !== false,
    includeHeader: Boolean(partial?.includeHeader),
    includeFooter: partial?.includeFooter !== false,
    scope:
      partial?.scope === 'atual' || partial?.scope === 'selecionados'
        ? partial.scope
        : 'filtrados',
    sortBy:
      partial?.sortBy === 'alfabetica' || partial?.sortBy === 'recente'
        ? partial.sortBy
        : 'padrao',
  };
}

export const PRINT_PRESETS_STORAGE_KEY = 'ssn_print_presets_v1';

export function loadSavedPrintPresets(): PrintPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PRINT_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is PrintPreset =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.label === 'string' &&
          Boolean(item.settings)
      )
      .slice(0, 12)
      .map((item) => ({
        id: item.id.slice(0, 48),
        label: item.label.trim().slice(0, 40) || 'Preset salvo',
        description:
          typeof item.description === 'string' ? item.description.slice(0, 90) : 'Configuração personalizada',
        settings: normalizePrintSettings(item.settings),
        isBuiltin: false,
      }));
  } catch {
    return [];
  }
}

export function saveCustomPrintPreset(label: string, settings: FlexiblePrintSettings): PrintPreset[] {
  const existing = loadSavedPrintPresets();
  const cleanLabel = label.trim().slice(0, 40) || 'Configuração salva';
  const normalized = normalizePrintSettings(settings);
  const preset: PrintPreset = {
    id: `custom-${Date.now()}`,
    label: cleanLabel,
    description: `${normalized.paperSize} ${normalized.orientation === 'landscape' ? 'paisagem' : 'retrato'} · ${normalized.scalePct}% · ${normalized.colorMode === 'grayscale' ? 'P&B' : 'Cor'}`,
    settings: normalized,
    isBuiltin: false,
  };
  const next = [preset, ...existing.filter((p) => p.label.toLowerCase() !== cleanLabel.toLowerCase())].slice(0, 8);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PRINT_PRESETS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignora erro de cota localStorage sem interromper a impressão
    }
  }
  return next;
}

export interface OverviewBarPoint {
  label: string;
  planejado: number;
  executado: number;
  detalhe: string;
}

/**
 * Deriva a série do gráfico do Painel & Fluxos diretamente do estado operacional real
 * (sem valores fixos/hardcoded), mantendo custo zero e atualização instantânea.
 */
export function computeOverviewBarSeries(
  state: UnifiedOperationsState,
  horizon: 'semestral' | 'anual'
): OverviewBarPoint[] {
  const semAtivo = state.semestreAtivo;

  if (horizon === 'semestral') {
    const gradeSem = state.alocacoesGrade.filter((a) => a.semestre === semAtivo);
    const gradeComDocente = gradeSem.filter(
      (a) => Boolean(a.docenteId) && a.docenteId !== 'SEM_DOCENTE'
    );
    const ementasSem = state.ementas.filter((e) => e.semestre === semAtivo);
    const ementasOk = ementasSem.filter((e) => e.enviou === 'Sim' && e.modelo === 'Sim');
    const checklistsDone = state.checklists.filter((c) => c.concluido).length;
    const seiDone = state.sei.filter((s) => s.situacao === 'Concluído' || s.arquivado).length;
    const docentesEfetivosAtivos = state.docentes.filter((d) => d.ativo).length;
    const formSem = state.respostasFormulario.filter((r) => r.semestre === semAtivo).length;
    const scdpDone = state.scdp.filter((p) => {
      const st = (p.status || '').toLowerCase();
      return st.includes('conclu') || st.includes('arquiv') || st.includes('prest');
    }).length;
    const dtsList = state.dtsPublicacoes ?? [];
    const dtsPub = dtsList.filter((d) => d.controle === 'PUBLICADA' || d.controle === 'ENVIADA').length;

    return [
      {
        label: 'Grade',
        planejado: gradeSem.length,
        executado: gradeComDocente.length,
        detalhe: `${gradeComDocente.length} de ${gradeSem.length} turmas com docente`,
      },
      {
        label: 'Mapa',
        planejado: docentesEfetivosAtivos,
        executado: formSem,
        detalhe: `${formSem} de ${docentesEfetivosAtivos} envios em ${semAtivo}`,
      },
      {
        label: 'Ementas',
        planejado: ementasSem.length,
        executado: ementasOk.length,
        detalhe: `${ementasOk.length} de ${ementasSem.length} ementas conformes`,
      },
      {
        label: 'Checklists',
        planejado: state.checklists.length,
        executado: checklistsDone,
        detalhe: `${checklistsDone} de ${state.checklists.length} itens concluídos`,
      },
      {
        label: 'SEI',
        planejado: state.sei.length,
        executado: seiDone,
        detalhe: `${seiDone} de ${state.sei.length} processos concluídos`,
      },
      {
        label: 'SCDP/DTS',
        planejado: state.scdp.length + dtsList.length,
        executado: scdpDone + dtsPub,
        detalhe: `${scdpDone + dtsPub} de ${state.scdp.length + dtsList.length} concluídos/publicados`,
      },
    ];
  }

  // Visão plurianual: agrupa semestres realmente presentes no estado
  const semSet = new Set<string>([semAtivo]);
  state.alocacoesGrade.forEach((a) => {
    if (a.semestre) semSet.add(a.semestre);
  });
  state.ementas.forEach((e) => {
    if (e.semestre) semSet.add(e.semestre);
  });
  state.respostasFormulario.forEach((r) => {
    if (r.semestre) semSet.add(r.semestre);
  });

  const sortedSems = Array.from(semSet).sort().slice(-6);
  return sortedSems.map((sem) => {
    const g = state.alocacoesGrade.filter((a) => a.semestre === sem);
    const e = state.ementas.filter((em) => em.semestre === sem);
    const r = state.respostasFormulario.filter((rf) => rf.semestre === sem);
    const gDone = g.filter((a) => Boolean(a.docenteId) && a.docenteId !== 'SEM_DOCENTE').length;
    const eDone = e.filter((em) => em.enviou === 'Sim' && em.modelo === 'Sim').length;
    const planned = g.length + e.length + (r.length > 0 ? r.length : 0);
    const executed = gDone + eDone + r.length;
    return {
      label: sem,
      planejado: planned,
      executado: executed,
      detalhe: `Grade ${gDone}/${g.length} · Ementas ${eDone}/${e.length} · Form ${r.length}`,
    };
  });
}

/**
 * Normalização tolerante (Lei de Postel) para número de processo SEI.
 * Ex.: "23069170368202583" -> "23069.170368/2025-83"
 */
export function normalizeSeiInput(raw: string): {
  value: string;
  normalized: boolean;
  valid: boolean;
  hint?: string;
} {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return { value: '', normalized: false, valid: true };
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 17) {
    const formatted = `${digits.slice(0, 5)}.${digits.slice(5, 11)}/${digits.slice(11, 15)}-${digits.slice(15, 17)}`;
    return {
      value: formatted,
      normalized: formatted !== trimmed,
      valid: true,
    };
  }
  return {
    value: trimmed,
    normalized: false,
    valid: false,
    hint: `Número SEI esperado com 17 dígitos (ex.: 23069.170368/2025-83). Recebidos: ${digits.length}.`,
  };
}

/**
 * Normalização tolerante (Lei de Postel) para datas DD/MM/AAAA ou AAAA-MM-DD.
 */
export function normalizeDateToBr(raw: string): {
  value: string;
  normalized: boolean;
  valid: boolean;
} {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return { value: '', normalized: false, valid: true };
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const formatted = `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
    return { value: formatted, normalized: true, valid: true };
  }
  const brMatch = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (brMatch) {
    const [, d, m, y] = brMatch;
    const dd = Number(d);
    const mm = Number(m);
    const valid = dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12;
    const formatted = `${String(dd).padStart(2, '0')}/${String(mm).padStart(2, '0')}/${y}`;
    return { value: formatted, normalized: formatted !== trimmed, valid };
  }
  return { value: trimmed, normalized: false, valid: false };
}

/**
 * Normalização tolerante (Lei de Postel) para códigos de disciplina UFF (ex.: "ssn 00143" -> "SSN00143").
 */
export function normalizeDisciplinaCode(raw: string): string {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .trim();
}
