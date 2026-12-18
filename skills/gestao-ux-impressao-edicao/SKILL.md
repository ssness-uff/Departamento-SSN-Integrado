---
name: gestao-ux-impressao-edicao
description: >-
  Skill reutilizável para tornar sistemas de gestão de informações institucionais
  e administrativas mais leves, intuitivos e fáceis de usar, editar e imprimir.
  Baseada nas leis de Fitts, Hick, Miller, Doherty e Postel, em identidade de
  produto (não modismos), edição segura com feedback visível, impressão flexível
  A4/Carta com pré-visualização e presets, e movimento discreto respeitando
  movimento reduzido.
---

# Skill: Gestão, UX, Edição Segura e Impressão Flexível

Diretriz permanente para evoluir o **Departamento SSN Integrado (SSN/UFF)** e qualquer sistema administrativo/acadêmico com alto volume tabular, múltiplos perfis e forte demanda de impressão oficial — mantendo **custo zero**, **sigilo Zero-PII** e zero artificialidade visual.

## 1. Contexto do Produto e Perfis de Uso

- **Objetivo**: Centralizar planejamento acadêmico, grade de salas, processos SEI/SCDP, DTS, plenárias, concursos, documentos oficiais (GEDOC), patrimônio e formulários docentes em uma única interface confiável.
- **Perfis**:
  - **Chefia & Secretaria**: alto volume diário, edição frequente, conciliação com Google Sheets/Docs e emissão de ofícios/atas em A4.
  - **Comissões de Planejamento**: leitura densa de grade, carga horária, projeções e validação de conflitos.
  - **Bancas Temporárias**: checklist normativo, barema de títulos, notas e atas finais de certame.
  - **Docentes (Formulário Público)**: preenchimento pontual sem treinamento prévio, exigindo clareza absoluta, salvamento claro e comprovante imprimível.
- **Linguagem**: Português administrativo direto, sem jargão de software, sem prefixos técnicos (`//`, `_01`, `STATUS: ONLINE`) e sem métricas inventadas.
- **Identidade de Produto (3 direções coerentes)**:
  - **Botânico UFF (`botanico`)**: verde institucional sereno, fundo mineral suave e ouro discreto reservado a totais e alertas importantes.
  - **Papel Oficial (`papel`)**: estética de despacho e livro-ata universitário, superfícies em papel claro neutro, filetes tipográficos finos e forte legibilidade documental.
  - **Grade Técnica (`grade`)**: precisão neutra de alta densidade para quem trabalha o dia inteiro em tabelas e grades horárias.

## 2. Leis de Experiência Aplicadas

1. **Lei de Fitts (Alvo & Proximidade)**
   - Coloque ações frequentes (`Salvar`, `Editar`, `Imprimir`, `Desfazer`) próximas ao registro ou tabela que afetam.
   - Use áreas de clique confortáveis (`min-h-[36px]` no desktop e `>= 40px` no toque/mobile) e evite ícones minúsculos isolados sem rótulo ou `aria-label`.
2. **Lei de Hick (Redução de Escolhas Simultâneas)**
   - Mostre primeiro apenas as ações essenciais (`Imprimir agora`, `Salvar`, `Novo`).
   - Revele configurações avançadas (margens, escala, colunas, ordenação, presets, importação em lote) dentro de painéis recolhíveis/modais dedicados.
   - Exiba filtros globais (`Docente`, `Turno`) apenas nos módulos que realmente filtram por eles.
3. **Lei de Miller (Agrupamento & Escaneabilidade)**
   - Divida formulários longos em blocos lógicos (3–5 campos relacionados por seção) com títulos curtos e resumos claros.
   - Separe conteúdo com espaço em branco e divisórias horizontais sutis de `1px` em vez de aninhar cartões dentro de cartões.
4. **Lei de Doherty (Resposta Rápida & Feedback)**
   - Dê resposta visual imediata (`<= 200ms`) a toda ação do usuário.
   - Diferencie claramente estados de carregamento (skeleton leve mantendo a geometria), salvamento (`Salvando…` → `Salvo`), erro acionável (com causa e próximo passo) e sucesso com opção de **Desfazer** (`Ctrl+Z`).
   - Nunca simule carregamentos falsos nem atrase a exibição do conteúdo principal.
