# Prompt de exportação e integração dos módulos SSN/ESS · UFF

> Copie o prompt completo a partir de **“PROMPT PARA A PLATAFORMA RECEPTORA”**. Anexe a este documento o pacote exportado do projeto de origem (fontes dos módulos, contratos compartilhados, estilos, recursos e manifesto). O prompt define como reconstruir e integrar o pacote em outro projeto.

---

## PROMPT PARA A PLATAFORMA RECEPTORA

Atue como engenheiro(a) de software responsável por portar, integrar e auditar um conjunto existente de módulos de gestão acadêmica e administrativa do SSN/ESS/UFF para este projeto.

### Objetivo

Recrie neste projeto, com fidelidade funcional, visual e técnica ao projeto de origem, os cinco módulos abaixo:

1. **DTS & Comissões**
2. **GEDOC Oficial**
3. **Plenárias SSN**
4. **Concursos & Seleções**
5. **Patrimônio & Compras**

Eles devem aparecer como **cinco abas/áreas de navegação irmãs e independentes**, cada uma com sua própria tela, navegação interna, estado de interface e URL ou identificador estável. Não os transforme em uma única tela com cinco seções, nem coloque quatro módulos como subabas de um módulo principal. A integração é técnica e de dados: cada módulo permanece visualmente isolado na navegação, enquanto os fluxos que já existem entre eles continuam funcionando.

O resultado deve ser um pacote portátil, fácil de exportar e integrar novamente, que possa ser montado no projeto receptor sem depender acidentalmente da pasta, do servidor ou do estado local do projeto de origem.

### Fontes e regra de fidelidade

Use como fonte de verdade o pacote de exportação do projeto de origem anexado a este prompt. Ele deve conter os componentes dos módulos, seus tipos, serviços, estilos, recursos e um manifesto de dependências e integrações. Se o projeto de origem estiver acessível diretamente, inspecione também o contêiner e os pontos de montagem.

No projeto de origem atual, os componentes correspondentes são:

- `src/components/modules/DtsModule.tsx`
- `src/components/modules/GedocModule.tsx`
- `src/components/modules/PlenariasModule.tsx`
- `src/components/modules/ConcursosModule.tsx`
- `src/components/modules/PatrimonioModule.tsx`
- Contratos e dados compartilhados: `src/types/ssn.ts`, `src/data/seedData.ts`, `src/utils/ssnRules.ts`, `src/utils/brasao.ts`, `src/services/appsScriptBridge.ts` e os componentes de interface importados pelos módulos.
- Contêiner, montagem, navegação e impressão: `src/App.tsx` e `src/index.css`.

Siga as dependências reais identificadas nos imports e no manifesto; a lista acima é um mapa inicial, não autorização para omitir arquivos necessários. Preserve os nomes de campos, regras, modelos documentais, fórmulas, opções, textos e estados existentes. Não invente funções, dados, vínculos ou sincronizações. Não substitua operações reais por botões decorativos ou telas simuladas. Se um recurso depender de serviço indisponível ou configuração ausente, mantenha o ponto de integração, mostre o estado corretamente e documente a dependência sem afirmar que a operação remota funcionou.

Se o pacote de fontes não estiver disponível, não faça uma reconstrução especulativa alegando equivalência exata: informe quais arquivos são necessários e peça o pacote. Caso encontre uma divergência entre código, manifesto e documentação, inspecione a implementação executável, registre a divergência e preserve o comportamento comprovado.

### Arquitetura de navegação e integração

