# Notas do projeto (para continuar em conversas futuras)

## Contexto
- Usuário: Rafael, backoffice de vendas. Windows (Dell, usuário `rafae`), Outlook **clássico**, conta corporativa.
- Planilha: `C:\Users\rafae\OneDrive\Documentos\TRABALHO\0 PLANILHAS IMPORTANTES\FATURAMENTO` (extensão presumida .xlsx; o motor tenta .xlsx/.xlsm/.xls). Às vezes aberta no Excel.
- Projeto **não vai para o GitHub**: Git local + `git bundle` no OneDrive.
- Claude via `claude -p` logado na assinatura (sem chave de API), modelo Haiku.

## Arquitetura (v0.2)
- **Motor** `motor/nexus.ps1` (Windows PowerShell 5.1, sem dependências):
  - Eventos COM do Outlook (`NewMailEx`, `ItemAdd` em Enviados) + varredura a cada N min + recuperação ao iniciar.
  - Regras → extração (regex, depois Claude) → ação no Excel via COM (usa a janela aberta ou abre escondida).
  - Escreve `logs/eventos_AAAA-MM-DD.jsonl` (t, nivel, tipo [inicio|email|resultado|erro|log], msg, regra, alterou...).
  - `-Painel` desliga o ícone/balões próprios. Sai com código 3 se já houver outro motor rodando.
- **Painel** Electron (`main.js`, `preload.js`, `ui/`): inicia/para o motor como processo filho, lê o JSONL a cada 1 s, notificações do Windows, bandeja, edição do config (salvar reinicia o motor), backups, iniciar com o Windows.

## Regras pedidas
1. Assunto "PEDIDO NOVO" → adicionar cliente na aba Faturamento.
2. Assunto "PAGAMENTO" → mover a linha do cliente para outra aba.
3. Recebido "SEDA.run" → status "Pago comissão".

## Pendências
- [ ] Cabeçalhos reais das abas e nome da aba de destino do PAGAMENTO (config ainda tem AJUSTAR).
- [ ] Coluna que identifica o cliente com segurança (nome, CPF/CNPJ ou nº do pedido).
- [ ] Exemplos reais dos 3 e-mails; "SEDA.run" é assunto ou remetente?
- [ ] Primeiro teste no Windows (nada foi executado em Windows ainda; UI só vista com dados simulados).
- [ ] Futuro: propostas, WhatsApp.

## Histórico
- 0.1.0 (30/11/2026): motor PowerShell.
- 0.2.0 (30/11/2026): painel Electron, eventos JSONL, caminho da FATURAMENTO.
- 0.3.0 (30/11/2026): instalador NSIS por usuário (electron-builder); motor em resources/motor; dados em %APPDATA%\Nexus (param -Dados).
