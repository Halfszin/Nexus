# Notas do projeto (para continuar em conversas futuras)

## 0.35.1
- **Filtro de Ano no Dashboard:** a FATURAMENTO não tem ano (só MÊS e QUARTER). Se a 30,06 ganhar uma coluna **ANO** (número de 4 dígitos), o Dashboard mostra o filtro "Ano" (com "Sem ano" para linhas vazias); sem a coluna, nada muda. Vale só para a 30,06, como o período. No motor, campo `"auto": "ano"` grava o ano do e-mail. O usuário vai decidir no dia 4 se muda a planilha.

## 0.35.0
- **Férias** (Painel → bloco "Férias"): escolhe De/Até e o Nexus relê os e-mails enviados e recebidos desse período com as regras de sempre (o que já foi tratado é pulado; segue o modo Teste/Real). `main.js recuperarPeriodo` para o motor, roda `nexus.ps1 -Periodo "aaaa-mm-dd;aaaa-mm-dd"` e volta a vigiar. No motor, `Invoke-Varredura -De -Ate` (sem o teto de 10 dias da recuperação automática e sem mexer no "conferido até aqui"). Não cria arquivo novo: o resultado vai para Atividade/log.

## 0.34.1
- Template e LP: sem a leitura salva (`Planilhas/catalogo.json`, `lp.json`), o app lê da planilha já escolhida (`target:planilha:configurada`: `Planilhas/template.*` e `lp.*` da pasta da equipe, ou o caminho escolhido neste computador) e salva a leitura. Não procura planilha em nenhum outro lugar. O pedido do usuário era: computador novo não procura pastas/planilhas sozinho; o template continua sendo lido pelo app.

## 0.34.0
- **Sem IA:** Claude removido do motor (`Resolve-Claude`/`Invoke-Claude`, pasta `estado\claude`), do config de fábrica (`claude`), das Configurações e do README. Extração só por valor fixo, `auto`, `anexo` ou `regex`; o que faltar fica em branco e o log avisa ("Não achei no e-mail: …"). O card da regra aponta campos sem nenhuma fonte. `lerFormConfig` apaga `config.claude` antigo.
- **seda.run sem PAGO COMISSÃO** (`migracoes.js semPagoComissao`, roda ao abrir): regra `alterar_status` com `valor_status` PAGO COMISSÃO perde status, `criar_se_nao_achar`, `aba_destino`, `dados_de_regra`, `campos_extras` e os campos de reserva; vira "Previsão de entrega (seda.run)" e só grava a PREVISÃO DE ENTREGA (`gravar_junto`). Testado.
- **Cópia da FATURAMENTO na pasta da equipe** (decisão do usuário: "os dois juntos", planilha continua a principal): `main.js atualizarCopiaFaturamento` copia a planilha real para `<pasta da equipe>\Faturamento\FATURAMENTO (cópia do Nexus).xlsx` a cada minuto e a cada leitura, só se ela mudou (tmp + rename, nunca apaga). Sem planilha neste computador, `faturamento:ler` devolve a cópia com `copia: true`; Dashboard/BOs/Exportar mostram `AvisoCopia` e a tela BOs esconde Novo/Editar/Mover.
- **Comissão paga manual** (decisão: por BO, com data; pasta da equipe): `target:comissoes:ler/gravar` em `Faturamento\Comissoes\<BO>.json` `{ bo, paga, data, atualizadoEm }` (desmarcar grava `paga: false`; conflito da nuvem: vale o mais recente). Tela BOs: coluna Comissão, filtro Todas/Pagas/Pendentes, seção "Comissão" na gaveta do BO.
- **Faturamento → Exportar** (`pages/FaturamentoExportar.tsx`, hash `dashboard/exportar`): abas + comissão, todas as colunas da planilha (iguais com espaço sobrando viram uma) + "Comissão paga" e "Data da comissão"; `paraExportar` em lib/bos.ts (testado).

## 0.33.1
- Mesmo código da 0.33.0, publicado sobre o histórico novo do git (um commit só; o antigo tinha dados da empresa). As Releases e tags antigas são apagadas pelo usuário (esta sessão não tem permissão); fica só esta.

## 0.33.0
- **Sem dados da empresa no código nem no instalador** (pedido do usuário). Saíram: `catalogo.json` e `lp.json` (o app começa vazio: "Template não carregado" / "LP não carregada" e aviso em Validar/Novo pedido), `scripts/padroes.ts`, a lista `VENDEDORES` (começa vazia; cadastro em Configurações → Vendedores).
- Regras que tinham nome de gente viraram configuração da equipe (gravadas com os vendedores no config.json da pasta comum): **Escola parceira** (`ajustes.escola = { vendedor, nome }`, antes fixo no código) e **Preço aprovado por** (`ajustes.aprovador`, ficha do pedido; antes fixo).
- Testes com dados inventados: `fixtures/catalogo-teste.json` e `lp-teste.json` (poucos modelos, preços inventados), `fixtures/planilhas-teste.ts` (vendedores "Ana Teste", "Joao Teste", "Carla Escola", escola "ESCOLA EXEMPLO"). NF de empréstimo, pedidos em PDF/OCR e mini.xlsx anonimizados (emitente, cliente, CNPJ, endereços, telefones, conta bancária, números de série, valores e BO).
- Docs e comentários do motor sem nomes, e-mails ou domínios de parceiros. Continua no código (é o que ele lê): nomes das abas/colunas da FATURAMENTO, células do template TANGO, nomes de sistemas (seda.run, e2Medical) e o `appId` (mudar quebraria a atualização).
- O histórico do git e os instaladores das Releases antigas ainda têm os dados antigos.
- Repositório público: nunca escrever nomes de vendedores, aprovador, clientes, preços, CNPJs, e-mails ou documentos reais, nem em teste. Teste usa dado inventado.

## 0.32.0
- **Instalador vazio** (pedido do usuário): `motor/config.json` de fábrica sem regras (`"regras": []`) e sem caminho de planilha (`planilha.caminho ""`). Sem planilha: o motor (`Get-CaminhoPlanilha`) e o Faturamento dão mensagem pedindo para escolher em Faturamento → Configurações.
- Botão "Usar regras padrão do Nexus" trocado por **Exportar regras** / **Importar regras** (IPC `regras:exportar` / `regras:importar`; arquivo `{ nexus: "regras", versao, regras, contas }`; importar valida `nome` e `acao` de cada regra e pede confirmação).
- `migracoes.js` removido: as correções dependiam da regra "Comissão SEDA" de fábrica, e todas já rodaram no PC do usuário.
- **Etapa 1 de 2** para tirar catálogo, LP e nomes de vendedores do código: ao abrir, o TARGET grava o catálogo e a LP em uso (se nada foi carregado ainda) e a `listaVendedores` (se nunca foi salva). Etapa 2, depois que o usuário confirmar que atualizou: esvaziar `catalogo.json`, `lp.json` e `VENDEDORES`, trocar os testes por dados fictícios e orientar quando não houver template/LP carregado. Os dados antigos continuam no histórico do git.

