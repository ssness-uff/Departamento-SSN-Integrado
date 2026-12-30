/**
 * src/utils/gasSplashTemplate.ts
 * Metadados das 13 bases interligadas (12 Bancos + Consolidação/Mestre),
 * geometria do diagrama vetorial de 13 nós e gerador do snippet standalone
 * pronto para colar no Index.html do Google Apps Script (com mock google.script.run).
 */

export const SSN_13_BASES_LABELS: string[] = [
  'CONFIGURAÇÕES & CHAVES',
  'DOCENTES, DISCIPLINAS & SALAS',
  'GRADE HORÁRIA & PROJEÇÕES',
  'FILA DE OPTATIVAS & AFASTAMENTOS',
  'FORMULÁRIO DOCENTE & MAPA',
  'ORIENTAÇÃO, PESQUISA & EXTENSÃO',
  'PROCESSOS SEI & SCDP',
  'DTS & COMISSÕES',
  'PLENÁRIAS, EMENTAS & FUNCIONAL',
  'CONCURSOS & SELEÇÕES',
  'GEDOC & PATRIMÔNIO',
  'MANUAIS VIVOS & CHECKLISTS',
  'CONSOLIDANDO INDICADORES',
];

export interface SplashNodeSpec {
  index: number; // 1..13
  cx: number;
  cy: number;
  path: string;
}

/**
 * 13 nós conectados por linhas finas arquiteturais em volta do emblema central (viewBox 0 0 920 380).
 * Esquerda: nós 01–06 · Topo/Centro: nó 07 · Direita: nós 08–13.
 */
export const SSN_13_NODES: SplashNodeSpec[] = [
  // Lado esquerdo (01..06)
  { index: 1, cx: 132, cy: 112, path: 'M 332 178 L 268 178 L 228 112 L 132 112' },
  { index: 2, cx: 74, cy: 162, path: 'M 326 190 L 204 190 L 166 162 L 74 162' },
  { index: 3, cx: 176, cy: 204, path: 'M 326 204 L 176 204' },
  { index: 4, cx: 92, cy: 254, path: 'M 332 220 L 242 220 L 206 254 L 92 254' },
  { index: 5, cx: 196, cy: 288, path: 'M 342 232 L 284 232 L 248 288 L 196 288' },
  { index: 6, cx: 268, cy: 332, path: 'M 368 242 L 314 294 L 268 332' },
  // Topo central (07)
  { index: 7, cx: 460, cy: 48, path: 'M 460 116 L 460 48' },
  // Lado direito (08..13)
  { index: 8, cx: 788, cy: 112, path: 'M 588 178 L 652 178 L 692 112 L 788 112' },
  { index: 9, cx: 846, cy: 162, path: 'M 594 190 L 716 190 L 754 162 L 846 162' },
  { index: 10, cx: 744, cy: 204, path: 'M 594 204 L 744 204' },
  { index: 11, cx: 828, cy: 254, path: 'M 588 220 L 678 220 L 714 254 L 828 254' },
  { index: 12, cx: 724, cy: 288, path: 'M 578 232 L 636 232 L 672 288 L 724 288' },
  { index: 13, cx: 652, cy: 332, path: 'M 552 242 L 606 294 L 652 332' },
];

export const SSN_AUXILIARY_CIRCUITS: string[] = [
  'M 228 112 L 268 82 L 318 82',
  'M 692 112 L 652 82 L 602 82',
  'M 460 78 L 418 58 L 386 58',
  'M 460 78 L 502 58 L 534 58',
  'M 206 254 L 154 254',
  'M 714 254 L 766 254',
];

/**
 * Gera um Index.html 100% autocontido (HTML + CSS + SVG + JS) com exemplo
 * pronto de chamada google.script.run.withSuccessHandler / withFailureHandler
 * para o usuário colar diretamente em qualquer Web App Google Apps Script.
 */
