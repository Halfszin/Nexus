// Nexus - processo principal do painel (Electron)
const { app, BrowserWindow, ipcMain, Tray, Menu, Notification, dialog, shell, nativeImage, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { consultarAgenda } = require('./agenda');
const { avisosDoDia } = require('./senhas');
const { gerarXlsx } = require('./excel');
const { armazemSenhas } = require('./senhas-pasta');
const { semPagoComissao } = require('./migracoes');
const { migrarDoTarget, infoPasta, copiaFaturamento } = require('./target/electron/target.cjs');   // registra os canais "target:"

// Em desenvolvimento (npm start) tudo fica na pasta motor/.
// No app instalado, o motor fica nos recursos do app e os DADOS (config, logs, backups)
// ficam em %APPDATA%\Nexus, para não se perderem quando o Nexus for atualizado.
const MOTOR = app.isPackaged ? path.join(process.resourcesPath, 'motor') : path.join(__dirname, 'motor');
const DADOS = app.isPackaged ? app.getPath('userData') : MOTOR;
const CONFIG = path.join(DADOS, 'config.json');
const LOGS = path.join(DADOS, 'logs');
const BACKUPS = path.join(DADOS, 'backups');
const CHAVE_AGENDA = path.join(DADOS, 'agenda.chave');   // criptografada pelo Windows (só este usuário lê)
const SENHAS = path.join(DADOS, 'senhas.json');                // até a 0.18: senhas só deste computador (migradas para a pasta)
const SENHAS_AVISOS = path.join(DADOS, 'senhas_avisos.json');  // último dia em que cada senha foi avisada
const SENHAS_PASTA = path.join(DADOS, 'senhas_pasta.json');    // 0.18: pasta separada das senhas (migrada)
const ICONE = path.join(__dirname, 'assets', 'icone.png');

if (app.isPackaged && !fs.existsSync(CONFIG)) {
  fs.mkdirSync(DADOS, { recursive: true });
  fs.copyFileSync(path.join(MOTOR, 'config.json'), CONFIG);   // primeira execução: config padrão
}
// ajustes únicos nas regras de quem já tinha o Nexus
let regrasAjustadas = [];
try {
  const c = JSON.parse(fs.readFileSync(CONFIG, 'utf8').replace(/^\uFEFF/, ''));
  regrasAjustadas = semPagoComissao(c);
  if (regrasAjustadas.length) fs.writeFileSync(CONFIG, JSON.stringify(c, null, 2), 'utf8');
} catch { /* sem config ainda: nada a ajustar */ }

let win = null;
let tray = null;
let motor = null;
let saindo = false;
// Instalado dentro do OneDrive: cada atualização apaga e grava de novo os arquivos do programa, e o OneDrive pergunta
// se é para excluir na nuvem. O Início avisa para reinstalar na pasta padrão (o instalador deixa escolher a pasta).
const pastasNuvem = ['OneDrive', 'OneDriveCommercial', 'OneDriveConsumer'].map(v => process.env[v]).filter(Boolean).map(p => path.resolve(p).toLowerCase() + path.sep);
const dentroDoOneDrive = app.isPackaged && (pastasNuvem.some(p => (path.resolve(process.execPath).toLowerCase() + path.sep).startsWith(p)) || /[\\/]onedrive( - [^\\/]+)?[\\/]/i.test(process.execPath));
let estado = { rodando: false, pid: null, externo: false, modoTeste: true, versao: app.getVersion(), atualizacao: null, instalacao: dentroDoOneDrive ? path.dirname(process.execPath) : null,
  download: { fase: app.isPackaged ? 'procurando' : 'dev' } };   // tela Configurações gerais → Atualização
const eventosHoje = [];

app.setAppUserModelId('Nexus');

// ---------- instância única
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => mostrarJanela());
}

