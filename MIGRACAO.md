# Guia de Migração — Departamento SSN Integrado (SSN/ESS/UFF)

Documento técnico de referência para migração, versionamento, implantação e operacionalização do sistema **Departamento SSN Integrado — Plataforma Integrada SSN/UFF** fora ou a partir do Google AI Studio Build.

---

## 1. Visão Geral e Stack Tecnológica

- **Aplicação:** SPA (Single-Page Application) em React + TypeScript empacotada com Vite e estilizada com Tailwind CSS v4.
- **Persistência em Nuvem & Autenticação:** Firebase Authentication (Google Sign-In com `email_verified`) + Cloud Firestore (instância nomeada Enterprise).
- **Integração Corporativa:** Google Workspace APIs no navegador via OAuth client-side (`GoogleAuthProvider` com escopos de Sheets, Drive e Docs).
- **Persistência Local Complementar:** `localStorage` (`ssn_operacoes_state_v2` e `ssn_theme`) para continuidade imediata e backup/exportação em ZIP (`Code.gs` + JSON do estado).

### Dependências Principais (`package.json`)
- **Runtime:** `react@^19.0.1`, `react-dom@^19.0.1`, `firebase@^13.4.0`, `lucide-react@^0.546.0`, `jszip@^3.10.2`, `motion@^12.23.24`
- **Build & Tooling:** `vite@^8.3.0`, `@vitejs/plugin-react@^6.1.1`, `@tailwindcss/vite@^4.3.3`, `tailwindcss@^4.3.3`, `typescript@^7.0.2`, `tsx@^4.21.0`
- **Auditoria de Regras Firestore:** `eslint@^10.16.0`, `@firebase/eslint-plugin-security-rules@^0.0.2`

### Scripts Disponíveis
| Comando | Finalidade |
| --- | --- |
| `npm run dev` | Inicia servidor de desenvolvimento Vite na porta `3000` (`--host=0.0.0.0`) |
| `npm run build` | Gera o bundle de produção em `dist/` |
| `npm run preview` | Pré-visualiza localmente o build de produção |
| `npm run lint` | Executa verificação estrita de tipos (`tsc --noEmit`) |
| `npm run clean` | Remove `dist/` e artefatos de build |

---

## 2. Estrutura do Repositório

