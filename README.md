# Nexus

Painel (Electron) + motor (PowerShell) que vigia o Outlook clássico e atualiza a planilha **FATURAMENTO** quando um e-mail é enviado ou recebido.

```
Nexus/
  main.js, preload.js, ui/   -> painel visual (Electron)
  motor/nexus.ps1            -> motor: Outlook + Excel + Claude
  motor/config.json          -> planilha, regras, opções (editável pelo painel)
  motor/logs, backups, estado -> criados automaticamente (fora do Git)
```

## Instalação (uma vez só)

1. **Node.js** (se ainda não tiver, o mesmo que você usou no Prumo): https://nodejs.org
2. **Git para Windows**: https://git-scm.com/downloads/win
3. **Claude Code (linha de comando)**, no PowerShell:
   ```
   irm https://claude.ai/install.ps1 | iex
   ```
   Feche e abra o PowerShell, digite `claude`, faça login com a **sua assinatura** e saia com `/exit`.
   Não crie a variável `ANTHROPIC_API_KEY` (senão o uso vai para a API paga).
4. Na pasta do Nexus:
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

O Nexus instalado procura versão nova ao abrir e a cada 4 horas, baixa em segundo plano e mostra **Reiniciar e atualizar** na barra lateral (se você não clicar, ela entra quando sair do Nexus). Configuração, logs e backups ficam em `%APPDATA%\Nexus` e não se perdem.

Para publicar uma versão nova: subir a `version` no `package.json` e enviar para o `main`. Envio sem versão nova não gera nada. Também dá para rodar à mão em Actions → Instalador do Windows → Run workflow (regera a versão atual).

Para gerar no próprio PC: `npm run dist` (sai em `dist\Nexus-Setup-X.Y.Z.exe`). Ele instala só para o seu usuário (sem administrador) e cria atalho na área de trabalho.

No app instalado, a configuração, os logs e os backups ficam em `%APPDATA%\Nexus` (não se perdem ao atualizar).
Na primeira execução o Nexus copia o `config.json` padrão para lá. Depois, edite pelo painel (Configurações e Regras).

O Windows pode mostrar "O Windows protegeu o computador" porque o app não tem assinatura digital: clique em **Mais informações > Executar assim mesmo**.

- O painel inicia o motor sozinho. Fechar a janela só esconde na bandeja (perto do relógio); para sair, clique com o botão direito no ícone > Sair.
- **Modo teste** (padrão): o Nexus faz tudo de verdade, mas numa cópia da planilha (`FATURAMENTO - TESTE NEXUS`, na mesma pasta). Cada célula preenchida fica amarela, com um comentário dizendo de qual e-mail veio. A FATURAMENTO real não muda. Para recomeçar o teste, apague a cópia.
- Em **E-mails tratados**, cada e-mail com regra aparece com o que foi lido dele e o que foi feito (ou por que não). Os e-mails sem regra ficam numa lista à parte.
  Selecione um e-mail no Outlook e clique em **Testar e-mail selecionado**.
- Quando estiver tudo certo, troque para **Real** no topo do painel.
- Antes de cada alteração é feito um backup da planilha (tela Backups).
- Em Configurações dá para ligar **Abrir o Nexus junto com o Windows**.

Sem o painel, o motor também roda sozinho: `motor\iniciar.bat` e `motor\testar.bat`.

## Início (módulos)

O Nexus abre na tela **Início**, com um cartão por módulo: Empréstimo, Agenda, Senhas, Pedidos e Outlook. Dentro de um módulo, o menu da esquerda mostra só as funções dele, inclusive as **Configurações** daquele módulo, e o botão **Início** volta aos cartões. A engrenagem do Início abre as configurações gerais (abrir com o Windows).

## Senhas das máquinas

Cadastre cada máquina (equipamento e número de série) e, dentro dela, as senhas de software com o nome e a data de vencimento (qualquer data). A tela mostra quantos dias faltam; a partir de 5 dias antes o Windows avisa uma vez por dia, e continua avisando enquanto estiver vencida, até você editar o vencimento. Ficam na **mesma pasta da equipe das notas fiscais** (escolhida em Empréstimo → Configurações), numa subpasta só delas, `Senhas`, ao lado de `NFs` e `Emprestimos`: quem tem a pasta da equipe configurada vê as mesmas máquinas, e senha nunca se mistura com nota. Sem a pasta da equipe, ficam em `Documentos\TARGET\Senhas`.

