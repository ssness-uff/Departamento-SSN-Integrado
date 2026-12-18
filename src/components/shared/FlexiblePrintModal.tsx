import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Printer,
  Save,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  BUILTIN_PRINT_PRESETS,
  clampPrintScale,
  DEFAULT_PRINT_SETTINGS,
  FlexiblePrintSettings,
  loadSavedPrintPresets,
  PRINT_MARGIN_MM,
  PrintPreset,
  saveCustomPrintPreset,
} from '../../utils/designAndPrint';
import {
  downloadPrintableHtml,
  executeElementPrint,
  sanitizeClonedNodeTree,
} from '../../utils/printSheet';

interface FlexiblePrintModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  targetElementId: string;
  initialOrientation?: 'portrait' | 'landscape';
  availableScopes?: Array<{ id: FlexiblePrintSettings['scope']; label: string }>;
  onNotify?: (msg: string) => void;
}

export const FlexiblePrintModal: React.FC<FlexiblePrintModalProps> = ({
  open,
  onClose,
  title,
  targetElementId,
  initialOrientation = 'landscape',
  availableScopes = [
    { id: 'atual', label: 'Visão atual' },
    { id: 'filtrados', label: 'Resultados filtrados' },
  ],
  onNotify,
}) => {
  const [settings, setSettings] = useState<FlexiblePrintSettings>({
    ...DEFAULT_PRINT_SETTINGS,
    orientation: initialOrientation,
  });
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [savedPresets, setSavedPresets] = useState<PrintPreset[]>([]);
  const [presetName, setPresetName] = useState('');
  const previewContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setSavedPresets(loadSavedPrintPresets());
    setSettings((prev) => ({
      ...prev,
      orientation: initialOrientation,
    }));
    const src = document.getElementById(targetElementId);
    const dst = previewContainerRef.current;
    if (src && dst) {
      dst.replaceChildren();
      const clone = src.cloneNode(true) as HTMLElement;
      clone.removeAttribute('id');
      sanitizeClonedNodeTree(clone);
      clone.querySelectorAll('.no-print').forEach((n) => n.remove());
      dst.appendChild(clone);
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, targetElementId, initialOrientation, onClose]);

  if (!open) return null;

  const allPresets = [...BUILTIN_PRINT_PRESETS, ...savedPresets];

  const handlePrint = () => {
    const ok = executeElementPrint(
      targetElementId,
      title,
      settings.orientation,
      settings.includeHeader,
      settings
    );
    if (ok) {
      onNotify?.(`Prévia enviada para impressão (${settings.paperSize} ${settings.orientation === 'landscape' ? 'paisagem' : 'retrato'}).`);
    }
  };

  const handleDownload = () => {
    const ok = downloadPrintableHtml(
      targetElementId,
      title,
      settings.orientation,
      settings.includeHeader,
      settings
    );
    if (ok) {
      onNotify?.('Arquivo HTML pronto para impressão/PDF baixado.');
    }
  };

  const handleSavePreset = () => {
    if (!presetName.trim()) return;
    const next = saveCustomPrintPreset(presetName, settings);
    setSavedPresets(next);
    setPresetName('');
    onNotify?.('Configuração de impressão salva neste navegador.');
  };

  const marginCss = PRINT_MARGIN_MM[settings.margin];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Estúdio de Impressão"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-settle w-full max-w-5xl max-h-[90vh] flex flex-col rounded-[var(--radius-card)] border border-[var(--hairline-strong)] bg-[var(--paper-1)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--hairline)] bg-[var(--paper-1)]">
          <div className="min-w-0">
            <h2 className="font-serif-editorial text-base sm:text-lg font-semibold text-[var(--ink-0)] truncate">
              Imprimir · {title}
            </h2>
            <p className="text-xs text-[var(--ink-2)]">
              {settings.paperSize} · {settings.orientation === 'landscape' ? 'Paisagem' : 'Retrato'} · Margem{' '}
              {settings.margin === 'compacta'
                ? 'compacta'
                : settings.margin === 'ampla'
                ? 'ampla'
                : 'padrão'}{' '}
              ({marginCss}) · {settings.scalePct}% · {settings.colorMode === 'grayscale' ? 'Tons de cinza' : 'Colorido'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              aria-expanded={advancedOpen}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-[var(--radius-control)] border cursor-pointer transition-colors ${
                advancedOpen
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-1)] hover:bg-[var(--paper-2)]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Opções avançadas</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-1)] hover:bg-[var(--paper-2)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">HTML</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar prévia de impressão"
              className="p-2 rounded-[var(--radius-control)] text-[var(--ink-2)] hover:bg-[var(--paper-2)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Presets Bar (Simple first — Hick's Law) */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-[var(--hairline)] bg-[var(--paper-0)] flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-[var(--ink-2)] mr-1">
            Formatos rápidos:
          </span>
          {allPresets.map((preset) => {
            const isMatch =
              preset.settings.paperSize === settings.paperSize &&
              preset.settings.orientation === settings.orientation &&
              preset.settings.margin === settings.margin &&
              preset.settings.scalePct === settings.scalePct &&
              preset.settings.colorMode === settings.colorMode;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                onClick={() => setSettings({ ...preset.settings })}
                className={`px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] border cursor-pointer transition-colors ${
                  isMatch
                    ? 'border-[var(--accent)] bg-[var(--paper-1)] text-[var(--accent-text)]'
                    : 'border-[var(--hairline)] bg-[var(--paper-1)] text-[var(--ink-1)] hover:border-[var(--hairline-strong)]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Collapsible Advanced Panel */}
        {advancedOpen && (
          <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--hairline)] bg-[var(--paper-1)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[var(--ink-1)]">Escopo</span>
              <select
                value={settings.scope}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    scope: e.target.value as FlexiblePrintSettings['scope'],
                  }))
                }
                className="w-full rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-[var(--ink-0)]"
              >
                {availableScopes.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--ink-1)]">Papel e orientação</span>
              <div className="flex gap-1.5">
                <select
                  value={settings.paperSize}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      paperSize: e.target.value === 'Letter' ? 'Letter' : 'A4',
                    }))
                  }
                  className="flex-1 rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1.5 text-[var(--ink-0)]"
                >
                  <option value="A4">A4</option>
                  <option value="Letter">Carta</option>
                </select>
                <select
                  value={settings.orientation}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      orientation: e.target.value === 'landscape' ? 'landscape' : 'portrait',
                    }))
                  }
                  className="flex-1 rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1.5 text-[var(--ink-0)]"
                >
                  <option value="portrait">Retrato</option>
                  <option value="landscape">Paisagem</option>
                </select>
              </div>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--ink-1)]">Margens e cor</span>
              <div className="flex gap-1.5">
                <select
                  value={settings.margin}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      margin: e.target.value as FlexiblePrintSettings['margin'],
                    }))
                  }
                  className="flex-1 rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1.5 text-[var(--ink-0)]"
                >
                  <option value="compacta">Compacta (8mm)</option>
                  <option value="padrao">Padrão (12mm)</option>
                  <option value="ampla">Ampla (18mm)</option>
                </select>
                <select
                  value={settings.colorMode}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      colorMode: e.target.value === 'grayscale' ? 'grayscale' : 'color',
                    }))
                  }
                  className="flex-1 rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] px-2 py-1.5 text-[var(--ink-0)]"
                >
                  <option value="color">Colorido</option>
                  <option value="grayscale">Tons de cinza</option>
                </select>
              </div>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-semibold text-[var(--ink-1)] tabular-nums">
                Escala: {settings.scalePct}%
              </span>
              <div className="flex h-[30px] items-center">
                <input
                  type="range"
                  min={75}
                  max={110}
                  step={1}
                  value={settings.scalePct}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      scalePct: clampPrintScale(Number(e.target.value)),
                    }))
                  }
                  className="w-full accent-[var(--accent)]"
                />
              </div>
            </label>

            <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--ink-1)]">
                <input
                  type="checkbox"
                  checked={settings.includeHeader}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, includeHeader: e.target.checked }))
                  }
                  className="accent-[var(--accent)]"
                />
                <span>Incluir cabeçalho UFF</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--ink-1)]">
                <input
                  type="checkbox"
                  checked={settings.repeatHeaders}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, repeatHeaders: e.target.checked }))
                  }
                  className="accent-[var(--accent)]"
                />
                <span>Repetir títulos de tabela</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--ink-1)]">
                <input
                  type="checkbox"
                  checked={settings.includeFooter}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, includeFooter: e.target.checked }))
                  }
                  className="accent-[var(--accent)]"
                />
                <span>Rodapé institucional</span>
              </label>
            </div>

            <div className="sm:col-span-2 flex items-center gap-2 pt-1">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Nome para salvar esta configuração..."
                className="flex-1 rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] px-2.5 py-1.5 text-[var(--ink-0)]"
              />
              <button
                type="button"
                disabled={!presetName.trim()}
                onClick={handleSavePreset}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[var(--radius-control)] border border-[var(--hairline)] bg-[var(--paper-0)] text-[var(--ink-0)] font-semibold hover:bg-[var(--paper-2)] disabled:opacity-45 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Salvar preset</span>
              </button>
            </div>
          </div>
        )}

        {/* Live Paper Preview */}
        <div className="flex-1 overflow-auto bg-[var(--paper-2)] p-4 sm:p-6">
          <div
            className={`ssn-pp mx-auto bg-white text-[#111D13] border border-[#CFD8CC] shadow-sm transition-transform ${
              settings.colorMode === 'grayscale' ? 'is-grayscale' : ''
            }`}
            style={{
              maxWidth: settings.orientation === 'landscape' ? '297mm' : '210mm',
              padding: marginCss,
              fontSize: `${Math.round((settings.scalePct / 100) * 100)}%`,
            }}
          >
            {settings.includeHeader && (
              <div className="ssn-pp-h">
                <div>
                  <div className="text-[9px] font-bold text-[#245A1F]">
                    Universidade Federal Fluminense · Escola de Serviço Social · SSN
                  </div>
                  <div className="ssn-pp-t">{title}</div>
                </div>
                <div className="ssn-pp-m">
                  Emitido em {new Date().toLocaleDateString('pt-BR')} · Sem dados sensíveis
                </div>
              </div>
            )}

            <div className="text-xs text-[#4A5D4D] mb-2">
              Prévia fiel do conteúdo selecionado (menus e barras laterais são ocultados na impressão).
            </div>
            <div
              ref={previewContainerRef}
              className="pointer-events-none select-none overflow-hidden rounded border border-dashed border-[#CFD8CC] p-3 bg-white"
              style={{ maxHeight: '420px' }}
            />

            {settings.includeFooter && (
              <div className="ssn-pp-f">
                <span>Departamento de Serviço Social de Niterói · SSN/ESS/UFF</span>
                <span>Documento gerado sem dados pessoais sensíveis</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