```text
/
├── index.html                        # Entry HTML (pt-BR, fontes Plus Jakarta Sans / Source Serif 4 / JetBrains Mono)
├── package.json                      # Dependências e scripts Vite/TS
├── vite.config.ts                    # Configuração Vite + cópia de src/assets para dist/
├── tsconfig.json                     # Configuração TypeScript
├── metadata.json                     # Metadados institucionais do app
├── .env.example                      # Variáveis de ambiente modelo (sem segredos)
├── firebase-applet-config.json       # Configuração do projeto Firebase + firestoreDatabaseId nomeado
├── firebase-blueprint.json           # Schema formal das 7 entidades Firestore e coleções
├── firestore.rules                   # Regras de segurança Cloud Firestore (sincronizadas com blueprint)
├── firestore.rules.test.ts           # Testes estruturais e vetores de ataque contra firestore.rules
├── eslint.config.js                  # Configuração ESLint para auditoria de firestore.rules
├── security_spec.md                  # Especificação de invariantes de segurança e Threat Model
├── walkthrough.md                    # Resumo de endurecimento de segurança e PoCs
├── public/assets/aistudio/           # Imagens institucionais (Brasão da República etc.) e insumos de referência
└── src/
    ├── main.tsx                      # Ponto de entrada React com <FirebaseErrorBoundary>
    ├── App.tsx                       # Shell principal, roteamento por URL, estado, sync Firestore & Workspace
    ├── firebase.ts                   # Singleton Firebase App/Auth/Firestore + testConnection() + handleFirestoreError()
    ├── index.css                     # Estilos globais e tokens Tailwind CSS v4
    ├── components/
    │   ├── OverviewDashboardView.tsx     # Painel & Fluxos (1º item do menu; demais em ordem alfabética)
    │   ├── ConcursosView.tsx / ConcursosPanel.tsx  # Concursos & Seleções (8 fases, 55 etapas, barema, calculadora)
    │   ├── DtsView.tsx                   # DTS & Comissões (Em Construção / Enviada / Publicada, Zero-PII)
    │   ├── ColegiadoView.tsx             # Ementas & Funcional
    │   ├── GedocView.tsx                 # Gerador de Documentos Oficiais (Brasão da República + Manual UFF)
    │   ├── MapaProducaoView.tsx          # Mapa & Formulário + Relatórios Executivos + Optativas + Pesquisa/Extensão
    │   ├── PatrimonioView.tsx            # Patrimônio & Compras (Sala 516 / Chefia, replicação anual)
    │   ├── PlanejamentoView.tsx          # Planejamento & Salas (Grade, Carga Horária, Ensalamento, Optativas)
    │   ├── PlenariasView.tsx             # Plenárias SSN (Presenças, inativação por remoção/aposentadoria/fim contrato)
    │   ├── SeiScdpView.tsx               # Processos SEI & SCDP (arquivamento, reativação, comparador de caixa SEI)
    │   ├── SistemasUffView.tsx           # Diretório de Sistemas UFF
    │   ├── WorkspaceIntegracaoView.tsx   # Google Workspace (Sheets/Drive/Docs) + Manuais Vivos + Sync Firestore
    │   ├── StandaloneFormView.tsx        # Formulário isolado para docentes respondentes (?mode=form&perfil=respondente)
    │   ├── ManagerManualDashboardView.tsx# Dashboard de Gestores (?mode=gestao-manual)
    │   ├── FirebaseErrorBoundary.tsx     # Tratamento amigável de falhas/cotas do Firestore
    │   ├── CommandPaletteModal.tsx       # Busca rápida global (Ctrl+K)
    │   ├── UnificacaoCadastrosModal.tsx  # Unificação de aliases de docentes, salas e disciplinas
    │   ├── PrototypeTestLabModal.tsx     # Laboratório de testes e reset controlado
    │   ├── ConfirmMutationDialog.tsx     # Diálogo de confirmação prévia para escritas no Google Workspace
    │   └── shared/, mapa/, planejamento/ # Subcomponentes modulares
    ├── domain/
    │   ├── types.ts                      # Contratos TypeScript de todo o domínio SSN
    │   ├── seedData.ts                   # Estado inicial, cadastros mestres e sheetIds configurados
    │   ├── integration.ts                # Regras de negócio, formulários, ementas, alertas e Manuais Vivos
    │   ├── normalization.ts              # Normalização canônica, remoção de PII, semestres e códigos
    │   ├── unification.ts                # Deduplicação e mapa de aliases (ex.: Carol Vazquez -> nome canônico)
    │   ├── legacyModules.ts              # Regras de SEI, SCDP, DTS, Plenárias, Patrimônio e Concursos
    │   ├── accessControl.ts              # Perfis RBAC e chaves com hash SHA-256 + salt
    │   ├── mapaSheetsParser.ts           # Parser das abas reais do Mapa de Produção Docente
    │   ├── workspaceSheetsParsers.ts     # Parsers/serializers bidirecionais (Sheets <-> Plataforma)
    │   ├── commandSearch.ts              # Indexador da busca global
    │   ├── appsScriptTemplates.ts        # Template Code.gs para exportação Apps Script
    │   ├── sistemasUffData.ts            # Links institucionais UFF
    │   └── integration.test.ts           # Suíte automatizada com 33 testes de domínio e segurança
    ├── services/
    │   ├── firestoreSchemaConstants.ts   # Constantes e regex sincronizados com firebase-blueprint.json
    │   ├── firestoreSync.ts              # Particionamento em 10 domínios, RBAC, submissões e catálogo público
    │   ├── googleAuth.ts                 # Autenticação Google + cache de accessToken somente em memória JS
    │   └── googleWorkspaceSync.ts        # Leitura/escrita REST em Google Sheets, Drive e Google Docs
    └── utils/
        ├── printSheet.ts                 # Impressão A4/PDF global via janela dedicada saneada
        └── security.ts                   # Sanitização HTML/URL, neutralização CSV e safeJsonParse
```

