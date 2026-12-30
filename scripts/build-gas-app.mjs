#!/usr/bin/env node
/**
 * scripts/build-gas-app.mjs
 *
 * Compila o Aplicativo React + TypeScript + Tailwind v4 (src/) diretamente
 * em uma cópia 1:1 pronta para Google Apps Script (HtmlService):
 *   - gas_app/AppAssets.html  (imagens originais em base64 data URI)
 *   - gas_app/AppStyles.html  (CSS Tailwind v4 compilado)
 *   - gas_app/AppBundle.html  (JS compilado em formato classic script IIFE)
 *   - gas_app/Index.html      (shell HtmlService com injeção de sessão/bootstrap)
 *   - gas_app_12bancos_ssn.zip & public/gas_app_12bancos_ssn.zip (byte-idênticos)
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import JSZip from 'jszip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST_GAS_DIR = path.join(ROOT, 'dist-gas');
const GAS_DIR = path.join(ROOT, 'gas_app');

const FIXED_ZIP_DATE = new Date('2026-12-23T00:00:00.000Z');

const EMBEDDED_ASSETS = [
  {
    key: 'ssn_app_icon',
    file: path.join(ROOT, 'public/assets/aistudio/ssn_app_icon.webp'),
    mime: 'image/webp',
  },
  {
    key: 'ssn_crest_seal',
    file: path.join(ROOT, 'public/assets/aistudio/ssn_crest_seal.webp'),
    mime: 'image/webp',
  },
  {
    key: 'brasao_republica',
    file: path.join(ROOT, 'public/assets/aistudio/image_15215570.png'),
    mime: 'image/png',
  },
];

const GAS_ZIP_FILES = [
  'appsscript.json',
  'Código.gs',
  'Setup.gs',
  'Database.gs',
  'FirestoreSync.gs',
  'Splash.html',
  'Index.html',
  'AppAssets.html',
  'AppStyles.html',
  'AppBundle.html',
];

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(2)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function buildAssetsHtml() {
  const map = {};
  for (const asset of EMBEDDED_ASSETS) {
    if (!fs.existsSync(asset.file)) {
      throw new Error(`Asset obrigatório não encontrado: ${asset.file}`);
    }
    const raw = fs.readFileSync(asset.file);
    map[asset.key] = `data:${asset.mime};base64,${raw.toString('base64')}`;
  }
  const json = JSON.stringify(map).replace(/<\//g, '<\\/');
  const html = `<script>\nwindow.__SSN_EMBEDDED_ASSETS__ = ${json};\n</script>\n`;
  if (/<\/script/i.test(json)) {
    throw new Error('AppAssets.html contém sequência proibida </script no payload JSON.');
  }
  return html;
}

function sanitizeInlineScript(jsCode) {
  // Evita que strings literais com "</script" ou "<?" quebrem o parser do HtmlService.
  return jsCode
    .replace(/<\/(script)/gi, '<\\/$1')
    .replace(/<\?/g, '<\\x3f')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function sanitizeInlineStyle(cssCode) {
  return cssCode
    .replace(/<\/(style)/gi, '<\\/$1')
    .replace(/<\?/g, '\\003c ?');
}

function buildSplashHtml() {
  const sealFile = path.join(ROOT, 'public/assets/aistudio/ssn_crest_seal.webp');
  if (!fs.existsSync(sealFile)) {
    throw new Error('Imagem do Splash (ssn_crest_seal.webp) não encontrada em public/assets/aistudio/.');
  }
  const sealDataUri = `data:image/webp;base64,${fs.readFileSync(sealFile).toString('base64')}`;

  const baseLabels = [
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

  const nodes = [
    { index: 1, cx: 132, cy: 112, path: 'M 332 178 L 268 178 L 228 112 L 132 112' },
    { index: 2, cx: 74, cy: 162, path: 'M 326 190 L 204 190 L 166 162 L 74 162' },
    { index: 3, cx: 176, cy: 204, path: 'M 326 204 L 176 204' },
    { index: 4, cx: 92, cy: 254, path: 'M 332 220 L 242 220 L 206 254 L 92 254' },
    { index: 5, cx: 196, cy: 288, path: 'M 342 232 L 284 232 L 248 288 L 196 288' },
    { index: 6, cx: 268, cy: 332, path: 'M 368 242 L 314 294 L 268 332' },
    { index: 7, cx: 460, cy: 48, path: 'M 460 116 L 460 48' },
    { index: 8, cx: 788, cy: 112, path: 'M 588 178 L 652 178 L 692 112 L 788 112' },
    { index: 9, cx: 846, cy: 162, path: 'M 594 190 L 716 190 L 754 162 L 846 162' },
    { index: 10, cx: 744, cy: 204, path: 'M 594 204 L 744 204' },
    { index: 11, cx: 828, cy: 254, path: 'M 588 220 L 678 220 L 714 254 L 828 254' },
    { index: 12, cx: 724, cy: 288, path: 'M 578 232 L 636 232 L 672 288 L 724 288' },
    { index: 13, cx: 652, cy: 332, path: 'M 552 242 L 606 294 L 652 332' },
  ];

  const auxPaths = [
    'M 228 112 L 268 82 L 318 82',
    'M 692 112 L 652 82 L 602 82',
    'M 460 78 L 418 58 L 386 58',
    'M 460 78 L 502 58 L 534 58',
    'M 206 254 L 154 254',
    'M 714 254 L 766 254',
  ];

  const nodesMarkup = nodes
    .map(
      (n) =>
        `      <path class="ssn-line" data-node="${n.index}" d="${n.path}" />\n      <circle class="ssn-node-ring" data-node="${n.index}" cx="${n.cx}" cy="${n.cy}" r="9" />\n      <circle class="ssn-node-dot" data-node="${n.index}" cx="${n.cx}" cy="${n.cy}" r="3.8" />`
    )
    .join('\n');

  const auxMarkup = auxPaths.map((d) => `      <path class="ssn-line-aux" d="${d}" />`).join('\n');
  const dotsMarkup = baseLabels
    .map((_, i) => `<span class="ssn-mini-dot" data-dot="${i + 1}"></span>`)
    .join('');

  return `<div id="ssn-splash-screen" role="status" aria-live="polite" aria-label="Carregando Departamento SSN" style="position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;justify-content:space-between;background:radial-gradient(circle at 50% 44%,#1A4A3B 0%,#113329 56%,#0B221B 100%);color:#F7F6F2;font-family:'Barlow',system-ui,-apple-system,sans-serif;overflow:hidden;clip-path:inset(0 0 0 0);transition:clip-path 680ms cubic-bezier(0.77,0,0.175,1),opacity 240ms ease;">
  <style>
    @keyframes ssnGasNodePulse {
      0% { stroke: rgba(212,160,36,0.78); r: 6; opacity: 1; }
      100% { stroke: rgba(212,160,36,0); r: 16; opacity: 0; }
    }
    #ssn-splash-screen.is-leaving { clip-path: inset(0 0 100% 0); pointer-events: none; }
    #ssn-splash-screen .ssn-sp-center { position: relative; flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 32px 20px 16px; }
    #ssn-splash-screen .ssn-sp-stage { position: relative; width: min(92vw, 920px); aspect-ratio: 920 / 380; display: flex; align-items: center; justify-content: center; }
    #ssn-splash-screen .ssn-sp-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    #ssn-splash-screen .ssn-line-aux { fill: none; stroke: rgba(143,189,159,0.22); stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; }
    #ssn-splash-screen .ssn-line { fill: none; stroke: rgba(143,189,159,0.34); stroke-width: 1.35; stroke-linecap: round; stroke-linejoin: round; transition: stroke 280ms ease, filter 280ms ease; }
    #ssn-splash-screen .ssn-line.is-active { stroke: #D4A024; filter: drop-shadow(0 0 3px rgba(212,160,36,0.5)); }
    #ssn-splash-screen .ssn-node-dot { fill: rgba(143,189,159,0.48); transition: fill 260ms ease; }
    #ssn-splash-screen .ssn-node-dot.is-active { fill: #D4A024; }
    #ssn-splash-screen .ssn-node-ring { fill: none; stroke: rgba(212,160,36,0); stroke-width: 1.25; }
    #ssn-splash-screen .ssn-node-ring.is-pulse { animation: ssnGasNodePulse 1.4s cubic-bezier(0.22,1,0.36,1) infinite; }
    #ssn-splash-screen .ssn-emblem { position: relative; z-index: 2; width: clamp(108px, 16vw, 152px); height: clamp(108px, 16vw, 152px); border-radius: 9999px; border: 1.5px solid rgba(212,160,36,0.65); background: rgba(17,51,41,0.92); padding: 8px; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 0 12px rgba(212,160,36,0.06); overflow: hidden; }
    #ssn-splash-screen .ssn-emblem img { width: 100%; height: 100%; object-fit: contain; border-radius: 9999px; }
    #ssn-splash-screen .ssn-sp-hud { position: relative; z-index: 3; display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; padding: 16px clamp(20px, 4vw, 44px) 24px; }
    #ssn-splash-screen .ssn-mini-strip { display: flex; align-items: center; gap: 6px; margin-bottom: 10px; }
    #ssn-splash-screen .ssn-mini-dot { width: 6px; height: 6px; border-radius: 9999px; background: rgba(247,246,242,0.2); transition: background-color 220ms ease, transform 220ms ease; }
    #ssn-splash-screen .ssn-mini-dot.is-active { background: #D4A024; transform: scale(1.22); }
    #ssn-splash-screen .ssn-status-main { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace; font-size: clamp(10px, 1.2vw, 12px); font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: #F7F6F2; }
    #ssn-splash-screen .ssn-status-sub { margin-top: 4px; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace; font-size: 10px; letter-spacing: 0.08em; text-transform: uppercase; color: rgba(247,246,242,0.54); font-variant-numeric: tabular-nums; }
    #ssn-splash-screen .ssn-counter { font-size: clamp(54px, 9.5vw, 122px); font-weight: 800; line-height: 0.86; letter-spacing: -0.04em; font-variant-numeric: tabular-nums; color: #F7F6F2; }
    #ssn-splash-screen .ssn-counter-pct { color: #D4A024; font-size: 0.52em; vertical-align: top; margin-left: 2px; }
    #ssn-splash-screen .ssn-bottom-track { position: relative; width: 100%; height: 3px; background: rgba(247,246,242,0.1); }
    #ssn-splash-screen .ssn-bottom-fill { position: relative; height: 100%; width: 0%; background: linear-gradient(90deg, rgba(212,160,36,0.7), #D4A024); }
    #ssn-splash-screen .ssn-bottom-fill::after { content: ''; position: absolute; right: -4px; top: 50%; width: 9px; height: 9px; border-radius: 9999px; background: #D4A024; transform: translateY(-50%); box-shadow: 0 0 12px rgba(212,160,36,0.9); }
    #ssn-splash-screen .ssn-sp-err { display: none; max-width: 420px; width: 100%; margin-top: 16px; padding: 14px 16px; border-radius: 12px; border: 1px solid rgba(252,165,165,0.45); background: rgba(127,29,29,0.42); color: #FEE2E2; text-align: left; }
    #ssn-splash-screen .ssn-sp-btn { display: inline-flex; align-items: center; justify-content: center; height: 34px; padding: 0 16px; margin-top: 10px; border-radius: 8px; border: 1px solid #D4A024; background: #D4A024; color: #113329; font-weight: 700; font-size: 12px; cursor: pointer; }
    @media (max-width: 640px) {
      #ssn-splash-screen .ssn-sp-hud { flex-direction: column; align-items: stretch; }
      #ssn-splash-screen .ssn-sp-right { text-align: right; }
    }
    @media (prefers-reduced-motion: reduce) {
      #ssn-splash-screen { transition: opacity 120ms linear; }
      #ssn-splash-screen .ssn-node-ring.is-pulse { animation: none; opacity: 0; }
      #ssn-splash-screen .ssn-bottom-fill { transition: none; }
    }
  </style>
  <div class="ssn-sp-center">
    <div class="ssn-sp-stage">
      <svg class="ssn-sp-svg" viewBox="0 0 920 380" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
${auxMarkup}
${nodesMarkup}
      </svg>
      <div class="ssn-emblem" aria-hidden="true">
        <img src="${sealDataUri}" alt="" />
      </div>
    </div>
    <div style="position:relative;z-index:2;margin-top:8px;text-align:center;">
      <div style="font-size:clamp(30px,4.5vw,46px);font-weight:800;letter-spacing:0.06em;line-height:1;color:#F7F6F2;">SSN</div>
      <div style="margin-top:6px;font-size:11px;font-weight:600;letter-spacing:0.2em;text-transform:uppercase;color:rgba(247,246,242,0.7);">Departamento de Serviço Social · UFF</div>
    </div>
    <div id="ssn-splash-error" class="ssn-sp-err" role="alert">
      <div style="font-size:13px;font-weight:700;color:#FECACA;margin-bottom:4px;">Não foi possível carregar os dados iniciais</div>
      <div id="ssn-splash-error-msg" style="font-size:12px;line-height:1.45;word-break:break-word;"></div>
      <div style="text-align:center;">
        <button id="ssn-splash-retry-btn" type="button" class="ssn-sp-btn">Tentar de novo</button>
      </div>
    </div>
  </div>
  <div class="ssn-sp-hud">
    <div style="max-width:600px;min-width:0;">
      <div class="ssn-mini-strip" aria-hidden="true">${dotsMarkup}</div>
      <div id="ssn-splash-status" class="ssn-status-main">SINCRONIZANDO BASE 01/13 • CONFIGURAÇÕES &amp; CHAVES...</div>
      <div id="ssn-splash-meta" class="ssn-status-sub">13 PLANILHAS INTERLIGADAS • RETROALIMENTAÇÃO ATIVA • 0MS</div>
    </div>
    <div class="ssn-sp-right" style="text-align:right;flex-shrink:0;">
      <div style="font-size:10px;font-weight:600;letter-spacing:0.18em;text-transform:uppercase;color:rgba(247,246,242,0.58);margin-bottom:4px;">CARREGANDO / LOADING</div>
      <div class="ssn-counter"><span id="ssn-splash-pct">00</span><span class="ssn-counter-pct">%</span></div>
    </div>
  </div>
  <div class="ssn-bottom-track">
    <div id="ssn-splash-bar" class="ssn-bottom-fill"></div>
  </div>
</div>
<script>
  (function () {
    var BASES = ${JSON.stringify(baseLabels)};
    window.__SSN_PERF__ = window.__SSN_PERF__ || {};
    var startTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    window.__SSN_PERF__.splashShownAt = startTs;
    window.__SSN_SPLASH_RETRY_FN__ = null;

    var el = document.getElementById('ssn-splash-screen');
    var pctEl = document.getElementById('ssn-splash-pct');
    var barEl = document.getElementById('ssn-splash-bar');
    var stEl = document.getElementById('ssn-splash-status');
    var metaEl = document.getElementById('ssn-splash-meta');
    var errBox = document.getElementById('ssn-splash-error');
    var msgEl = document.getElementById('ssn-splash-error-msg');
    var retryBtn = document.getElementById('ssn-splash-retry-btn');

    var progress = 0;
    var finishing = false;
    var failed = false;
    var rafId = 0;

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
      var nodes = document.querySelectorAll('#ssn-splash-screen [data-node]');
      for (var i = 0; i < nodes.length; i++) {
        var nodeEl = nodes[i];
        var idx = Number(nodeEl.getAttribute('data-node') || 0);
        if (nodeEl.classList.contains('ssn-node-ring')) {
          nodeEl.classList.toggle('is-pulse', idx === activeCount && clamped < 100 && !failed);
        } else {
          nodeEl.classList.toggle('is-active', idx <= activeCount);
        }
      }
      var dots = document.querySelectorAll('#ssn-splash-screen [data-dot]');
      for (var d = 0; d < dots.length; d++) {
        var dotEl = dots[d];
        var di = Number(dotEl.getAttribute('data-dot') || 0);
        dotEl.classList.toggle('is-active', di <= activeCount);
      }
    }

    function tick() {
      if (failed) return;
      if (!finishing) {
        var delta = (90 - progress) * 0.032;
        progress = Math.min(90, progress + Math.max(0.14, delta));
        render(progress);
        rafId = requestAnimationFrame(tick);
      } else {
        progress = Math.min(100, progress + Math.max(2.6, (100 - progress) * 0.28));
        render(progress);
        if (progress < 99.9) {
          rafId = requestAnimationFrame(tick);
        } else {
          render(100);
          var nowEnd = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
          if (window.__SSN_PERF__) {
            window.__SSN_PERF__.splashHiddenAt = nowEnd;
            window.__SSN_PERF__.timeToFirstScreenMs = Math.round(nowEnd - startTs);
          }
          setTimeout(function () {
            if (el) el.classList.add('is-leaving');
            setTimeout(function () {
              if (el && el.parentNode) el.parentNode.removeChild(el);
            }, 720);
          }, 120);
        }
      }
    }

    window.registrarRetrySplash = function (fn) {
      window.__SSN_SPLASH_RETRY_FN__ = typeof fn === 'function' ? fn : null;
    };

    window.esconderSplash = function () {
      if (!el) return;
      failed = false;
      finishing = true;
    };

    window.falhaSplash = function (err) {
      if (!el) return;
      failed = true;
      cancelAnimationFrame(rafId);
      el.classList.remove('is-leaving');
      if (errBox) errBox.style.display = 'block';
      if (msgEl) msgEl.textContent = (err && err.message) ? err.message : String(err || 'Erro inesperado ao consultar o servidor.');
    };

    if (retryBtn) {
      retryBtn.addEventListener('click', function () {
        failed = false;
        finishing = false;
        progress = 0;
        startTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        if (errBox) errBox.style.display = 'none';
        render(1);
        rafId = requestAnimationFrame(tick);
        if (typeof window.__SSN_SPLASH_RETRY_FN__ === 'function') {
          window.__SSN_SPLASH_RETRY_FN__();
        }
      });
    }

    render(1);
    rafId = requestAnimationFrame(tick);
  })();
</script>
`;
}

function buildIndexHtml() {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Departamento SSN Integrado — Plataforma Integrada SSN/UFF</title>
    <meta name="theme-color" content="#1B4332" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet" />
    <?!= include('AppStyles'); ?>
  </head>
  <body>
    <?!= HtmlService.createHtmlOutputFromFile('Splash').getContent(); ?>
    <div id="root"></div>
    <script>
      window.__SSN_GAS_MODE__ = <?!= JSON.stringify(INITIAL_MODE || 'hub') ?>;
      window.__SSN_GAS_ROLE__ = <?!= JSON.stringify(INITIAL_ROLE || 'departamento') ?>;
      window.__SSN_GAS_MODULE__ = <?!= JSON.stringify(INITIAL_MODULE || 'overview') ?>;
      window.__SSN_GAS_SESSION__ = <?!= SESSION_JSON ?>;
      window.__SSN_GAS_BOOTSTRAP__ = <?!= BOOTSTRAP_JSON ?>;
      window.__SSN_PERF__ = window.__SSN_PERF__ || {};
      window.__SSN_PERF__.doGetMs = <?!= Number(typeof DOGET_MS !== 'undefined' ? DOGET_MS : 0) ?>;
    </script>
    <?!= include('AppAssets'); ?>
    <?!= include('AppBundle'); ?>
  </body>
</html>
`;
}

async function run() {
  console.log('1/5 Compilando frontend React + TypeScript + Tailwind v4 (dist-gas)...');
  fs.rmSync(DIST_GAS_DIR, { recursive: true, force: true });

  execFileSync(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['vite', 'build', '--outDir', 'dist-gas', '--emptyOutDir', '--base=./'],
    {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'production' },
    }
  );

  const assetsDir = path.join(DIST_GAS_DIR, 'assets');
  if (!fs.existsSync(assetsDir)) {
    throw new Error(`Diretório de assets não encontrado após vite build: ${assetsDir}`);
  }
  const files = fs.readdirSync(assetsDir);
  const cssFiles = files.filter((f) => f.endsWith('.css')).sort();
  const jsFiles = files.filter((f) => f.endsWith('.js')).sort();
  if (cssFiles.length === 0) throw new Error('Nenhum arquivo CSS gerado pelo Vite.');
  if (jsFiles.length !== 1) {
    throw new Error(`Esperado exatamente 1 chunk JS para GAS, encontrados ${jsFiles.length}: ${jsFiles.join(', ')}`);
  }

  console.log('2/5 Gerando AppStyles.html, AppAssets.html e AppBundle.html (classic IIFE)...');
  const rawCss = cssFiles.map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8')).join('\n');
  const safeCss = sanitizeInlineStyle(rawCss);
  if (/<\/style/i.test(safeCss) || /<\?/.test(safeCss)) {
    throw new Error('AppStyles.html contém sequência inválida após sanitização.');
  }
  const appStylesHtml = `<style>\n${safeCss}\n</style>\n`;

  const jsEntry = path.join(assetsDir, jsFiles[0]);
  const iifeResult = await esbuild.build({
    entryPoints: [jsEntry],
    bundle: true,
    format: 'iife',
    globalName: 'SSNAppBundle',
    target: ['es2020'],
    minify: true,
    legalComments: 'none',
    write: false,
    define: {
      'import.meta.env': JSON.stringify({
        MODE: 'production',
        PROD: true,
        DEV: false,
        BASE_URL: './',
      }),
    },
    logLevel: 'warning',
  });

  const bundledJs = iifeResult.outputFiles[0].text;
  const safeJs = sanitizeInlineScript(bundledJs);
  if (/<\/script/i.test(safeJs)) {
    throw new Error('AppBundle.html contém sequência proibida </script após sanitização.');
  }
  if (/<\?/.test(safeJs)) {
    throw new Error('AppBundle.html contém sequência proibida <? após sanitização.');
  }

  // Valida sintaxe JS clássica sem executar código (pega import.meta/export/import reais).
  new vm.Script(safeJs, { filename: 'AppBundle.js' });

  const appBundleHtml = `<script>\n${safeJs}\n</script>\n`;
  const appAssetsHtml = buildAssetsHtml();
  const splashHtml = buildSplashHtml();
  const indexHtml = buildIndexHtml();

  fs.mkdirSync(GAS_DIR, { recursive: true });
  fs.writeFileSync(path.join(GAS_DIR, 'Splash.html'), splashHtml, 'utf8');
  fs.writeFileSync(path.join(GAS_DIR, 'AppAssets.html'), appAssetsHtml, 'utf8');
  fs.writeFileSync(path.join(GAS_DIR, 'AppStyles.html'), appStylesHtml, 'utf8');
  fs.writeFileSync(path.join(GAS_DIR, 'AppBundle.html'), appBundleHtml, 'utf8');
  fs.writeFileSync(path.join(GAS_DIR, 'Index.html'), indexHtml, 'utf8');

  // Remove pasta temporária de build para manter workspace limpo.
  fs.rmSync(DIST_GAS_DIR, { recursive: true, force: true });

  console.log('3/5 Validando sintaxe dos arquivos .gs em gas_app/...');
  for (const name of ['Código.gs', 'Setup.gs', 'Database.gs', 'FirestoreSync.gs']) {
    const filePath = path.join(GAS_DIR, name);
    const code = fs.readFileSync(filePath, 'utf8');
    new vm.Script(code, { filename: name });
    console.log(`   OK ${name} (${formatBytes(Buffer.byteLength(code, 'utf8'))})`);
  }

  console.log('4/5 Validando presença de todos os arquivos do pacote ZIP...');
  const zip = new JSZip();
  for (const relName of GAS_ZIP_FILES) {
    const full = path.join(GAS_DIR, relName);
    if (!fs.existsSync(full)) {
      throw new Error(`Arquivo ausente para empacotamento GAS: ${full}`);
    }
    const content = fs.readFileSync(full);
    zip.file(relName, content, {
      date: FIXED_ZIP_DATE,
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    });
    console.log(`   + ${relName} (${formatBytes(content.length)})`);
  }

  console.log('5/5 Gerando gas_app_12bancos_ssn.zip e public/gas_app_12bancos_ssn.zip...');
  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
    platform: 'UNIX',
  });

  const outRoot = path.join(ROOT, 'gas_app_12bancos_ssn.zip');
  const outPublic = path.join(ROOT, 'public/gas_app_12bancos_ssn.zip');
  fs.writeFileSync(outRoot, zipBuffer);
  fs.writeFileSync(outPublic, zipBuffer);

  const hash = sha256(zipBuffer);
  console.log('\nBUILD GAS 1:1 CONCLUÍDO COM SUCESSO');
  console.log(`- Arquivos no ZIP: ${GAS_ZIP_FILES.length}`);
  console.log(`- Tamanho ZIP:     ${zipBuffer.length} bytes (${formatBytes(zipBuffer.length)})`);
  console.log(`- SHA-256:         ${hash}`);
}

run().catch((err) => {
  console.error('\nERRO no build GAS 1:1:', err);
  process.exit(1);
});