- Registre os cinco módulos como itens de primeiro nível no menu ou roteador do projeto receptor, com rótulos e ordem claros. Cada item deve abrir sua própria área de trabalho e manter o estado ao navegar entre módulos, conforme o comportamento de origem.
- Preserve as abas internas de cada módulo, seus controles, ações, filtros, modais, formulários, mensagens, estados vazios e atalhos. Navegação cruzada deve abrir o módulo de destino e transportar o contexto necessário sem fundir as telas.
- Integre os módulos por um contrato explícito de estado/serviços compartilhados ou por eventos tipados equivalentes. Use identificadores estáveis, valide os dados transferidos e evite duplicar o mesmo registro quando o fluxo for repetido.
- Mantenha os adaptadores entre módulos separados da interface. O host receptor deve fornecer ao pacote os serviços de persistência, notificações, confirmações, navegação e impressão por uma API documentada. Não acople os módulos a caminhos absolutos, ao `localStorage` de outro projeto, a nomes globais frágeis ou a estilos genéricos que alterem o restante do host.
- Prefira preservar o stack e as convenções do projeto receptor quando isso permitir reutilizar os módulos sem perda. Se for necessária uma adaptação de stack, faça-a na camada de montagem/adaptação e mantenha as regras de negócio e a apresentação dos módulos equivalentes. Não reescreva tudo apenas para uniformizar a tecnologia.
- Preserve a identidade do painel de origem: estrutura clara em cartões, navegação lateral e cabeçalho de contexto quando fornecidos pelo host; superfícies claras, verde-floresta e sálvia, dourado para destaques pontuais, tipografia, ícones, espaçamentos, brasão/timbre e estados responsivos definidos pelos arquivos de origem. Use as imagens de referência como inspiração para organização e acabamento, sem substituir componentes ou documentos oficiais por uma interpretação visual incompatível.
- Isole nomes de classes e tokens para que o CSS do pacote não altere páginas externas. Garanta layout utilizável em telas menores, foco de teclado, rótulos acessíveis e respeito a `prefers-reduced-motion`.

### Comportamentos que devem ser preservados

Use os componentes recebidos para levantar e conservar integralmente todos os comportamentos. No mínimo, confira estes fluxos conhecidos e confirme no código-fonte a lista completa antes de encerrar:

#### DTS & Comissões

- Tabela de DTSs, ordenação, busca e filtro por situação; criação, edição, exclusão confirmada e controle de rascunhos.
- Editor e formulário de DTS, numeração/regras já implementadas, interessado, assunto, membros e papéis da comissão, cadastro rápido de docente/externo e validações existentes.
- Impressão/listagem conforme opções de origem.
- Ação de pré-editar ou encaminhar a DTS ao GEDOC, transportando os campos e identificadores disponíveis.

#### GEDOC Oficial

- Configuração da unidade e dados de assinatura; cadastro e atualização de docentes e membros externos, respeitando os campos e salvaguardas existentes.
- Catálogo de espécies documentais, editor e modelos, documentos salvos, guia, campos condicionais, orientação de página, conformidade com o Manual de Atos Oficiais da UFF e recursos de timbre/brasão.
- Edição, salvamento, reabertura, exclusão confirmada, cópia/importação de participantes ou pauta, exportações e impressão de documentos/listas.
- Recebimento de rascunhos encaminhados por DTS, Plenárias e Concursos; consumo do rascunho após sua abertura; vínculo com DTS, plenária e processo SEI quando aplicável; registro de DTS originada no GEDOC quando essa operação existir na fonte.
- Preserve os formatos e a ordem dos campos por espécie documental. Não transforme minuta oficial em texto genérico.

#### Plenárias SSN

- Criação e manutenção de reuniões ordinárias e extraordinárias, numeração automática conforme a regra de origem, data, horário, local, título, pauta, pasta/URL e arquivos relacionados.
- Lista de reuniões, seleção da reunião para comunicação, operações de copiar/compartilhar e demais controles disponíveis.
- Ações para preparar documentos GEDOC (pauta, convocação, lista de presença e ata, conforme a implementação), transportando a reunião e sua pauta sem perder contexto.

#### Concursos & Seleções

- Certames e seleção do certame ativo; parâmetros, tipo de seleção, etapas/fases, explicações, responsáveis, cronograma, tarefas e listas de conferência por papel.
- Gestão de candidatos, presença, notas, baremas/comprovantes, pesos e cálculo de resultados, com as validações e fórmulas da fonte.
- Ocorrências, matriz de documentos e respectivos estados, dados de local/salas, ações de copiar/exportar e produção de documentos.
- Impressão total ou seletiva e encaminhamentos ao GEDOC (por exemplo, listas, presença, DTS de banca e ata/minuta final) quando previstos na fonte.

#### Patrimônio & Compras

- Abas internas de Patrimônio, Compras, cadastro de item e impressões separadas, respeitando os nomes e a organização visual de origem.
- Inclusão, edição em lote/salvamento, exclusão confirmada, quantidade, tombamento, sala/local, conservação, ano, recebimento e status de entrega, conforme o tipo de registro.
- Filtros e relação de bens/compras para impressão, mantendo o conteúdo e os totais filtrados.
- Encaminhamento das pendências de compras para a pauta de Plenárias quando oferecido pela fonte.

