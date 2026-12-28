import { ModuloHubId, RouteMode } from '../../domain/types';

export const STORAGE_KEY = 'ssn_operacoes_state_v2';

export const VALID_MODULES: ReadonlySet<ModuloHubId> = new Set<ModuloHubId>([
  'overview',
  'planejamento',
  'mapa-form',
  'sei-scdp',
  'dts',
  'plenarias',
  'concursos',
  'colegiado',
  'gedoc',
  'patrimonio',
  'sistemas-uff',
  'workspace',
]);

export const MODULES_WITH_GLOBAL_FILTER: ReadonlySet<ModuloHubId> = new Set<ModuloHubId>([
  'planejamento',
  'mapa-form',
  'sei-scdp',
  'dts',
  'plenarias',
  'colegiado',
]);

export interface ToastMessage {
  id: string;
  text: string;
  canUndo?: boolean;
}

export function getInitialActiveModule(): ModuloHubId {
  if (
    typeof window !== 'undefined' &&
    window.__SSN_GAS_MODULE__ &&
    VALID_MODULES.has(window.__SSN_GAS_MODULE__)
  ) {
    return window.__SSN_GAS_MODULE__;
  }
  try {
    const mod = new URLSearchParams(window.location.search).get('modulo') as ModuloHubId | null;
    if (mod && VALID_MODULES.has(mod)) return mod;
  } catch {
    // Fallback seguro
  }
  return 'overview';
}

export function getInitialRouteMode(): RouteMode {
  if (typeof window !== 'undefined' && window.__SSN_GAS_MODE__) {
    return window.__SSN_GAS_MODE__;
  }
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  const perfil = params.get('perfil');
  if (mode === 'form' || perfil === 'respondente') return 'form';
  if (mode === 'gestao-manual') return 'gestao-manual';
  return 'hub';
}

export function getIsRespondentUrl(): boolean {
  if (typeof window !== 'undefined' && window.__SSN_GAS_ROLE__ === 'docente_respondente') {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get('perfil') === 'respondente';
}
