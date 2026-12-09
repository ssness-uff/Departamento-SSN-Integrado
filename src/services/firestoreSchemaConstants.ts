import blueprint from '../../firebase-blueprint.json';

/**
 * Constantes e expressões regulares derivadas diretamente de firebase-blueprint.json
 * para garantir sincronia estrita entre validação frontend e firestore.rules.
 */
export const BLUEPRINT_ID_MAX_LEN = blueprint.entities.UserAccount.properties.uid.maxLength;
export const BLUEPRINT_ID_REGEX = new RegExp(
  blueprint.entities.UserAccount.properties.uid.pattern
);

export const BLUEPRINT_DISPLAY_NAME_MAX_LEN =
  blueprint.entities.UserAccount.properties.displayName.maxLength;

export const BLUEPRINT_EMAIL_MAX_LEN =
  blueprint.entities.UserPrivateProfile.properties.email.maxLength;
export const BLUEPRINT_EMAIL_REGEX = new RegExp(
  blueprint.entities.UserPrivateProfile.properties.email.pattern
);

export const BLUEPRINT_DOMAIN_ID_MAX_LEN =
  blueprint.entities.SsnDomainSnapshot.properties.domainId.maxLength;
export const BLUEPRINT_DOMAIN_ID_REGEX = new RegExp(
  blueprint.entities.SsnDomainSnapshot.properties.domainId.pattern
);

export const BLUEPRINT_SEMESTRE_MAX_LEN =
  blueprint.entities.MapaSubmissionRecord.properties.semestre.maxLength;
export const BLUEPRINT_SEMESTRE_REGEX = new RegExp(
  blueprint.entities.MapaSubmissionRecord.properties.semestre.pattern
);

export const FIRESTORE_DOMAIN_IDS = blueprint.entities.SsnDomainSnapshot.properties.domainId
  .enum as readonly SsnFirestoreDomainId[];

export type SsnFirestoreDomainId =
  | 'config_cadastros'
  | 'planejamento_grade'
  | 'mapa_producao'
  | 'sei_scdp'
  | 'dts_comissoes'
  | 'plenarias_ssn'
  | 'concursos_selecoes'
  | 'gedoc_patrimonio'
  | 'colegiado_links'
  | 'atividades_acesso';

export const FIRESTORE_DOMAIN_MAX_BYTES = 750_000;
export const FIRESTORE_PUBLIC_DOCENTES_MAX = 150;
export const FIRESTORE_PUBLIC_DISCIPLINAS_MAX = 250;

export function sanitizeFirestoreId(raw: string, fallback = 'doc_ssn'): string {
  const clean = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, BLUEPRINT_ID_MAX_LEN);
  return clean && BLUEPRINT_ID_REGEX.test(clean) ? clean : fallback;
}

export function clampBlueprintString(value: string, maxLen: number): string {
  return String(value || '').trim().slice(0, maxLen);
}
