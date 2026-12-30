import React, { useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  Package,
  X,
} from 'lucide-react';
import { buildStandaloneIndexWithSplashTemplate } from '../utils/gasSplashTemplate';
import { SplashScreen } from './shared/SplashScreen';

export interface GasWebAppUpdaterPanelProps {
  onNotify: (msg: string) => void;
  onDownloadFullZip: () => void;
}

interface GasUpdaterFileItem {
  id: 'Splash.html' | 'Index.html' | 'Código.gs' | 'Database.gs' | 'standalone-index';
  title: string;
  fileName: string;
  summary: string;
  badge: string;
  source: 'zip' | 'standalone';
}

const UPDATER_FILES: GasUpdaterFileItem[] = [
  {
    id: 'Splash.html',
    title: 'Splash.html',
    fileName: 'Splash.html',
    summary:
      'Preloader estilo Awwwards (#113329 / #D4A024 / #F7F6F2) com diagrama vetorial de 13 nós, contador 00%→100% e saída por clip-path.',
    badge: 'Novo / HTML',
    source: 'zip',
  },
  {
    id: 'Index.html',
    title: 'Index.html (Web App SSN)',
    fileName: 'Index.html',
    summary:
      'Carrega <?!= HtmlService.createHtmlOutputFromFile(\'Splash\').getContent(); ?> como primeiro elemento do <body>, sem JSON pesado embutido.',
    badge: 'HTML Shell',
    source: 'zip',
  },
  {
    id: 'Código.gs',
    title: 'Código.gs',
    fileName: 'Código.gs',
    summary:
      'doGet() rápido sem ler planilhas + chamada única obterDadosIniciais() + carga sob demanda obterDadosModulo().',
    badge: 'Server .gs',
    source: 'zip',
  },
  {
    id: 'Database.gs',
    title: 'Database.gs',
    fileName: 'Database.gs',
    summary:
      'Leitura em lote com getDisplayValues() e CacheService segmentado em blocos de 85 KB (com limpeza automática ao salvar).',
    badge: 'Banco .gs',
    source: 'zip',
  },
  {
    id: 'standalone-index',
    title: 'Index.html (Autocontido + Mock)',
    fileName: 'Index_Splash_Standalone.html',
    summary:
      'Versão 100% autocontida com exemplo pronto de google.script.run.withSuccessHandler(...) e fallback mock local para colar em qualquer projeto.',
    badge: 'Template',
    source: 'standalone',
  },
];

