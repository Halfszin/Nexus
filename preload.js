const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nexus', {
  status: () => ipcRenderer.invoke('status'),
  iniciar: () => ipcRenderer.invoke('motor:iniciar'),
  parar: () => ipcRenderer.invoke('motor:parar'),
  testar: () => ipcRenderer.invoke('motor:testar'),
  eventosHoje: () => ipcRenderer.invoke('eventos:hoje'),
  lerConfig: () => ipcRenderer.invoke('config:ler'),
  salvarConfig: c => ipcRenderer.invoke('config:salvar', c),
  configPadrao: () => ipcRenderer.invoke('config:padrao'),
  escolherPlanilha: () => ipcRenderer.invoke('planilha:escolher'),
  planilhaExiste: () => ipcRenderer.invoke('planilha:existe'),
  abrir: alvo => ipcRenderer.invoke('abrir', alvo),
  listarBackups: () => ipcRenderer.invoke('backups:listar'),
  abrirBackup: nome => ipcRenderer.invoke('backups:abrir', nome),
  autostart: () => ipcRenderer.invoke('app:autostart'),
  setAutostart: v => ipcRenderer.invoke('app:setAutostart', v),
  atualizar: () => ipcRenderer.invoke('app:atualizar'),
  agendaTemChave: () => ipcRenderer.invoke('agenda:temChave'),
  agendaSalvarChave: c => ipcRenderer.invoke('agenda:salvarChave', c),
  agendaApagarChave: () => ipcRenderer.invoke('agenda:apagarChave'),
  agendaConsultar: f => ipcRenderer.invoke('agenda:consultar', f),
  confirmar: (msg, botao) => ipcRenderer.invoke('confirmar', msg, botao),
  exportarExcel: d => ipcRenderer.invoke('exportar:excel', d),
  lerSenhas: () => ipcRenderer.invoke('senhas:ler'),
  gravarSenhas: d => ipcRenderer.invoke('senhas:gravar', d),
  onIr: cb => ipcRenderer.on('ir', (_, tela) => cb(tela)),
  onEvento: cb => ipcRenderer.on('evento', (_, e) => cb(e)),
  onStatus: cb => ipcRenderer.on('status', (_, s) => cb(s)),
  onReset: cb => ipcRenderer.on('reset', () => cb())
});

// TARGET (validar pedido, empréstimos, novo pedido): roda num quadro dentro do painel e usa os canais "target:"
const call = canal => (...args) => ipcRenderer.invoke('target:' + canal, ...args);
contextBridge.exposeInMainWorld('target', {
  cep: call('cep'),
  lerEmprestimos: call('emprestimos:ler'),
  gravarEmprestimos: call('emprestimos:gravar'),
  excluirEmprestimo: call('emprestimos:excluir'),
  escolherPasta: call('pasta:escolher'),
  usarPasta: call('pasta:usar'),
  guardarNF: call('nf:guardar'),
  abrirNF: call('nf:abrir'),
  apagarNF: call('nf:apagar'),
  ajustes: call('ajustes:ler'),
  salvarAjustes: call('ajustes:gravar'),
  ocr: call('ocr'),
  escolherPlanilha: call('planilha:escolher'),
  guardarPlanilha: call('planilha:guardar'),
  lerDados: call('dados:ler'),
  gravarDados: call('dados:gravar'),
  salvarRascunho: call('rascunho:salvar'),
  abrirRascunho: call('rascunho:abrir'),
  gerar: call('gerar'),
  abrir: call('abrir'),
  confirmar: call('confirmar'),
  avisar: call('avisar'),
  exportarExcel: d => ipcRenderer.invoke('exportar:excel', d),
  // a atualização é a do Nexus (botão "Reiniciar e atualizar" na barra lateral)
  versao: () => ipcRenderer.invoke('status').then(s => s.versao),
  atualizarAgora: () => ipcRenderer.invoke('app:atualizar'),
  aoAtualizar: () => {}
});