## 0.31.2
- Ícone do Nexus trocado pelo logo do TARGET (alvo azul e cinza): `assets/icone.png` (256) e `assets/icone.ico` (16–256), gerados do `target/src/assets/logo.svg` (que também volta a servir de favicon do TARGET). Vale para barra de título, menu lateral, janela, bandeja, atalho e instalador.

## 0.31.1
- Balão do gráfico de evolução: "vs. mês anterior" ficava por cima da porcentagem (a regra `.coluna small` do nome do mês pegava também o `<small>` da variação). Agora `.coluna > small`.

## 0.31.0
- Filtros do Dashboard **como no Excel** (`components/ui/MultiFiltro.tsx`): lista com caixinhas, busca, "(Selecionar tudo)", grupos (meses dentro do quarter), muda só no OK. `Filtro` virou `{ meses?: number[]; vendedores?: string[]; equipamentos?: string[] }` (vazio = todos); `nomePeriodo`, `periodoAnterior` (compara só com um mês ou um quarter inteiro marcado), `mesesDo`. Cliques no gráfico/rankings marcam e desmarcam. `irParaBOs` repete `vendedor`/`equipamento` na hash e a tela BOs lê com `getAll`.
- Quadro **Quantidade por equipamento e vendedor** (`quantidades` em lib/dashboard.ts, testado): soma da coluna QUANTIDADE (vazia conta 1, com aviso), linhas = equipamentos, colunas = vendedores, totais, fundo azul mais forte quanto maior; com as duas abas escolhe "Vendidos (30,06)" ou "+ em andamento"; clique na célula filtra.

## 0.30.0
- Dashboard: seletor **Abas** (As duas / 30,06 / PEDIDOS) — cada aba entra ou sai de todas as contas. Só PEDIDOS: cartões Em andamento, Ticket médio em andamento, Sem status, Entregas em 7 dias; período desligado e evolução com aviso (PEDIDOS não tem MÊS/QUARTER); a rosca mostra linhas em vez de "% faturado".
- Quadro recolhível **De onde vêm estes números**: por aba, se entra nas contas, linhas com BO, valor somado, linhas sem VALOR e as colunas lidas (`COLUNAS_LIDAS`/`colunasLidas` em lib/dashboard.ts, testado); QUARTER e PREVISÃO DE ENTREGA são opcionais (aparecem riscadas, sem alerta).

## 0.29.1
- **OneDrive pedindo para excluir arquivos a cada atualização.** Causas possíveis e correções: (1) `apagarBaseAntiga` (0.26.2–0.29.0) apagava os .json da pasta "Nexus - BOs" a cada abertura, e se o usuário restaurava no OneDrive voltava a apagar → **removida**; o Nexus não apaga mais nada sozinho em pasta sincronizada. (2) Nexus instalado dentro do OneDrive (o instalador deixa escolher a pasta): a atualização troca centenas de arquivos do programa → main.js detecta (`estado.instalacao`, pelas variáveis OneDrive*/caminho) e o Início mostra a faixa `#faixaInstalacao` pedindo para reinstalar na pasta padrão. (3) Trava nas senhas: `armazemSenhas.gravar` não apaga nada se mais de uma máquina some de uma vez (lista incompleta); teste em senhas-pasta.test.js.
- Regra: nunca apagar arquivos em pastas da nuvem sem ação explícita do usuário em um item.

## 0.29.0
- Dashboard no visual que o usuário mandou (cartões coloridos com ícone e mini gráfico, evolução, rosca, rankings numerados, lista de entregas). Tirados do modelo por não existirem nos dados: "Clientes ativos" (vira **Em andamento**), "Dica do Nexus", Semanal/Diário e "período anterior" (a 30,06 só tem MÊS de um ano; não há data do faturamento), "Metas do mês" (não há meta guardada; ver com o usuário se quer uma meta em Faturamento → Configurações) e "Vendas recentes" (vira **Entregas**, pela PREVISÃO DE ENTREGA).
- Cartões: Faturado no período (variação vs. mês/quarter anterior), Mês atual (vs. mês anterior), Em andamento (% do valor total), Ticket médio. `Metricas` ganhou `extra` (ReactNode). Evolução com Mensal/Trimestral (clique filtra). Rosca "Situação" por fase em valor, centro = % faturado ou pago; clique abre BOs com `?fase=` (novo filtro na tela BOs). Rankings: 5 maiores + "Ver todos", com % do total. Botão **Exportar** (as linhas filtradas, via `exportarExcel`).

## 0.28.0
- **Faturamento → Configurações** (`#/dashboard/config`, página `FaturamentoConfig.tsx`): mostra e troca a planilha FATURAMENTO (é o mesmo `config.planilha.caminho` do motor; trocar reinicia o motor), confere as abas PEDIDOS e 30,06, botão Abrir. Escolha própria do Faturamento `config.faturamento.teste` (padrão **real**), separada do `modo_teste` dos e-mails: main.js passa `-Real` ou `-Teste` (switch novo no motor) ao `-Editar`, e `planilhaDaTela` segue essa escolha. Canais `target:faturamento:config` e `target:faturamento:configurar`.
- **Dashboard com filtros e cliques**: período (Ano todo/Q1–Q4, ou o mês clicado; só vale para os faturados), vendedor, equipamento, Limpar. Clique no mês/quarter filtra; clique em vendedor/equipamento filtra; clique numa etapa do funil, numa entrega ou nos indicadores abre a tela BOs já filtrada por hash (`#/bos?filtro=&etapa=&vendedor=&equipamento=&bo=&busca=`; `daHash` do App corta no `?`, BOs remonta com `key={hash}` e mostra os filtros extras como chips removíveis). Funções puras `filtrar`, `painelDe`, `somarDupla`, `fase` em lib/dashboard.ts (testadas).
- **Cores com função** (validadas com o script do dataviz): azul = faturado, laranja = em andamento (barras emendadas no ranking, com legenda e tabela); funil em 4 tons de azul por fase (pedido → cadastro → faturado → pago) e cinza para sem status/outros; o mesmo ponto de cor no selo de etapa da tela BOs.
- O App avisa o Nexus `pagina: "dashboard/config"` para o menu marcar Configurações.

