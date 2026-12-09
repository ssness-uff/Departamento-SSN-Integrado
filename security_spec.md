# Especificação de Segurança Firestore — Departamento SSN Integrado

## 1. Invariantes de Dados (Phase 0)

1. **Barreira de Autenticação Verificada**: Nenhuma leitura ou escrita de dados operacionais ou de submissão é permitida sem `request.auth != null && request.auth.token.email_verified == true`.
2. **Isolamento de PII (Pilar 6)**: Dados pessoais como `email` nunca são gravados em `/users/{uid}`, `/ssn_public_catalog/{catalogId}` ou listagens abertas; ficam isolados em `/users/{uid}/private/profile`, acessíveis exclusivamente pelo titular (`uid == request.auth.uid`) ou por administradores do Departamento.
3. **Prevenção de Auto-Escalação de Privilégio (Pilar 4)**: Ao criar `/users/{uid}`, usuários comuns só podem registrar `role == 'docente'` e nunca podem alterar `role` nem gravar em `/admins/{uid}` sem serem administradores confiáveis pré-verificados.
4. **Integridade de Identidade & Imutabilidade (Pilares 2 e 12)**: Documentos de usuário e submissões exigem `uid/ownerUid == request.auth.uid` na criação e mantêm `uid`, `ownerUid` e `createdAt` imutáveis em atualizações.
5. **Integridade Temporal (Pilar 13)**: `createdAt` e `updatedAt` devem igualar `request.time` nas criações e atualizações.
6. **Limites Volumétricos e Chaves Estritas (Pilar 2 & 3)**: Todos os IDs obedecem `^[a-zA-Z0-9_\-]+$` (<= 128 chars), strings possuem `.size()` máximo sincronizado com `firebase-blueprint.json`, payloads de domínio são Maps nativos com `payloadSizeBytes <= 750000`, e todos os blocos `create`/`update` impõem `hasAll` + `hasOnly` + `affectedKeys().hasOnly(...)`.
7. **Estado Terminal em Submissões (Pilar 4.6)**: Uma vez que `/mapa_submissoes/{submissionId}.status` atinge `'integrada'`, o docente autor não pode mais alterá-la nem excluí-la; somente administradores do Departamento podem corrigir ou arquivar.
8. **Segregação RBAC por Módulo**:
   - **Admin / Departamento**: leitura e escrita nos 10 domínios em `/ssn_domains/{domainId}`, catálogo público, submissões e administração de usuários.
   - **Comissão de Planejamento (`role == 'comissao'`)**: leitura limitada aos domínios `config_cadastros`, `planejamento_grade`, `mapa_producao`, `colegiado_links`, e escrita restrita a `planejamento_grade` e `mapa_producao` (sem editar cadastros mestres nem chaves de acesso).
   - **Banca Temporária (`role == 'banca'`)**: leitura limitada a `concursos_selecoes`, `gedoc_patrimonio`, `config_cadastros`, e escrita restrita a `concursos_selecoes` e `gedoc_patrimonio`.
   - **Docente Respondente (`role == 'docente'`)**: acesso apenas ao catálogo Zero-PII `/ssn_public_catalog/form_active` e às próprias submissões em `/mapa_submissoes`.

## 2. "Dirty Dozen" — 12 Payloads Maliciosos para Teste de Regras

1. **P01 — Shadow Field Injection (`/users/{uid}`)**: `{ uid, role: "docente", status: "ativo", displayName: "Teste", isVerified: true, createdAt: serverTime, updatedAt: serverTime }` → **PERMISSION_DENIED**.
2. **P02 — Self Privilege Escalation (`/users/{uid}`)**: criação de próprio usuário com `role: "admin"` por conta não-admin → **PERMISSION_DENIED**.
3. **P03 — Email Não Verificado**: escrita em `/mapa_submissoes/{id}` com `email_verified: false` → **PERMISSION_DENIED**.
4. **P04 — Email Spoofing em Admin**: token com `email: "ssn.ess@id.uff.br"` mas `email_verified: false` tentando ler `/ssn_domains/config_cadastros` → **PERMISSION_DENIED**.
5. **P05 — Cross-User PII Read (`/users/{outroUid}/private/profile`)**: usuário comum tentando `get` no perfil privado de outro docente → **PERMISSION_DENIED**.
6. **P06 — Owner Spoofing em Submissão (`/mapa_submissoes/{id}`)**: usuário A criando submissão com `ownerUid: "userB"` → **PERMISSION_DENIED**.
7. **P07 — Timestamp Falsificado**: criação/atualização enviando `createdAt` ou `updatedAt` com timestamp diferente de `request.time` → **PERMISSION_DENIED**.
8. **P08 — Path ID Poisoning**: criação em `/mapa_submissoes/bad$id/../../../x` ou ID com mais de 128 caracteres → **PERMISSION_DENIED**.
9. **P09 — Blanket List Scraping (`/mapa_submissoes` ou `/users`)**: `getDocs(collection(db, 'mapa_submissoes'))` sem filtro `where('ownerUid', '==', uid)` por usuário não-admin → **PERMISSION_DENIED**.
10. **P10 — Terminal State Bypass**: docente autor tentando editar submissão já marcada como `status: "integrada"` → **PERMISSION_DENIED**.
11. **P11 — Privilege Boundary Violation (Comissão em Cadastros Mestres)**: usuário com `role: "comissao"` tentando atualizar `/ssn_domains/config_cadastros` ou `/ssn_domains/atividades_acesso` → **PERMISSION_DENIED**.
12. **P12 — Payload Oversize / String Bomb**: atualização em `/ssn_domains/planejamento_grade` com `payloadSizeBytes > 750000` ou `updatedByLabel.size() > 160` → **PERMISSION_DENIED**.
