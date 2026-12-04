# Notas do projeto (para continuar em conversas futuras)

## Contexto
- Usuário: Rafael, backoffice de vendas. Windows (Dell, usuário `rafae`), Outlook **clássico**, conta corporativa.
- Planilha: `C:\Users\rafae\OneDrive\Documentos\TRABALHO\0 PLANILHAS IMPORTANTES\FATURAMENTO` (extensão presumida .xlsx; o motor tenta .xlsx/.xlsm/.xls). Às vezes aberta no Excel.
- Código no GitHub (`Halfszin/Nexus`, **público** desde 01/12/2026; continua público com o TARGET dentro, decisão do usuário em 03/12/2026 — se precisar fechar, publicar instaladores num repositório público à parte, como o TARGET-atualizacoes). Instalador gerado pelo GitHub Actions; o app instalado se atualiza sozinho pelas Releases.
- Claude via `claude -p` logado na assinatura (sem chave de API), modelo Haiku.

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
- E-mail "PEDIDO NOVO" (enviado pelo backoffice): assunto `PEDIDO NOVO_BO_<nº>_<CLIENTE>_<CIDADE> <UF>_ <MODELO>`; corpo com a tabela "Resumo do pedido" (MÁQUINA, NOME DO CLIENTE, VALOR TOTAL, Condição de pagamento definida, BRs...) e "Garantia de 02 anos". A regra lê tudo por regex, sem o Claude. VENDEDOR vem da planilha do pedido anexada (`.xlsm` do TANGO, aba "Pedido de Vendas", célula M9, nome completo) e fica só o primeiro nome, em maiúsculas (exceção: Jose Escani = ESCANI).

## Pendências
- [ ] Exemplos dos e-mails de PAGAMENTO e SEDA.run (para preencher MÊS/QUARTER/PEDIDO na 30,06 e confirmar o formato).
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
- 0.7.7 / 0.7.8 (02/12/2026): VENDEDOR = só o primeiro nome do pedido (`primeiro_nome`), com `excecoes` (Jose Escani = ESCANI).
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