---

## 3. Modos de Acesso, Rotas e Perfis (RBAC)

O roteamento ocorre via parâmetros de query string na URL raiz:

1. **Plataforma Central (Hub):** `/` (ou `?mode=hub`)
   - Menu lateral: **Painel & Fluxos** no topo, seguido pelas demais abas em ordem alfabética (**Concursos & Seleções**, **DTS & Comissões**, **Ementas & Funcional**, **Gerador de Documentos**, **Google Workspace**, **Mapa & Formulário**, **Patrimônio & Compras**, **Planejamento & Salas**, **Plenárias SSN**, **Processos SEI & SCDP**, **Sistemas UFF**).
2. **Formulário Docente Isolado:** `/?mode=form&perfil=respondente`
   - Restringe o acesso à interface de preenchimento do formulário docente (sem acesso à Plataforma Central quando acessado como `docente_respondente`).
   - Possui botão **Conectar @id.uff.br (Nuvem)** para envio direto da resposta à fila `/mapa_submissoes` no Firestore.
3. **Dashboard de Gestores (Manuais & Checklists):** `/?mode=gestao-manual`

### Perfis de Controle de Acesso (`accessControl.ts` e `firestore.rules`)
- **Departamento / Chefia (`departamento` / `admin`):** acesso integral a todos os módulos, chaves, exportações e domínios Firestore.
- **Comissão de Planejamento (`comissao_planejamento` / `comissao`):** restrito a **Planejamento & Salas** e **Mapa & Formulário**, sem permissão de editar cadastros mestres nem Base Docentes; no Firestore escreve apenas em `planejamento_grade` e `mapa_producao`.
- **Banca Temporária (`banca_temporaria` / `banca`):** restrito temporalmente ao certame vinculado em Concursos/GEDOC.
- **Docente Respondente (`docente_respondente` / `docente`):** acessa apenas o formulário público, consome o catálogo não sensível `/ssn_public_catalog/form_active` e envia submissões em `/mapa_submissoes`.

---

## 4. Arquitetura Firebase (Auth + Cloud Firestore)

### Configuração Ativa (`firebase-applet-config.json`)
- **Project ID:** `gen-lang-client-0680924997`
- **Auth Domain:** `gen-lang-client-0680924997.firebaseapp.com`
- **Database ID Nomeado:** `ai-studio-departamentossni-d25a6bb1-eb9a-435e-b66e-be6c2dd8d4f3`
- **Região:** `us-west2`

> **Atenção crítica:** A inicialização em `src/firebase.ts` usa obrigatoriamente `getFirestore(app, firebaseConfig.firestoreDatabaseId)`. Ao migrar para outro projeto Firebase ou usar banco `(default)`, atualize `firebase-applet-config.json` (ou substitua por variáveis `VITE_FIREBASE_*` mantendo a passagem do `databaseId` quando houver banco nomeado).

### Coleções e Particionamento (`firebase-blueprint.json`)
1. `/users/{uid}` e `/users/{uid}/private/profile`: separa papel RBAC (sem PII) do e-mail institucional (acessível apenas ao titular e chefia/admin).
2. `/admins/{uid}`: lista confiável de administradores, somada à lista bootstrap em `firestore.rules` e `src/services/googleAuth.ts` (`ssn.ess@id.uff.br`, `fabio.simas@id.uff.br`, `andrea.vale@id.uff.br`, `robson.silva@id.uff.br`, `larissa.pereira@id.uff.br`).
3. `/ssn_domains/{domainId}`: estado operacional particionado em 10 documentos nativos (limite de segurança `750.000` bytes por domínio, com controle de versão monotônico):
   - `config_cadastros`, `planejamento_grade`, `mapa_producao`, `sei_scdp`, `dts_comissoes`, `plenarias_ssn`, `concursos_selecoes`, `gedoc_patrimonio`, `colegiado_links`, `atividades_acesso`.
