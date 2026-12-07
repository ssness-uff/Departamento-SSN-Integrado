# Resumo de Endurecimento e Verificação — Painel Integrado SSN · ESS/UFF

# Security Summary

As seguintes salvaguardas defensivas foram aplicadas e auditadas em toda a camada de domínio, utilitários de impressão/exportação e componentes interativos:

1. **Sanitização de Fragmentos HTML e Escape de Exportação (`src/utils/security.ts`, `src/utils/printSheet.ts`, `src/components/GedocView.tsx`)**:
   - Remoção de elementos executáveis ou de incorporação externa (`<script>`, `<iframe>`, `<object>`, `<embed>`, `<applet>`, `<base>`, `<link>`, `<meta>`), manipuladores de evento inline (`on*`) e URIs executáveis (`javascript:`, `vbscript:`, `data:text/html`) antes de montar janelas de impressão e folhas HTML.
   - Escape contextual HTML (`escapeHtml`) aplicado em títulos e documentos HTML exportados pelo Gerador de Documentos.

2. **Validação de Esquemas de URL (`src/utils/security.ts`, `src/components/SistemasUffView.tsx`, `src/components/WorkspaceIntegracaoView.tsx`)**:
   - Todas as URLs externas criadas pelo usuário (Sistemas UFF) ou construídas a partir de identificadores do Google Drive/Docs e Apps Script passam por `sanitizeHttpUrl`, aceitando exclusivamente protocolos `http:`/`https:` ou caminhos relativos seguros e bloqueando esquemas `javascript:`, `data:` e `vbscript:`.
   - Parâmetros dinâmicos de URL usam `encodeURIComponent`, e links externos usam `rel="noopener noreferrer"`.

3. **Neutralização de Formula Injection em CSV (`src/utils/security.ts`, `src/components/PlenariasView.tsx`, `src/components/ColegiadoView.tsx`)**:
   - Todas as exportações CSV passam por `escapeCsvCell`, prefixando apóstrofo em células iniciadas por `=`, `+`, `-`, `@`, `\t` ou `\r` e escapando aspas duplas segundo a RFC 4180.

4. **Desserialização Defensiva de JSON (`src/utils/security.ts`, `src/App.tsx`, `src/components/DtsView.tsx`)**:
   - Leitura de dados persistidos em `localStorage` e rascunhos cross-module protegida por `safeJsonParse`, evitando exceções não tratadas diante de payloads corrompidos ou truncados.

5. **Conformidade Zero-PII e Privacidade Acadêmica (`src/domain/normalization.ts`, `src/domain/legacyModules.ts`, `src/components/shared/EntityPickers.tsx`, `src/components/DtsView.tsx`, `src/components/GedocView.tsx`)**:
   - Remoção automática de chaves PII (`cpf`, `siape`, `cress`, `telefone`, `rg`) em importações e sanitização por `stripSiapeFromText` nas tabelas, relatórios, PDFs e visualizações públicas.
   - Exibição controlada do número SIAPE restrita exclusivamente aos seletores de composição de portaria (`Nova DTS` / `Editar DTS`) e ao bloco opcional de assinatura quando a espécie documental selecionada no Gerador de Documentos é uma DTS.

## PoC Verification

- **Suite automatizada (`src/domain/integration.test.ts` -> `PoCs de Segurança: sanitização HTML/URL, neutralização de fórmula CSV e parse JSON seguro`)**:
  - Confirma que `<script>`, `onerror=`, `onclick=` e `javascript:` são removidos de fragmentos HTML impressos mantendo conteúdo textual válido (`sanitizeHtmlFragment`).
  - Confirma que `javascript:alert(1)` e `data:text/html,...` retornam vazio em `sanitizeHttpUrl`, enquanto URLs `https://` válidas são preservadas.
  - Confirma que payloads de fórmula CSV (`=CMD|"/C calc"!A0` e `+SUM(A1:A2)`) são neutralizados com prefixo `'` dentro de células delimitadas por aspas (`escapeCsvCell`).
  - Confirma que strings JSON inválidas retornam o objeto de fallback de forma segura sem lançar exceções (`safeJsonParse`).