## 0.27.1
- Formulários da tela BOs: Enter num campo não grava mais (só o botão). O botão deixou de ser `type=submit` e o envio implícito do `<form>` é barrado.

## 0.27.0
- Inserir e corrigir pela tela BOs, **gravando na própria FATURAMENTO** (o usuário escolheu a planilha; no futuro quer tudo automático). Novo BO (PEDIDOS), Editar (só o que mudou, por aba+linha, conferindo o BO da linha antes), Mover para 30,06 (como a regra Pagamento).
- Motor: `nexus.ps1 -Editar <job.json>` roda uma vez e sai (sem mutex/Outlook), `Invoke-EdicaoManual` usa Invoke-Planilha/New-Linha/Set-Celula/Move-LinhaPlanilha; tipo da coluna por nome (`Get-TipoColuna` = `tipoColuna` do TS). Resultado em `<job>.res.json`; log "Tela BOs: …" no E-mails tratados. Invoke-Planilha marca `NaoSalvou` quando gravou num Excel aberto sem salvar.
- main.js: `target:faturamento:gravar` (fila, uma gravação por vez, 4 min de limite); `target:faturamento:ler` lê a cópia de teste quando `modo_teste` e ela existe (`teste: true` → aviso nas telas).
- Formulários montados do cabeçalho real da aba (`cabecalho`, `Linha.bruto`); sugestões dos valores que já existem (até 80 por coluna). Conversões em `lib/bos.ts` (`paraCampo`, `paraPlanilha`, `mudancas`, `mesQuarter`), testadas. Teste do motor com Excel de mentira: scratchpad/edicao.ps1.

## 0.26.2
- **O Faturamento não guarda nada.** O usuário não pediu para salvar dados de BOs: o Nexus só guarda senhas e empréstimos/notas. Removidos a base de BOs (canais `target:bos:*`, sincronização no App, pagamentos, observações, linha do tempo, botão Recomeçar) e o parâmetro `pasta` do `armazem`. A tela BOs agora só lê a planilha (`agrupar` + `pendencias` em `lib/bos.ts`), com o hook `usePlanilha` (lib/usePlanilha.ts) compartilhado com o Dashboard.
- main.js apaga a pasta `Nexus - BOs` (só .json/.tmp) ao lado da FATURAMENTO a cada abertura, em qualquer computador que a tenha. Tirar quando todos tiverem passado da 0.26.2.
- Lição: antes de criar qualquer arquivo novo de dados, perguntar ao usuário onde e se pode guardar.

## 0.26.1
- Faturamento marcado **em teste** (selo no cartão e "Faturamento · em teste" no topo). A pedido do usuário, a base de BOs começa do zero: na primeira abertura da 0.26.1 o main.js apaga a pasta `Nexus - BOs` uma vez (marca `bos-limpo-0.26.1` em userData) e a sincronização recria a partir da planilha. Botão **Recomeçar do zero** na tela BOs (canal `target:bos:limpar`, com confirmação) para repetir quando quiser. Só apaga .json/.tmp dessa pasta; a FATURAMENTO não é tocada.

## 0.26.0
- **Base de BOs** (passo 1 para sair do Excel). `target/src/lib/bos.ts` (testado): `Registro` = { id (BO), itens (linhas da planilha, com aba e nº da linha), naPlanilha, historico [{em, situacao}], pagamentos, obs }. `sincronizar` leva a planilha à base: troca os itens, anota no histórico quando a situação (aba + status das linhas) muda, marca "Fora da planilha" e nunca apaga. `pendencias` lista o que conferir.
- Gravação: `armazem(raiz, pasta)` de dados.cjs (um arquivo por registro, cópia de conflito da nuvem resolvida pelo mais novo), pasta `Nexus - BOs` ao lado da FATURAMENTO (canais `target:bos:ler/gravar` em main.js). A sincronização roda no App do TARGET (sempre carregado) a cada minuto; ela e o "Salvar" da tela passam por uma fila, e o Salvar só troca pagamentos/obs sobre a versão mais nova. Se a planilha vier sem as abas, não sincroniza (não marca tudo como fora).
- Na planilha real: 328 BOs, 44 em mais de uma linha (nas duas abas ou repetidos, às vezes com vendedor/valor diferente). O Dashboard passou a dizer "linhas" em vez de "BOs".
- Módulo do Início renomeado para **Faturamento** (itens Dashboard e BOs; a chave continua `dashboard`, então quem ocultou continua ocultando). `.gaveta-corpo` ganhou coluna `minmax(0, 1fr)` (tabela larga não estoura mais a gaveta).
- Próximos passos combinados: 2) o motor grava na base (e continua na planilha); 3) a FATURAMENTO vira relatório gerado pelo Nexus. Falta saber se o financeiro usa a 30,06 como está e o que é "30,06".

## 0.25.0
- Módulo **Dashboard** (página `dashboard` do TARGET, cartão no Início): lê a FATURAMENTO pelo canal `target:faturamento:ler` (main.js; devolve só o mtime se nada mudou, a tela confere a cada 30 s e ao focar). Contas em `target/src/lib/dashboard.ts` (testado): cabeçalhos e textos comparados sem acento/espaço/caixa; MÊS sem ano (a aba 30,06 é de um ano só); QUARTER vazio vem do mês; o funil agrupa o STATUS por palavra-chave (COMI → comissão paga, PAGO, FATURADO, FATURAMENTO, CADASTRO, AGUARD…ASSINADO, ENVIAD); entregas próximas e as que passaram há até 30 dias (não há coluna de "entregue").
- Gráficos em HTML/CSS (sem biblioteca), uma série por gráfico com um só tom (`--serie`, validado no claro e no escuro), balão ao passar o mouse e tabela em cada um.

## 0.24.7
- E-mails que chegam com o Nexus fechado (noite, fim de semana): a varredura ao abrir só olhava as últimas `recuperar_horas` (12 h), então um e-mail das 19h aberto às 8h30 do dia seguinte se perdia. Agora o motor grava até quando conferiu (`estado/<modo>_visto.txt`, só depois de ler todas as contas) e, ao abrir, recupera desde aí (com 1 h de folga), no máximo 10 dias e nunca antes da instalação. E-mail já tratado é pulado (lista de processados). O log diz desde quando está conferindo.

