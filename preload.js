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
  onEvento: cb => ipcRenderer.on('evento', (_, e) => cb(e)),
  onStatus: cb => ipcRenderer.on('status', (_, s) => cb(s)),
  onReset: cb => ipcRenderer.on('reset', () => cb())
});