5. **Lei de Postel (Entrada Tolerante, Saída Limpa)**
   - Aceite formatos comuns digitados pelo usuário (números SEI com/sem pontuação, datas `DD/MM/AAAA` ou `AAAA-MM-DD`, códigos de disciplina em minúsculas ou com espaços extras, valores numéricos com vírgula ou ponto).
   - Corrija automaticamente apenas quando for seguro e sem ambiguidade; quando houver dúvida, explique de forma simples como ajustar.

## 3. Fluxos de Edição Segura

- **Edição Rápida (Campos Simples)**: use controles inline ou toggles de 1 clique (ex.: status, presença, checkbox de conformidade) persistindo sempre no estado compartilhado e no histórico de Desfazer — **nunca** em estado efêmero que se perde ao trocar de aba.
- **Registros Complexos (Formulários / Modais)**: organize por seções, destaque campos obrigatórios com moderação e valide perto do campo afetado.
- **Proteção contra Perda de Trabalho**:
  - Sinalize claramente quando houver **alterações não salvas** (`Alterações pendentes`).
  - Peça confirmação antes de fechar/descartar um modal ou formulário com edição pendente.
  - Nunca redirecione à força o usuário para outra aba ao exigir login externo (ex.: Google Docs); abra a conexão contextual preservando o documento aberto.
- **Persistência de Contexto na URL**: mantenha módulo e sub-aba sincronizados na barra de endereço para sobreviver a recarregamentos e ao botão *Voltar*.

## 4. Impressão Flexível e Econômica

Todo fluxo de impressão deve oferecer um caminho **simples** (1 clique para imprimir com padrão adequado) e um painel **avançado recolhível** com:

- **Escopo**: registro atual, itens selecionados ou lista filtrada.
- **Seleção de conteúdo**: escolha de colunas/campos e ordenação quando aplicável.
- **Geometria da página**: papel (`A4` ou `Carta`), orientação (`Retrato` ou `Paisagem`), margens (`Compacta`, `Padrão`, `Ampla`) e escala (`75%–110%`).
- **Tinta**: `Colorido institucional` ou `Tons de cinza` (economia de tinta e melhor fotocópia).
- **Presets**: formatos prontos reutilizáveis (ex.: *Oficial A4*, *Compacto econômico*, *Anexo largo Paisagem*, *P&B administrativo*) e opção de salvar preferências próprias localmente.
- **Pré-visualização obrigatória**: reflita papel, orientação, margens, escala e cor antes de abrir o diálogo do navegador.
- **Integridade multipágina**:
  - Repita cabeçalhos de tabela nas páginas seguintes (`thead { display: table-header-group }`).
  - Evite cortar linhas no meio (`tr { break-inside: avoid }`).
  - Oculte menus, botões, barras de filtro e ornamentos na versão impressa (`.no-print`).
  - Preserve `UserActivation` síncrono ao acionar `window.print()`.

## 5. Movimento, Transições e Anti-Artificialidade

- **Orçamento**: `140ms–200ms` usando apenas `transform` e `opacity` (sem animar largura, altura ou margens).
- **Função**: indicar troca de tela, abertura/fechamento de painel ou conclusão discreta de ação — mantendo posição e contexto.
- **Proibições**:
  - Sem efeitos 3D, vídeos de fundo, rolagem forçada ou pulsação decorativa em ícones estáticos.
  - Sem bordas laterais grossas (`border-l-4`) em cartões de conteúdo.
  - Sem cápsulas/pílulas em metadados estáticos (use texto limpo separado por `·`).
  - Sem gráficos com números fixos/inventados — todo gráfico deve derivar do estado real do sistema.
- **Acessibilidade**: respeite `@media (prefers-reduced-motion: reduce)` desligando transições e animações não essenciais.

## 6. Checklist Rápido de Revisão (9 Passadas)

1. **Espaçamento**: ritmo previsível, menos caixas aninhadas.
2. **Cor**: proporção 60-30-10, contraste WCAG AA em claro/escuro, nunca depender só da cor.
3. **Ícones**: apenas para ações reais e navegação.
4. **Texto**: rótulos curtos, português claro, zero ruído técnico.
5. **Tipografia**: máximo 2 famílias + mono para códigos/números, `tabular-nums`, `text-wrap: balance`.
6. **Layout**: barra superior enxuta, filtros apenas onde atuam, sem duplicidade.
7. **Detalhes**: estados vazio/carregando/erro/sujo claros, foco visível, sem bordas laterais grossas.
8. **Visuais**: dados reais nos gráficos, brasão oficial intacto onde exigido.
9. **Movimento**: rápido, sutil, compreensível mesmo sem animação.
