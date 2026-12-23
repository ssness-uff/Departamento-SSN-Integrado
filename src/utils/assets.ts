/**
 * Resolutor universal de ativos institucionais (Web AI Studio vs. Google Apps Script HtmlService).
 * No ambiente Web retorna os caminhos públicos locais (/assets/aistudio/...).
 * Dentro do sandbox do Apps Script resolve a partir de window.__SSN_EMBEDDED_ASSETS__
 * (data URIs geradas automaticamente pelo build 1:1 em gas_app/AppAssets.html).
 */
export type SsnAssetKey = 'ssn_app_icon' | 'ssn_crest_seal' | 'brasao_republica';

const ASSET_PATHS: Record<SsnAssetKey, string> = {
  ssn_app_icon: '/assets/aistudio/ssn_app_icon.webp',
  ssn_crest_seal: '/assets/aistudio/ssn_crest_seal.webp',
  brasao_republica: '/assets/aistudio/image_15215570.png',
};

declare global {
  interface Window {
    __SSN_EMBEDDED_ASSETS__?: Partial<Record<SsnAssetKey, string>>;
  }
}

export function resolveAppAsset(key: SsnAssetKey): string {
  if (typeof window !== 'undefined') {
    const embedded = window.__SSN_EMBEDDED_ASSETS__?.[key];
    if (embedded && embedded.startsWith('data:image/')) {
      return embedded;
    }
  }
  return ASSET_PATHS[key];
}
