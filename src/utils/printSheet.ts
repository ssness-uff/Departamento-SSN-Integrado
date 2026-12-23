import { escapeHtml, sanitizeHtmlFragment } from './security';
import {
  DEFAULT_PRINT_SETTINGS,
  FlexiblePrintSettings,
  PRINT_MARGIN_MM,
} from './designAndPrint';

export const SSN_PRINT_BASE_CSS = `
  @page {
    margin: 12mm;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #fff;
    color: #1A241E;
    font-family: 'Plus Jakarta Sans', Arial, sans-serif;
    font-size: 10.5px;
    line-height: 1.42;
  }
  h1, h2, h3, h4 {
    font-family: 'Source Serif 4', Georgia, serif;
    color: #173D2B;
    margin: 0 0 6px;
  }
  /* Reset any screen scroll traps during print */
  .overflow-auto, .overflow-x-auto, .overflow-y-auto {
    overflow: visible !important;
    max-height: none !important;
    height: auto !important;
  }
  .ssn-pp .ph, .ssn-pp-h, .print-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 12px;
    border-bottom: 1.5px solid #173D2B;
    padding-bottom: 8px;
    margin-bottom: 12px;
  }
  .ssn-pp .ph-kicker {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #245A1F;
    margin-bottom: 2px;
  }
  .ssn-pp .ph h2, .ssn-pp-t {
    font-family: 'Source Serif 4', Georgia, serif;
    font-size: 16px;
    font-weight: 700;
    line-height: 1.2;
    margin: 0;
    color: #173D2B;
  }
  .ssn-pp-s {
    font-size: 9.5px;
    color: #4A5D4D;
    margin-top: 2px;
  }
  .ssn-pp .ph-meta, .ssn-pp-m, .print-meta {
    font-size: 9.5px;
    color: #4A5D4D;
    text-align: right;
    white-space: nowrap;
  }
  .ssn-pp .sec-title, .ssn-pp-sec-title {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: #173D2B;
    border-bottom: 1px solid #C29216;
    padding-bottom: 3px;
    margin: 12px 0 6px;
  }
  .ssn-pp .rel-kpis {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 10px;
  }
  .ssn-pp .rel-kpi {
    border: 1px solid #CFD8CC;
    border-radius: 4px;
    padding: 6px 8px;
    background: #F9FBF9;
    break-inside: avoid;
  }
  .ssn-pp .rel-kpi-l {
    font-size: 8.5px;
    color: #586A5B;
    font-weight: 600;
  }
  .ssn-pp .rel-kpi-v {
    font-size: 15px;
    font-weight: 700;
    color: #173D2B;
    font-variant-numeric: tabular-nums;
  }
  .ssn-pp table, table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 6px;
    font-variant-numeric: tabular-nums;
  }
  thead { display: table-header-group; }
  tfoot { display: table-footer-group; }
  tr {
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .ssn-pp th, .ssn-pp td, th, td {
    border: 1px solid #CFD8CC;
    padding: 5px 7px;
    text-align: left;
    vertical-align: top;
  }
  .ssn-pp th, th {
    background: #173D2B;
    color: #FFFFFF;
    font-weight: 600;
    font-size: 9.5px;
    letter-spacing: 0.02em;
    border-color: #122F21;
  }
  .ssn-pp td.dn, td.dn {
    font-weight: 700;
    color: #173D2B;
    border-right: 1px solid #DFC67A;
    background: #FAFBF9;
  }
  .ssn-pp td.num, td.num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  tr.ev-cell, .ev-card {
    background: #F7ECC8 !important;
    border-color: #C29216 !important;
  }
  tfoot tr.total-row td, tr.total-row td,
  tfoot tr.ssn-pp-tot td, tr.ssn-pp-tot td {
    background: #F5DF95 !important;
    color: #111D13 !important;
    font-weight: 700;
    border-top: 1.5px solid #C29216;
    border-bottom: 1.5px solid #C29216;
  }
  .ssn-pp-f {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-top: 14px;
    padding-top: 8px;
    border-top: 1.5px solid #C29216;
    font-size: 9.5px;
    font-weight: 600;
    color: #4A5D4D;
  }
  .rel-sum {
    background: #F8FAF7;
    border: 1px solid #CFD8CC;
    border-radius: 4px;
    padding: 8px 10px;
    font-size: 10px;
    break-inside: avoid;
  }
  .no-print {
    display: none !important;
  }
  [class*="max-h-"] {
    max-height: none !important;
  }
  [data-print-break="page"] {
    page-break-before: always;
    break-before: page;
  }
  .ssn-pp.is-grayscale {
    filter: grayscale(100%);
  }
  .ssn-no-repeat thead {
    display: table-row-group !important;
  }
`;