export function buildStandaloneIndexWithSplashTemplate(): string {
  const nodesMarkup = SSN_13_NODES.map(
    (n) =>
      `      <path class="ssn-line" data-node="${n.index}" d="${n.path}" />\n      <circle class="ssn-node-ring" data-node="${n.index}" cx="${n.cx}" cy="${n.cy}" r="9" />\n      <circle class="ssn-node-dot" data-node="${n.index}" cx="${n.cx}" cy="${n.cy}" r="3.6" />`
  ).join('\n');

  const auxMarkup = SSN_AUXILIARY_CIRCUITS.map(
    (d) => `      <path class="ssn-line-aux" d="${d}" />`
  ).join('\n');

  const dotsMarkup = SSN_13_BASES_LABELS.map(
    (_, idx) => `<span class="ssn-mini-dot" data-dot="${idx + 1}"></span>`
  ).join('');

  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Departamento SSN · UFF — Web App</title>
    <meta name="theme-color" content="#113329" />
    <style>
      :root {
        --ssn-bg: #113329;
        --ssn-bg-deep: #0B221B;
        --ssn-gold: #D4A024;
        --ssn-cream: #F7F6F2;
        --ssn-sage: rgba(143, 189, 159, 0.34);
      }
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; height: 100%; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; background: #F3F6F1; color: #111D13; }

      /* Preloader estilo Awwwards */
      #ssn-splash-screen {
        position: fixed;
        inset: 0;
        z-index: 99999;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        background: radial-gradient(circle at 50% 44%, #1A4A3B 0%, var(--ssn-bg) 56%, var(--ssn-bg-deep) 100%);
        color: var(--ssn-cream);
        overflow: hidden;
        clip-path: inset(0 0 0 0);
        transition: clip-path 680ms cubic-bezier(0.77, 0, 0.175, 1), opacity 260ms ease;
      }
      #ssn-splash-screen.is-leaving {
        clip-path: inset(0 0 100% 0);
        pointer-events: none;
      }
      .ssn-sp-center {
        position: relative;
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 32px 20px 16px;
      }
      .ssn-sp-stage {
        position: relative;
        width: min(92vw, 920px);
        aspect-ratio: 920 / 380;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .ssn-sp-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        overflow: visible;
      }
      .ssn-line-aux { fill: none; stroke: rgba(143, 189, 159, 0.22); stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; }
      .ssn-line {
        fill: none;
        stroke: var(--ssn-sage);
        stroke-width: 1.35;
        stroke-linecap: round;
        stroke-linejoin: round;
        transition: stroke 320ms ease, filter 320ms ease;
      }
      .ssn-line.is-active {
        stroke: var(--ssn-gold);
        filter: drop-shadow(0 0 3px rgba(212, 160, 36, 0.5));
      }
      .ssn-node-dot {
        fill: rgba(143, 189, 159, 0.48);
        transition: fill 260ms ease, transform 260ms ease;
        transform-origin: center;
      }
      .ssn-node-ring {
        fill: none;
        stroke: rgba(212, 160, 36, 0);
        stroke-width: 1.2;
      }
      .ssn-node-dot.is-active { fill: var(--ssn-gold); }
      .ssn-node-ring.is-pulse {
        animation: ssnNodePulse 1.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
      }
      @keyframes ssnNodePulse {
        0% { stroke: rgba(212, 160, 36, 0.72); r: 6; opacity: 1; }
        100% { stroke: rgba(212, 160, 36, 0); r: 16; opacity: 0; }
      }
      .ssn-emblem {
        position: relative;
        z-index: 2;
        width: clamp(104px, 16vw, 148px);
        height: clamp(104px, 16vw, 148px);
        border-radius: 9999px;
        border: 1.5px solid rgba(212, 160, 36, 0.6);
        background: rgba(17, 51, 41, 0.9);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        box-shadow: 0 0 0 10px rgba(212, 160, 36, 0.05);
      }
      .ssn-emblem svg, .ssn-emblem img { width: 72%; height: 72%; object-fit: contain; }
      .ssn-brand-title {
        position: relative;
        z-index: 2;
        margin-top: 10px;
        text-align: center;
      }
      .ssn-brand-ssn {
        font-size: clamp(28px, 4.4vw, 44px);
        font-weight: 800;
        letter-spacing: 0.06em;
        line-height: 1;
        color: var(--ssn-cream);
      }
      .ssn-brand-sub {
        margin-top: 6px;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.2em;
        text-transform: uppercase;
        color: rgba(247, 246, 242, 0.68);
      }
      .ssn-sp-hud {
        position: relative;
        z-index: 3;
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 24px;
        padding: 18px clamp(20px, 4vw, 44px) 26px;
      }
      .ssn-sp-left { max-width: 560px; min-width: 0; }
      .ssn-mini-strip { display: flex; align-items: center; gap: 6px; margin-bottom: 10px; }
      .ssn-mini-dot {
        width: 6px;
        height: 6px;
        border-radius: 9999px;
        background: rgba(247, 246, 242, 0.2);
        transition: background-color 220ms ease, transform 220ms ease;
      }
      .ssn-mini-dot.is-active { background: var(--ssn-gold); transform: scale(1.2); }
      .ssn-status-main {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: clamp(10px, 1.2vw, 12px);
        font-weight: 600;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--ssn-cream);
      }
      .ssn-status-sub {
        margin-top: 4px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 10px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: rgba(247, 246, 242, 0.52);
      }
      .ssn-sp-right { text-align: right; flex-shrink: 0; }
      .ssn-counter-label {
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: rgba(247, 246, 242, 0.58);
        margin-bottom: 4px;
      }
      .ssn-counter {
        font-size: clamp(54px, 9.5vw, 120px);
        font-weight: 800;
        line-height: 0.88;
        letter-spacing: -0.04em;
        font-variant-numeric: tabular-nums;
        color: var(--ssn-cream);
      }
      .ssn-counter-pct { color: var(--ssn-gold); font-size: 0.55em; margin-left: 2px; vertical-align: top; }
      .ssn-bottom-track {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 3px;
        background: rgba(247, 246, 242, 0.1);
      }
      .ssn-bottom-fill {
        position: relative;
        height: 100%;
        width: 0%;
        background: linear-gradient(90deg, rgba(212, 160, 36, 0.65), var(--ssn-gold));
      }
      .ssn-bottom-fill::after {
        content: '';
        position: absolute;
        right: -4px;
        top: 50%;
        width: 9px;
        height: 9px;
        border-radius: 9999px;
        background: var(--ssn-gold);
        transform: translateY(-50%);
        box-shadow: 0 0 12px rgba(212, 160, 36, 0.9);
      }
      .ssn-err-box {
        display: none;
        margin-top: 14px;
        max-width: 440px;
        padding: 12px 16px;
        border-radius: 10px;
        border: 1px solid rgba(252, 165, 165, 0.45);
        background: rgba(127, 29, 29, 0.35);
        color: #FEE2E2;
        font-size: 12px;
        line-height: 1.45;
      }
      .ssn-retry-btn {
        margin-top: 10px;
        height: 34px;
        padding: 0 16px;
        border-radius: 8px;
        border: 1px solid var(--ssn-gold);
        background: var(--ssn-gold);
        color: #113329;
        font-weight: 700;
        font-size: 12px;
        cursor: pointer;
      }
      @media (prefers-reduced-motion: reduce) {
        #ssn-splash-screen { transition: opacity 120ms linear; }
        .ssn-node-ring.is-pulse { animation: none; opacity: 0; }
        .ssn-bottom-fill { transition: none; }
      }
    </style>
  </head>
  <body>
    <!-- SPLASH SCREEN PRELOADER (13 PLANILHAS INTERLIGADAS) -->
    <div id="ssn-splash-screen" role="status" aria-live="polite" aria-label="Carregando Departamento SSN">
      <div class="ssn-sp-center">
        <div class="ssn-sp-stage">
          <svg class="ssn-sp-svg" viewBox="0 0 920 380" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