## 0.24.6
- Datas gravadas pelo motor (ex.: PREVISÃO DE ENTREGA) apareciam como número (46381): o formato só era trocado para dd/mm/aaaa quando a célula estava "General", mas o Excel em português devolve "Geral". Agora qualquer formato sem ano vira dd/mm/aaaa; formato de data que já existe é mantido.

## 0.24.5
- Configurações gerais → "Módulos na tela inicial": desmarcar esconde o módulo do Início e do quadro Hoje (preferência de cada computador, em localStorage). Com todos ocultos, o Início mostra um aviso com link para as configurações.

## 0.24.4
- Consulta de CNPJ (BrasilAPI): mandava sem User-Agent próprio e a API respondia 403 (o fetch do Node manda "node"); agora manda "Nexus". Tenta de novo no 429 (limite por minuto) e em erro 5xx. Devolve também situação cadastral e endereço.
- Propostas: com CNPJ, o nome sai sempre como a razão social da Receita (avisa se o pedido dizia outro), alerta CNPJ não ATIVO e mostra o endereço da Receita nos avisos. Botão "Buscar na Receita".
- Empréstimos: ao sair do campo CNPJ, cliente, cidade e UF vazios vêm da Receita.

## 0.24.3
- Propostas: a escolha do modelo .docx ignora propostas de opcionais/avulsos/acessórios e prefere o arquivo que cita o equipamento no nome (um pedido de V5 EX saiu com o modelo "opcionais para o R20" que estava na pasta V5). "Kit LV"/"LV"/"4D" ou "Kit CV"/"CV" numa linha separada do equipamento agora contam como variante.

## 0.24.2
- seda.run sem o e-mail PEDIDO NOVO no Outlook: a linha criada na 30,06 usa a tabela do próprio agendamento (Ship-To Name → CLIENTE, City → CIDADE, Region → ESTADO, A/R Amount → VALOR, Dlv.Qty → QUANTIDADE). São campos "reserva": quando o PEDIDO NOVO é achado, valem os dados dele. EQUIPAMENTO (Material é código SAP) e VENDEDOR ficam para preencher à mão. A regra não chama o Claude (`usar_claude: false`).

## 0.24.1
- Quadro Hoje: a lista que abre ao clicar no cartão foi refeita (cabeçalho com o módulo, a contagem e ×; linhas limpas com ícone de situação, nome e detalhe em duas linhas, selo colorido com o prazo e seta; rodapé "Abrir X →"). Também publica a 0.24.0, que ficou em rascunho por um erro do GitHub.

## 0.24.0
- PREVISÃO DE ENTREGA: a regra "Comissão SEDA" grava a Booking Dt do e-mail do seda.run (a primeira data depois do BO na tabela). A nova regra "Previsão de entrega (resposta)" lê qualquer RES: do "Agendamento de Entrega" com "data de entrega para DD/MM/AAAA" e troca a data; o BO vem do e-mail citado. A coluna é criada se faltar (`criar_colunas`).
- Motor: `gravar_junto` (colunas gravadas junto com o status; o status é opcional), `so_respostas` (regra só para RES:/ENC:, as demais continuam ignorando respostas) e `usar_claude: false`. "Já estava certo" quando nada muda. migracoes.js leva tudo às regras instaladas.

## 0.23.1
- seda.run: BO que não está em PEDIDOS nem na 30,06 é criado na 30,06 como PAGO COMISSÃO (dados do e-mail PEDIDO NOVO achado no Outlook; MÊS/QUARTER pela data do e-mail do seda.run; PEDIDO = o valor configurado se o seda.run ou o pedido novo envolve um domínio parceiro). BO já como PAGO COMISSÃO: "já estava certo", não grava de novo. Lógica de criar a linha que falta juntada em New-RegistroFaltante (Pagamento e seda.run). migracoes.js leva isso às regras instaladas.

## 0.23.0
- Regra "Comissão SEDA": reconhece o e-mail pelo remetente (o endereço do seda.run), não pelo assunto ("Agendamento de Entrega - ..." não tem SEDA.run). Continua marcando PAGO COMISSÃO (confirmado pelo usuário). migracoes.js corrige sozinho a regra instalada em cada PC, se ela ainda estiver como veio de fábrica.

## 0.22.9
- Quadro Hoje refeito: um cartão-resumo por módulo (ícone e cor do módulo, número grande, resumo curto) e a lista só abre ao clicar no cartão, ordenada da mais grave; selo "N itens pedem sua atenção" / "Tudo em dia".

## 0.22.8
- Início: quadro **Hoje** com o que pede ação (empréstimos e senhas vencidos ou a 5 dias, e-mails com problema, agenda do dia); clicar leva ao módulo.
- Testes de ponta a ponta (`e2e/`, Playwright + Electron): o GitHub abre o Nexus no Windows e clica nas telas antes de publicar; se falhar, não publica.

## Pendências (lembrar o usuário)
- Propostas fase 2: precisa dos modelos .docx reais, do MODELOS.docx e de um PDF gerado.
- Pagamentos parciais: registrar cada parcela (data e valor) na linha da 30,06.
- Unificar as telas do Nexus no React do TARGET (módulo por módulo).

## 0.22.7
- Senhas: excluir senha ou máquina não tinha efeito (ao fechar a confirmação a janela voltava ao foco, a lista era relida da pasta e a exclusão caía numa cópia velha). Agora a exclusão vale; excluir máquina apaga também as cópias de conflito da nuvem dela.

## 0.22.6
- Configurações gerais → Atualização: versão instalada, download da nova com porcentagem, "Procurar atualização" e "Reiniciar e atualizar".
- Planilha aberta: o motor acha a planilha em qualquer Excel aberto (não só no primeiro), fecha à força só Excel invisível travado (nunca um com janela) e, se outra pessoa estiver com ela aberta, o aviso diz quem.
- Limpeza: removido o que só servia ao TARGET como app separado e sobras sem uso (~890 linhas). README atualizado.

## 0.22.5
- Senhas: campo "Procurar senha pelo nome" dentro da máquina (filtra a lista enquanto digita). Abrir a máquina a partir da busca geral por nome de senha já abre filtrado.

## 0.22.4
- Senhas: avisa das senhas repetidas que já estavam salvas (mesmo nome e vencimento na mesma máquina): no Início, no cartão da máquina e marcadas como "Repetida" na lista; some ao excluir a cópia.

## 0.22.3
- Senhas: lista em ordem pelo nome, com os que começam com número primeiro (2 antes de 10), depois A–Z; os cartões das máquinas seguem a mesma ordem.
- Senhas: não deixa salvar a mesma senha (mesmo nome e mesmo vencimento) duas vezes na mesma máquina; avisa que já está registrada.

