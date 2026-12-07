// Utilitários centrais de sanitização e prevenção contra XSS, URL injection, CSV Formula Injection e JSON inválido.

const SAFE_HTTP_PROTOCOLS = new Set(['http:', 'https:']);

/**
 * Valida e sanitiza URLs externas ou relativas para href/iframe.
 * Bloqueia javascript:, data:, vbscript: e esquemas inesperados.
 */
export function sanitizeHttpUrl(rawUrl: string | null | undefined, fallback = ''): string {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? fallback : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (!SAFE_HTTP_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return fallback;
    }
    return parsed.toString();
  } catch {
    return fallback;
  }
}

/**
 * Escapa caracteres especiais HTML para interpolação segura em documentos exportados/impressão.
 */
export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Remove tags perigosas (<script>, <iframe>, <object>, <embed>, <base>, <meta>),
 * atributos de eventos inline (on*) e URIs javascript:/data:text/html antes de imprimir HTML.
 */
export function sanitizeHtmlFragment(rawHtml: string | null | undefined): string {
  let html = String(rawHtml ?? '');
  if (!html) return '';

  // Remove tags executáveis ou de embedding perigoso com conteúdo
  html = html.replace(/<\s*(script|iframe|object|embed|applet|base|link|meta)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
  // Remove self-closing ou tags abertas dessas mesmas famílias
  html = html.replace(/<\s*(script|iframe|object|embed|applet|base|link|meta)\b[^>]*\/?>/gi, '');
  // Remove event handlers inline (onclick=, onerror=, onload= etc.) com aspas duplas, simples ou sem aspas
  html = html.replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  // Neutraliza href/src com javascript:, vbscript: ou data:text/html
  html = html.replace(
    /(\s(?:href|src|xlink:href|action|formaction)\s*=\s*)(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[\s\S]*?\2/gi,
    '$1$2#$2'
  );
  html = html.replace(
    /(\s(?:href|src|xlink:href|action|formaction)\s*=\s*)(?:javascript|vbscript|data\s*:\s*text\/html)[^\s>]*/gi,
    '$1"#" '
  );
  // Neutraliza expression() / javascript: em CSS inline
  html = html.replace(/expression\s*\([^)]*\)/gi, '');
  html = html.replace(/url\s*\(\s*["']?\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^)]*\)/gi, 'none');

  return html;
}

/**
 * Neutraliza CSV Formula Injection (=, +, -, @, tab, CR) e aplica escape RFC 4180 para ';' ou ','.
 */
export function escapeCsvCell(raw: unknown): string {
  let text = String(raw ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * Parse defensivo de JSON (localStorage / drafts) com validação de erro silenciosa para fallback seguro.
 */
export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    const parsed = JSON.parse(raw);
    return (parsed === null || parsed === undefined ? fallback : parsed) as T;
  } catch {
    return fallback;
  }
}
