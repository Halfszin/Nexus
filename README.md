# Nexus

Painel (Electron) + motor (PowerShell) que vigia o Outlook clássico e atualiza a planilha **FATURAMENTO** quando um e-mail é enviado ou recebido.

```
Nexus/
  main.js, preload.js, ui/   -> painel visual (Electron)
  motor/nexus.ps1            -> motor: Outlook + Excel (sem IA)
  motor/config.json          -> planilha, regras, opções (editável pelo painel)
  motor/logs, backups, estado -> criados automaticamente (fora do Git)
```

## Instalação (uma vez só)

1. **Node.js** (se ainda não tiver, o mesmo que você usou no Prumo): https://nodejs.org
2. **Git para Windows**: https://git-scm.com/downloads/win
3. Na pasta do Nexus:
   ```
   npm install
   git init
   git add .
   git commit -m "Nexus 0.2"
   ```

## Usar em modo desenvolvimento

```
npm start
```

## Instalador e atualização automática

O GitHub gera o instalador sozinho (`.github/workflows/instalador.yml`): quando chega no `main` uma `version` nova no `package.json`, ele roda os testes, confere o `nexus.ps1` no PowerShell 5.1 (sintaxe, BOM e CRLF), monta o `Nexus-Setup-X.Y.Z.exe` no Windows e publica em **Releases** (https://github.com/Halfszin/Nexus/releases) junto com o `latest.yml`.

O Nexus instalado procura versão nova ao abrir e a cada 4 horas, baixa em segundo plano e mostra **Reiniciar e atualizar** na barra lateral (se você não clicar, ela entra quando sair do Nexus). Em **Configurações gerais → Atualização** aparecem a versão instalada, o download da nova (com a porcentagem), o botão **Procurar atualização** e o **Reiniciar e atualizar**. Configuração, logs e backups ficam em `%APPDATA%\Nexus` e não se perdem.

Para publicar uma versão nova: subir a `version` no `package.json` e enviar para o `main`. Envio sem versão nova não gera nada. Também dá para rodar à mão em Actions → Instalador do Windows → Run workflow (regera a versão atual).

Antes de gerar o instalador, o GitHub roda os testes e também **abre o Nexus de verdade no Windows e clica nas telas** (`e2e/nexus.e2e.cjs`: cadastrar e excluir senha, abrir os empréstimos, copiar a ficha, Configurações gerais). Se algum falhar, a versão não é publicada. No PC: `npm run target` e depois `npm run e2e`.

Para gerar no próprio PC: `npm run dist` (sai em `dist\Nexus-Setup-X.Y.Z.exe`). Ele instala só para o seu usuário (sem administrador) e cria atalho na área de trabalho.

No app instalado, a configuração, os logs e os backups ficam em `%APPDATA%\Nexus` (não se perdem ao atualizar).
Na primeira execução o Nexus copia o `config.json` padrão para lá. Ele vem vazio: sem regras do Outlook e sem planilha escolhida. Depois, edite pelo painel (Configurações e Regras).

O Windows pode mostrar "O Windows protegeu o computador" porque o app não tem assinatura digital: clique em **Mais informações > Executar assim mesmo**.

- O motor do Outlook não liga sozinho na primeira vez: ligue em **Outlook → Iniciar**. Fechar a janela só esconde na bandeja (perto do relógio); para sair, clique com o botão direito no ícone > Sair.
- **Modo teste** (padrão): o Nexus faz tudo de verdade, mas numa cópia da planilha (`FATURAMENTO - TESTE NEXUS`, na mesma pasta). Cada célula preenchida fica amarela, com um comentário dizendo de qual e-mail veio. A FATURAMENTO real não muda. Para recomeçar o teste, apague a cópia.
- Em **E-mails tratados**, cada e-mail com regra aparece com o que foi lido dele e o que foi feito (ou por que não). Os e-mails sem regra ficam numa lista à parte.
  Selecione um e-mail no Outlook e clique em **Testar e-mail selecionado**.
- **Férias:** voltou de férias ou o computador ficou desligado muitos dias? No Painel, em **Férias**, escolha De e Até e clique em **Recuperar período**. O Nexus relê os e-mails desses dias com as regras; o que já foi tratado é pulado. Ao abrir, ele já recupera sozinho até 10 dias; o período de férias não tem esse limite.
- Quando estiver tudo certo, troque para **Real** no topo do painel.
- Antes de cada alteração é feito um backup da planilha (tela Backups).
- **Planilha aberta:** o Nexus altera a planilha mesmo com ela aberta no Excel (em qualquer janela do Excel, inclusive um segundo Excel). Se um Excel invisível travado estiver segurando o arquivo, ele é fechado à força; Excel com janela nunca é fechado (pode ter trabalho sem salvar). Se a planilha estiver aberta por outra pessoa, o aviso diz quem.
- Em Configurações dá para ligar **Abrir o Nexus junto com o Windows**.

Sem o painel, o motor também roda sozinho: `motor\iniciar.bat` e `motor\testar.bat`.

## Início (módulos)

O Nexus abre na tela **Início**, com o quadro **Hoje** (o que pede ação: empréstimos e senhas vencidos ou nos últimos 5 dias, e-mails que o motor não conseguiu tratar e os atendimentos da agenda do dia; clicar leva ao módulo) e um cartão por módulo: Empréstimo, Agenda, Senhas, Pedidos, Propostas, Outlook e Faturamento (Dashboard e BOs, em teste). Dentro de um módulo, o menu da esquerda mostra só as funções dele, inclusive as **Configurações** daquele módulo, e o botão **Início** volta aos cartões. A engrenagem do Início abre as configurações gerais (abrir com o Windows).

## Faturamento (em teste)

Os BOs ficam **na própria FATURAMENTO**, e o Nexus de quem tem a planilha guarda, a cada minuto, uma **cópia** dela na pasta da equipe (`Faturamento\FATURAMENTO (cópia do Nexus).xlsx`). Num computador sem a planilha (ex.: o do chefe), o Faturamento mostra essa cópia: dá para ver, exportar e marcar a comissão, mas não editar os BOs.

**Comissão paga:** marcada à mão em cada BO (tela BOs → abrir o BO → "Comissão paga" e a data), porque essa informação só chega a quem paga. Fica na pasta da equipe (`Faturamento\Comissoes`, um arquivo por BO), não na planilha. A lista de BOs mostra a coluna Comissão e filtra pagas/pendentes.

**Exportar:** Faturamento → Exportar gera um Excel com todas as linhas das abas escolhidas (as duas, 30,06 ou PEDIDOS), todas as colunas da planilha e mais "Comissão paga" e "Data da comissão", filtrando por comissão paga ou pendente.

A tela **BOs** agrupa as linhas das abas PEDIDOS e 30,06 por BO e o filtro **Para conferir** aponta BO nas duas abas, repetido, com vendedores diferentes, sem vendedor, sem status ou sem valor. Por ela você também **insere e corrige**:

- **Novo BO**: cria a linha na aba PEDIDOS (um campo por coluna do cabeçalho; não deixa criar BO que já existe).
- **Editar** (em cada linha do BO): grava só o que você mudou; campo apagado apaga a célula. Se a linha mudou de lugar na planilha, avisa em vez de gravar.
- **Mover para 30,06**: como o e-mail de PAGAMENTO (STATUS, MÊS, QUARTER e PEDIDO; o QUARTER acompanha o mês).

Quem grava é o motor, pelo mesmo caminho das regras: backup antes, planilha aberta no Excel (a mudança aparece lá; com "salvar quando aberta" desligado, falta você salvar), novas tentativas se estiver em uso. Em **Faturamento → Configurações** você escolhe a planilha (a mesma que o motor do Outlook usa) e se a tela BOs grava **na planilha real** (padrão) ou **na cópia de teste** "FATURAMENTO - TESTE NEXUS" (aí o Dashboard e a tela BOs mostram a cópia). Essa escolha é só do Faturamento; o modo teste dos e-mails continua em Outlook → Configurações. Só funciona no Windows (usa o Excel).

## Dashboard

Lê a planilha FATURAMENTO, só para leitura, e mostra:

- **Cartões**: faturado no período (com a variação contra o mês ou quarter anterior), mês atual, em andamento e ticket médio, cada um com o mini gráfico mês a mês.
- **Evolução do faturamento** mensal ou trimestral (aba 30,06).
- **Filtro de Ano**: aparece quando a aba 30,06 tem uma coluna **ANO** (ex.: 2026). Sem essa coluna a planilha não diz o ano e o filtro não aparece. Para o motor preencher sozinho, ponha na regra um campo da coluna ANO com `"auto": "ano"` (ano do e-mail).
- **Situação**: rosca por fase (pedido → cadastro → faturado → pago; cinza = sem status) e quanto do valor já foi faturado ou pago.
- **Por vendedor** e **por equipamento**: faturado (azul) e em andamento (laranja), com a parte de cada um no total.
- **Entregas** pela PREVISÃO DE ENTREGA, com as que já passaram da data.

Em **Abas** você escolhe o que entra nas contas: só a 30,06 (faturados), só a PEDIDOS (em andamento) ou as duas. O quadro **De onde vêm estes números** mostra, para cada aba, quantas linhas com BO foram lidas, o valor somado, as linhas sem VALOR e quais colunas foram achadas no cabeçalho. Os filtros de período (só a 30,06 tem MÊS), vendedor e equipamento funcionam **como no Excel**: lista com caixinhas para marcar vários (ex.: Q10 e Q10 CV), busca e "(Selecionar tudo)"; no período, marcar um quarter marca os três meses. O quadro **Quantidade por equipamento e vendedor** soma a coluna QUANTIDADE de cada equipamento por vendedor, com os totais. Clicar num mês, quarter, vendedor ou equipamento filtra; clicar numa fase, numa entrega ou num cartão abre a tela BOs já filtrada. **Exportar** gera um Excel com as linhas filtradas. Confere a planilha a cada 30 segundos e cada gráfico tem "Ver em tabela".

## Senhas das máquinas

Cadastre cada máquina (equipamento e número de série) e, dentro dela, as senhas de software com o nome e a data de vencimento (qualquer data). A tela mostra quantos dias faltam; a partir de 5 dias antes o Windows avisa uma vez por dia, e continua avisando enquanto estiver vencida, até você editar o vencimento. Ficam na **mesma pasta da equipe das notas fiscais** (escolhida em Empréstimo → Configurações), numa subpasta só delas, `Senhas`, ao lado de `NFs` e `Emprestimos`: quem tem a pasta da equipe configurada vê as mesmas máquinas, e senha nunca se mistura com nota. Sem a pasta da equipe, ficam em `Documentos\TARGET\Senhas`.

## Propostas

Cole o pedido do vendedor (WhatsApp ou e-mail) e o Nexus monta a proposta comercial em **Word e PDF** a partir do modelo .docx do equipamento: cliente, saudação, assinatura do vendedor, tabela de configuração com os SKUs da LP, valor por extenso, garantia e opcionais não inclusos. Tudo pode ser conferido e editado antes de gerar; os modelos e a LP nunca são alterados. Configure uma vez em **Propostas → Configurações**: a pasta MODELO DE PROPOSTAS, o MODELOS.docx (assinaturas) e a LP.

## Empréstimo e Pedidos (antigo TARGET)

O TARGET agora faz parte do Nexus, em dois módulos do Início:
- **Empréstimo**: anexe a NF e o Nexus preenche os dados; indicadores no topo, cartões ou lista, prazo com aviso do Windows e exportação para Excel. Em Configurações fica a pasta da equipe (empréstimos, NFs e senhas).
- **Pedidos**: **Validar pedido** (arraste o Excel do TANGO, o PDF ou a foto do pedido e veja o que está errado, o que conferir e o que está certo) e **Novo pedido** (ligado em Pedidos → Configurações, junto com template de pedido, lista de preços e vendedores).

Os empréstimos e as NFs ficam em `Documentos\TARGET` (ou na pasta compartilhada). Quem usava o TARGET instalado não perde nada: os ajustes dele são trazidos na primeira vez que o Nexus abre. Detalhes das regras: `target/README.md`.

## Agenda Samsung

Tela **Agenda**: consulta os atendimentos de aplicação e serviço da agenda Samsung da e2Medical (data, hora, chamado, técnico, situação). Só leitura. Mostra em **Lista** ou em **Calendário** (mês, semana ou dia, com setas para navegar e botão Hoje; azul = aplicação, amarelo = serviço, verde = realizado). Consulta sozinha ao abrir o Nexus e a cada 1 hora, com os filtros da tela.
Cadastre a chave (`e2a_...`) em **Configurações → Agenda Samsung**. Ela fica criptografada só neste computador e não vai para o GitHub.

## Regras

**Pagamento:** e-mail com "PAGAMENTO" no assunto move a linha do BO de PEDIDOS para a 30,06 como PAGO, com MÊS e QUARTER do e-mail e PEDIDO = o valor configurado (e-mail de um domínio configurado na regra) ou SAMSUNG. Se o BO não está em PEDIDOS, o Nexus procura o e-mail PEDIDO NOVO desse BO no Outlook e cria a linha direto na 30,06 com os dados dele.

**Previsão de entrega (seda.run):** o e-mail do seda.run (ex.: "Agendamento de Entrega") só grava a previsão de entrega no BO que já está na 30,06 ou em PEDIDOS. Desde a 0.34 ele **não marca mais PAGO COMISSÃO** nem cria a linha que falta: a comissão é marcada à mão no Faturamento. A regra antiga "Comissão SEDA" é ajustada sozinha ao atualizar.

Fluxo: **Pedido novo** (cria em PEDIDOS) → **Pagamento** (move para a 30,06 como PAGO) → **seda.run** (previsão de entrega) → comissão paga marcada no Faturamento.

**Detalhes da previsão:** o e-mail do seda.run grava a data da coluna *Booking Dt* na coluna **PREVISÃO DE ENTREGA** da linha do BO. Quando alguém responde o "Agendamento de Entrega" (RES:) com "considerar a data de entrega para DD/MM/AAAA", a regra **Previsão de entrega (resposta)** troca a data. O BO é lido do e-mail original citado na resposta. Se a coluna PREVISÃO DE ENTREGA não existir em PEDIDOS ou na 30,06, o Nexus a cria no fim do cabeçalho. Se a data já for a mesma, não muda nada. Para reprocessar um e-mail antigo, use "Testar e-mail selecionado".

Cada regra diz: quando o assunto/remetente contém X, extrair os campos e fazer uma ação na planilha.
As colunas precisam ter **o mesmo texto do cabeçalho** (maiúsculas e acentos não importam).

| Ação | O que faz |
|---|---|
| `adicionar_linha` | Nova linha na `aba`, copiando formatação e fórmulas da linha de cima. Não duplica cliente. |
| `mover_linha` | Copia a linha do cliente de `aba_origem` para `aba_destino` (casando as colunas pelo nome) e apaga da origem. |
| `alterar_status` | Procura o cliente nas `abas` e grava `valor_status` na `coluna_status`. |

Campos podem ter `"regex"` (ex.: `"Cliente:\\s*(.+)"`) para ler o valor no texto do e-mail. O Nexus não usa IA: campo sem `regex`, `valor`, `auto` ou `anexo` fica em branco, e o log avisa ("Não achei no e-mail").
Um campo com `"anexo": "Pedido de Vendas!M9"` lê essa célula da planilha do pedido anexada ao e-mail (aberta só para leitura, sem macros), e `"primeiro_nome": true` guarda só a primeira palavra (ex.: "Joao Teste" → JOAO); `"excecoes"` troca nomes específicos antes disso (ex.: `"Joao Teste": "TESTE"`).
Um campo com `"valor"` grava sempre esse texto (ex.: `"STATUS"` = `"PEDIDO ENVIADO"`). Com `"maiusculas": true` em `planilha`, os textos vão em maiúsculas.
O Nexus não vem com regras. Para levar as suas a outro computador use **Exportar regras** e **Importar regras** (tela Regras): o arquivo `.json` leva as regras e as contas; importar substitui as regras daquele computador.

## Atualizar

O Nexus instalado se atualiza sozinho pelas Releases do GitHub (veja "Instalador e atualização automática"). Para trabalhar no código: `git pull` na pasta do projeto e, se o `package.json` mudou, `npm install` antes de `npm start` ou `npm run dist`.
