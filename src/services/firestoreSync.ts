import { User } from 'firebase/auth';
import {
  collection,
  doc,
  DocumentSnapshot,
  getDoc,
  getDocFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { FormRespostaMapa, UnifiedOperationsState } from '../domain/types';
import { getDisciplinasVisiveisCatalogo, getDocentesElegiveisFormulario } from '../domain/integration';
import { stripPiiFields } from '../domain/normalization';
import { ensureUniqueDocentes } from '../domain/unification';
import {
  db,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from '../firebase';
import {
  BLUEPRINT_DISPLAY_NAME_MAX_LEN,
  BLUEPRINT_EMAIL_MAX_LEN,
  BLUEPRINT_EMAIL_REGEX,
  BLUEPRINT_SEMESTRE_REGEX,
  clampBlueprintString,
  FIRESTORE_DOMAIN_IDS,
  FIRESTORE_DOMAIN_MAX_BYTES,
  FIRESTORE_PUBLIC_DISCIPLINAS_MAX,
  FIRESTORE_PUBLIC_DOCENTES_MAX,
  sanitizeFirestoreId,
  SsnFirestoreDomainId,
} from './firestoreSchemaConstants';
import { isBootstrappedDeptAdminEmail } from './googleAuth';

export type FirestoreUserRole = 'docente' | 'comissao' | 'banca' | 'departamento' | 'admin';

export interface CloudSubmissaoItem {
  submissionId: string;
  ownerUid: string;
  semestre: string;
  docenteNome: string;
  status: 'enviada' | 'integrada';
  resposta: Omit<FormRespostaMapa, 'id' | 'enviadoEm'> & Partial<Pick<FormRespostaMapa, 'id' | 'enviadoEm'>>;
}

export function stripUndefinedForFirestore<T>(input: T): T {
  if (input === undefined) {
    return null as unknown as T;
  }
  if (input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedForFirestore(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (v === undefined) continue;
    out[k] = stripUndefinedForFirestore(v);
  }
  return out as T;
}

export function estimateUtf8Bytes(value: unknown): number {
  const text = JSON.stringify(value) || '{}';
  return new TextEncoder().encode(text).length;
}

export function computePayloadFingerprint(value: unknown): string {
  return JSON.stringify(value) || '{}';
}

export function splitStateToDomainPayloads(
  state: UnifiedOperationsState
): Record<SsnFirestoreDomainId, Record<string, unknown>> {
  return {
    config_cadastros: stripUndefinedForFirestore({
      semestreAtivo: state.semestreAtivo,
      semestreStatus: state.semestreStatus || {},
      sheetIds: state.sheetIds,
      docentes: state.docentes,
      salas: state.salas,
      disciplinasCatalogo: state.disciplinasCatalogo,
      regrasCH: state.regrasCH,
      criteriosOptativas: state.criteriosOptativas || [],
      docentesOcultosSemestre: state.docentesOcultosSemestre || {},
      docenteAliasMap: state.docenteAliasMap || {},
      docentesExcluidos: state.docentesExcluidos || [],
      salasExcluidas: state.salasExcluidas || [],
      disciplinasExcluidas: state.disciplinasExcluidas || [],
    }),
    planejamento_grade: stripUndefinedForFirestore({
      alocacoesGrade: state.alocacoesGrade,
      projecoes: state.projecoes,
      filaOptativas: state.filaOptativas,
      qtdOptativasPlanejada: state.qtdOptativasPlanejada,
      afastamentos: state.afastamentos,
    }),
    mapa_producao: stripUndefinedForFirestore({
      respostasFormulario: state.respostasFormulario,
      mapaOptativas: state.mapaOptativas || [],
      mapaOrientacoes: state.mapaOrientacoes || [],
      mapaPesquisas: state.mapaPesquisas || [],
      mapaExtensoes: state.mapaExtensoes || [],
      mapaLicencas: state.mapaLicencas || [],
      mapaSugestoes: state.mapaSugestoes || [],
      mapaEntregas: state.mapaEntregas || [],
      alertasConferidos: state.alertasConferidos || [],
      auditoriaMapa: (state.auditoriaMapa || []).slice(0, 60),
    }),
    sei_scdp: stripUndefinedForFirestore({
      sei: state.sei,
      scdp: state.scdp,
      automacoes: state.automacoes,
      checklists: state.checklists,
    }),
    dts_comissoes: stripUndefinedForFirestore({
      dtsPublicacoes: state.dtsPublicacoes || [],
      membrosNaoDocentes: state.membrosNaoDocentes || [],
    }),
    plenarias_ssn: stripUndefinedForFirestore({
      plenarias: state.plenarias,
      plenariaPreparacoes: state.plenariaPreparacoes || [],
    }),
    concursos_selecoes: stripUndefinedForFirestore({
      concursosCertames: state.concursosCertames || [],
    }),
    gedoc_patrimonio: stripUndefinedForFirestore({
      gedocDocumentos: state.gedocDocumentos || [],
      patrimonioBens: state.patrimonioBens || [],
      patrimonioCompras: state.patrimonioCompras || [],
    }),
    colegiado_links: stripUndefinedForFirestore({
      ementas: state.ementas,
      funcional: state.funcional,
      sistemasUffLinks: state.sistemasUffLinks || [],
    }),
    atividades_acesso: stripUndefinedForFirestore({
      atividadesRecentes: (state.atividadesRecentes || []).slice(0, 30),
      accessControl: state.accessControl || null,
    }),
  };
}

export function mergeDomainSnapshotsIntoState(
  base: UnifiedOperationsState,
  snapshots: Partial<Record<SsnFirestoreDomainId, Record<string, unknown>>>
): UnifiedOperationsState {
  let next: UnifiedOperationsState = { ...base };
  for (const domainId of FIRESTORE_DOMAIN_IDS) {
    const payload = snapshots[domainId];
    if (!payload || typeof payload !== 'object') continue;
    next = {
      ...next,
      ...(payload as Partial<UnifiedOperationsState>),
    };
  }
  if (Array.isArray(next.docentes)) {
    next = {
      ...next,
      docentes: ensureUniqueDocentes(next.docentes, next.docenteAliasMap, next.docentesExcluidos),
    };
  }
  return next;
}

export function getAllowedReadDomainsForRole(role: FirestoreUserRole): SsnFirestoreDomainId[] {
  if (role === 'admin' || role === 'departamento') {
    return [...FIRESTORE_DOMAIN_IDS];
  }
  if (role === 'comissao') {
    return ['config_cadastros', 'planejamento_grade', 'mapa_producao', 'colegiado_links'];
  }
  if (role === 'banca') {
    return ['concursos_selecoes', 'gedoc_patrimonio', 'config_cadastros'];
  }
  return [];
}

export function getAllowedWriteDomainsForRole(role: FirestoreUserRole): SsnFirestoreDomainId[] {
  if (role === 'admin' || role === 'departamento') {
    return [...FIRESTORE_DOMAIN_IDS];
  }
  if (role === 'comissao') {
    return ['planejamento_grade', 'mapa_producao'];
  }
  if (role === 'banca') {
    return ['concursos_selecoes', 'gedoc_patrimonio'];
  }
  return [];
}

export async function ensureUserAccountRecords(user: User): Promise<FirestoreUserRole> {
  if (!user.emailVerified) {
    return 'docente';
  }
  const uid = sanitizeFirestoreId(user.uid);
  const displayName = clampBlueprintString(
    user.displayName || user.email?.split('@')[0] || 'Docente SSN',
    BLUEPRINT_DISPLAY_NAME_MAX_LEN
  );
  const email = clampBlueprintString(user.email || '', BLUEPRINT_EMAIL_MAX_LEN).toLowerCase();
  const bootstrappedAdmin = isBootstrappedDeptAdminEmail(email);

  const userDocPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  let resolvedRole: FirestoreUserRole = bootstrappedAdmin ? 'departamento' : 'docente';

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        role: resolvedRole,
        status: 'ativo',
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data() as { role?: FirestoreUserRole; status?: string; displayName?: string };
      if (data.status === 'ativo' && data.role) {
        resolvedRole = bootstrappedAdmin && data.role === 'docente' ? 'departamento' : data.role;
      }
      const needsRoleSync = bootstrappedAdmin && data.status === 'ativo' && data.role === 'docente';
      if (data.displayName !== displayName || needsRoleSync) {
        await updateDoc(userRef, {
          ...(needsRoleSync ? { role: 'departamento' } : {}),
          displayName,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn(
        `[Firestore offline] Não foi possível ler/atualizar ${userDocPath}; mantendo perfil local (${resolvedRole}).`
      );
      return resolvedRole;
    }
    handleFirestoreError(error, OperationType.WRITE, userDocPath);
  }

  if (email && BLUEPRINT_EMAIL_REGEX.test(email)) {
    const privPath = `users/${uid}/private/profile`;
    const privRef = doc(db, 'users', uid, 'private', 'profile');
    try {
      const privSnap = await getDoc(privRef);
      if (!privSnap.exists()) {
        await setDoc(privRef, {
          uid,
          email,
          displayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const pData = privSnap.data() as { email?: string; displayName?: string };
        if (pData.email !== email || pData.displayName !== displayName) {
          await updateDoc(privRef, {
            email,
            displayName,
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      if (isFirestoreOfflineError(error)) {
        console.warn(`[Firestore offline] Perfil privado pendente em ${privPath}.`);
        return resolvedRole;
      }
      handleFirestoreError(error, OperationType.WRITE, privPath);
    }
  }

  return resolvedRole;
}

export function subscribeDomainSnapshots(
  domainIds: SsnFirestoreDomainId[],
  onDomainSnapshot: (
    domainId: SsnFirestoreDomainId,
    payload: Record<string, unknown> | null,
    version: number
  ) => void
): () => void {
  const unsubs = domainIds.map((domainId) => {
    const path = `ssn_domains/${domainId}`;
    return onSnapshot(
      doc(db, 'ssn_domains', domainId),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        if (!snap.exists()) {
          onDomainSnapshot(domainId, null, 0);
          return;
        }
        const data = snap.data() as { payload?: Record<string, unknown>; version?: number };
        onDomainSnapshot(domainId, data.payload || null, Number(data.version || 1));
      },
      (error) => {
        if (isFirestoreOfflineError(error)) {
          console.warn(`[Firestore offline] Listener pausado em ${path}.`);
          return;
        }
        handleFirestoreError(error, OperationType.GET, path);
      }
    );
  });

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

const domainWriteQueues = new Map<SsnFirestoreDomainId, Promise<unknown>>();
const queuedResultVersions = new Map<SsnFirestoreDomainId, number>();

async function getDomainSnapshotFresh(
  ref: ReturnType<typeof doc>
): Promise<DocumentSnapshot> {
  try {
    return await getDocFromServer(ref);
  } catch {
    return await getDoc(ref);
  }
}

export async function writeSingleDomainSnapshot(params: {
  domainId: SsnFirestoreDomainId;
  payload: Record<string, unknown>;
  currentVersion: number;
  user: User;
}): Promise<number> {
  const previous = domainWriteQueues.get(params.domainId) || Promise.resolve();
  const task = previous
    .catch(() => undefined)
    .then(async () => {
      const queuedHint = queuedResultVersions.get(params.domainId) || 0;
      const effectiveVersion = Math.max(params.currentVersion || 0, queuedHint);
      const nextVer = await writeSingleDomainSnapshotInternal({
        ...params,
        currentVersion: effectiveVersion,
      });
      queuedResultVersions.set(params.domainId, nextVer);
      return nextVer;
    });
  domainWriteQueues.set(params.domainId, task);
  try {
    return await task;
  } finally {
    if (domainWriteQueues.get(params.domainId) === task) {
      domainWriteQueues.delete(params.domainId);
      queuedResultVersions.delete(params.domainId);
    }
  }
}

async function writeSingleDomainSnapshotInternal(params: {
  domainId: SsnFirestoreDomainId;
  payload: Record<string, unknown>;
  currentVersion: number;
  user: User;
}): Promise<number> {
  const { domainId, payload, currentVersion, user } = params;
  const cleanPayload = stripUndefinedForFirestore(payload);
  const payloadSizeBytes = estimateUtf8Bytes(cleanPayload);

  if (payloadSizeBytes > FIRESTORE_DOMAIN_MAX_BYTES) {
    throw new Error(
      `Domínio "${domainId}" excedeu o limite seguro (${payloadSizeBytes} > ${FIRESTORE_DOMAIN_MAX_BYTES} bytes).`
    );
  }

  const uid = sanitizeFirestoreId(user.uid);
  const updatedByLabel =
    clampBlueprintString(
      user.displayName || user.email || 'Operador SSN',
      BLUEPRINT_DISPLAY_NAME_MAX_LEN
    ) || 'Operador SSN';
  const path = `ssn_domains/${domainId}`;
  const ref = doc(db, 'ssn_domains', domainId);

  const performCreateOrRepair = async (
    existingData?: Record<string, unknown>
  ): Promise<number> => {
    const existingVer =
      typeof existingData?.version === 'number' && existingData.version >= 1
        ? existingData.version
        : 0;
    const nextVer = existingVer >= 1 ? existingVer + 1 : 1;
    const createdAtValue = existingData?.createdAt || serverTimestamp();
    await setDoc(ref, {
      domainId,
      version: nextVer,
      payload: cleanPayload,
      payloadSizeBytes,
      updatedByUid: uid,
      updatedByLabel,
      createdAt: createdAtValue,
      updatedAt: serverTimestamp(),
    });
    return nextVer;
  };

  if (!currentVersion || currentVersion < 1) {
    try {
      const existingSnap = await getDomainSnapshotFresh(ref);
      if (!existingSnap.exists()) {
        return await performCreateOrRepair();
      }
      const existingData = existingSnap.data() as Record<string, unknown>;
      const hasValidSchema =
        existingData.domainId === domainId &&
        Boolean(existingData.createdAt) &&
        typeof existingData.version === 'number' &&
        existingData.version >= 1;
      if (!hasValidSchema) {
        return await performCreateOrRepair(existingData);
      }
      const nextVer = Number(existingData.version) + 1;
      await updateDoc(ref, {
        version: nextVer,
        payload: cleanPayload,
        payloadSizeBytes,
        updatedByUid: uid,
        updatedByLabel,
        updatedAt: serverTimestamp(),
      });
      return nextVer;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  const nextVer = currentVersion + 1;
  try {
    await updateDoc(ref, {
      version: nextVer,
      payload: cleanPayload,
      payloadSizeBytes,
      updatedByUid: uid,
      updatedByLabel,
      updatedAt: serverTimestamp(),
    });
    return nextVer;
  } catch (error) {
    // Recupera conflito de versão ou documento legado/ausente lendo direto do servidor
    let lastError: unknown = error;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const freshSnap = await getDomainSnapshotFresh(ref);
        if (!freshSnap.exists()) {
          return await performCreateOrRepair();
        }
        const existingData = freshSnap.data() as Record<string, unknown>;
        const hasValidSchema =
          existingData.domainId === domainId &&
          Boolean(existingData.createdAt) &&
          typeof existingData.version === 'number' &&
          existingData.version >= 1;
        if (!hasValidSchema) {
          return await performCreateOrRepair(existingData);
        }
        const remoteVer = Number(existingData.version);
        const retryVer = remoteVer + 1;
        await updateDoc(ref, {
          version: retryVer,
          payload: cleanPayload,
          payloadSizeBytes,
          updatedByUid: uid,
          updatedByLabel,
          updatedAt: serverTimestamp(),
        });
        return retryVer;
      } catch (retryErr) {
        lastError = retryErr;
      }
    }
    handleFirestoreError(lastError, OperationType.UPDATE, path);
  }
}

export async function syncPublicFormCatalog(
  user: User,
  state: UnifiedOperationsState
): Promise<void> {
  if (!user.emailVerified) return;
  const uid = sanitizeFirestoreId(user.uid);
  const sem = BLUEPRINT_SEMESTRE_REGEX.test(state.semestreAtivo) ? state.semestreAtivo : '2027.1';
  const docentesAtivosNomes = getDocentesElegiveisFormulario(state.docentes)
    .map((d) => clampBlueprintString(d.nome, 160))
    .slice(0, FIRESTORE_PUBLIC_DOCENTES_MAX);
  const disciplinasCatalogo = getDisciplinasVisiveisCatalogo(state.disciplinasCatalogo)
    .map((d) => ({
      codigo: d.codigo,
      nome: clampBlueprintString(d.nome, 160),
      chSemanal: d.chSemanal,
      tipo: d.tipo,
    }))
    .slice(0, FIRESTORE_PUBLIC_DISCIPLINAS_MAX);

  const path = 'ssn_public_catalog/form_active';
  const ref = doc(db, 'ssn_public_catalog', 'form_active');

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        catalogId: 'form_active',
        semestreAtivo: sem,
        docentesAtivosNomes,
        disciplinasCatalogo,
        updatedByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        semestreAtivo: sem,
        docentesAtivosNomes,
        disciplinasCatalogo,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadPublicFormCatalog(): Promise<{
  semestreAtivo?: string;
  docentesAtivosNomes?: string[];
  disciplinasCatalogo?: UnifiedOperationsState['disciplinasCatalogo'];
} | null> {
  const path = 'ssn_public_catalog/form_active';
  try {
    const snap = await getDoc(doc(db, 'ssn_public_catalog', 'form_active'));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      semestreAtivo?: string;
      docentesAtivosNomes?: string[];
      disciplinasCatalogo?: UnifiedOperationsState['disciplinasCatalogo'];
    };
    return data;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn(`[Firestore offline] Catálogo público indisponível (${path}); usando cache local.`);
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function submitMapaSubmissionToCloud(
  user: User,
  payload: Omit<FormRespostaMapa, 'id' | 'enviadoEm'>,
  explicitSubmissionId?: string
): Promise<string> {
  if (!user.emailVerified) {
    throw new Error('Verifique seu e-mail institucional antes de enviar para a nuvem.');
  }
  const uid = sanitizeFirestoreId(user.uid);
  const submissionId = sanitizeFirestoreId(
    explicitSubmissionId || `SUB_${Date.now()}_${uid.slice(0, 8)}`
  );
  const semestre = BLUEPRINT_SEMESTRE_REGEX.test(payload.semestre) ? payload.semestre : '2027.1';
  const docenteNome = clampBlueprintString(payload.docenteNome, 160);
  const safeResposta = stripUndefinedForFirestore(
    stripPiiFields(payload as unknown as Record<string, unknown>)
  );

  const path = `mapa_submissoes/${submissionId}`;
  try {
    await setDoc(doc(db, 'mapa_submissoes', submissionId), {
      submissionId,
      ownerUid: uid,
      semestre,
      docenteNome,
      status: 'enviada',
      resposta: safeResposta,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return submissionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribePendingMapaSubmissions(
  onPending: (items: CloudSubmissaoItem[]) => void
): () => void {
  const path = 'mapa_submissoes';
  const q = query(
    collection(db, 'mapa_submissoes'),
    where('status', '==', 'enviada'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: CloudSubmissaoItem[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as CloudSubmissaoItem;
        if (d && d.status === 'enviada') {
          items.push(d);
        }
      });
      onPending(items);
    },
    (error) => {
      if (isFirestoreOfflineError(error)) {
        console.warn(`[Firestore offline] Fila de submissões aguardando reconexão (${path}).`);
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function markMapaSubmissionIntegrated(submissionId: string): Promise<void> {
  const cleanId = sanitizeFirestoreId(submissionId);
  const path = `mapa_submissoes/${cleanId}`;
  try {
    await updateDoc(doc(db, 'mapa_submissoes', cleanId), {
      status: 'integrada',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllAllowedDomainsOnce(
  role: FirestoreUserRole
): Promise<{
  snapshots: Partial<Record<SsnFirestoreDomainId, Record<string, unknown>>>;
  versions: Partial<Record<SsnFirestoreDomainId, number>>;
  count: number;
}> {
  const allowed = getAllowedReadDomainsForRole(role);
  const snapshots: Partial<Record<SsnFirestoreDomainId, Record<string, unknown>>> = {};
  const versions: Partial<Record<SsnFirestoreDomainId, number>> = {};
  let count = 0;

  for (const domainId of allowed) {
    const path = `ssn_domains/${domainId}`;
    try {
      const snap = await getDoc(doc(db, 'ssn_domains', domainId));
      if (snap.exists()) {
        const data = snap.data() as { payload?: Record<string, unknown>; version?: number };
        if (data.payload) {
          snapshots[domainId] = data.payload;
          versions[domainId] = Number(data.version || 1);
          count += 1;
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  return { snapshots, versions, count };
}