## Propostas

Cole o pedido do vendedor (WhatsApp ou e-mail) e o Nexus monta a proposta comercial em **Word e PDF** a partir do modelo .docx do equipamento: cliente, saudação, assinatura do vendedor, tabela de configuração com os SKUs da LP, valor por extenso, garantia e opcionais não inclusos. Tudo pode ser conferido e editado antes de gerar; os modelos e a LP nunca são alterados. Configure uma vez em **Propostas → Configurações**: a pasta MODELO DE PROPOSTAS, o MODELOS.docx (assinaturas) e a LP.

## Pedidos e empréstimos (TARGET)

O TARGET agora faz parte do Nexus (área **Pedidos e empréstimos** do menu):
- **Validar pedido**: arraste o Excel do TANGO, o PDF ou a foto do pedido e veja o que está errado, o que conferir e o que está certo.
- **Empréstimos** e **Painel de empréstimos**: anexe a NF e o Nexus preenche os dados; prazo de 30 dias com aviso do Windows.
- **Novo pedido**: aparece no menu quando ligado em **Ajustes de pedidos**.
- **Ajustes de pedidos**: template de pedido, lista de preços (LP), vendedores, pasta compartilhada da equipe e tema.

Os empréstimos e as NFs continuam em `Documentos\TARGET` (ou na pasta compartilhada). Quem já usava o TARGET instalado não perde nada: os ajustes dele são trazidos na primeira vez que o Nexus abre. Detalhes das regras: `target/README.md`.

## Agenda Samsung

Tela **Agenda**: consulta os atendimentos de aplicação e serviço da agenda Samsung da e2Medical (data, hora, chamado, técnico, situação). Só leitura. Mostra em **Lista** ou em **Calendário** (mês, semana ou dia, com setas para navegar e botão Hoje; azul = aplicação, amarelo = serviço, verde = realizado). Consulta sozinha ao abrir o Nexus e a cada 1 hora, com os filtros da tela.
Cadastre a chave (`e2a_...`) em **Configurações → Agenda Samsung**. Ela fica criptografada só neste computador e não vai para o GitHub.

## Regras

**Pagamento:** e-mail com "PAGAMENTO" no assunto move a linha do BO de PEDIDOS para a 30,06 como PAGO, com MÊS e QUARTER do e-mail e PEDIDO = B3B (e-mail com @bluehealth) ou SAMSUNG. Se o BO não está em PEDIDOS, o Nexus procura o e-mail PEDIDO NOVO desse BO no Outlook e cria a linha direto na 30,06 com os dados dele.

Cada regra diz: quando o assunto/remetente contém X, extrair os campos e fazer uma ação na planilha.
As colunas precisam ter **o mesmo texto do cabeçalho** (maiúsculas e acentos não importam).

| Ação | O que faz |
|---|---|
| `adicionar_linha` | Nova linha na `aba`, copiando formatação e fórmulas da linha de cima. Não duplica cliente. |
| `mover_linha` | Copia a linha do cliente de `aba_origem` para `aba_destino` (casando as colunas pelo nome) e apaga da origem. |
| `alterar_status` | Procura o cliente nas `abas` e grava `valor_status` na `coluna_status`. |

Campos podem ter `"regex"` (ex.: `"Cliente:\\s*(.+)"`) para ler sem usar o Claude quando o e-mail tem formato fixo.
Um campo com `"anexo": "Pedido de Vendas!M9"` lê essa célula da planilha do pedido anexada ao e-mail (aberta só para leitura, sem macros), e `"primeiro_nome": true` guarda só a primeira palavra (ex.: "Fernando Ribeiro" → FERNANDO); `"excecoes"` troca nomes específicos antes disso (ex.: `"Jose Escani": "ESCANI"`).
Um campo com `"valor"` grava sempre esse texto (ex.: `"STATUS"` = `"PEDIDO ENVIADO"`). Com `"maiusculas": true` em `planilha`, os textos vão em maiúsculas.
O botão **Usar regras padrão do Nexus** (tela Regras) troca as suas regras pelas que vêm com a versão instalada.

## Atualizar (GitHub)

O código fica num repositório **privado** no GitHub. Para pegar a versão nova no notebook, feche o Nexus e, na pasta do projeto:
```
git pull
```
Se o `package.json` mudou, rode `npm install` antes de `npm start` ou `npm run dist`.