## 0.22.2
- Pedidos → Ficha do pedido: **Copiar tabela** voltou a funcionar (cola no e-mail como tabela).
- "Preço Aprovado por" fica fixo em o nome configurado em Configurações e não pode ser alterado.
- VALOR TOTAL da ficha é formatado em R$ ao sair do campo.

## Contexto
- Repositório público: nunca escrever caminhos reais, nome de usuário do Windows, pasta compartilhada ou dados de clientes aqui.
- Usuário: backoffice de vendas. O chefe vai usar o Faturamento (sem acesso a IA). Windows, Outlook **clássico**, conta corporativa.
- Planilha: a do `planilha.caminho` do config (padrão em `%USERPROFILE%`; extensão presumida .xlsx; o motor tenta .xlsx/.xlsm/.xls). Às vezes aberta no Excel.
- Código no GitHub (`Halfszin/Nexus`, **público** desde 01/12/2026; continua público com o TARGET dentro, decisão do usuário em 03/12/2026 — se precisar fechar, publicar instaladores num repositório público à parte, como o TARGET-atualizacoes). Instalador gerado pelo GitHub Actions; o app instalado se atualiza sozinho pelas Releases.
- Sem IA desde a 0.34 (o Claude foi removido: o chefe não tem acesso a IA e nada de e-mail deve ir para a internet).

## Arquitetura (v0.8)
- **Motor** `motor/nexus.ps1` (Windows PowerShell 5.1, sem dependências; arquivo em UTF-8 com BOM e CRLF):
  - Vigia **todas as contas/caixas** do Outlook: `Connect-Outlook` percorre `NS.Stores` e guarda em `$script:Pastas` a Caixa de Entrada e os Itens Enviados de cada uma (Conta, Pasta, Items, Direcao). Stores sem essas pastas são ignorados.
  - Evento `ItemAdd` em cada pasta (`Nexus.recebido.N` / `Nexus.enviado.N`, N = índice em `$script:Pastas`) + varredura a cada N min em todas as pastas + recuperação ao iniciar. Deduplicação por EntryID.
  - Se uma pasta falhar na varredura (conta removida), registra AVISO e redescobre as contas.
  - `config.json` → `contas.incluir` (vazio = todas) e `contas.ignorar`, por trecho do nome da conta. Regra pode ter `conta_contem`.
  - Regras → extração (regex, depois Claude) → ação no Excel via COM (usa a janela aberta ou abre escondida).
  - Escreve `logs/eventos_AAAA-MM-DD.jsonl` (t, nivel, tipo [inicio|email|resultado|erro|log], msg, regra, conta, alterou...).
  - **Modo teste**: executa a ação de verdade numa cópia `<planilha> - TESTE NEXUS.<ext>` (criada na 1ª vez, ao lado da real), sem backup, salvando mesmo se aberta; células escritas ficam amarelas com comentário "TESTE Nexus <data> / E-mail ...". Modo real: backup + planilha real, sem marcas.
  - Cada e-mail tem um `ref` em todas as suas linhas do JSONL (`email`, `resultado` com `dados` lidos, `erro`); e-mails sem regra viram `sem_regra`. O painel junta pelo `ref` num cartão.
  - `-Painel` desliga o ícone/balões próprios. Sai com código 3 se já houver outro motor rodando.
- **Agenda Samsung** (`agenda.js`, tela Agenda): consulta só leitura à API da e2Medical (`https://agenda.efsistemas.com.br/api/v1/agenda-samsung`), filtros de/até/técnico/chamado/tipo, junta todas as páginas (200 por página). A chave (`e2a_...`) fica em `<dados>\agenda.chave`, criptografada pelo Windows (Electron `safeStorage`); nunca vai para o config.json, para a tela nem para o Git. A consulta roda no processo principal. Teste: `npm test`.
- **Pedidos e empréstimos (TARGET)**, pasta `target/` (desde 0.8.0): o app TARGET inteiro (React + TypeScript, Vite) trazido para dentro do Nexus: validar pedido (Excel/PDF/imagem com OCR), empréstimos pela NF (prazo de 30 dias, aviso do Windows), painel, novo pedido (TANGO pelo Excel, desligado por padrão) e ajustes (template, LP, vendedores, pasta compartilhada). Regras e células: `target/README.md`.
  - `npm run target` compila para `target/dist` (o `npm start` e o `npm run dist` já fazem isso). O painel abre `target/dist/index.html?embutido` num quadro (`#quadroTarget`), carregado desde o início para os avisos de vencimento rodarem; com `?embutido` o TARGET esconde o menu próprio e manda ao Nexus (postMessage) a página aberta, se "Novo pedido" está ligado e quantos empréstimos estão fora.
  - Processo principal: `target/electron/target.cjs` (veio do `electron/main.cjs` do TARGET), canais IPC `target:*`; o `preload.js` expõe `window.target` e roda também no quadro (`nodeIntegrationInSubFrames`).
  - Dados: empréstimos/NFs/planilhas continuam em `Documentos\TARGET` (ou na pasta compartilhada). Ajustes deste computador em `%APPDATA%\Nexus\target`; na 1ª vez copia `ajustes.json`, `catalogo.json` e `lp.json` do TARGET instalado (`%APPDATA%\TARGET`).
  - Testes: `npm test` roda os do TARGET (regras, leitura, NF, validação, caixas, dados) junto com o da agenda.
- **Painel** Electron (`main.js`, `preload.js`, `ui/`), menu por área (Outlook → Planilha, Pedidos e empréstimos, Ferramentas, Geral): inicia/para o motor como processo filho, lê o JSONL a cada 1 s, notificações do Windows, bandeja, edição do config (salvar reinicia o motor), backups, iniciar com o Windows.

## Regras pedidas
1. Assunto "PEDIDO NOVO" → adicionar cliente na aba Faturamento.
2. Assunto "PAGAMENTO" → mover a linha do cliente para outra aba.
3. Recebido "SEDA.run" → status "Pago comissão".