### Contratos entre módulos

Implemente e documente os contratos que forem comprovados no pacote. No mínimo, preserve os seguintes sentidos de fluxo, se confirmados no código:

| Origem | Destino | Contexto a preservar |
|---|---|---|
| DTS & Comissões | GEDOC Oficial | DTS, assunto/interessado, composição da comissão e IDs/vínculos existentes |
| GEDOC Oficial | DTS & Comissões | documento GEDOC que deve ser registrado ou associado à DTS |
| Plenárias SSN | GEDOC Oficial | reunião, data, tipo/número e pauta para preparar documento |
| Concursos & Seleções | GEDOC Oficial | certame e dados necessários para listas, banca, DTS ou ata |
| Patrimônio & Compras | Plenárias SSN | texto das pendências que pode ser incluído na pauta |

Use objetos de transferência versionáveis e tipados, com identificador, origem, destino, tipo de operação e payload validado. Se a tecnologia receptora não oferecer navegação entre rotas, implemente o equivalente sem perder a separação visual nem o contexto. Ao abrir um destino, indique de forma compreensível que há um rascunho ou conteúdo recebido e permita ao usuário confirmar, revisar e salvar segundo a regra da origem.

### Impressão: requisito crítico de auditoria

A impressão teve falhas e precisa ser verificada como um fluxo completo; não aceite apenas a presença de um botão ou uma chamada a `window.print()` como evidência de funcionamento.

1. Localize todas as ações e seletores de impressão nos cinco módulos e liste-os na auditoria.
2. Preserve a pré-visualização A4 dentro do painel, se esse comportamento estiver no pacote de origem: o primeiro clique abre uma prévia visível para conferência; **Imprimir documento** nessa prévia abre a caixa nativa do navegador. Cancelar a prévia deve fechá-la sem iniciar impressão.
3. Garanta que o documento selecionado realmente apareça na prévia, com os dados atuais e os filtros aplicados; remova navegação, botões, modais e controles marcados como `no-print` do documento impresso.
4. Em CSS de impressão, remova limites de altura, `overflow: hidden`, posicionamento e estilos do painel que cortem conteúdo. Permita páginas longas, repetição apropriada de cabeçalhos de tabela e quebras de página coerentes. Preserve margens, orientação, brasão, cores e tipografia do modelo de origem.
5. Verifique separadamente DTS, cada espécie/saída GEDOC aplicável, documentos de Plenária, impressão geral e seletiva de Concursos, e as duas listas de Patrimônio & Compras. A impressão seletiva precisa aguardar a geração e a confirmação reais: não limpe filtros por temporizadores curtos. Use eventos confiáveis de conclusão/cancelamento e limpe o estado em todos os caminhos, inclusive erro e fechamento da prévia.
6. Teste tanto **Cancelar/fechar** quanto **Imprimir documento**. Confirme visualmente que a prévia abre, que o conteúdo não está vazio ou cortado e que a ação confirmada aciona o diálogo nativo. Feche o diálogo de teste sem enviar páginas a uma impressora física.
7. Registre na auditoria, para cada caso, o que foi acionado, o conteúdo conferido, o resultado e qualquer limitação do ambiente. Uma chamada interceptada ou um diálogo de impressão não acessível no ambiente não pode ser relatado como inspeção visual concluída.

### Persistência, Apps Script e segurança operacional

- Preserve as chamadas, nomes de ações, estrutura de payload e roteamento do Apps Script que estejam presentes nas fontes. Reutilize as configurações do host receptor; mova URLs/IDs para configuração explícita e não incorpore credenciais ou dados secretos no pacote.
- A persistência local e a sincronização remota são capacidades diferentes. Informe qual está ativa; não afirme sincronização com Google Sheets/Drive, disponibilidade de implantação, login ou sucesso remoto sem teste verificável.
- Versione o formato do estado exportado/importado. Implemente leitura compatível com os dados da origem e uma migração segura para o namespace do receptor; valide antes de gravar e preserve os dados existentes do projeto hospedeiro.
- Não copie backups com dados pessoais para o pacote por conveniência. Exporte apenas dados de demonstração necessários e autorizados; preserve regras de minimização e não torne SIAPE, CPF, e-mail ou outros dados identificáveis mais expostos do que na fonte.
- Limpe e valide URLs externas, proteja abertura em nova aba e evite enviar origem/referrer quando a fonte já adotar essa proteção.