${auxMarkup}
${nodesMarkup}
          </svg>
          <!-- Substitua o SVG interno abaixo pela tag <img> com seu logo em base64 se preferir -->
          <div class="ssn-emblem" aria-hidden="true">
            <svg viewBox="0 0 64 64" fill="none">
              <circle cx="32" cy="32" r="28" stroke="#D4A024" stroke-width="1.8" />
              <path d="M18 44V26l14-8 14 8v18M25 44V32h5v12m4 0V32h5v12" stroke="#F7F6F2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
              <circle cx="32" cy="24" r="2.2" fill="#D4A024" />
            </svg>
          </div>
        </div>
        <div class="ssn-brand-title">
          <div class="ssn-brand-ssn">SSN</div>
          <div class="ssn-brand-sub">Departamento de Serviço Social · UFF</div>
        </div>
        <div id="ssn-splash-error" class="ssn-err-box" role="alert">
          <div id="ssn-splash-error-msg">Erro ao conectar com o servidor.</div>
          <button id="ssn-splash-retry-btn" type="button" class="ssn-retry-btn">Tentar de novo</button>
        </div>
      </div>

      <div class="ssn-sp-hud">
        <div class="ssn-sp-left">
          <div class="ssn-mini-strip" aria-hidden="true">${dotsMarkup}</div>
          <div id="ssn-splash-status" class="ssn-status-main">SINCRONIZANDO BASE 01/13 • CONFIGURAÇÕES &amp; CHAVES...</div>
          <div id="ssn-splash-meta" class="ssn-status-sub">13 PLANILHAS INTERLIGADAS • RETROALIMENTAÇÃO ATIVA • 0MS</div>
        </div>
        <div class="ssn-sp-right">
          <div class="ssn-counter-label">CARREGANDO / LOADING</div>
          <div class="ssn-counter"><span id="ssn-splash-pct">00</span><span class="ssn-counter-pct">%</span></div>
        </div>
      </div>

      <div class="ssn-bottom-track">
        <div id="ssn-splash-bar" class="ssn-bottom-fill"></div>
      </div>
    </div>

    <!-- CONTEÚDO PRINCIPAL DO SEU WEB APP -->
    <main id="app-root" style="padding:32px;max-width:960px;margin:0 auto;">
      <h1 style="margin:0 0 8px;">Departamento SSN · Dashboard Principal</h1>
      <p id="app-status" style="margin:0;color:#4A5D4D;">Aguardando carga das 13 bases...</p>
    </main>

    <script>
      (function () {
        var BASES = ${JSON.stringify(SSN_13_BASES_LABELS)};
        var splashEl = document.getElementById('ssn-splash-screen');
        var pctEl = document.getElementById('ssn-splash-pct');
        var barEl = document.getElementById('ssn-splash-bar');
        var stEl = document.getElementById('ssn-splash-status');
        var metaEl = document.getElementById('ssn-splash-meta');
        var errBox = document.getElementById('ssn-splash-error');
        var errMsg = document.getElementById('ssn-splash-error-msg');
        var retryBtn = document.getElementById('ssn-splash-retry-btn');

        var startTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        var progress = 0;
        var finishing = false;
        var failed = false;
        var rafId = 0;
        var retryFn = null;

        function render(val) {
          var clamped = Math.max(0, Math.min(100, val));
          var intPct = Math.floor(clamped);
          if (pctEl) pctEl.textContent = intPct < 10 ? '0' + intPct : String(intPct);
          if (barEl) barEl.style.width = clamped.toFixed(1) + '%';

          var activeCount = Math.max(1, Math.min(13, Math.ceil((clamped / 100) * 13)));
          var baseText = BASES[activeCount - 1] || BASES[BASES.length - 1];
          if (stEl) {
            stEl.textContent = clamped >= 100
              ? 'BASE 13/13 SINCRONIZADA • ABRINDO PAINEL SSN...'
              : 'SINCRONIZANDO BASE ' + (activeCount < 10 ? '0' + activeCount : activeCount) + '/13 • ' + baseText + '...';
          }
          if (metaEl) {
            var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
            metaEl.textContent = '13 PLANILHAS INTERLIGADAS • RETROALIMENTAÇÃO ATIVA • ' + Math.round(now - startTs) + 'MS';
          }
          document.querySelectorAll('#ssn-splash-screen [data-node]').forEach(function (el) {
            var idx = Number(el.getAttribute('data-node') || 0);
            var active = idx <= activeCount;
            if (el.classList.contains('ssn-node-ring')) {
              el.classList.toggle('is-pulse', idx === activeCount && clamped < 100);
            } else {
              el.classList.toggle('is-active', active);
            }
          });
          document.querySelectorAll('#ssn-splash-screen [data-dot]').forEach(function (dot) {
            var idx = Number(dot.getAttribute('data-dot') || 0);
            dot.classList.toggle('is-active', idx <= activeCount);
          });
        }

        function tick() {
          if (failed) return;
          if (!finishing) {
            // Avanço fluido com desaceleração natural até 90% enquanto aguarda o servidor
            var delta = (90 - progress) * 0.032;
            progress = Math.min(90, progress + Math.max(0.12, delta));
            render(progress);
            rafId = requestAnimationFrame(tick);
          } else {
            // Aceleração final até 100% após retorno real do google.script.run
            progress = Math.min(100, progress + Math.max(1.8, (100 - progress) * 0.24));
            render(progress);
            if (progress < 99.9) {
              rafId = requestAnimationFrame(tick);
            } else {
              render(100);
              setTimeout(function () {
                if (splashEl) splashEl.classList.add('is-leaving');
                setTimeout(function () {
                  if (splashEl && splashEl.parentNode) splashEl.parentNode.removeChild(splashEl);
                }, 720);
              }, 140);
            }
          }
        }

        window.registrarRetrySplash = function (fn) { retryFn = typeof fn === 'function' ? fn : null; };
        window.esconderSplash = function () { finishing = true; failed = false; };
        window.falhaSplash = function (err) {
          failed = true;
          cancelAnimationFrame(rafId);
          if (errBox) errBox.style.display = 'block';
          if (errMsg) errMsg.textContent = (err && err.message) ? err.message : String(err || 'Erro inesperado.');
        };

        if (retryBtn) {
          retryBtn.addEventListener('click', function () {
            failed = false;
            finishing = false;
            progress = 0;
            startTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
            if (errBox) errBox.style.display = 'none';
            render(0);
            rafId = requestAnimationFrame(tick);
            if (retryFn) retryFn();
          });
        }

        // Inicia animação imediatamente
        render(1);
        rafId = requestAnimationFrame(tick);

        // === CONEXÃO REAL COM GOOGLE APPS SCRIPT (substitua "obterDadosIniciais" pela sua função) ===
        function carregarDadosPrincipais() {
          if (typeof google !== 'undefined' && google.script && google.script.run) {
            google.script.run
              .withSuccessHandler(function (res) {
                var status = document.getElementById('app-status');
                if (status) status.textContent = '13 bases carregadas com sucesso (' + (res && res.metrics ? res.metrics.serverMs + 'ms' : 'OK') + ').';
                // Fecha o splash acelerando de onde está até 100% + cortina clip-path
                window.esconderSplash();
              })
              .withFailureHandler(function (err) {
                window.falhaSplash(err);
              })
              .obterDadosIniciais('overview', false);
          } else {
            // Exemplo mockado para testar localmente fora do Apps Script
            setTimeout(function () {
              var status = document.getElementById('app-status');
              if (status) status.textContent = 'Modo demonstração local: 13 bases simuladas.';
              window.esconderSplash();
            }, 1800);
          }
        }

        window.registrarRetrySplash(carregarDadosPrincipais);
        carregarDadosPrincipais();
      })();
    </script>
  </body>
</html>
`;
}