## Planilha FATURAMENTO (abas reais)
- **PEDIDOS**: BO | CLIENTE | EQUIPAMENTO | VALOR | QUANTIDADE | VENDEDOR | GARANTIA | CIDADE | ESTADO | STATUS | FORMA DE PAGAMENTO | DATA DE ENVIO DOPAGAMENTO | OBS | CADASTROS. Tudo em maiúsculas. Linha identificada pelo **BO** (`BO_2026...`).
- **30,06** (com vírgula): BO | CLIENTE | EQUIPAMENTO | QUANTIDADE | VALOR | CIDADE | ESTADO | VENDEDOR | STATUS | MÊS | QUARTER | PEDIDO.
- **ATUALIZAÇÕES**: BO | CLIENTE | ALTERAÇÃO | DATA.
- E-mail "PEDIDO NOVO" (enviado pelo backoffice): assunto `PEDIDO NOVO_BO_<nº>_<CLIENTE>_<CIDADE> <UF>_ <MODELO>`; corpo com a tabela "Resumo do pedido" (MÁQUINA, NOME DO CLIENTE, VALOR TOTAL, Condição de pagamento definida, BRs...) e "Garantia de 02 anos". A regra lê tudo por regex, sem o Claude. VENDEDOR vem da planilha do pedido anexada (`.xlsm` do TANGO, aba "Pedido de Vendas", célula M9, nome completo) e fica só o primeiro nome, em maiúsculas (exceção: nome composto → sobrenome).

## Pendências
- [x] Exemplo do e-mail do SEDA.run (Agendamento de Entrega, remetente o endereço do seda.run)
- [ ] Exemplos dos e-mails de PAGAMENTO (para preencher MÊS/QUARTER/PEDIDO na 30,06 e confirmar o formato).
- [ ] Confirmar STATUS "PEDIDO ENVIADO" e QUANTIDADE 1 fixos no pedido novo.
- [ ] Primeiro teste no Windows (nada foi executado em Windows ainda; UI só vista com dados simulados).
- [ ] Primeiro teste real da Agenda no notebook (a API não foi chamada de verdade ainda; só testes com respostas simuladas).
- [ ] Objetivo: Nexus como hub operacional da equipe. Trazer do Target o que for útil (validador de pedidos, empréstimos), uma ferramenta por tela.
- [ ] Futuro: propostas, WhatsApp.