### Pacote portátil a entregar

Crie um arquivo de exportação único para os cinco módulos e suas dependências necessárias. Inclua, no mínimo:

- Manifesto versionado com nome do pacote, versão, stack de origem, módulos e IDs, ponto de entrada, arquivos incluídos, dependências externas, recursos/estilos, versão do contrato de dados e requisitos de configuração.
- Fontes dos cinco módulos e componentes compartilhados mínimos necessários, sem trazer acidentalmente o restante da aplicação hospedeira.
- Adaptador de integração com interfaces documentadas para estado/persistência, eventos entre módulos, navegação, notificações, confirmação, importação/exportação e impressão.
- Tokens/estilos e recursos visuais necessários (incluindo brasão/timbre quando legalmente e tecnicamente apropriado), preservando os avisos de licença já presentes.
- Guia curto de instalação, montagem, configuração, migração, atualização e reversão no projeto receptor.
- Mapa funcional e de integrações, limitações conhecidas e instruções para validar os cinco módulos.

Use caminhos relativos, sem IDs locais de sessão, caminhos absolutos da máquina de origem, dependência de servidor localhost, arquivos temporários ou links que só funcionem no ambiente original. Gere um pacote que possa ser baixado e importado como um artefato claramente nomeado, por exemplo `ssn-modulos-integrados.zip`, e mantenha este prompt fora do código executável do pacote, salvo se o usuário solicitar o contrário.

### Auditoria e critérios de aceite

Antes de concluir:

- Compare cada aba e ação da origem com a adaptação. Registre a correspondência em uma matriz **comportamento de origem → componente/serviço receptor → forma de verificação**.
- Verifique que existem exatamente cinco itens de navegação independentes para os módulos solicitados, que cada um abre sua tela própria e que navegar entre eles não apaga alterações ou rascunhos indevidamente.
- Confira fluxos cruzados de ida e volta do GEDOC e de Patrimônio para Plenárias, com IDs/contexto, sem registros duplicados.
- Confira inclusão, edição, exclusão com confirmação, filtros, estados vazios, erros, responsividade, acessibilidade básica e persistência/migração.
- Execute a verificação de build e tipos disponível no projeto receptor. Rode testes automatizados existentes ou crie testes focados nos contratos e regras críticas quando não houver cobertura; não substitua a conferência manual da interface e da impressão.
- Faça a inspeção visual de cada módulo em largura desktop e estreita; compare com o projeto de origem e corrija diferenças que alterem a identidade, o conteúdo ou a operação.
- Complete todos os casos da seção **Impressão** e registre resultados reais.
- Abra/importe o pacote exportado em uma instalação limpa ou faça uma verificação equivalente de dependências: confirme que compila/monta sem arquivos externos não declarados.
- Entregue a rota/forma de acesso ao protótipo no projeto receptor e o arquivo compactado para download. Não substitua o projeto hospedeiro inteiro nem remova recursos preexistentes.

Ao final, informe em linguagem direta: onde estão as cinco abas; como o pacote pode ser baixado e instalado; quais fluxos foram verificados; os resultados específicos de impressão; quais dependências/configurações ainda exigem ação; e qualquer diferença funcional/visual que não pôde ser resolvida. Não declare equivalência total se houver item pendente.

---

### Dados de referência do pacote de origem

O projeto de origem é um protótipo integrado SSN/ESS/UFF. O inventário técnico indica React, TypeScript e Vite, com estado compartilhado entre módulos. A persistência do protótipo pode ser local; as implantações de Apps Script não devem ser tratadas como sincronizadas automaticamente. O contêiner de origem implementa uma prévia de impressão A4 e encaminha a confirmação ao diálogo nativo do navegador. Confirme essas informações no pacote anexado antes de portá-las.

Os IDs de navegação de origem são `dts`, `gedoc`, `plenarias`, `concursos` e `patrimonio`. Preserve esses IDs se não houver colisão no projeto receptor; caso haja, documente um mapeamento estável e mantenha o manifesto de integração atualizado.