export function buildPrintableHtmlDocument(
  title: string,
  bodyHtml: string,
  orientation: 'portrait' | 'landscape' = 'portrait',
  includeHeader: boolean = false,
  options?: Partial<FlexiblePrintSettings>
): string {
  const opts: FlexiblePrintSettings = {
    ...DEFAULT_PRINT_SETTINGS,
    orientation,
    includeHeader,
    ...options,
  };
  const sanitized = sanitizeHtmlFragment(bodyHtml);
  const safeTitle = escapeHtml(title);
  const marginCss = PRINT_MARGIN_MM[opts.margin];
  const paperCss = opts.paperSize === 'Letter' ? 'letter' : 'A4';
  const bodyClasses = [
    'ssn-pp',
    opts.colorMode === 'grayscale' ? 'is-grayscale' : '',
    opts.repeatHeaders ? '' : 'ssn-no-repeat',
  ]
    .filter(Boolean)
    .join(' ');

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page {
      size: ${paperCss} ${opts.orientation};
      margin: ${marginCss};
    }
    ${SSN_PRINT_BASE_CSS}
    body.ssn-pp {
      font-size: ${(10.5 * (opts.scalePct / 100)).toFixed(2)}px;
    }
  </style>
</head>
<body class="${bodyClasses}">
  ${
    opts.includeHeader
      ? `<div class="ph">
          <div>
            <div class="ph-kicker">Universidade Federal Fluminense · Escola de Serviço Social · SSN</div>
            <h2>${safeTitle}</h2>
          </div>
          <div class="ph-meta">Emitido em ${new Date().toLocaleDateString('pt-BR')} · Documento institucional sem dados sensíveis</div>
        </div>`
      : ''
  }
  ${sanitized}
  ${
    opts.includeFooter
      ? `<div class="ssn-pp-f"><span>Departamento de Serviço Social de Niterói · SSN/ESS/UFF</span><span>Emitido sem dados pessoais sensíveis</span></div>`
      : ''
  }
</body>
</html>`;
}

const PRINT_STAGE_ID = 'ssn-print-stage';
const PRINT_STYLE_ID = 'ssn-print-stage-style';
const DANGEROUS_URI_RE = /^\s*(javascript|vbscript|data\s*:\s*text\/html):/i;

export function sanitizeClonedNodeTree(root: HTMLElement): void {
  root.querySelectorAll('script, iframe, object, embed, applet, base, link, meta, noscript').forEach((el) => {
    el.remove();
  });

  const walk = (el: Element) => {
    const attrs = Array.from(el.attributes);
    for (const attr of attrs) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || name === 'srcdoc') {
        el.removeAttribute(attr.name);
        continue;
      }
      if (
        (name === 'href' || name === 'src' || name === 'xlink:href' || name === 'action' || name === 'formaction') &&
        DANGEROUS_URI_RE.test(attr.value)
      ) {
        el.removeAttribute(attr.name);
      }
    }
    Array.from(el.children).forEach(walk);
  };
  walk(root);
}

function syncFormValuesToClone(source: HTMLElement, clone: HTMLElement): void {
  const srcControls = source.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    'input, textarea, select'
  );
  const dstControls = clone.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    'input, textarea, select'
  );

  srcControls.forEach((src, index) => {
    const dst = dstControls[index];
    if (!dst) return;

    if (src instanceof HTMLInputElement && dst instanceof HTMLInputElement) {
      if (src.type === 'checkbox' || src.type === 'radio') {
        dst.checked = src.checked;
        if (src.checked) dst.setAttribute('checked', 'checked');
        else dst.removeAttribute('checked');
      } else {
        dst.value = src.value;
        dst.setAttribute('value', src.value);
      }
    } else if (src instanceof HTMLTextAreaElement && dst instanceof HTMLTextAreaElement) {
      dst.value = src.value;
      dst.textContent = src.value;
    } else if (src instanceof HTMLSelectElement && dst instanceof HTMLSelectElement) {
      dst.selectedIndex = src.selectedIndex;
      Array.from(dst.options).forEach((opt, optIdx) => {
        const isSel = optIdx === src.selectedIndex || Boolean(src.options[optIdx]?.selected);
        opt.selected = isSel;
        if (isSel) opt.setAttribute('selected', 'selected');
        else opt.removeAttribute('selected');
      });
    }
  });
}

function buildInstitutionalHeaderNode(title: string, subtitle?: string): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'ph';

  const left = document.createElement('div');
  const kicker = document.createElement('div');
  kicker.className = 'ph-kicker';
  kicker.textContent = 'Universidade Federal Fluminense · Escola de Serviço Social · Departamento de Serviço Social de Niterói (SSN)';

  const h2 = document.createElement('h2');
  h2.textContent = title;

  left.appendChild(kicker);
  left.appendChild(h2);

  if (subtitle && subtitle.trim()) {
    const sub = document.createElement('div');
    sub.className = 'ssn-pp-s';
    sub.textContent = subtitle.trim();
    left.appendChild(sub);
  }

  const now = new Date();
  const meta = document.createElement('div');
  meta.className = 'ph-meta';
  meta.textContent = `Emitido em ${now.toLocaleDateString('pt-BR')} às ${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · Sem dados pessoais sensíveis`;

  wrapper.appendChild(left);
  wrapper.appendChild(meta);
  return wrapper;
}

function prepareClonedPrintContent(
  sourceEl: HTMLElement,
  title: string,
  includeDefaultHeader: boolean,
  subtitle?: string
): HTMLElement {
  const clone = sourceEl.cloneNode(true) as HTMLElement;
  clone.removeAttribute('id');
  syncFormValuesToClone(sourceEl, clone);
  sanitizeClonedNodeTree(clone);

  const stage = document.createElement('div');
  stage.id = PRINT_STAGE_ID;
  stage.className = 'ssn-pp';

  if (includeDefaultHeader) {
    stage.appendChild(buildInstitutionalHeaderNode(title, subtitle));
  }
  stage.appendChild(clone);
  return stage;
}

let activePrintCleanup: (() => void) | null = null;

export function executeElementPrint(
  elementId: string,
  title: string,
  orientation: 'portrait' | 'landscape' = 'portrait',
  includeDefaultHeader: boolean = false,
  options?: Partial<FlexiblePrintSettings>,
  headerSubtitle?: string
): boolean {
  const sourceEl = document.getElementById(elementId);
  if (!sourceEl) return false;

  if (activePrintCleanup) {
    activePrintCleanup();
  }

  const opts: FlexiblePrintSettings = {
    ...DEFAULT_PRINT_SETTINGS,
    orientation,
    includeHeader: includeDefaultHeader,
    ...options,
  };
  const marginCss = PRINT_MARGIN_MM[opts.margin];
  const paperCss = opts.paperSize === 'Letter' ? 'letter' : 'A4';

  const prevTitle = document.title;
  const stage = prepareClonedPrintContent(sourceEl, title, opts.includeHeader, headerSubtitle);
  if (opts.colorMode === 'grayscale') {
    stage.classList.add('is-grayscale');
  }
  if (!opts.repeatHeaders) {
    stage.classList.add('ssn-no-repeat');
  }
  if (opts.includeFooter) {
    const footer = document.createElement('div');
    footer.className = 'ssn-pp-f';
    const left = document.createElement('span');
    left.textContent = 'Departamento de Serviço Social de Niterói · SSN/ESS/UFF';
    const right = document.createElement('span');
    right.textContent = 'Emitido sem dados pessoais sensíveis';
    footer.appendChild(left);
    footer.appendChild(right);
    stage.appendChild(footer);
  }

  const styleEl = document.createElement('style');
  styleEl.id = PRINT_STYLE_ID;
  styleEl.textContent = `
    @page {
      size: ${paperCss} ${opts.orientation};
      margin: ${marginCss};
    }
    #${PRINT_STAGE_ID} {
      position: fixed;
      left: -200vw;
      top: 0;
      width: ${opts.orientation === 'landscape' ? '297mm' : '210mm'};
      height: auto;
      overflow: hidden;
      opacity: 0;
      pointer-events: none;
      z-index: -1;
    }
    @media print {
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #1A241E !important;
        height: auto !important;
        min-height: 0 !important;
        overflow: visible !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      body > *:not(#${PRINT_STAGE_ID}) {
        display: none !important;
      }
      #${PRINT_STAGE_ID} {
        display: block !important;
        position: static !important;
        left: auto !important;
        top: auto !important;
        width: 100% !important;
        height: auto !important;
        overflow: visible !important;
        opacity: 1 !important;
        pointer-events: auto !important;
        z-index: auto !important;
        background: #ffffff !important;
        font-size: ${(10.5 * (opts.scalePct / 100)).toFixed(2)}px !important;
      }
      ${SSN_PRINT_BASE_CSS}
    }
  `;

  document.head.appendChild(styleEl);
  document.body.appendChild(stage);

  let cleaned = false;
  let fallbackTimer: number | undefined;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (fallbackTimer !== undefined) {
      window.clearTimeout(fallbackTimer);
    }
    window.removeEventListener('afterprint', cleanup);
    document.getElementById(PRINT_STAGE_ID)?.remove();
    document.getElementById(PRINT_STYLE_ID)?.remove();
    document.title = prevTitle;
    if (activePrintCleanup === cleanup) {
      activePrintCleanup = null;
    }
  };

  activePrintCleanup = cleanup;
  window.addEventListener('afterprint', cleanup, { once: true });
  fallbackTimer = window.setTimeout(cleanup, 90_000);

  if (title.trim()) {
    document.title = title.trim();
  }

  const invokeWindowPrint = () => {
    if (cleaned) return;
    window.focus();
    window.print();
  };

  const pendingImages = Array.from(stage.querySelectorAll('img')).filter((img) => !img.complete);
  if (pendingImages.length === 0) {
    // Chamada síncrona preserva 100% do UserActivation exigido por Chrome/Edge/iFrames
    invokeWindowPrint();
  } else {
    let fired = false;
    const fireOnce = () => {
      if (fired) return;
      fired = true;
      invokeWindowPrint();
    };
    const imgTimeout = window.setTimeout(fireOnce, 750);
    Promise.all(
      pendingImages.map(
        (img) =>
          new Promise<void>((resolve) => {
            const done = () => resolve();
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          })
      )
    ).then(() => {
      window.clearTimeout(imgTimeout);
      fireOnce();
    });
  }

  return true;
}

export function downloadPrintableHtml(
  elementId: string,
  title: string,
  orientation: 'portrait' | 'landscape' = 'portrait',
  includeDefaultHeader: boolean = false,
  options?: Partial<FlexiblePrintSettings>
): boolean {
  const sourceEl = document.getElementById(elementId);
  if (!sourceEl) return false;

  const html = buildPrintableHtmlDocument(
    title,
    sourceEl.innerHTML,
    orientation,
    includeDefaultHeader,
    options
  );
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80) || 'documento_ssn';

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeName}.html`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