4. `/ssn_public_catalog/form_active`: catálogo público Zero-PII (semestre ativo, nomes públicos de docentes ativos e disciplinas visíveis) para o formulário docente.
5. `/mapa_submissoes/{submissionId}`: fila de respostas individuais enviadas pelos docentes (`status: 'enviada' | 'integrada'`), consumida automaticamente pela Chefia/Departamento.
6. `/test/connection`: sonda de conectividade somente-leitura utilizada na inicialização do SDK.

> **Política de Cota:** Não há auto-seeding automático ao abrir ou logar com banco vazio. O administrador deve realizar a carga inicial clicando em **Publicar Base no Firestore** na aba **Google Workspace**; após isso, edições subsequentes salvam apenas os domínios modificados (debounce de `1400ms`).

---

## 5. Integração Google Workspace & Apps Script

- O OAuth é executado **100% no cliente** via Firebase `GoogleAuthProvider` (`src/services/googleAuth.ts`) e o `accessToken` permanece **apenas em memória JS** (nunca gravado em `localStorage` ou Firestore).
- **Escopos solicitados:** `spreadsheets`, `drive`, `drive.file`, `drive.readonly`, `documents`, `documents.readonly`, `userinfo.email`, `userinfo.profile`.
- Os IDs das planilhas, documentos e pastas oficiais ficam configurados em `INITIAL_STATE.sheetIds` (`src/domain/seedData.ts`) e podem ser atualizados diretamente na aba **Google Workspace** da plataforma.
- Fluxo bidirecional:
  1. **1. Receber Tudo das Planilhas:** lê as planilhas vinculadas respeitando regras Zero-PII (bloqueio de colunas `SIAPE`, `Email`, `CPF` no Mapa), aliases canônicos e exclusões salvas.
  2. **2. Enviar Alterações da Plataforma de Volta para as Planilhas:** exige confirmação explícita no diálogo `ConfirmMutationDialog` antes de sobrescrever abas no Drive/Sheets/Docs.

---

## 6. Passo a Passo para Migração e Operação Externa

### Passo 1 — Preparar o Repositório Local
1. Copie todos os arquivos do projeto para o repositório Git de destino (GitHub / GitLab).
2. *(Opcional — limpeza de insumos)* A pasta `public/assets/aistudio/` contém anexos históricos de referência da construção; **mantenha exclusivamente as imagens referenciadas pela UI/documentos** (como `public/assets/aistudio/image_15215570.png`, usada para o Brasão da República) e remova arquivos `.txt`, `.pdf` ou capturas auxiliares não utilizadas em produção caso queira enxugar o pacote de deploy.
3. Instale as dependências com Node.js 20+:
   ```bash
   npm install
   ```

### Passo 2 — Validar Integridade Antes do Deploy
Execute a bateria completa de verificação local:
```bash
npm run lint
npm run build
npx eslint firestore.rules
npx tsx --test firestore.rules.test.ts
npx tsx --test src/domain/integration.test.ts
```

