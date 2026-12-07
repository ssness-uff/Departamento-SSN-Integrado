# Operacional SSN — Código-Fonte Completo (32 arquivos)

## Como executar localmente
1. Extraia este arquivo ZIP mantendo a estrutura de pastas.
2. Instale as dependências:
   npm install
3. Execute em desenvolvimento:
   npm run dev
4. Para gerar build de produção:
   npm run build

## Estrutura principal para integração em outro projeto
- src/types/ssn.ts                 -> Interfaces e contratos de dados dos 5 módulos
- src/data/seedData.ts             -> Dados iniciais, parâmetros de concursos e modelos GEDOC
- src/utils/ssnRules.ts            -> Regras de negócio, cálculos de média/Barema, validações e cruzamentos
- src/utils/brasao.ts              -> Asset base64/referência do Brasão das Armas e helpers de assinatura
- src/services/appsScriptBridge.ts -> Persistência local + ponte google.script.run + gerador do Code.gs
- src/components/modules/          -> Módulos independentes em React (DTS, GEDOC, Plenárias, Concursos, Patrimônio, Relatórios)
- google-apps-script/Code.gs       -> Roteador Apps Script unificado pronto para Google Workspace