function triggerTextDownload(content: string, fileName: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Painel dedicado dentro da aba Google Workspace para inspecionar,
 * pré-visualizar, copiar e baixar os códigos atualizados da Web App
 * Google Apps Script (Splash Awwwards + Index.html + Código.gs + Database.gs).
 *
 * Os arquivos reais são lidos sob demanda de /gas_app_12bancos_ssn.zip para
 * manter o bundle principal leve e sempre sincronizado com o último build.
 */
export const GasWebAppUpdaterPanel: React.FC<GasWebAppUpdaterPanelProps> = ({
  onNotify,
  onDownloadFullZip,
}) => {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [viewingItem, setViewingItem] = useState<{
    item: GasUpdaterFileItem;
    code: string;
  } | null>(null);
  const cacheRef = useRef<Map<string, string>>(new Map());
  const zipRef = useRef<JSZip | null>(null);

  const standaloneTemplate = useMemo(() => buildStandaloneIndexWithSplashTemplate(), []);

  const loadFileContent = async (item: GasUpdaterFileItem): Promise<string> => {
    if (item.source === 'standalone') {
      return standaloneTemplate;
    }
    const cached = cacheRef.current.get(item.id);
    if (cached !== undefined) return cached;

    if (!zipRef.current) {
      const resp = await fetch('/gas_app_12bancos_ssn.zip');
      if (!resp.ok) {
        throw new Error(`Não foi possível ler /gas_app_12bancos_ssn.zip (HTTP ${resp.status}).`);
      }
      const buf = await resp.arrayBuffer();
      zipRef.current = await JSZip.loadAsync(buf);
    }

    const entry = zipRef.current.file(item.id);
    if (!entry) {
      throw new Error(`Arquivo "${item.id}" não encontrado dentro do pacote ZIP atual.`);
    }
    const text = await entry.async('string');
    cacheRef.current.set(item.id, text);
    return text;
  };

  const handleCopy = async (item: GasUpdaterFileItem) => {
    setLoadingId(item.id);
    try {
      const code = await loadFileContent(item);
      await navigator.clipboard.writeText(code);
      onNotify(`${item.title} copiado (${(code.length / 1024).toFixed(1)} KB). Pronto para colar no Apps Script.`);
    } catch (err) {
      onNotify(
        err instanceof Error
          ? `Falha ao copiar ${item.title}: ${err.message}`
          : `Não foi possível copiar ${item.title}. Use "Ver código" para selecionar manualmente.`
      );
    } finally {
      setLoadingId(null);
    }
  };

  const handleView = async (item: GasUpdaterFileItem) => {
    if (viewingItem?.item.id === item.id) {
      setViewingItem(null);
      return;
    }
    setLoadingId(item.id);
    try {
      const code = await loadFileContent(item);
      setViewingItem({ item, code });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : `Falha ao abrir ${item.title}.`);
    } finally {
      setLoadingId(null);
    }
  };

  const handleDownload = async (item: GasUpdaterFileItem) => {
    setLoadingId(item.id);
    try {
      const code = await loadFileContent(item);
      triggerTextDownload(code, item.fileName);
      onNotify(`Download concluído: ${item.fileName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : `Falha ao baixar ${item.fileName}.`);
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <>
      <SplashScreen
        visible={previewOpen}
        previewMode
        onPreviewComplete={() => {
          setPreviewOpen(false);
          onNotify('Pré-visualização do Splash Preloader concluída.');
        }}
      />

      <section className="rounded-xl border border-[#D4A024]/45 bg-[var(--paper-1)] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#113329] dark:text-[#D4A024]">
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Web App Apps Script · Atualização do Splash Preloader (13 Planilhas)</span>
            </div>
            <h3 className="font-serif-editorial text-lg font-semibold text-[var(--ink-0)]">
              Códigos Prontos para Atualizar no Google Apps Script
            </h3>
            <p className="text-xs text-[var(--ink-2)] max-w-3xl">
              Copie ou baixe cada arquivo atualizado do pacote <code className="font-mono-code">gas_app_12bancos_ssn.zip</code> — incluindo o novo <strong>Splash.html</strong> com fundo <code className="font-mono-code">#113329</code>, detalhes <code className="font-mono-code">#D4A024</code>, diagrama de 13 nós conectados, contador gigante 00%→100% e saída por <code className="font-mono-code">clip-path</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="ssn-btn-press inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#113329] text-[#F7F6F2] hover:bg-[#1A4A3B] border border-[#D4A024]/60 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#D4A024]" />
              <span>Pré-visualizar Splash</span>
            </button>
            <button
              type="button"
              onClick={onDownloadFullZip}
              className="ssn-btn-press inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] cursor-pointer"
            >
              <Package className="w-3.5 h-3.5" />
              <span>Baixar ZIP (10 arquivos)</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {UPDATER_FILES.map((item) => {
            const isViewing = viewingItem?.item.id === item.id;
            const isBusy = loadingId === item.id;
            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between gap-3 rounded-lg border p-3.5 transition-colors ${
                  isViewing
                    ? 'border-[#D4A024] bg-[#113329]/[0.04] dark:bg-[#D4A024]/[0.08]'
                    : 'border-[var(--hairline)] bg-[var(--paper-0)]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-code text-xs font-semibold text-[var(--ink-0)]">
                      {item.title}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[var(--paper-2)] text-[var(--ink-1)] whitespace-nowrap">
                      {item.badge}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--ink-2)]">{item.summary}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--hairline)]">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleCopy(item)}
                    className="ssn-btn-press inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-[var(--brand)] text-white hover:bg-[var(--brand-2)] disabled:opacity-55 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copiar</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleView(item)}
                    className="ssn-btn-press inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] text-[var(--ink-0)] hover:bg-[var(--paper-2)] disabled:opacity-55 cursor-pointer"
                  >
                    <Code2 className="w-3 h-3" />
                    <span>{isViewing ? 'Ocultar' : 'Ver código'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDownload(item)}
                    className="ssn-btn-press inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border border-[var(--hairline)] bg-[var(--paper-1)] text-[var(--ink-1)] hover:bg-[var(--paper-2)] disabled:opacity-55 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Baixar</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--ink-2)] rounded-lg bg-[var(--paper-0)] border border-[var(--hairline)] px-3.5 py-2">
          <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink-0)]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--brand)]" />
            Ordem de atualização no Apps Script:
          </span>
          <span>1. Crie/atualize <strong>Splash.html</strong></span>
          <span>2. Substitua <strong>Index.html</strong></span>
          <span>3. Atualize <strong>Código.gs</strong> e <strong>Database.gs</strong></span>
          <span>4. Crie nova implantação do Web App</span>
        </div>

        {viewingItem && (
          <div className="rounded-lg border border-[var(--hairline)] bg-[#0E1E19] text-[#F7F6F2] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10">
              <div className="flex items-center gap-2 text-xs">
                <Code2 className="w-3.5 h-3.5 text-[#D4A024]" />
                <span className="font-mono-code font-semibold">{viewingItem.item.fileName}</span>
                <span className="text-[11px] text-[#F7F6F2]/60 tabular-nums">
                  {(viewingItem.code.length / 1024).toFixed(1)} KB ·{' '}
                  {viewingItem.code.split('\n').length} linhas
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopy(viewingItem.item)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-[#D4A024] text-[#113329] hover:brightness-95 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copiar tudo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingItem(null)}
                  aria-label="Fechar visualizador de código"
                  className="p-1 rounded text-[#F7F6F2]/75 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <pre className="p-4 text-[11px] font-mono-code leading-relaxed overflow-auto max-h-[380px] whitespace-pre">
              {viewingItem.code}
            </pre>
          </div>
        )}
      </section>
    </>
  );
};