// ---------- config
function lerConfig() {
  return JSON.parse(fs.readFileSync(CONFIG, 'utf8').replace(/^﻿/, ''));
}
function salvarConfig(c) {
  fs.writeFileSync(CONFIG, JSON.stringify(c, null, 2), 'utf8');
}
function expandir(p) {
  return String(p || '').replace(/%([^%]+)%/g, (_, v) => process.env[v] || process.env[v.toUpperCase()] || `%${v}%`);
}
function caminhoPlanilha() {
  const p = expandir(lerConfig().planilha?.caminho);
  if (!p) return '';   // instalação nova: nenhuma planilha escolhida ainda
  if (fs.existsSync(p)) return p;
  for (const ext of ['.xlsx', '.xlsm', '.xls']) if (fs.existsSync(p + ext)) return p + ext;
  return p;
}
function caminhoTeste() {   // igual ao Get-CaminhoTeste do motor
  const p = caminhoPlanilha();
  if (!p) return '';
  const ext = path.extname(p);
  return path.join(path.dirname(p), path.basename(p, ext) + ' - TESTE NEXUS' + ext);
}

function enviar(canal, dados) {
  if (win && !win.isDestroyed()) win.webContents.send(canal, dados);
}

// ---------- motor (PowerShell)
function powershell(args) {
  return spawn('powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-STA', '-File', path.join(MOTOR, 'nexus.ps1'), '-Painel', '-Dados', DADOS, ...args],
    { cwd: MOTOR, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
}

function publicarEstado() {
  try { estado.modoTeste = !!lerConfig().modo_teste; } catch { /* config inválido */ }
  enviar('status', estado);
  atualizarBandeja();
}

function eventoLocal(nivel, msg) {
  evento({ t: new Date().toISOString(), nivel, tipo: 'painel', msg });
}

function iniciarMotor() {
  if (motor) return;
  motor = powershell([]);
  estado = { ...estado, rodando: true, pid: motor.pid, externo: false };
  motor.stderr.on('data', d => {
    const txt = d.toString('utf8').trim();
    if (txt) eventoLocal('ERRO', txt);
  });
  motor.on('exit', code => {
    motor = null;
    estado = { ...estado, rodando: false, pid: null, externo: code === 3 };
    if (code === 3) eventoLocal('AVISO', 'O motor já está rodando fora do painel (janela do iniciar.bat). Feche aquela janela para controlar por aqui.');
    else if (!saindo && code !== 0 && code !== null) eventoLocal('ERRO', `O motor parou inesperadamente (código ${code}). Veja os erros acima.`);
    publicarEstado();
  });
  publicarEstado();
}

function pararMotor() {
  return new Promise(resolve => {
    if (!motor) return resolve();
    motor.once('exit', () => resolve());
    motor.kill();
    eventoLocal('INFO', 'Motor parado pelo painel.');
  });
}

async function reiniciarMotor() {
  if (!motor) return;
  await pararMotor();
  iniciarMotor();
}

function testarSelecionado() {
  eventoLocal('INFO', 'Testando o e-mail selecionado no Outlook...');
  const p = powershell(['-TestarSelecionado']);
  p.stderr.on('data', d => { const t = d.toString('utf8').trim(); if (t) eventoLocal('ERRO', t); });
  return new Promise(resolve => p.on('exit', code => resolve(code)));
}

// Férias: para o motor (só um mexe na planilha por vez), relê o período e volta a vigiar.
async function recuperarPeriodo(de, ate) {
  const data = /^\d{4}-\d{2}-\d{2}$/;
  if (!data.test(de) || !data.test(ate) || ate < de) throw new Error('Período inválido: a data final vem depois da inicial.');
  const vigiava = !!motor;
  await pararMotor();
  eventoLocal('INFO', `Férias: relendo os e-mails de ${de.split('-').reverse().join('/')} a ${ate.split('-').reverse().join('/')}...`);
  const p = powershell(['-Periodo', `${de};${ate}`]);
  p.stderr.on('data', d => { const t = d.toString('utf8').trim(); if (t) eventoLocal('ERRO', t); });
  const code = await new Promise(resolve => p.on('exit', resolve));
  if (code === 3) eventoLocal('AVISO', 'O motor está rodando fora do painel (janela do iniciar.bat). Feche aquela janela e tente de novo.');
  if (vigiava) iniciarMotor();
  return code;
}

// ---------- eventos (lê o arquivo JSONL que o motor escreve)
let arqAtual = null;
let offset = 0;
let resto = '';

function arquivoDoDia() {
  const d = new Date();
  const dia = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return path.join(LOGS, `eventos_${dia}.jsonl`);
}

function evento(e, silencioso = false) {
  eventosHoje.push(e);
  if (eventosHoje.length > 3000) eventosHoje.shift();
  enviar('evento', e);
  if (silencioso || !Notification.isSupported()) return;
  let notificar = e.tipo === 'resultado' || e.nivel === 'ERRO';
  try { if (!lerConfig().notificacoes) notificar = false; } catch { /* ignora */ }
  if (notificar) {
    const n = new Notification({ title: 'Nexus' + (e.regra ? ` · ${e.regra}` : ''), body: e.msg, icon: ICONE });
    n.on('click', () => mostrarJanela());
    n.show();
  }
}

function lerNovosEventos(silencioso = false) {
  const arq = arquivoDoDia();
  if (arq !== arqAtual) {
    if (arqAtual) { eventosHoje.length = 0; enviar('reset'); }
    arqAtual = arq; offset = 0; resto = '';
  }
  let st;
  try { st = fs.statSync(arq); } catch { return; }
  if (st.size < offset) { offset = 0; resto = ''; }
  if (st.size === offset) return;
  const buf = Buffer.alloc(st.size - offset);
  const fd = fs.openSync(arq, 'r');
  try { fs.readSync(fd, buf, 0, buf.length, offset); } finally { fs.closeSync(fd); }
  offset = st.size;
  const linhas = (resto + buf.toString('utf8')).split(/\r?\n/);
  resto = linhas.pop();
  for (const l of linhas) {
    const limpa = l.replace(/^﻿/, '').trim();
    if (!limpa) continue;
    try { evento(JSON.parse(limpa), silencioso); } catch { /* linha incompleta */ }
  }
}

// ---------- janela e bandeja
const ALTURA_BARRA = 36;
const COR_BARRA = {
  escuro: { color: '#161920', symbolColor: '#e7e9ee', height: ALTURA_BARRA },
  claro: { color: '#ffffff', symbolColor: '#18202e', height: ALTURA_BARRA }
};
ipcMain.handle('janela:tema', (_, tema) => {
  if (win && !win.isDestroyed()) win.setTitleBarOverlay(COR_BARRA[tema === 'claro' ? 'claro' : 'escuro']);
});
function criarJanela(oculto) {
  win = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 940,
    minHeight: 600,
    title: 'Nexus',
    icon: ICONE,
    backgroundColor: '#0f1115',
    autoHideMenuBar: true,
    // barra de título própria (ui/index.html): só os botões minimizar/maximizar/fechar do Windows ficam, na cor do tema
    titleBarStyle: 'hidden',
    titleBarOverlay: COR_BARRA.escuro,
    show: !oculto,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      nodeIntegrationInSubFrames: true   // o preload também roda no quadro do TARGET (window.target)
    }
  });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.on('close', e => {
    if (!saindo) { e.preventDefault(); win.hide(); }
  });
}