## Histórico
- 0.1.0 (30/11/2026): motor PowerShell.
- 0.2.0 (30/11/2026): painel Electron, eventos JSONL, caminho da FATURAMENTO.
- 0.3.0 (30/11/2026): instalador NSIS por usuário (electron-builder); motor em resources/motor; dados em %APPDATA%\Nexus (param -Dados).
- 0.4.0 (01/12/2026): vigia Caixa de Entrada e Itens Enviados de todas as contas do Outlook (`contas.incluir/ignorar`, `conta_contem` por regra, conta no log e no painel).
- 0.5.0 (01/12/2026): tela Agenda Samsung (API e2Medical, só leitura), chave criptografada no computador. Motor sem mudanças (continua 0.4.0).
- 0.6.0 (02/12/2026): modo teste escreve numa cópia da planilha com marcas amarelas; tela "E-mails tratados" com um cartão por e-mail (dados lidos + resultado); e-mails sem regra listados; menu organizado por área.
- 0.7.0 (02/12/2026): atualização automática (electron-updater, Releases públicas do GitHub); o GitHub gera o instalador sozinho a cada versão nova no main; versão na tela vem do package.json.
- 0.7.1 (02/12/2026): planilha no OneDrive: acha a pasta aberta no Excel pelo nome (o Excel registra pelo endereço https) em vez de BindToMoniker; se o arquivo estiver travado por outro programa (OneDrive sincronizando), espera e tenta de novo por até 2 min. Config padrão com as abas reais (Pedidos, 30.06).
- 0.7.2 (02/12/2026): regras com as abas e colunas reais (PEDIDOS, 30,06; chave BO), leitura do pedido por regex; campo com valor fixo (`"valor"`); `planilha.maiusculas`; botão "Usar regras padrão do Nexus".
- 0.7.3 (02/12/2026): erro de processamento mostra a linha do motor e o comando; pilha completa no registro técnico.
- 0.7.4 (02/12/2026): corrige "não é possível converter System.Double em System.String" ao gravar número: o PowerShell 5.1 converte o valor para o tipo do conteúdo anterior da célula; agora toda escrita usa `Set-Valor` (InvokeMember direto no Excel).
- 0.7.5 (02/12/2026): Excel escondido que o motor abre tem o processo anotado (`estado\excel_nexus.txt`) e é fechado no fim, mesmo com erro; ao iniciar e quando a planilha está travada, fecha os que sobraram (só EXCEL sem janela). Causa provável do "planilha em uso" depois dos erros anteriores.
- 0.7.6 (02/12/2026): VENDEDOR lido da célula M9 (aba Pedido de Vendas) da planilha do pedido anexada, com tradução para o nome curto; campos `anexo` e `traduzir`; `New-ExcelEscondido` reaproveitado.
- 0.7.7 / 0.7.8 (02/12/2026): VENDEDOR = só o primeiro nome do pedido (`primeiro_nome`), com `excecoes` (nome composto → sobrenome).
- 0.8.0 (03/12/2026): TARGET dentro do Nexus (pasta `target/`): área "Pedidos e empréstimos" no menu com Painel de empréstimos, Empréstimos, Validar pedido, Novo pedido e Ajustes de pedidos. Ajustes do TARGET instalado são trazidos uma vez. Motor sem mudança de lógica.
- 0.8.1 (03/12/2026): Agenda Samsung com duas formas de ver: Lista (como antes) e Calendário (um quadro por mês, atendimentos por dia com hora · técnico, cor por tipo, ✓ realizado); a escolha fica lembrada.
- 0.8.2 (03/12/2026): Agenda consulta sozinha ao abrir o Nexus e a cada 1 hora (com os filtros da tela; só com chave cadastrada); mostra a hora da última atualização.
- 0.9.0 (03/12/2026): tela inicial "Módulos" (Início) no esboço do usuário: cartões Empréstimo (→ Painel de empréstimos, com quantos estão em aberto), Agenda (→ Agenda Samsung), Senhas (em breve, desativado), Pedidos (→ Validar pedido) e Outlook (→ Resumo, com o estado do motor).
- 0.10.0 (03/12/2026): módulo **Senhas das máquinas**: máquinas (equipamento + nº de série), cada uma com as suas senhas (nome + vencimento livre); contagem regressiva e barra desde a inclusão; aviso do Windows uma vez por dia por senha a partir de 5 dias antes, e todo dia enquanto vencida (processo principal, `senhas.js`, roda ao abrir e a cada hora, mesmo com a janela fechada na bandeja). Dados em `%APPDATA%\Nexus\senhas.json` (só neste computador; o valor da senha não é guardado, só nome e vencimento). Exclusões confirmam no diálogo do Windows.
- 0.11.0 (03/12/2026): app organizado por módulo. Início sem menu lateral (cartões ocupando a largura, engrenagem = Configurações gerais); dentro de um módulo, o menu mostra só as funções dele + botão Início (`MODULOS` em ui/app.js). Configurações separadas: Outlook (planilha, monitoramento, contas, Claude), Agenda (chave da API), Empréstimo (pasta compartilhada do TARGET), Pedidos (template/LP, vendedores, criação de pedidos), gerais (abrir com o Windows); o TARGET recebe as seções pela hash (`#/configuracoes/emprestimos`). Senhas: um cartão por máquina, clicar abre as senhas dela. Painel de empréstimos no visual do esboço (cartões coloridos com ícone, ícone por equipamento, Ver NF em contorno); TARGET sempre escuro e com as cores do Nexus dentro do app.
- 0.12.0 (03/12/2026): motor do Outlook não inicia sozinho (padrão `iniciar_motor_automatico: false`; quem já tinha `true` no config continua igual). Empréstimo numa tela só: indicadores do antigo Painel no topo (clicar filtra), botão Novo empréstimo, em Cartões (padrão) ou Lista, escolha lembrada; o Painel some do menu. Sem barras de rolagem (Nexus e TARGET); quando há mais conteúdo, faixa no rodapé e "role para ver mais ↓".
- 0.13.0 (04/12/2026): Agenda no visual do esboço: filtros em caixas com ícone, Lista/Calendário, legenda (aplicação azul, serviço amarelo, realizado verde). Calendário num painel com setas, modos Mês / Semana / Dia (clicar no número do dia abre o dia), Hoje e total de compromissos do período; ao ir para dias fora da última consulta, consulta esses dias sozinho (mesmos filtros). A atualização de hora em hora repete o último período consultado.
- 0.14.0 (04/12/2026): botão **Exportar para Excel** em Empréstimos (todas as notas: modelo, equipamento, nº de série, NF, emissão, prazo, vencimento, situação, dias para vencer, devolução, cliente, CNPJ, cidade/UF, valor, observação) e em Senhas (equipamento, nº de série, senha, vencimento, situação, dias para vencer, incluída em). `excel.js` gera o .xlsx sem biblioteca nova (fflate): cabeçalho azul, filtro, primeira linha congelada, datas como data, NF/série como texto. IPC `exportar:excel` (escolhe onde salvar, abre o arquivo).
- 0.15.0 (04/12/2026): Agenda mostra o número do chamado sem passar o mouse (etiqueta "Nº 5280" em cada atendimento no mês, semana, dia e lista); clicar na etiqueta copia o número.
- 0.16.0 (04/12/2026): Novo pedido. (1) CEP: se os Correios respondem que não têm dados do CEP (`semDados` em buscarCEP, mesmo que o ViaCEP ache), o CEP vira obrigatório pendente e o pedido não segue; sem conexão continua não bloqueando. (2) Configuração do equipamento editável: lista de componentes começa pelos kits marcados; dá para tirar itens, mudar quantidade e acrescentar itens dos kits/opcionais do template e da LP do modelo (`itensDisponiveis`); com a lista personalizada (`Pedido.itens`) o app escreve B (qtde) e F (descrição) das linhas 49 a 93 no lugar das fórmulas e limpa as que sobram (sem lista, o template monta pelos kits como antes); a pendência da B52 some nesse caso. (3) Telefone/celular vão como número (a célula tem formato de telefone); IE e número vão como texto sem apóstrofo (o excel-fill.ps1 marca a célula como texto antes de escrever algarismos). Conferir no Excel real o primeiro pedido com lista personalizada (as linhas de itens do template não foram vistas aqui).
- 0.16.1 (04/12/2026): corrige a 0.16.0, que escrevia os itens em sequência e apagava os títulos CONFIGURAÇÃO DE KIT LV / KIT CV / OPCIONAL. Agora o job leva `secoes` (EX, LV, CV, OPCIONAL; os acrescentados da LP vão para OPCIONAL) e o excel-fill.ps1 acha as linhas dos títulos entre 49 e 93 e escreve cada parte entre eles (B = qtde, F = descrição; sem item = "-"), sem tocar nos títulos; parte com itens demais para as linhas do template para com mensagem. E47/H47/K47/N47 (SIM/NÃO) seguem o que tem item em cada parte. Lista de acrescentar mostra só o nome do item.
- 0.17.0 (04/12/2026): tema claro. Cores do ui/style.css viraram variáveis (`:root` escuro, `:root[data-tema="claro"]`); escolha em Configurações gerais → Aparência (Escuro, Claro, Igual ao Windows) e botão sol/lua no Início; guardado no localStorage. O quadro do TARGET recebe o tema por postMessage (`{tipo:"tema"}`) e usa as mesmas cores (index.css, `:has(.app.embutido)`). Aviso (toast) no topo, ao centro, descendo e subindo animado. Textos que começavam com minúscula corrigidos ("Role para ver mais", "Dia 10 de 30", "Faltam 3 dia(s)", "Sem técnico", "Livre", etc.).
- 0.18.0 (04/12/2026): senhas compartilhadas. Senhas → Configurações escolhe uma pasta da equipe só para as senhas (`senhas_pasta.json` em DADOS); `senhas-pasta.js` guarda um arquivo por máquina (como os empréstimos), grava só o que mudou e apaga só o que a pessoa tirou; recusa a pasta das notas (tem NFs/Emprestimos). Ao escolher, oferece levar as máquinas deste computador (sem sobrescrever). Tela relê a cada 30 s e no foco. Avisos de vencimento continuam por computador (`senhas_avisos.json`). Agenda: resumo agora diz "N atendimentos encontrados de X a Y".
- 0.18.1 (04/12/2026): pedido do usuário: senhas na MESMA pasta da equipe das notas (a do TARGET, `infoPasta()` exportada do target.cjs), na subpasta própria `Senhas/` (ao lado de Emprestimos/ e NFs/), sem escolha separada. Na 1ª leitura, o senhas.json local e a pasta separada da 0.18.0 são levados para lá (sem sobrescrever) e renomeados para .migrado. Trocar a pasta da equipe com "levar dados" também leva `Senhas/`. Senhas → Configurações só mostra o local e leva para Empréstimo → Configurações.
- 0.19.0 (04/12/2026): módulo **Propostas** (Word + PDF), a partir do PROPOSTAS.md do usuário (regras validadas em ~30 propostas reais; o arquivo NÃO vai para o repositório: tem contatos e caminhos da empresa). 1ª etapa:
  - `target/electron/proposta.cjs`: port do proposta.py (python-docx) para Node com @xmldom/xmldom + fflate. Âncoras: linha "Proposta NN" sai (mantém quebra de página da capa), data, tratamento A/À/Ao, bloco do cliente (clona linha e compensa linhas vazias da carta; links mailto trocados; linha sem e-mail perde o estilo de link), saudação, assinatura (+mailto), equipamento na carta ("Ultrassom … da Samsung"), tabela (título detectado pela 1ª linha de uma célula; itens; SKU do kit mesclado com os sub-itens; só 2 colunas; SKU ≥ 2200 twips; largura útil; keepNext/cantSplit), tabelas/parágrafos a remover, opcionais não inclusos (tabela copiada do modelo EVO Q10 EX), valor (+ quantidade e total), garantia diferenciada, campos [ ] em amarelo. PDF pelo Word (`docx-pdf.ps1`).
  - `target/src/lib/proposta.ts`: leitura do pedido livre (CNPJ/CPF, A/c, telefone, e-mail, endereço, equipamento e variante, transdutores pelo código, softwares, remover, opcionais, quantidade, valor em todos os formatos, garantia, vendedor), extenso em reais, LP por blocos (C = "Descrição", sub-itens sem SKU, coluna AVULSO), itens = EX + kits inteiros + extras (transdutor depois do último da base), escolha do modelo pela variante (V8 "CV" = LV+CV), nome do arquivo.
  - Tela `pages/Propostas.tsx` (#/propostas e #/propostas/config): colar pedido → conferir/editar → gerar; razão social pelo CNPJ (BrasilAPI). Arquivos em Propostas → Configurações (pasta dos modelos, MODELOS.docx, LP — padrão: a LP da pasta da equipe —, saída = Downloads). Nada é sobrescrito (ganha " (2)").
  - Fica para a 2ª etapa (precisa de modelos reais): versão da capa, copiar seção de kit entre modelos, sincronizar "Transdutores da configuração padrão", marcadores CEUS+/5D Follicle/MV-Flow, "vale só o que o vendedor listou", kits separados com preço (kits_opcionais.py), tabela antiga de opcionais de outro cliente.
- 0.19.1 (04/12/2026): corrige "Abra pelo aplicativo TARGET para usar esta função" (ex.: Empréstimo → Configurações → Escolher pasta). Testado no Electron real (xvfb): com sandbox, o preload NÃO roda no quadro (window.target indefinido), mas `parent.target` é acessível. `api.ts` agora procura a ponte a cada chamada (no quadro e, se não houver, na janela do Nexus). Títulos de diálogo "TARGET" → "Nexus". Para testar no Electron daqui: `node node_modules/electron/install.js` e `xvfb-run -a node_modules/electron/dist/electron --no-sandbox <script>`.
- 0.19.2 (05/12/2026): a vendedora da escola parceira pode vender fora do escola parceira. Novo pedido: escolha "Do escola parceira" (escola/evento escola parceira, meio Escola) ou "Fora do escola parceira" (meio Visita, sem escola/evento), sempre com "Confirmado com a vendedora". Validar pedido: a vendedora sem escola/evento não é mais erro (vale a regra geral: nome só se o meio for Escola/Evento); com o escola parceira continua pedindo conferência.
- 0.19.3 (05/12/2026): textos dizem "da escola parceira" (é uma escola), não "do escola parceira".
- 0.19.4 (07/12/2026): pagamento "Outra condição" com forma de um pagador só ("100% …", "CREDITO SAMSUNG") e as parcelas em branco: o valor todo vai como financiado (L98) e o banco sai da forma (L100), sem pendência (`parcelas()` e `bancoDaForma()` em rules.ts). "ANTECIPADO + …" pede a divisão com mensagem clara; banco só é obrigatório quando a forma não diz qual é (ex.: OUTROS).
- 0.20.0 (07/12/2026): barra de título própria. Janela com `titleBarStyle: "hidden"` + `titleBarOverlay` (os botões minimizar/maximizar/fechar continuam do Windows, com snap e duplo clique); a barra (`.barra-titulo`, 36 px, `-webkit-app-region: drag`) mostra logo, "Nexus" e o módulo aberto. A cor dos botões acompanha o tema (IPC `janela:tema` → `setTitleBarOverlay`).
- 0.21.0 (08/12/2026): Pagamento. Na 30,06 a linha recebe STATUS = PAGO, MÊS (do e-mail, por extenso), QUARTER (trimestre comum) e PEDIDO (o valor configurado se o e-mail — remetente, para, CC ou corpo — tiver o domínio configurado, senão outro valor): `campos_extras` com `valor`, `auto` ("mes"/"quarter") e `se_contem`. Se o BO não está em PEDIDOS (`criar_se_nao_achar`), o motor procura no Outlook o e-mail da regra `dados_de_regra` ("Pedido novo") com o BO no assunto (Items.Restrict, o mais recente), lê com as regras do pedido novo (inclusive VENDEDOR do anexo) e cria a linha direto na 30,06 (`New-LinhaDestino`): o que o pagamento tem vale, o resto vem do pedido; não duplica; avisa o que ficou em branco. Precisa de "Usar regras padrão do Nexus".
- 0.22.0 (08/12/2026): Novo pedido → Revisão: "Ficha do pedido para o e-mail" (`lib/ficha.ts`), a tabela azul do e-mail PEDIDO NOVO (MÁQUINA, NOME DO CLIENTE, Tipo Venda, VALOR TOTAL, Condição de pagamento definida, BRs, Confirmação do Endereço, SVC_Info, Preço Aprovado por, Início da Negociação), preenchida pelo pedido e editável (`Pedido.ficha`, vai no rascunho). "Copiar tabela" grava HTML com estilo em linha + texto com TAB pelo `clipboard.write` do Electron (IPC `target:copiar`): cola como tabela no Outlook/Excel. Os rótulos são os que o motor lê no e-mail. Obs.: no xvfb daqui o clipboard do Electron trava; testado só que o IPC chega com o HTML.
- 0.22.1 (08/12/2026): pagamento de BO que não está em PEDIDOS mas já está na 30,06 (outra parcela de pagamento parcial, ou já registrado) não é mais aviso: `Move-LinhaPlanilha` devolve JaFeito ("já está na aba 30,06 (linha N, STATUS: …)"), o log vai com `jaFeito` (nível INFO) e o painel mostra "✓ Já estava certo" (estado `certo`, fora dos avisos).
