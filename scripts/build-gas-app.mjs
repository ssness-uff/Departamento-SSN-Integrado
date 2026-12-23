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
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&family=Source+Serif+4:opsz,wght@8..60,500;8..60,600;8..60,700&display=swap" rel="stylesheet" />
    <?!= include('AppStyles'); ?>
  </head>
  <body>
    <div id="root">
      <div id="ssn-gas-boot-loader" style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F3F6F1;color:#111D13;font-family:'Inter',system-ui,sans-serif;padding:24px;">
        <div style="text-align:center;max-width:420px;">
          <div style="font-family:'Source Serif 4',Georgia,serif;font-size:20px;font-weight:600;color:#0F2E12;margin-bottom:6px;">
            Departamento SSN Integrado
          </div>
          <div style="font-size:13px;color:#586A5B;">
            Carregando interface 1:1 e os 12 Bancos de Dados...
          </div>
        </div>
      </div>
    </div>
    <script>
      window.__SSN_GAS_MODE__ = <?!= JSON.stringify(INITIAL_MODE || 'hub') ?>;
      window.__SSN_GAS_ROLE__ = <?!= JSON.stringify(INITIAL_ROLE || 'departamento') ?>;
      window.__SSN_GAS_MODULE__ = <?!= JSON.stringify(INITIAL_MODULE || 'overview') ?>;
      window.__SSN_GAS_SESSION__ = <?!= SESSION_JSON ?>;
      window.__SSN_GAS_BOOTSTRAP__ = <?!= BOOTSTRAP_JSON ?>;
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
  const indexHtml = buildIndexHtml();

  fs.mkdirSync(GAS_DIR, { recursive: true });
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
