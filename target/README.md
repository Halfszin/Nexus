# TARGET (dentro do Nexus)

Validação de pedidos de venda Samsung Healthcare feitos no template de pedido (hoje o TANGO), seguindo o manual "Regras do robô Pedidos TARGET" (16/11/2026), e controle de empréstimos de equipamento pela data da nota fiscal. Veio do app TARGET e agora roda dentro do Nexus (área **Pedidos e empréstimos**).

```bash
npm start          # na raiz do Nexus: compila o TARGET (npm run target) e abre o painel
npm test           # testes do Nexus e do TARGET
```

## O que faz

- **Validar pedido** (tela inicial): recebe os arquivos do pedido — Excel do TANGO (.xlsx/.xlsm), PDF, PNG ou JPEG — e confere cada informação:
  BO, REP, vendedor autorizado, evento (escola parceira/VISITA), LOCAL × razão social, valores das listas do template, cadastro (maiúsculo e sem acento, limites de caracteres, CPF/CNPJ com dígitos verificadores, IE, número, CEP de 8 dígitos — o zero à esquerda é mantido mesmo quando o Excel guarda número —, UF, país BRASIL ou BR, telefones, e-mail), CEP × cidade/UF nos Correios, entrega, modelo e kits × catálogo do template (itens e quantidades), **itens × lista de preços LP do modelo** (o que pode ou não entrar no pedido, com as considerações da LP), preços individuais proibidos, valor do pedido = financiado + antecipado + sinal + outros, à vista = ANTECIPADO, banco no financiamento, garantia de 2 anos e o nome do arquivo. ICMS não é conferido.
  O resultado sai por seção (Cabeçalho, Faturamento, Entrega, Equipamento, Pagamento, Arquivos), com ✗ errado / ! conferir / ✓ correto, o valor lido e o motivo.
  Com vários arquivos do mesmo pedido, compara um com o outro: divergência entre Excel e PDF é erro; com a imagem, é aviso (o OCR pode errar). Documentos que não são o pedido (cartão CNPJ) complementam, mas telefone, e-mail e contato deles não são comparados.
  O Excel é lido pela célula (valores já calculados, macros não rodam); PDF pelo texto; imagem e PDF escaneado por OCR offline em português. Nada do cliente é salvo.
- **Novo pedido** (desligado; ative em Configurações): formulário com todos os campos do manual. A "IA simples" lê um texto colado ou um PDF e pré-preenche BO, vendedor, razão social, CPF/CNPJ, CEP, e-mail e telefone (só preenche campos vazios; o usuário confere tudo).
  Regras aplicadas: prefixo BO_, vendedores autorizados, confirmação do escola parceira para a a vendedora da escola parceira, conferência de HOSPITAL/LOCAL, dígitos verificadores do CPF/CNPJ (inclusive o CNPJ alfanumérico), modelo e kits (EX, KIT LV, KIT CV) com os componentes vindos do catálogo do próprio template, EX = 3 sondas, valor global único, pagamento que fecha a soma e banco no financiamento, além das confirmações. Com qualquer pendência, só salva **rascunho**.
- **CEP**: o botão "Validar nos Correios" consulta o serviço do Busca CEP dos Correios (com o ViaCEP como reserva, e a fonte aparece na tela).
- **Gerar Excel + PDF**: abre uma *cópia* do TANGO no Excel nativo (macros e eventos desligados), preenche, recalcula, salva o `.xlsm` e exporta o PDF em `Documentos/TARGET/Pedidos/<NOME>/<data-hora>/`.
- **Empréstimos**: anexe a nota (PDF ou imagem) e o app preenche sozinho número, data de emissão, destinatário, CNPJ, equipamento e natureza da operação (pela chave de acesso e pelos rótulos do DANFE; a data é conferida com o mês/ano da chave). Prazo de 30 dias a partir da emissão (dia 0), alerta do Windows a partir do dia 25, "Vencido" depois do dia 30; na devolução a contagem para e fica registrado se foi no prazo. Cada empréstimo guarda uma cópia da nota (botão "Ver NF") e pode ser editado.
- **Painel**: empréstimos em aberto, no prazo para expirar, vencidos e devolvidos (no mês e com atraso), validações do dia e do mês, próximos vencimentos, devoluções recentes e equipamentos fora.
- **Configurações**: tema claro (off-white e azul) ou escuro; troca do **template de pedido** e da **lista de preços (LP)** — o app lê a planilha nova, confere (abas, versão, modelos, listas) e mostra o que mudou antes de usar; liga/desliga a criação de pedidos.

## Template de pedido e LP

O app não vem com template, LP nem vendedores: cada equipe carrega os seus em Configurações (ficam na pasta da equipe). Os testes usam `src/lib/fixtures/catalogo-teste.json` e `lp-teste.json`, com poucos modelos e preços inventados.

Se o desenho do template mudar (células em outro lugar), revise `target/src/lib/leitura.ts` (leitura) e `target/src/lib/tango.ts` (criação).

Conflitos entre o manual e o template que o app NÃO resolve sozinho (pede confirmação do responsável):
- LOCAL: o manual pede HOSPITAL genérico; o template só tem Hospital Particular / Hospital Público.
- EX: o manual exige 3 sondas; no catálogo HERA tem 5, R20/RS85 têm 4 e os modelos Echo têm 1.
- B52 tem quantidade fixa 1: pedido com mais de 1 máquina fica bloqueado até ajuste no template.
- CNPJ alfanumérico: a célula do CNPJ só aceita números.

Os dados ficam em `Documentos/TARGET` (fora da instalação, como pede o item 11 do manual).
