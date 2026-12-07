import { escapeHtml, sanitizeHtmlFragment } from './security';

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
    border-bottom: 2px solid #173D2B;
    padding-bottom: 8px;
    margin-bottom: 12px;
  }
  .ssn-pp .ph-kicker {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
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
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #173D2B;
    border-bottom: 1.5px solid #D4A017;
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
    border-radius: 6px;
    padding: 6px 8px;
    background: #F9FBF9;
    break-inside: avoid;
  }
  .ssn-pp .rel-kpi-l {
    font-size: 8.5px;
    text-transform: uppercase;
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
    text-transform: uppercase;
    letter-spacing: 0.03em;
    border-color: #122F21;
  }
  .ssn-pp td.dn, td.dn {
    font-weight: 700;
    color: #173D2B;
    border-right: 2px solid #DFC67A;
    background: #FAFBF9;
  }
  .ssn-pp td.num, td.num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  tr.ev-cell, .ev-card {
    background: #F7ECC8 !important;
    border-color: #D4A017 !important;
  }
  tfoot tr.total-row td, tr.total-row td,
  tfoot tr.ssn-pp-tot td, tr.ssn-pp-tot td {
    background: #F5DF95 !important;
    color: #111D13 !important;
    font-weight: 700;
    border-top: 2px solid #D4A017;
    border-bottom: 2px solid #D4A017;
  }
  .ssn-pp-f {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-top: 14px;
    padding-top: 8px;
    border-top: 2px solid #D4A017;
    font-size: 9.5px;
    font-weight: 600;
    color: #4A5D4D;
  }
  .rel-sum {
    background: #F8FAF7;
    border: 1px solid #CFD8CC;
    border-left: 3px solid #D4A017;
    border-radius: 4px;
    padding: 8px 10px;
    font-size: 10px;
    break-inside: avoid;
  }
  [data-print-break="page"] {
    page-break-before: always;
    break-before: page;
  }
`;

export function buildPrintableHtmlDocument(
  title: string,
  bodyHtml: string,
  orientation: 'portrait' | 'landscape' = 'portrait',
  includeHeader: boolean = false
): string {
  const sanitized = sanitizeHtmlFragment(bodyHtml);
  const safeTitle = escapeHtml(title);

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page {
      size: A4 ${orientation};
      margin: 12mm;
    }
    ${SSN_PRINT_BASE_CSS}
  </style>
</head>
<body class="ssn-pp">
  ${
    includeHeader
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
</body>
</html>`;
}

export function executeElementPrint(
  elementId: string,
  title: string,
  orientation: 'portrait' | 'landscape' = 'portrait',
  includeDefaultHeader: boolean = false
): boolean {
  const sourceEl = document.getElementById(elementId);
  if (!sourceEl) return false;

  const existing = document.getElementById('ssn-print-frame');
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'ssn-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = win?.document;
  if (!doc || !win) return false;

  doc.open();
  doc.write(buildPrintableHtmlDocument(title, sourceEl.innerHTML, orientation, includeDefaultHeader));
  doc.close();

  const cleanup = () => {
    setTimeout(() => {
      const frame = document.getElementById('ssn-print-frame');
      if (frame) frame.remove();
    }, 300);
  };

  win.onafterprint = cleanup;
  setTimeout(() => {
    win.focus();
    win.print();
  }, 140);

  return true;
}
