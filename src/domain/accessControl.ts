import {
  AccessControlState,
  AccessKeyRecord,
  AccessRole,
  ConcursoCertame,
  ModuloHubId,
  RoleCapabilities,
} from './types';

export const ALL_HUB_MODULES: ModuloHubId[] = [
  'overview',
  'planejamento',
  'mapa-form',
  'sei-scdp',
  'dts',
  'plenarias',
  'concursos',
  'gedoc',
  'patrimonio',
  'colegiado',
  'sistemas-uff',
  'workspace',
];

export const COMISSAO_ALLOWED_MODULES: ModuloHubId[] = ['planejamento', 'mapa-form'];
export const COMISSAO_EXTRA_MAX = 7;

export const BANCA_ALLOWED_MODULES: ModuloHubId[] = ['concursos', 'gedoc'];

export const ACCESS_ROLE_LABELS: Record<AccessRole, string> = {
  departamento: 'Departamento / Chefia',
  comissao_planejamento: 'Comissão de Planejamento',
  banca_temporaria: 'Banca Temporária',
  docente_respondente: 'Docente Respondente (Formulário)',
};

export const DEFAULT_ACCESS_CONTROL_STATE: AccessControlState = {
  activeRole: 'departamento',
  activeLabel: 'Perfil Padrão (Departamento SSN)',
  keys: [],
};

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateSaltHex(byteLength: number = 16): string {
  const buf = new Uint8Array(byteLength);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < byteLength; i++) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(buf);
}

export async function hashAccessSecret(
  secret: string,
  salt?: string
): Promise<{ salt: string; hashHex: string }> {
  const cleanSecret = secret.trim();
  if (!cleanSecret) {
    throw new Error('A chave de acesso não pode ser vazia.');
  }
  const effectiveSalt = salt || generateSaltHex(16);
  const encoder = new TextEncoder();
  const data = encoder.encode(`${effectiveSalt}::${cleanSecret}`);
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (crypto.subtle) indisponível neste ambiente.');
  }
  const digest = await subtle.digest('SHA-256', data);
  return {
    salt: effectiveSalt,
    hashHex: bytesToHex(new Uint8Array(digest)),
  };
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isDateWithinWindow(
  todayIso: string,
  validFrom?: string,
  validTo?: string
): boolean {
  const day = todayIso.slice(0, 10);
  if (validFrom && day < validFrom.slice(0, 10)) return false;
  if (validTo && day > validTo.slice(0, 10)) return false;
  return true;
}

export function resolveEffectiveKeyWindow(
  key: AccessKeyRecord,
  certames: ConcursoCertame[] = []
): { validFrom?: string; validTo?: string } {
  const linked = key.certameId
    ? certames.find((c) => c.id === key.certameId)
    : undefined;
  return {
    validFrom: key.validFrom || linked?.dataInicio || undefined,
    validTo: key.validTo || linked?.dataFim || undefined,
  };
}

export async function createAccessKeyRecord(params: {
  label: string;
  role: AccessRole;
  secret: string;
  docenteNome?: string;
  email?: string;
  certameId?: string;
  validFrom?: string;
  validTo?: string;
}): Promise<AccessKeyRecord> {
  const { salt, hashHex } = await hashAccessSecret(params.secret);
  const cleanEmail = params.email ? params.email.trim().toLowerCase() : undefined;
  return {
    id: `KEY-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: params.label.trim() || ACCESS_ROLE_LABELS[params.role],
    role: params.role,
    docenteNome: params.docenteNome?.trim() || undefined,
    email: cleanEmail || undefined,
    salt,
    hashHex,
    certameId: params.certameId || undefined,
    validFrom: params.validFrom || undefined,
    validTo: params.validTo || undefined,
    createdAt: new Date().toISOString(),
    revoked: false,
  };
}

export async function verifyAccessKey(
  secret: string,
  keys: AccessKeyRecord[],
  certames: ConcursoCertame[] = [],
  nowIso: string = new Date().toISOString().slice(0, 10),
  email?: string
): Promise<{
  ok: boolean;
  matchedKey?: AccessKeyRecord;
  reason?: string;
}> {
  const clean = secret.trim();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!clean) {
    return { ok: false, reason: 'Informe uma chave de acesso para autenticação.' };
  }

  for (const key of keys) {
    if (key.revoked) continue;
    const { hashHex } = await hashAccessSecret(clean, key.salt);
    if (timingSafeHexEqual(hashHex, key.hashHex)) {
      if (key.email && cleanEmail !== key.email.trim().toLowerCase()) {
        return {
          ok: false,
          reason:
            'Esta chave está vinculada a um e-mail institucional @id.uff.br específico. Informe o mesmo e-mail cadastrado.',
        };
      }
      if (key.role === 'banca_temporaria') {
        const win = resolveEffectiveKeyWindow(key, certames);
        if (!isDateWithinWindow(nowIso, win.validFrom, win.validTo)) {
          return {
            ok: false,
            reason: `Chave temporária de Banca fora da janela do certame (${win.validFrom || '—'} a ${win.validTo || '—'}).`,
          };
        }
      }
      return { ok: true, matchedKey: key };
    }
  }

  return { ok: false, reason: 'Chave não reconhecida ou revogada.' };
}

export function evaluateRoleCapabilities(
  role: AccessRole,
  certames: ConcursoCertame[] = [],
  activeKey?: AccessKeyRecord,
  nowIso: string = new Date().toISOString().slice(0, 10)
): RoleCapabilities {
  if (role === 'departamento') {
    return {
      role,
      canEditAfastamentos: true,
      canViewSiapeInDts: true,
      canRotateOptativas: true,
      canManageAccessKeys: true,
      canEditCadastrosMestres: true,
      canEditBaseDocentes: true,
      canAccessHubFromForm: true,
      canAccessCentralHub: true,
      allowedModules: ALL_HUB_MODULES,
    };
  }

  if (role === 'comissao_planejamento') {
    return {
      role,
      canEditAfastamentos: false,
      canViewSiapeInDts: false,
      canRotateOptativas: false,
      canManageAccessKeys: false,
      canEditCadastrosMestres: false,
      canEditBaseDocentes: false,
      canAccessHubFromForm: true,
      canAccessCentralHub: true,
      allowedModules: COMISSAO_ALLOWED_MODULES,
    };
  }

  if (role === 'docente_respondente') {
    return {
      role,
      canEditAfastamentos: false,
      canViewSiapeInDts: false,
      canRotateOptativas: false,
      canManageAccessKeys: false,
      canEditCadastrosMestres: false,
      canEditBaseDocentes: false,
      canAccessHubFromForm: false,
      canAccessCentralHub: false,
      allowedModules: [],
    };
  }

  // banca_temporaria
  const win = activeKey
    ? resolveEffectiveKeyWindow(activeKey, certames)
    : { validFrom: undefined, validTo: undefined };
  const windowActive = activeKey
    ? !activeKey.revoked && isDateWithinWindow(nowIso, win.validFrom, win.validTo)
    : true;

  return {
    role,
    canEditAfastamentos: false,
    canViewSiapeInDts: false,
    canRotateOptativas: false,
    canManageAccessKeys: false,
    canEditCadastrosMestres: false,
    canEditBaseDocentes: false,
    canAccessHubFromForm: false,
    canAccessCentralHub: windowActive,
    allowedModules: windowActive ? BANCA_ALLOWED_MODULES : [],
    windowExpired: !windowActive,
    activeCertameId: activeKey?.certameId,
  };
}