### Passo 3 — Configurar Domínios Autorizados (Obrigatório após mudar de URL)
Sempre que publicar em um domínio próprio, Firebase Hosting, Cloud Run ou Google Sites:
1. **Firebase Console → Authentication → Settings → Authorized domains:** adicione o novo domínio de hospedagem (ex.: `seu-app.web.app`, `departamento-ssn.uff.br`). Sem isso, o login Google (`signInWithPopup`) será bloqueado.
2. **Google Cloud Console → APIs & Services → OAuth consent screen & Credentials:**
   - Verifique se o Client ID `696371016342-7kuejaro999js3j9b48iu92he2lbks1n.apps.googleusercontent.com` (ou o novo Client ID caso migre de projeto GCP) inclui o novo domínio em **Authorized JavaScript origins**.
   - Caso utilize contas `@id.uff.br`, configure a tela de consentimento como **Internal** (dentro da organização Google Workspace da UFF) ou publique/adicione usuários de teste se permanecer em modo External Testing.
3. **Deploy das Regras Firestore (se migrar de projeto Firebase ou editar `firestore.rules`):**
   ```bash
   firebase login
   firebase use <ID_DO_PROJETO_FIREBASE>
   firebase deploy --only firestore:rules
   ```
   *(Lembre-se de configurar no `firebase.json` o `database` correspondente caso não seja `(default)`).*

### Passo 4 — Opções de Hospedagem e Incorporação
Como o app não depende de servidor Node em runtime (todo o build estático sai em `dist/`):
- **Opção A — Firebase Hosting (Recomendada pela integração nativa com Auth/Firestore):**
  1. Execute `npm run build`.
  2. Configure `firebase.json` com `"public": "dist"` e rewrite SPA `"source": "**", "destination": "/index.html"`.
  3. Execute `firebase deploy --only hosting`.
- **Opção B — Cloud Run / Servidor Estático (Nginx, Vercel, Netlify):**
  1. Execute `npm run build` e sirva a pasta `dist/` com fallback de todas as rotas para `/index.html`.
- **Opção C — Publicação no Google Sites:**
  - Como o `signInWithPopup` do Google OAuth/Firebase e APIs de impressão possuem restrições dentro de `<iframe>` com sandbox estrito do Google Sites, recomenda-se hospedar o app na Opção A ou B e inserir no Google Sites **botões/cartões de acesso direto** apontando para:
    - **Plataforma Central:** `https://<SEU-DOMINIO>/`
    - **Formulário Docente:** `https://<SEU-DOMINIO>/?mode=form&perfil=respondente`
    - **Dashboard Gestores:** `https://<SEU-DOMINIO>/?mode=gestao-manual`

### Passo 5 — Primeira Carga Operacional (Go-Live)
1. Acesse a URL publicada com uma conta listada na Chefia/Admin (ex.: `ssn.ess@id.uff.br`).
2. Clique em **Conectar Google** e autorize o acesso ao Google Workspace.
3. Na aba **Google Workspace**, execute **1. Receber Tudo das Planilhas** para hidratar os dados reais das planilhas UFF.
4. Em seguida, clique em **Publicar Base no Firestore** (card *Nuvem Compartilhada · Firebase Firestore*) para gravar os 10 domínios e gerar o catálogo público `/ssn_public_catalog/form_active`.
5. Compartilhe o link `/?mode=form&perfil=respondente` com os docentes; as novas submissões autenticadas serão recebidas automaticamente no painel da chefia.

---

## 7. Checklist Final de Auditoria Pós-Migração

- [ ] Domínio final cadastrado em **Firebase Auth → Authorized domains** e **GCP → OAuth Authorized JS Origins**.
- [ ] Regras `firestore.rules` revisadas e implantadas no projeto/database correto.
- [ ] Lista de e-mails administrativos (`isBootstrappedAdminEmail` em `firestore.rules` e `DEFAULT_MANAGER_EMAILS` em `src/services/googleAuth.ts`) atualizada com a chefia/secretaria vigente.
- [ ] Carga inicial publicada no Firestore (`Publicar Base no Firestore`) e testada com dois perfis distintos (Chefia + Docente Respondente).
- [ ] Backup JSON exportado via botão **Exportar ZIP** na aba **Google Workspace** guardado em pasta restrita do Drive departamental.