function mostrarJanela() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function atualizarBandeja() {
  if (!tray) return;
  const status = estado.rodando ? (estado.modoTeste ? 'Rodando (teste)' : 'Rodando') : 'Parado';
  tray.setToolTip(`Nexus — ${status}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `Nexus — ${status}`, enabled: false },
    { type: 'separator' },
    { label: 'Abrir painel', click: () => mostrarJanela() },
    estado.rodando
      ? { label: 'Parar motor', click: () => pararMotor() }
      : { label: 'Iniciar motor', click: () => iniciarMotor() },
    { label: 'Testar e-mail selecionado', click: () => testarSelecionado() },
    { type: 'separator' },
    { label: 'Sair', click: () => sair() }
  ]));
}

async function sair() {
  saindo = true;
  await pararMotor();
  app.quit();
}

// ---------- IPC
ipcMain.handle('status', () => estado);
ipcMain.handle('motor:iniciar', () => iniciarMotor());
ipcMain.handle('motor:parar', () => pararMotor());
ipcMain.handle('motor:testar', () => testarSelecionado());
ipcMain.handle('motor:ferias', (_e, de, ate) => recuperarPeriodo(de, ate));
ipcMain.handle('eventos:hoje', () => eventosHoje);

ipcMain.handle('config:ler', () => lerConfig());
// O Nexus vem sem regras (nada da empresa no instalador): as regras vão de um computador para outro por arquivo.
ipcMain.handle('regras:exportar', async () => {
  const c = lerConfig();
  const r = await dialog.showSaveDialog(win, { title: 'Exportar regras do Outlook', defaultPath: path.join(app.getPath('documents'), 'Nexus - regras.json'), filters: [{ name: 'Regras do Nexus', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return null;
  try {
    fs.writeFileSync(r.filePath, JSON.stringify({ nexus: 'regras', versao: app.getVersion(), regras: c.regras || [], contas: c.contas }, null, 2), 'utf8');
    return { caminho: r.filePath };
  } catch (e) { return { erro: e.message }; }
});
ipcMain.handle('regras:importar', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Importar regras do Outlook', properties: ['openFile'], filters: [{ name: 'Regras do Nexus', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  try {
    const d = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8').replace(/^\uFEFF/, ''));
    // aceita o arquivo exportado e também um config.json inteiro do Nexus
    if (!Array.isArray(d?.regras) || !d.regras.every(x => x && typeof x.nome === 'string' && typeof x.acao === 'string')) return { erro: 'o arquivo não tem regras do Nexus.' };
    return { regras: d.regras, contas: d.contas && Array.isArray(d.contas.incluir) && Array.isArray(d.contas.ignorar) ? d.contas : null };
  } catch (e) { return { erro: 'arquivo inválido (' + e.message + ').' }; }
});
ipcMain.handle('config:salvar', async (_, c) => {
  salvarConfig(c);
  eventoLocal('OK', 'Configuração salva.' + (motor ? ' Reiniciando o motor...' : ''));
  await reiniciarMotor();
  publicarEstado();
  return true;
});

ipcMain.handle('planilha:escolher', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Escolha a planilha',
    properties: ['openFile'],
    filters: [{ name: 'Excel', extensions: ['xlsx', 'xlsm', 'xls'] }]
  });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('planilha:existe', () => fs.existsSync(caminhoPlanilha()));
// 0.29.1: o Nexus não apaga mais nada sozinho em pastas sincronizadas. A limpeza da antiga pasta "Nexus - BOs"
// (0.26.2 a 0.29.0) rodava a cada abertura e o OneDrive perguntava se era para excluir os arquivos também na nuvem.
// Dashboard: a FATURAMENTO só para leitura (abre mesmo com o Excel usando). Com `desde` igual à data da última
// gravação, não manda os bytes de novo: a tela confere a cada 30 s e só relê quando a planilha mudou.
// Em modo teste o motor (e a tela BOs) grava na cópia "- TESTE NEXUS": a tela lê a cópia, se ela já existe.
// O Faturamento tem a sua própria escolha (Faturamento → Configurações), separada do modo teste do motor:
// config.faturamento.teste = true grava/lê a cópia; padrão é a planilha real.
const faturamentoTeste = () => !!lerConfig().faturamento?.teste;
const planilhaDaTela = () => {
  const teste = faturamentoTeste() && fs.existsSync(caminhoTeste());
  return { p: teste ? caminhoTeste() : caminhoPlanilha(), teste };
};
// 0.34: quem tem a planilha guarda uma cópia dela na pasta da equipe (Faturamento\FATURAMENTO (cópia do Nexus).xlsx),
// conferida a cada minuto; quem não tem a planilha (ex.: o chefe) vê e exporta por essa cópia. Só a planilha real.
let copiando = false;
async function atualizarCopiaFaturamento() {
  const p = caminhoPlanilha();
  if (!p || copiando) return;
  copiando = true;
  try {
    const origem = (await fs.promises.stat(p)).mtimeMs;
    const destino = await copiaFaturamento();
    const atual = await fs.promises.stat(destino).then(s => s.mtimeMs, () => 0);
    if (origem <= atual) return;
    await fs.promises.mkdir(path.dirname(destino), { recursive: true });
    const tmp = destino + '.tmp';
    await fs.promises.writeFile(tmp, await fs.promises.readFile(p));
    await fs.promises.rename(tmp, destino);   // troca atômica: o colega nunca lê a cópia pela metade
  } catch { /* planilha em uso ou pasta fora do ar: tenta no próximo minuto */ }
  finally { copiando = false; }
}
ipcMain.handle('target:faturamento:ler', async (_, desde) => {
  const { p, teste } = planilhaDaTela();
  try {
    const mtime = (await fs.promises.stat(p)).mtimeMs;
    atualizarCopiaFaturamento();
    if (mtime === desde) return { mtime, teste };
    return { mtime, teste, nome: path.basename(p), bytes: new Uint8Array(await fs.promises.readFile(p)) };
  } catch (e) {
    // sem a planilha neste computador: a cópia da pasta da equipe, só para ver, exportar e marcar comissão
    if (!p || e.code === 'ENOENT') {
      const c = await copiaFaturamento();
      const st = await fs.promises.stat(c).catch(() => null);
      if (st) return st.mtimeMs === desde ? { mtime: st.mtimeMs, copia: true, copiaEm: st.mtime.toISOString() }
        : { mtime: st.mtimeMs, copia: true, copiaEm: st.mtime.toISOString(), nome: path.basename(c), bytes: new Uint8Array(await fs.promises.readFile(c)) };
    }
    return { erro: !p ? 'Nenhuma planilha FATURAMENTO escolhida neste computador, e a pasta da equipe ainda não tem a cópia do Nexus. Escolha a planilha em Faturamento → Configurações ou confira a pasta da equipe.' : e.code === 'ENOENT' ? `Não achei a planilha em ${p}. Confira em Faturamento → Configurações.` : `Não consegui ler a planilha agora (${e.code || e.message}). Tento de novo em 30 segundos.` };
  }
});

// Tela BOs → planilha: quem grava é o motor (nexus.ps1 -Editar), pelo mesmo caminho das regras: backup, modo teste,
// planilha aberta no Excel, novas tentativas se estiver em uso. Uma gravação por vez.
let filaGravar = Promise.resolve();
ipcMain.handle('target:faturamento:gravar', (_, job) => {
  if (!['novo', 'editar', 'faturar'].includes(job?.acao) || !/^BO/i.test(String(job.bo || '').trim()) || typeof job.valores !== 'object')
    return { erro: true, msg: 'Pedido de gravação inválido.' };
  if (process.platform !== 'win32') return { erro: true, msg: 'Gravar na planilha só funciona no Windows (usa o Excel).' };
  const gravar = () => new Promise(resolve => {
    const arq = path.join(DADOS, 'estado', `edicao-${Date.now()}.json`);
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    fs.writeFileSync(arq, JSON.stringify({ acao: job.acao, bo: String(job.bo).trim(), aba: job.aba, linha: job.linha, valores: job.valores }), 'utf8');
    const p = powershell(['-Editar', arq, faturamentoTeste() ? '-Teste' : '-Real']);
    let erro = '';
    p.stderr.on('data', d => { erro += d.toString('utf8'); });
    const fim = setTimeout(() => p.kill(), 4 * 60 * 1000);   // o motor espera até 2 min pela planilha em uso
    p.on('exit', () => {
      clearTimeout(fim);
      let r;
      try { r = JSON.parse(fs.readFileSync(arq + '.res.json', 'utf8').replace(/^\uFEFF/, '')); }
      catch { r = { erro: true, msg: erro.trim() || 'O motor não respondeu. Veja Outlook → E-mails tratados.' }; }
      for (const f of [arq, arq + '.res.json']) fs.rm(f, { force: true }, () => {});
      resolve(r);
    });
  });
  const r = filaGravar.then(gravar, gravar);
  filaGravar = r;
  return r;
});

// Faturamento → Configurações: qual planilha (a mesma do motor) e se a tela grava na real ou na cópia de teste
async function infoFaturamento() {
  const c = lerConfig(), p = caminhoPlanilha();
  const st = await fs.promises.stat(p).catch(() => null);
  return { caminho: p, existe: !!st, mtime: st?.mtimeMs, teste: !!c.faturamento?.teste, copia: caminhoTeste(), copiaExiste: fs.existsSync(caminhoTeste()), motorTeste: !!c.modo_teste };
}
ipcMain.handle('target:faturamento:config', () => infoFaturamento());
ipcMain.handle('target:faturamento:configurar', async (_, o) => {
  const c = lerConfig();
  if (o?.escolher) {
    const r = await dialog.showOpenDialog(win, { title: 'Escolha a planilha FATURAMENTO', defaultPath: caminhoPlanilha(), properties: ['openFile'], filters: [{ name: 'Excel', extensions: ['xlsx', 'xlsm', 'xls'] }] });
    if (r.canceled) return infoFaturamento();
    c.planilha.caminho = r.filePaths[0];
  }
  if (typeof o?.teste === 'boolean') c.faturamento = { ...c.faturamento, teste: o.teste };
  salvarConfig(c);
  if (o?.escolher) {   // o motor usa a mesma planilha
    eventoLocal('OK', 'Planilha trocada em Faturamento → Configurações.' + (motor ? ' Reiniciando o motor...' : ''));
    await reiniciarMotor();
    publicarEstado();
  }
  return infoFaturamento();
});

ipcMain.handle('abrir', (_, alvo) => {
  const mapa = { logs: LOGS, backups: BACKUPS, motor: DADOS, planilha: caminhoPlanilha(), planilhaTeste: caminhoTeste() };
  const p = mapa[alvo];
  if (!p) return 'Destino desconhecido';
  if (!fs.existsSync(p)) return alvo === 'planilhaTeste' ? 'A cópia de teste é criada no primeiro e-mail tratado em modo teste.' : 'Ainda não existe: ' + p;
  return shell.openPath(p);
});

ipcMain.handle('backups:listar', () => {
  if (!fs.existsSync(BACKUPS)) return [];
  return fs.readdirSync(BACKUPS)
    .map(nome => { const st = fs.statSync(path.join(BACKUPS, nome)); return { nome, tamanho: st.size, data: st.mtime.toISOString() }; })
    .sort((a, b) => b.data.localeCompare(a.data));
});
ipcMain.handle('backups:abrir', (_, nome) => shell.openPath(path.join(BACKUPS, path.basename(nome))));

ipcMain.handle('app:autostart', () => app.getLoginItemSettings().openAtLogin);
ipcMain.handle('app:setAutostart', (_, ligar) => {
  app.setLoginItemSettings({ openAtLogin: !!ligar, args: ['--oculto'] });
  return app.getLoginItemSettings().openAtLogin;
});

// ---------- agenda Samsung (e2Medical)
// A chave nunca volta para a tela nem vai para o config.json: fica só aqui, criptografada.
function lerChaveAgenda() {
  if (!fs.existsSync(CHAVE_AGENDA)) return null;
  try { return safeStorage.decryptString(fs.readFileSync(CHAVE_AGENDA)); } catch { return null; }
}
ipcMain.handle('agenda:temChave', () => !!lerChaveAgenda());
ipcMain.handle('agenda:salvarChave', (_, chave) => {
  chave = String(chave || '').trim();
  if (!/^e2a_\S+$/.test(chave)) return 'A chave precisa começar com e2a_.';
  if (!safeStorage.isEncryptionAvailable()) return 'O Windows não liberou a criptografia para guardar a chave.';
  fs.mkdirSync(DADOS, { recursive: true });
  fs.writeFileSync(CHAVE_AGENDA, safeStorage.encryptString(chave));
  return null;
});
ipcMain.handle('agenda:apagarChave', () => { fs.rmSync(CHAVE_AGENDA, { force: true }); return true; });
ipcMain.handle('agenda:consultar', async (_, filtros) => {
  const chave = lerChaveAgenda();
  if (!chave) return { erro: 'Chave da agenda não configurada. Cadastre em Configurações.' };
  try { return await consultarAgenda(chave, filtros); } catch (e) {
    return { erro: e.name === 'TimeoutError' ? 'A agenda não respondeu em 30 s.' : (e.cause ? 'Sem conexão com a agenda (internet ou proxy da empresa?).' : e.message) };
  }
});

// ---------- senhas de software das máquinas
function lerJSON(arq, padrao) {
  try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) {
    if (e.code === 'ENOENT') return padrao;
    throw e;   // arquivo estragado: não sobrescrever com vazio
  }
}
function gravarJSON(arq, dados) {
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  fs.writeFileSync(arq + '.tmp', JSON.stringify(dados, null, 2), 'utf8');
  fs.renameSync(arq + '.tmp', arq);   // troca atômica: não perde a lista se o PC desligar no meio
}
// As senhas ficam na mesma pasta das notas e empréstimos (a pasta da equipe escolhida em Empréstimo → Configurações,
// ou Documentos\TARGET), na subpasta própria "Senhas": um arquivo por máquina, sem misturar com Emprestimos/ e NFs/.
let armSenhas = null;
async function armazem() {
  const { pasta } = await infoPasta();
  const dir = path.join(pasta, 'Senhas');
  if (armSenhas?.dir !== dir) {
    armSenhas = { dir, ...armazemSenhas(dir) };
    migrarSenhas(armSenhas);
  }
  return armSenhas;
}
// uma vez: as senhas que estavam só neste computador (até a 0.18) vão para a pasta, sem trocar nada que já esteja lá
function migrarSenhas(arm) {
  const antigas = [...lerJSON(SENHAS, { maquinas: [] }).maquinas];
  const outra = lerJSON(SENHAS_PASTA, {}).pasta;   // pasta separada que a 0.18 deixava escolher
  if (outra && path.resolve(outra) !== path.resolve(arm.dir)) antigas.push(...armazemSenhas(outra).ler());
  if (!antigas.length) return;
  const la = arm.ler();
  const novas = antigas.filter((m, i) => m?.id && !la.some(x => x.id === m.id) && antigas.findIndex(x => x.id === m.id) === i);
  if (novas.length) arm.gravar([...la, ...novas]);
  if (fs.existsSync(SENHAS)) fs.renameSync(SENHAS, SENHAS + '.migrado');
  if (fs.existsSync(SENHAS_PASTA)) fs.renameSync(SENHAS_PASTA, SENHAS_PASTA + '.migrado');
  eventoLocal('INFO', `${novas.length} máquina(s) das senhas levada(s) para ${arm.dir}.`);
}
async function lerSenhas() {
  return { maquinas: (await armazem()).ler() };
}

// uma notificação por senha com 5 dias ou menos (ou vencida), uma vez por dia; roda ao abrir e a cada hora
async function avisarSenhas() {
  if (!Notification.isSupported()) return;
  try {
    const r = avisosDoDia(await lerSenhas(), lerJSON(SENHAS_AVISOS, {}));
    for (const a of r.avisos) {
      const n = new Notification({ title: a.titulo, body: a.texto, icon: ICONE });
      n.on('click', () => { mostrarJanela(); enviar('ir', 'senhas'); });
      n.show();
    }
    if (r.avisos.length) gravarJSON(SENHAS_AVISOS, r.avisados);
  } catch (e) {
    eventoLocal('AVISO', 'Não consegui conferir o vencimento das senhas: ' + e.message);
  }
}

// confirmação no diálogo do Windows (o confirm() do navegador pode travar os campos depois de fechar)
ipcMain.handle('confirmar', async (_, mensagem, botao = 'Excluir') => {
  const r = await dialog.showMessageBox(win, { type: 'question', title: 'Nexus', message: String(mensagem), buttons: [String(botao), 'Cancelar'], defaultId: 1, cancelId: 1, noLink: true });
  win.focus(); win.webContents.focus();
  return r.response === 0;
});
// exportar para Excel (empréstimos e senhas): a pessoa escolhe onde salvar e o arquivo abre em seguida
ipcMain.handle('exportar:excel', async (e, { nome, aba, colunas, linhas }) => {
  const hoje = new Date().toLocaleDateString('sv-SE');   // AAAA-MM-DD
  const r = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), {
    title: 'Exportar para Excel',
    defaultPath: path.join(app.getPath('documents'), `${String(nome).replace(/[<>:"/\\|?*]/g, ' ')} ${hoje}.xlsx`),
    filters: [{ name: 'Excel', extensions: ['xlsx'] }]
  });
  if (r.canceled || !r.filePath) return { cancelado: true };
  try {
    fs.writeFileSync(r.filePath, gerarXlsx({ aba, colunas, linhas }));
  } catch (err) {
    return { erro: err.code === 'EBUSY' || err.code === 'EPERM' ? 'O arquivo está aberto no Excel. Feche-o ou salve com outro nome.' : err.message };
  }
  shell.openPath(r.filePath);
  return { caminho: r.filePath };
});
ipcMain.handle('senhas:ler', () => lerSenhas());
ipcMain.handle('senhas:gravar', async (_, dados) => {
  if (!dados || !Array.isArray(dados.maquinas)) throw new Error('lista de máquinas inválida');
  (await armazem()).gravar(dados.maquinas);
  avisarSenhas();   // senha nova já dentro dos 5 dias avisa na hora
  return true;
});
// onde as senhas estão: a subpasta Senhas da pasta das notas (compartilhada = a equipe toda vê)
ipcMain.handle('senhas:pasta', async () => {
  const { pasta, compartilhada } = await infoPasta();
  return { dir: path.join(pasta, 'Senhas'), compartilhada };
});

// ---------- atualização automática (Releases do GitHub: Halfszin/Nexus, público)
// Só no app instalado. Baixa em segundo plano; instala ao clicar em "Reiniciar e atualizar" ou ao sair pelo menu.
const fase = d => { estado.download = { ...d, em: new Date().toISOString() }; publicarEstado(); };
let verificar = () => {};
function configurarAtualizacao() {
  if (!app.isPackaged) return;
  const { autoUpdater } = require('electron-updater');
  autoUpdater.on('checking-for-update', () => { if (!estado.atualizacao) fase({ fase: 'procurando' }); });
  autoUpdater.on('update-not-available', () => fase({ fase: 'atual' }));
  // progresso: publica só quando muda o número inteiro (o evento chega muitas vezes por segundo)
  autoUpdater.on('download-progress', p => {
    const pct = Math.floor(p.percent || 0);
    if (estado.download.fase !== 'baixando' || estado.download.pct !== pct) fase({ fase: 'baixando', versao: estado.download.versao, pct, total: p.total });
  });
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.disableDifferentialDownload = true;   // o .blockmap não é publicado: baixa o instalador inteiro
  autoUpdater.on('update-available', i => { fase({ fase: 'baixando', versao: i.version, pct: 0 }); eventoLocal('INFO', `Versão ${i.version} do Nexus encontrada. Baixando em segundo plano...`); });
  autoUpdater.on('update-downloaded', i => {
    estado.atualizacao = i.version;
    fase({ fase: 'pronta', versao: i.version });
    eventoLocal('OK', `Versão ${i.version} pronta. Clique em "Reiniciar e atualizar" (ou ela entra quando você sair do Nexus).`);
    if (Notification.isSupported()) {
      const n = new Notification({ title: 'Nexus', body: `Versão ${i.version} pronta. Clique para reiniciar e atualizar.`, icon: ICONE });
      n.on('click', () => atualizarAgora());
      n.show();
    }
  });
  autoUpdater.on('error', e => {
    const msg = (e?.message || e).toString().split('\n')[0];
    if (!estado.atualizacao) fase({ fase: 'erro', msg });
    eventoLocal('INFO', 'Não consegui procurar atualização agora: ' + msg);
  });
  verificar = () => { if (!estado.atualizacao) autoUpdater.checkForUpdates().catch(() => { /* o evento 'error' já registra */ }); };
  verificar();
  setInterval(verificar, 4 * 60 * 60 * 1000);
}

async function atualizarAgora() {
  if (!estado.atualizacao) return;
  saindo = true;
  await pararMotor();
  require('electron-updater').autoUpdater.quitAndInstall(true, true);   // instala sem perguntas e abre o Nexus de novo
}
ipcMain.handle('app:atualizar', () => atualizarAgora());
ipcMain.handle('app:procurar', () => verificar());

// ---------- início
app.whenReady().then(() => {
  migrarDoTarget();
  for (const m of regrasAjustadas) eventoLocal('OK', m);
  atualizarCopiaFaturamento();
  setInterval(atualizarCopiaFaturamento, 60 * 1000);
  const oculto = process.argv.includes('--oculto');
  criarJanela(oculto);

  tray = new Tray(nativeImage.createFromPath(ICONE).resize({ width: 16, height: 16 }));
  tray.on('click', () => mostrarJanela());
  atualizarBandeja();

  lerNovosEventos(true);              // eventos de hoje já existentes, sem notificar
  setInterval(() => lerNovosEventos(false), 1000);

  // o motor só inicia sozinho se a pessoa ligou nas configurações (instalação nova: parado)
  let auto = false;
  try { auto = lerConfig().painel?.iniciar_motor_automatico === true; } catch { /* usa padrão */ }
  if (auto) iniciarMotor(); else publicarEstado();
  configurarAtualizacao();
  avisarSenhas();
  setInterval(avisarSenhas, 60 * 60 * 1000);
});

app.on('window-all-closed', e => e.preventDefault());
app.on('before-quit', () => { saindo = true; if (motor) motor.kill(); });
