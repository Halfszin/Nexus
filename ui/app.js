// Nexus - interface do painel
const api = window.nexus;
const $ = id => document.getElementById(id);

// ---------- tema: escuro (padrão), claro ou igual ao Windows; fica guardado neste computador
const lerTema = () => { try { return localStorage.getItem('tema') || 'escuro'; } catch { return 'escuro'; } };
const sistemaClaro = matchMedia('(prefers-color-scheme: light)');
const temaEfetivo = () => (lerTema() === 'sistema' ? (sistemaClaro.matches ? 'claro' : 'escuro') : lerTema());
function aplicarTema() {
  document.documentElement.dataset.tema = temaEfetivo();
  document.querySelectorAll('input[name="tema"]').forEach(r => { r.checked = r.value === lerTema(); });
  enviarTemaAoTarget();
  window.nexus?.temaJanela?.(temaEfetivo());   // botões da janela na cor do tema
}
// as telas do TARGET (quadro) seguem o tema do Nexus
function enviarTemaAoTarget() {
  const q = document.getElementById('quadroTarget');
  q?.contentWindow?.postMessage({ tipo: 'tema', tema: temaEfetivo() }, '*');
}
function escolherTema(t) {
  try { localStorage.setItem('tema', t); } catch { /* só não lembra da escolha */ }
  aplicarTema();
}
sistemaClaro.addEventListener('change', aplicarTema);
aplicarTema();

let eventos = [];
let config = null;
let status = { rodando: false, modoTeste: true };
let regraEditando = -1;

const ACOES = {
  adicionar_linha: 'Adicionar linha',
  mover_linha: 'Mover linha',
  alterar_status: 'Alterar status'
};

const MODELO_REGRA = {
  nome: 'Nova regra',
  ativa: false,
  direcao: 'qualquer',
  assunto_contem: 'TEXTO DO ASSUNTO',
  remetente_contem: '',
  acao: 'adicionar_linha',
  aba: 'Pedidos',
  coluna_chave: 'Cliente',
  evitar_duplicado: true,
  campos: [
    { coluna: 'Cliente', descricao: 'nome ou razão social do cliente', tipo: 'texto' }
  ]
};

// ---------- utilidades
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function hora(t) {
  const d = new Date(t);
  return isNaN(d) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('visivel');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('visivel'), 2600);
}
// ---------- módulos: cada um tem o seu menu (e as suas configurações); o Início não tem menu
// item com `tela` = tela do Nexus; com `alvo` = página do TARGET no quadro (#/alvo)
const MODULOS = {
  outlook: { nome: 'Outlook', cor: 'outlook', itens: [
    { tela: 'painel', nome: 'Resumo' }, { tela: 'atividade', nome: 'E-mails tratados' }, { tela: 'regras', nome: 'Regras' },
    { tela: 'backups', nome: 'Backups' }, { tela: 'config', nome: 'Configurações' }] },
  emprestimo: { nome: 'Empréstimo', cor: 'emprestimo', itens: [
    { alvo: 'emprestimos', nome: 'Empréstimos', selo: () => estadoTarget.emAberto },
    { alvo: 'configuracoes/emprestimos', nome: 'Configurações' }] },
  pedidos: { nome: 'Pedidos', cor: 'pedidos', itens: [
    { alvo: 'validar', nome: 'Validar pedido' }, { alvo: 'pedido', nome: 'Novo pedido', se: () => estadoTarget.criarPedidos },
    { alvo: 'configuracoes/pedidos', nome: 'Configurações' }] },
  propostas: { nome: 'Propostas', cor: 'propostas', itens: [{ alvo: 'propostas', nome: 'Nova proposta' }, { alvo: 'propostas/config', nome: 'Configurações' }] },
  dashboard: { nome: 'Faturamento', cor: 'dashboard', itens: [{ alvo: 'dashboard', nome: 'Dashboard' }, { alvo: 'bos', nome: 'BOs' }, { alvo: 'dashboard/exportar', nome: 'Exportar' }, { alvo: 'dashboard/config', nome: 'Configurações' }] },
  agenda: { nome: 'Agenda', cor: 'agenda', itens: [{ tela: 'agenda', nome: 'Agenda' }, { tela: 'agenda-config', nome: 'Configurações' }] },
  senhas: { nome: 'Senhas', cor: 'senhas', itens: [{ tela: 'senhas', nome: 'Máquinas', selo: () => alertaSenhas, alerta: true }, { tela: 'senhas-config', nome: 'Configurações' }] },
  geral: { nome: 'Nexus', cor: 'geral', itens: [{ tela: 'geral', nome: 'Configurações gerais' }] }
};
const estadoTarget = { emAberto: 0, criarPedidos: false, pagina: 'emprestimos' };
let alertaSenhas = 0;
let moduloAtual = null, itemAtual = null;

function moduloDe(tela, alvo) {
  if (tela === 'inicio') return null;
  if (tela === 'target') {
    if (/^configuracoes$/.test(alvo)) return moduloAtual;   // o TARGET avisa sem a seção: continua no mesmo módulo
    if (/^propostas/.test(alvo)) return 'propostas';
    if (/^(dashboard|bos)(\/|$)/.test(alvo)) return 'dashboard';
    return /^(validar|pedido|configuracoes\/pedidos)/.test(alvo) ? 'pedidos' : 'emprestimo';
  }
  return Object.keys(MODULOS).find(k => MODULOS[k].itens.some(i => i.tela === tela)) || moduloAtual;
}
function renderNav() {
  document.body.classList.toggle('inicio', !moduloAtual);
  if (!moduloAtual) { $('barraModulo').textContent = ''; return; }
  const m = MODULOS[moduloAtual];
  $('moduloNome').textContent = m.nome;
  $('barraModulo').textContent = m.nome;
  $('moduloAtual').className = 'modulo-atual ' + m.cor;
  const icone = document.querySelector(`.modulo.${m.cor} .mod-icone`) || document.querySelector('.icone-btn[data-tela="geral"]');
  $('moduloIcone').innerHTML = icone ? icone.innerHTML : '';
  $('statusMotor').hidden = moduloAtual !== 'outlook';
  $('navModulo').innerHTML = m.itens.filter(i => !i.se || i.se()).map(i => {
    const n = i.selo ? i.selo() : 0;
    const ativo = i === itemAtual ? ' ativo' : '';
    const alvo = i.tela ? `data-tela="${i.tela}"` : `data-target="${i.alvo}"`;
    return `<button class="nav${ativo}" ${alvo}>${esc(i.nome)}${n ? `<span class="selo${i.alerta ? ' alerta' : ''}">${n}</span>` : ''}</button>`;
  }).join('');
}
function irPara(tela, paginaTarget) {
  moduloAtual = moduloDe(tela, paginaTarget);
  const itens = moduloAtual ? MODULOS[moduloAtual].itens : [];
  itemAtual = tela === 'target'
    ? itens.find(i => i.alvo === paginaTarget) || itens.find(i => i.alvo && i.alvo.split('/')[0] === paginaTarget) || itemAtual
    : itens.find(i => i.tela === tela) || null;
  renderNav();
  document.querySelectorAll('.tela').forEach(s => s.classList.toggle('ativa', s.id === 'tela-' + tela));
  document.querySelector('main').classList.toggle('sem-margem', tela === 'target');
  if (tela === 'backups') carregarBackups();
  if (tela === 'agenda') checarChaveAgenda();
  if (tela === 'senhas') { maqAberta = null; carregarSenhas(); }
  if (tela === 'senhas-config') mostrarLocalSenhas();
}

// Configurações gerais → Atualização: download da versão nova e o botão de reiniciar
function mostrarAtualizacao(s) {
  const d = s.download || {}, MB = b => (b / 1048576).toFixed(0) + ' MB';
  const hora = d.em ? new Date(d.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  const [estado, classe, detalhe] = {
    dev: ['Modo desenvolvimento', '', 'A atualização automática só funciona no Nexus instalado.'],
    procurando: ['Procurando versão nova...', '', ''],
    atual: ['Você está na versão mais nova', 'ok', `Procurado às ${hora}. O Nexus procura sozinho ao abrir e a cada 4 horas.`],
    baixando: [`Baixando a versão ${d.versao || 'nova'}... ${d.pct ?? 0}%`, 'aviso', d.total ? `Tamanho: ${MB(d.total)}. Pode continuar usando o Nexus.` : 'Pode continuar usando o Nexus.'],
    pronta: [`Versão ${d.versao} baixada e pronta`, 'ok', 'Clique em Reiniciar e atualizar (leva alguns segundos), ou ela entra quando você sair do Nexus.'],
    erro: ['Não foi possível procurar agora', 'erro', d.msg || ''],
  }[d.fase] || ['', '', ''];
  $('atuInstalada').textContent = s.versao ? 'v' + s.versao : '';
  $('atuEstado').textContent = estado;
  $('atuEstado').className = 'atu-estado ' + classe;
  $('atuDetalhe').textContent = detalhe;
  $('atuBarra').hidden = d.fase !== 'baixando';
  $('atuProgresso').style.width = (d.pct || 0) + '%';
  $('btnAtualizarConfig').disabled = !s.atualizacao;
  $('btnProcurarAtualizacao').disabled = ['dev', 'procurando', 'baixando', 'pronta'].includes(d.fase);
}
$('btnProcurarAtualizacao').addEventListener('click', () => api.procurarAtualizacao());

// ---------- status
function aplicarStatus(s) {
  status = s;
  $('versao').textContent = s.versao ? 'v' + s.versao : '';
  $('btnAtualizar').hidden = $('btnAtualizarInicio').hidden = !s.atualizacao;
  $('btnAtualizar').title = s.atualizacao ? `Instalar a versão ${s.atualizacao} agora` : '';
  mostrarAtualizacao(s);
  $('faixaInstalacao').hidden = !s.instalacao;
  $('pastaInstalacao').textContent = s.instalacao || '';
  const el = $('statusMotor');
  el.classList.toggle('rodando', s.rodando && !s.modoTeste);
  el.classList.toggle('teste', s.rodando && s.modoTeste);
  el.querySelector('.texto').textContent = s.rodando
    ? (s.modoTeste ? 'Rodando · teste' : 'Rodando')
    : (s.externo ? 'Rodando fora do painel' : 'Parado');
  $('modInfoOutlook').textContent = 'Motor: ' + el.querySelector('.texto').textContent.toLowerCase();

  const btn = $('btnMotor');
  btn.textContent = s.rodando ? 'Parar' : 'Iniciar';
  btn.classList.toggle('parar', s.rodando);

  document.querySelectorAll('#seletorModo button').forEach(b =>
    b.classList.toggle('ativo', (b.dataset.modo === 'teste') === !!s.modoTeste));
  $('faixaTeste').hidden = !s.modoTeste;
  $('faixaTeste').style.display = s.modoTeste ? '' : 'none';
  renderTudoEventos();
}

// ---------- eventos
// O motor grava várias linhas por e-mail (email, resultado ou erro) com o mesmo "ref"; aqui elas viram um cartão.
function agruparEmails() {
  const mapa = new Map();
  for (const e of eventos) {
    if (!e.ref || !['email', 'resultado', 'erro'].includes(e.tipo)) continue;
    const g = mapa.get(e.ref) || { ref: e.ref, t: e.t };
    for (const k of ['assunto', 'conta', 'direcao', 'regra', 'acao', 'modo']) if (e[k]) g[k] = e[k];
    if (e.tipo === 'resultado') Object.assign(g, { resultado: e.msg, alterou: !!e.alterou, dados: e.dados, estado: e.alterou ? 'ok' : e.jaFeito ? 'certo' : 'aviso' });
    if (e.tipo === 'erro') Object.assign(g, { resultado: e.msg, estado: 'erro' });
    mapa.set(e.ref, g);
  }
  return [...mapa.values()].map(g => ({ ...g, estado: g.estado || 'andamento' }));
}

const ESTADOS = {
  ok: { icone: '✓', titulo: 'Feito' },
  certo: { icone: '✓', titulo: 'Já estava certo' },
  aviso: { icone: '!', titulo: 'Não alterou' },
  erro: { icone: '✕', titulo: 'Erro' },
  andamento: { icone: '…', titulo: 'Processando' }
};

function cartaoEmail(g, compacto) {
  const est = ESTADOS[g.estado];
  const dados = Object.entries(g.dados || {});
  return `
    <li class="email ${g.estado}">
      <div class="email-topo">
        <span class="hora">${hora(g.t)}</span>
        <span class="etiqueta">${g.direcao === 'enviado' ? '↗ Enviado' : '↙ Recebido'}</span>
        ${g.conta ? `<span class="etiqueta">${esc(g.conta)}</span>` : ''}
        ${g.modo === 'teste' ? '<span class="etiqueta teste">TESTE</span>' : ''}
      </div>
      <div class="email-assunto">${esc(g.assunto || '(sem assunto)')}</div>
      <div class="email-linha"><span class="rot">Regra</span><span>${esc(g.regra || '—')}${g.acao ? ' → ' + esc(ACOES[g.acao] || g.acao) : ''}</span></div>
      ${!compacto && dados.length ? `
      <div class="email-linha"><span class="rot">Dados lidos</span>
        <dl class="dados">${dados.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v == null || v === '' ? '<em>não encontrado no e-mail</em>' : esc(v)}</dd>`).join('')}</dl>
      </div>` : ''}
      <div class="email-resultado"><span class="icone">${est.icone}</span><div><strong>${est.titulo}.</strong> ${esc(g.resultado || 'Lendo o e-mail...')}</div></div>
    </li>`;
}

function contar(grupos) {
  $('cEmails').textContent = grupos.length;
  $('cAlteracoes').textContent = grupos.filter(g => g.estado === 'ok').length;
  $('cAvisos').textContent = grupos.filter(g => g.estado === 'aviso').length;
  $('cErros').textContent = eventos.filter(e => e.nivel === 'ERRO').length;
  $('rotAlteracoes').textContent = status.modoTeste ? 'Feitos na cópia de teste' : 'Feitos na planilha';
}

function renderAcoes(grupos, semRegra) {
  const ultimos = grupos.slice(-6).reverse();
  $('vazioAcoes').hidden = ultimos.length > 0;
  $('listaAcoes').innerHTML = ultimos.map(g => cartaoEmail(g, true)).join('');
  $('resumoSemRegra').textContent = semRegra.length
    ? `${semRegra.length} e-mail(s) sem regra hoje foram vistos e ignorados (veja em E-mails tratados).` : '';
}

function linhaFeed(e) {
  return `
      <li>
        <span class="hora">${hora(e.t)}</span>
        <span class="nivel ${esc(e.nivel)}">${esc(e.nivel)}</span>
        <span class="msg">${esc(e.msg)}</span>
      </li>`;
}

function renderFeed(grupos, semRegra) {
  const termo = $('busca').value.trim().toLowerCase();
  const filtro = $('filtroNivel').value;
  const lista = grupos
    .filter(g => !filtro || g.estado === filtro)
    .filter(g => !termo || JSON.stringify(g).toLowerCase().includes(termo))
    .slice(-200).reverse();
  $('feed').innerHTML = lista.map(g => cartaoEmail(g, false)).join('');
  $('vazioFeed').hidden = lista.length > 0;
  $('vazioFeed').textContent = grupos.length ? 'Nenhum e-mail com esse filtro.' : 'Nenhum e-mail com regra hoje.';

  $('tituloSemRegra').textContent = `E-mails sem regra (ignorados): ${semRegra.length}`;
  $('feedSemRegra').innerHTML = semRegra.slice(-300).reverse().map(e => `
      <li>
        <span class="hora">${hora(e.t)}</span>
        <span class="nivel INFO">${e.direcao === 'enviado' ? 'ENVIADO' : 'RECEBIDO'}</span>
        <span class="msg">${esc(e.assunto || '(sem assunto)')}${e.conta ? ` <span class="suave">· ${esc(e.conta)}</span>` : ''}</span>
      </li>`).join('') || '<li><span></span><span></span><span class="msg vazio">Nenhum.</span></li>';

  $('feedTecnico').innerHTML = eventos.filter(e => e.tipo !== 'sem_regra').slice(-500).reverse().map(linhaFeed).join('')
    || '<li><span></span><span></span><span class="msg vazio">Nada por aqui ainda.</span></li>';
}

function renderTudoEventos() {
  const grupos = agruparEmails();
  const semRegra = eventos.filter(e => e.tipo === 'sem_regra');
  contar(grupos);
  renderAcoes(grupos, semRegra);
  renderFeed(grupos, semRegra);
  renderHoje();
}

// ---------- regras
function descreverGatilho(r) {
  const partes = [];
  if (r.assunto_contem) partes.push(`assunto contém “${r.assunto_contem}”`);
  if (r.remetente_contem) partes.push(`remetente contém “${r.remetente_contem}”`);
  const dir = { recebido: 'recebido', enviado: 'enviado', qualquer: 'enviado ou recebido' }[r.direcao || 'qualquer'];
  return `${partes.join(' e ') || '—'} (${dir})`;
}
function descreverAbas(r) {
  if (r.acao === 'mover_linha') return `${r.aba_origem} → ${r.aba_destino}`;
  if (r.acao === 'alterar_status') {
    const grava = [r.valor_status && `${r.coluna_status} = “${r.valor_status}”`, ...(r.gravar_junto || [])].filter(Boolean);
    return `${(r.abas || []).join(', ')} · ${grava.join(' + ')}`;
  }
  return r.aba || '—';
}

// sem IA (0.34): campo sem nenhuma destas fontes nunca é preenchido
const semFonte = r => [...(r.campos || []), ...(r.campos_extras || [])]
  .filter(c => !c.regex && !c.anexo && !c.auto && (c.valor == null || c.valor === '')).map(c => c.coluna);

function renderRegras() {
  const regras = config?.regras || [];
  $('listaRegrasResumo').innerHTML = regras.map(r => `
    <li><span>${esc(r.nome)}</span><span class="etiqueta ${r.ativa ? 'on' : ''}">${r.ativa ? 'ativa' : 'pausada'}</span></li>`).join('')
    || '<li class="vazio">Nenhuma regra.</li>';

  $('regras').innerHTML = regras.map((r, i) => `
    <article class="regra-card ${r.ativa ? '' : 'inativa'}">
      <header><h2>${esc(r.nome)}</h2><span class="etiqueta">${esc(ACOES[r.acao] || r.acao)}</span></header>
      <dl>
        <dt>Quando</dt><dd>${esc(descreverGatilho(r))}</dd>
        <dt>Onde</dt><dd>${esc(descreverAbas(r))}</dd>
        <dt>Procura a linha por</dt><dd>${esc(r.coluna_chave || '—')}</dd>
        <dt>Campos</dt><dd>${esc([...(r.campos || []), ...(r.campos_extras || [])].map(c => c.coluna).join(', ') || '—')}</dd>
        ${semFonte(r).length ? `<dt>Atenção</dt><dd class="aviso-campo">Sem regex, valor, auto ou anexo (ficam sempre em branco): ${esc(semFonte(r).join(', '))}</dd>` : ''}
      </dl>
      <footer>
        <label class="interruptor"><input type="checkbox" data-alternar="${i}" ${r.ativa ? 'checked' : ''}> Ativa</label>
        <button class="btn fantasma" data-editar="${i}">Editar</button>
      </footer>
    </article>`).join('');
}

function abrirEditor(i) {
  regraEditando = i;
  const regra = i >= 0 ? config.regras[i] : MODELO_REGRA;
  $('dlgTitulo').textContent = i >= 0 ? `Editar: ${regra.nome}` : 'Nova regra';
  $('dlgTexto').value = JSON.stringify(regra, null, 2);
  $('dlgErro').textContent = '';
  $('dlgExcluir').style.display = i >= 0 ? '' : 'none';
  $('dlgRegra').showModal();
}

function validarRegra(r) {
  if (!r.nome) return 'Falta o "nome".';
  if (!r.assunto_contem && !r.remetente_contem) return 'Preencha "assunto_contem" ou "remetente_contem".';
  if (!ACOES[r.acao]) return 'A "acao" precisa ser adicionar_linha, mover_linha ou alterar_status.';
  if (!r.coluna_chave) return 'Falta a "coluna_chave" (a coluna que identifica o cliente).';
  if (!Array.isArray(r.campos) || !r.campos.some(c => c.coluna === r.coluna_chave))
    return 'Os "campos" precisam incluir a coluna_chave, para o Nexus saber qual cliente procurar.';
  if (r.acao === 'adicionar_linha' && !r.aba) return 'Falta a "aba".';
  if (r.acao === 'mover_linha' && (!r.aba_origem || !r.aba_destino)) return 'Faltam "aba_origem" e "aba_destino".';
  if (r.acao === 'alterar_status' && (!Array.isArray(r.abas) || !((r.coluna_status && r.valor_status) || r.gravar_junto?.length)))
    return 'Faltam "abas" (lista) e "coluna_status" + "valor_status" (ou "gravar_junto").';
  return null;
}

async function salvarConfig(msg) {
  await api.salvarConfig(config);
  renderRegras();
  aplicarStatus(await api.status());
  toast(msg || 'Salvo');
}

// ---------- configurações
function preencherConfig() {
  const c = config;
  $('cfgCaminho').value = c.planilha?.caminho || '';
  $('cfgLinhaCab').value = c.planilha?.linha_cabecalho ?? 1;
  $('cfgBackups').value = c.planilha?.manter_backups ?? 50;
  $('cfgSalvarAberta').checked = !!c.planilha?.salvar_quando_aberta;
  $('cfgVarredura').value = c.varredura_minutos ?? 5;
  $('cfgRecuperar').value = c.recuperar_horas ?? 12;
  $('cfgIgnorarRe').checked = !!c.ignorar_respostas;
  $('cfgNotif').checked = !!c.notificacoes;
  $('cfgContasIncluir').value = (c.contas?.incluir || []).join(', ');
  $('cfgContasIgnorar').value = (c.contas?.ignorar || []).join(', ');
  $('cfgAutoMotor').checked = c.painel?.iniciar_motor_automatico === true;
}

function lerFormConfig() {
  const c = config;
  c.planilha = { ...c.planilha,
    caminho: $('cfgCaminho').value.trim(),
    linha_cabecalho: Number($('cfgLinhaCab').value) || 1,
    manter_backups: Number($('cfgBackups').value) || 0,
    salvar_quando_aberta: $('cfgSalvarAberta').checked };
  c.varredura_minutos = Number($('cfgVarredura').value) || 5;
  c.recuperar_horas = Number($('cfgRecuperar').value) || 0;
  c.ignorar_respostas = $('cfgIgnorarRe').checked;
  c.notificacoes = $('cfgNotif').checked;
  const lista = id => $(id).value.split(',').map(s => s.trim()).filter(Boolean);
  c.contas = { incluir: lista('cfgContasIncluir'), ignorar: lista('cfgContasIgnorar') };
  delete c.claude; // 0.34: o Nexus não usa mais IA
  c.painel = { ...c.painel, iniciar_motor_automatico: $('cfgAutoMotor').checked };
}

async function checarPlanilha() {
  $('faixaPlanilha').hidden = await api.planilhaExiste();
}

// ---------- backups
async function carregarBackups() {
  const lista = await api.listarBackups();
  $('vazioBackups').hidden = lista.length > 0;
  $('tabelaBackups').innerHTML = lista.map(b => `
    <tr>
      <td>${esc(b.nome)}</td>
      <td>${new Date(b.data).toLocaleString('pt-BR')}</td>
      <td>${(b.tamanho / 1024).toFixed(0)} KB</td>
      <td><button class="btn fantasma" data-backup="${esc(b.nome)}">Abrir</button></td>
    </tr>`).join('');
}

// ---------- agenda Samsung
const TIPOS = { aplicacao: 'Aplicação', servico: 'Serviço' };
const SITUACOES = { agendado: 'Agendado', realizado: 'Realizado' };

function dataBr(iso) {
  const [a, m, d] = String(iso || '').split('-');
  return d ? `${d}/${m}/${a}` : '';
}
function diaSemana(iso) {
  const d = new Date(iso + 'T12:00:00');
  return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { weekday: 'short' });
}

async function checarChaveAgenda() {
  const tem = await api.agendaTemChave();
  $('faixaAgendaChave').hidden = tem;
  $('statusChaveAgenda').textContent = tem ? 'Chave cadastrada neste computador.' : 'Nenhuma chave cadastrada.';
  return tem;
}

// ícones do calendário (o resto vem do HTML)
const SVG = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICO = {
  cal: SVG('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01"/>'),
  esq: SVG('<path d="M15 6l-6 6 6 6"/>'),
  dir: SVG('<path d="M9 6l6 6-6 6"/>'),
  semana: SVG('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M9 9.5v10M15 9.5v10"/>'),
  dia: SVG('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  info: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>')
};

let ultimaAgenda = null;   // resposta da última consulta ({ de, ate, atendimentos, ... })
let periodoAgenda = null;  // período da última consulta: a atualização de hora em hora repete o mesmo
const lerLocal = (k, padrao) => { try { return localStorage.getItem(k) || padrao; } catch { return padrao; } };
const gravarLocal = (k, v) => { try { localStorage.setItem(k, v); } catch { /* só não lembra da escolha */ } };
let visaoAgenda = lerLocal('visaoAgenda', 'lista');
let modoCal = lerLocal('modoCal', 'mes');   // mes | semana | dia
let dataCal = new Date();                    // dia de referência do calendário

const isoDe = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const somar = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const inicioSemana = d => somar(d, -d.getDay());   // semana começa no domingo
const maiuscula = t => t[0].toUpperCase() + t.slice(1);

// dias que o calendário mostra: o mês com as semanas completas, a semana ou o dia
function periodoVisivel() {
  const d = new Date(dataCal.getFullYear(), dataCal.getMonth(), dataCal.getDate(), 12);
  if (modoCal === 'dia') return [d, d];
  if (modoCal === 'semana') return [inicioSemana(d), somar(inicioSemana(d), 6)];
  const fimMes = new Date(d.getFullYear(), d.getMonth() + 1, 0, 12);
  return [inicioSemana(new Date(d.getFullYear(), d.getMonth(), 1, 12)), somar(inicioSemana(fimMes), 6)];
}
function periodoDoFormulario() {
  const de = $('agDe').value, ate = $('agAte').value;
  if (de || ate || visaoAgenda === 'lista') return { de, ate };   // vazio na lista: a API usa hoje + 30 dias
  const [i, f] = periodoVisivel();
  return { de: isoDe(i), ate: isoDe(f) };
}

async function consultarAgenda(periodo = periodoAgenda || periodoDoFormulario()) {
  const b = $('btnAgenda');
  b.disabled = true;
  b.querySelector('span').textContent = 'Consultando...';
  $('agendaErro').textContent = '';
  const r = await api.agendaConsultar({ ...periodo, tecnico: $('agTecnico').value, chamado: $('agChamado').value, tipo: $('agTipo').value });
  b.disabled = false;
  b.querySelector('span').textContent = 'Consultar';
  if (r.erro) { $('agendaErro').textContent = r.erro; return; }
  periodoAgenda = periodo;
  ultimaAgenda = r;
  ultimaAgenda.horario = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  mostrarAgenda();
  renderHoje();
}

// o calendário foi para dias que a última consulta não trouxe: consulta esses dias (com os mesmos filtros)
function garantirPeriodo() {
  const [i, f] = periodoVisivel();
  const r = ultimaAgenda;
  if (r && r.de <= isoDe(i) && r.ate >= isoDe(f)) return mostrarAgenda();
  if (r) mostrarAgenda();   // mostra o calendário já (vazio) enquanto consulta
  consultarAgenda({ de: isoDe(i), ate: isoDe(f) });
}

// consulta sozinha ao abrir o Nexus e a cada 1 hora, com os filtros que estiverem na tela (só se houver chave)
const UMA_HORA = 60 * 60 * 1000;
async function consultarAgendaSozinho() {
  if ($('btnAgenda').disabled || !(await api.agendaTemChave())) return;
  await consultarAgenda();
}
setInterval(consultarAgendaSozinho, UMA_HORA);

function mostrarAgenda() {
  const r = ultimaAgenda;
  const lista = r.atendimentos;
  const cal = visaoAgenda === 'calendario';
  document.querySelectorAll('[data-visao]').forEach(b => b.classList.toggle('ativo', b.dataset.visao === visaoAgenda));
  $('visaoAgenda').hidden = false;
  $('calendarioAgenda').hidden = !cal;
  if (cal) $('calendarioAgenda').innerHTML = calendario(lista);
  // cada registro da API é um técnico num dia (um chamado de 2 dias conta 2); no calendário o período inclui os
  // dias do mês anterior e do seguinte que completam as semanas
  $('agendaResumo').textContent = `${lista.length === 1 ? '1 atendimento encontrado' : `${lista.length} atendimentos encontrados`} de ${dataBr(r.de)} a ${dataBr(r.ate)}` +
    (r.incompleto ? ` (mostrando os primeiros; o total é ${r.total}, diminua o período)` : '') +
    `. Atualizado às ${r.horario} e atualiza sozinho a cada 1 hora.`;
  $('tabelaAgendaWrap').hidden = cal || lista.length === 0;
  $('vazioAgenda').hidden = cal || lista.length > 0;
  $('vazioAgenda').textContent = 'Nenhum atendimento nesse período com esses filtros.';
  let diaAnterior = null;
  $('tabelaAgenda').innerHTML = lista.map(a => {
    const novoDia = a.data !== diaAnterior;
    diaAnterior = a.data;
    return `
    <tr class="${novoDia ? 'novo-dia' : ''}">
      <td>${novoDia ? `${esc(dataBr(a.data))}<span class="semana">${esc(diaSemana(a.data))}</span>` : ''}</td>
      <td>${esc(a.hora || '—')}</td>
      <td>${chipChamado(a.chamado)}</td>
      <td>${esc(a.tecnico || 'Sem técnico')}</td>
      <td><span class="tipo-ag ${esc(a.tipo)}"><i></i>${esc(TIPOS[a.tipo] || a.tipo)}</span></td>
      <td><span class="etiqueta ${a.situacao === 'realizado' ? 'on' : ''}">${esc(SITUACOES[a.situacao] || a.situacao)}</span></td>
    </tr>`;
  }).join('');
}

// um atendimento no calendário: ponto da cor do tipo (verde quando realizado)
// o número do chamado aparece sempre (sem passar o mouse); clicar copia o número
const chipChamado = c => c ? `<span class="ag-chamado" data-chamado="${esc(c)}" title="Clique para copiar o chamado">Nº ${esc(c)}</span>` : '';
function itemAgenda(a, completo) {
  const cls = a.situacao === 'realizado' ? 'realizado' : esc(a.tipo);
  const dica = `${TIPOS[a.tipo] || a.tipo} · chamado ${a.chamado} · ${SITUACOES[a.situacao] || a.situacao} · ${a.tecnico || 'Sem técnico'}`;
  return `<div class="ag-item ${cls}" title="${esc(dica)}">
    <span class="ag-linha"><i></i><b>${esc(a.hora || '—')}</b>${chipChamado(a.chamado)}</span>
    <span class="ag-tecnico">${esc(a.tecnico || 'Sem técnico')}</span>` +
    (completo ? `<small>${esc(TIPOS[a.tipo] || a.tipo)} · ${esc(SITUACOES[a.situacao] || a.situacao)}</small>` : '') + '</div>';
}

function calendario(lista) {
  const porDia = {};
  for (const a of lista) (porDia[a.data] ||= []).push(a);
  const hoje = isoDe(new Date());
  const [ini, fim] = periodoVisivel();
  const mes = dataCal.getMonth();
  const dias = [];
  for (let d = ini; d <= fim; d = somar(d, 1)) dias.push(d);
  const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  let titulo, corpo, total, onde;

  if (modoCal === 'mes') {
    titulo = maiuscula(dataCal.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }));
    total = dias.filter(d => d.getMonth() === mes).reduce((n, d) => n + (porDia[isoDe(d)]?.length || 0), 0);
    onde = 'neste mês';
    corpo = `<div class="cal-grade mes">${SEM.map(s => `<div class="cal-sem">${s}</div>`).join('')}${dias.map(d => {
      const k = isoDe(d);
      return `<div class="cal-dia ${d.getMonth() !== mes ? 'fora' : ''} ${k === hoje ? 'hoje' : ''}">
        <button class="cal-num" data-dia="${k}" title="Ver o dia">${d.getDate()}</button>${(porDia[k] || []).map(a => itemAgenda(a)).join('')}</div>`;
    }).join('')}</div>`;
  } else if (modoCal === 'semana') {
    const f = dias[6];
    titulo = `${dias[0].getDate()} ${dias[0].getMonth() !== f.getMonth() ? 'de ' + dias[0].toLocaleDateString('pt-BR', { month: 'long' }) + ' ' : ''}a ${f.getDate()} de ${f.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}`;
    total = dias.reduce((n, d) => n + (porDia[isoDe(d)]?.length || 0), 0);
    onde = 'nesta semana';
    corpo = `<div class="cal-grade semana">${dias.map(d => {
      const k = isoDe(d);
      return `<div class="cal-dia ${k === hoje ? 'hoje' : ''}">
        <button class="cal-num" data-dia="${k}" title="Ver o dia"><small>${SEM[d.getDay()]}</small>${d.getDate()}</button>
        ${(porDia[k] || []).map(a => itemAgenda(a, true)).join('') || '<p class="cal-vazio">Livre</p>'}</div>`;
    }).join('')}</div>`;
  } else {
    const k = isoDe(dias[0]);
    titulo = maiuscula(dias[0].toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    const doDia = porDia[k] || [];
    total = doDia.length;
    onde = 'neste dia';
    corpo = doDia.length ? `<div class="cal-dia-lista">${doDia.map(a => `
      <div class="cal-linha ${a.situacao === 'realizado' ? 'realizado' : esc(a.tipo)}">
        <span class="cal-hora">${esc(a.hora || '—')}</span>
        <div><b>${esc(a.tecnico || 'Sem técnico')}</b></div>
        ${chipChamado(a.chamado)}
        <span class="tipo-ag ${esc(a.tipo)}"><i></i>${esc(TIPOS[a.tipo] || a.tipo)}</span>
        <span class="etiqueta ${a.situacao === 'realizado' ? 'on' : ''}">${esc(SITUACOES[a.situacao] || a.situacao)}</span>
      </div>`).join('')}</div>` : '<p class="vazio cal-sem-nada">Nenhum atendimento neste dia.</p>';
  }

  const modo = (m, nome, ico) => `<button type="button" data-modo="${m}" class="${modoCal === m ? 'ativo' : ''}">${ico}${nome}</button>`;
  return `<div class="cal-painel">
    <div class="cal-topo">
      <span class="cal-icone">${ICO.cal}</span>
      <h3>${esc(titulo)}</h3>
      <button type="button" class="cal-seta" data-cal="-1" aria-label="Anterior">${ICO.esq}</button>
      <button type="button" class="cal-seta" data-cal="1" aria-label="Próximo">${ICO.dir}</button>
      <div class="cal-modos">${modo('mes', 'Mês', ICO.cal)}${modo('semana', 'Semana', ICO.semana)}${modo('dia', 'Dia', ICO.dia)}</div>
    </div>
    ${corpo}
    <div class="cal-rodape">
      <span class="cal-info">${ICO.info}</span> Total de ${total} compromisso${total === 1 ? '' : 's'} ${onde}
      <span class="cal-rodape-acoes">
        <button type="button" class="btn" data-cal="hoje">${ICO.cal}Hoje</button>
        <button type="button" class="cal-seta" data-cal="-1" aria-label="Anterior">${ICO.esq}</button>
        <button type="button" class="cal-seta" data-cal="1" aria-label="Próximo">${ICO.dir}</button>
      </span>
    </div>
  </div>`;
}

// clicar no número do chamado (calendário ou lista) copia para colar no sistema da Samsung
async function copiarChamado(e) {
  const c = e.target.closest('[data-chamado]');
  if (!c) return false;
  try { await navigator.clipboard.writeText(c.dataset.chamado); toast(`Chamado ${c.dataset.chamado} copiado`); }
  catch { toast(`Chamado ${c.dataset.chamado}`); }
  return true;
}
$('tabelaAgenda').addEventListener('click', copiarChamado);

// setas (mês, semana ou dia conforme o modo), Hoje, modos e clique no número do dia
$('calendarioAgenda').addEventListener('click', async e => {
  if (await copiarChamado(e)) return;
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.cal === 'hoje') dataCal = new Date();
  else if (b.dataset.cal) {
    const n = Number(b.dataset.cal);
    dataCal = modoCal === 'mes' ? new Date(dataCal.getFullYear(), dataCal.getMonth() + n, 1, 12) : somar(dataCal, modoCal === 'semana' ? 7 * n : n);
  } else if (b.dataset.modo) { modoCal = b.dataset.modo; gravarLocal('modoCal', modoCal); }
  else if (b.dataset.dia) { dataCal = new Date(b.dataset.dia + 'T12:00:00'); modoCal = 'dia'; gravarLocal('modoCal', modoCal); }
  else return;
  garantirPeriodo();
});
document.querySelectorAll('[data-visao]').forEach(b => b.addEventListener('click', () => {
  visaoAgenda = b.dataset.visao;
  gravarLocal('visaoAgenda', visaoAgenda);
  if (visaoAgenda === 'calendario') garantirPeriodo(); else if (ultimaAgenda) mostrarAgenda();
}));
$('formAgenda').addEventListener('submit', e => {
  e.preventDefault();
  if ($('agDe').value) dataCal = new Date($('agDe').value + 'T12:00:00');   // o calendário abre no início do período pedido
  consultarAgenda(periodoDoFormulario());
});

$('btnSalvarChave').addEventListener('click', async () => {
  const erro = await api.agendaSalvarChave($('cfgChaveAgenda').value);
  if (erro) { toast(erro); return; }
  $('cfgChaveAgenda').value = '';
  await checarChaveAgenda();
  toast('Chave da agenda salva');
});

$('btnApagarChave').addEventListener('click', async () => {
  if (!confirm('Remover a chave da agenda deste computador?')) return;
  await api.agendaApagarChave();
  await checarChaveAgenda();
  toast('Chave removida');
});

// ---------- pedidos e empréstimos (TARGET, no quadro): ele avisa a página aberta e o que mostrar no menu
window.addEventListener('message', ev => {
  const d = ev.data;
  if (ev.source !== $('quadroTarget').contentWindow || d?.tipo !== 'target') return;
  Object.assign(estadoTarget, { emAberto: d.emAberto, criarPedidos: d.criarPedidos, atencao: d.atencao || [] });
  renderHoje();
  enviarTemaAoTarget();   // o quadro avisa quando carrega: responde com o tema
  $('modInfoEmprestimos').hidden = !d.emAberto;
  $('modInfoEmprestimos').textContent = `${d.emAberto} em aberto`;
  if ($('tela-target').classList.contains('ativa')) irPara('target', d.pagina); else renderNav();
});

// ---------- Início: quadro "Hoje": um cartão-resumo por módulo com o que pede ação; clicar abre a lista daquele módulo
let hojeAberto = null;   // módulo com a lista aberta embaixo dos cartões
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
function renderHoje() {
  const itens = [];   // { mod, nivel: erro|aviso|info, titulo, detalhe, ir: {tela, maq}|{target} }
  for (const a of estadoTarget.atencao || [])
    itens.push({ mod: 'emprestimo', nivel: a.nivel, titulo: a.texto, selo: a.situacao, ir: { target: 'emprestimos' } });
  for (const m of maquinas) {
    for (const s of m.senhas) {
      const d = diasAte(s.vencimento);
      if (d === null || d > 5) continue;
      itens.push({ mod: 'senhas', nivel: d < 0 ? 'erro' : 'aviso', titulo: s.nome, sub: `${m.modelo} · nº ${m.serie}`, selo: prazo(d), ir: { tela: 'senhas', maq: m.id } });
    }
    if (repetidas(m).size) itens.push({ mod: 'senhas', nivel: 'aviso', repetida: true, titulo: 'Senha repetida', sub: `${m.modelo} · nº ${m.serie}`, selo: 'Revisar', ir: { tela: 'senhas', maq: m.id } });
  }
  for (const g of agruparEmails().filter(x => x.estado === 'aviso' || x.estado === 'erro'))
    itens.push({ mod: 'outlook', nivel: g.estado, titulo: g.assunto || '(sem assunto)', sub: g.resultado || '', selo: g.estado === 'erro' ? 'Erro' : 'Não tratado', ir: { tela: 'atividade' } });
  const hoje = hojeIso(), ag = ultimaAgenda && ultimaAgenda.de <= hoje && ultimaAgenda.ate >= hoje ? ultimaAgenda.atendimentos.filter(a => a.data === hoje) : [];
  for (const a of ag)
    itens.push({ mod: 'agenda', nivel: 'info', realizado: a.situacao === 'realizado', titulo: `${a.hora || '—'} · ${TIPOS[a.tipo] || a.tipo}`, sub: `${a.tecnico || 'Sem técnico'} · chamado ${a.chamado || '—'}`, selo: SITUACOES[a.situacao] || a.situacao, ir: { tela: 'agenda' } });

  const conta = (l, f) => l.filter(f).length;
  const MODS = {
    emprestimo: { nome: 'Empréstimos', ir: { target: 'emprestimos' }, rotulo: l => plural(l.length, 'empréstimo pede ação', 'empréstimos pedem ação'),
      resumo: l => [conta(l, i => i.nivel === 'erro') && plural(conta(l, i => i.nivel === 'erro'), 'vencido', 'vencidos'), conta(l, i => i.nivel === 'aviso') && `${conta(l, i => i.nivel === 'aviso')} vence(m) em até 5 dias`] },
    senhas: { nome: 'Senhas', ir: { tela: 'senhas' }, rotulo: l => plural(conta(l, i => !i.repetida), 'senha vencendo', 'senhas vencendo') ,
      resumo: l => [conta(l, i => i.nivel === 'erro') && plural(conta(l, i => i.nivel === 'erro'), 'vencida', 'vencidas'), conta(l, i => i.nivel === 'aviso' && !i.repetida) && `${conta(l, i => i.nivel === 'aviso' && !i.repetida)} a vencer`, conta(l, i => i.repetida) && plural(conta(l, i => i.repetida), 'máquina com repetida', 'máquinas com repetida')] },
    outlook: { nome: 'Outlook', ir: { tela: 'atividade' }, rotulo: l => plural(l.length, 'e-mail com problema', 'e-mails com problema'), resumo: () => ['não tratados hoje: veja o motivo'] },
    agenda: { nome: 'Agenda', ir: { tela: 'agenda' }, rotulo: l => plural(l.length, 'atendimento hoje', 'atendimentos hoje'),
      resumo: l => [conta(l, i => i.realizado) && plural(conta(l, i => i.realizado), 'realizado', 'realizados'), conta(l, i => !i.realizado) && plural(conta(l, i => !i.realizado), 'agendado', 'agendados')] },
  };
  const pior = l => l.some(i => i.nivel === 'erro') ? 'erro' : l.some(i => i.nivel === 'aviso') ? 'aviso' : 'info';
  const grupos = Object.keys(MODS).filter(k => !modOculto(k)).map(k => ({ k, l: itens.filter(i => i.mod === k) })).filter(g => g.l.length)
    .sort((a, b) => ({ erro: 0, aviso: 1, info: 2 })[pior(a.l)] - ({ erro: 0, aviso: 1, info: 2 })[pior(b.l)]);
  if (!grupos.some(g => g.k === hojeAberto)) hojeAberto = null;

  const data = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const pend = grupos.filter(g => g.k !== 'agenda').reduce((n, g) => n + g.l.length, 0);
  $('hojeData').textContent = maiuscula(data);
  $('hojeResumo').textContent = pend ? `${plural(pend, 'item pede', 'itens pedem')} sua atenção` : 'Tudo em dia';
  $('hojeResumo').className = 'hoje-status ' + (pend ? pior(itens) : 'ok');
  const icone = k => document.querySelector(`.modulos .modulo.${k} .mod-icone`)?.innerHTML || '';
  $('hojeCartoes').innerHTML = grupos.length ? grupos.map(({ k, l }) => {
    const m = MODS[k], n = k === 'senhas' ? conta(l, i => !i.repetida) || l.length : l.length;
    return `<button class="hoje-cartao ${k} ${pior(l)}${hojeAberto === k ? ' aberto' : ''}" data-hoje-mod="${k}" aria-expanded="${hojeAberto === k}">
      <span class="hoje-ic">${icone(k)}</span>
      <span class="hoje-txt"><span class="hoje-nome">${esc(m.nome)}</span><strong><b>${n}</b> ${esc(m.rotulo(l).replace(/^\d+ /, ''))}</strong>
        <span class="hoje-sub">${esc(m.resumo(l).filter(Boolean).join(' · '))}</span></span>
      <span class="hoje-ponto" aria-hidden="true"></span>
    </button>`;
  }).join('') : `<div class="hoje-tudo-ok"><span class="hoje-check">✓</span><span><strong>Nada pendente hoje</strong><span class="hoje-sub">Nenhum empréstimo ou senha vencendo e nenhum e-mail com problema.</span></span></div>`;

  const aberto = grupos.find(g => g.k === hojeAberto);
  $('hojeLista').hidden = !aberto;
  if (aberto) {
    const MAX = 6, l = [...aberto.l].sort((x, y) => ({ erro: 0, aviso: 1, info: 2 })[x.nivel] - ({ erro: 0, aviso: 1, info: 2 })[y.nivel]);
    const SINAL = { erro: '!', aviso: '◷', info: '•' }, m = MODS[aberto.k];
    $('hojeLista').className = `hoje-lista ${aberto.k}`;
    $('hojeLista').innerHTML = `
      <li class="hoje-lista-topo"><span class="hoje-ic mini">${icone(aberto.k)}</span><strong>${esc(m.nome)}</strong><span class="hoje-conta">${l.length}</span>
        <button class="hoje-fechar" data-hoje-fechar aria-label="Fechar">×</button></li>` +
      l.slice(0, MAX).map(i => `
      <li><button class="hoje-item ${i.nivel}" data-hoje='${esc(JSON.stringify(i.ir))}'>
        <span class="hoje-sinal" aria-hidden="true">${SINAL[i.nivel] || '•'}</span>
        <span class="hoje-item-txt"><strong>${esc(i.titulo)}</strong>${i.sub ? `<span>${esc(i.sub)}</span>` : ''}</span>
        ${i.selo ? `<span class="hoje-selo">${esc(i.selo)}</span>` : ''}<span class="hoje-seta" aria-hidden="true">›</span></button></li>`).join('') +
      `<li class="hoje-lista-pe"><button class="hoje-mais" data-hoje='${esc(JSON.stringify(m.ir))}'>${l.length > MAX ? `Ver os ${l.length} em ${m.nome}` : `Abrir ${m.nome}`} →</button></li>`;
  }
}
$('hojeCartoes').addEventListener('click', e => {
  const b = e.target.closest('[data-hoje-mod]');
  if (!b) return;
  hojeAberto = hojeAberto === b.dataset.hojeMod ? null : b.dataset.hojeMod;
  renderHoje();
});
$('hojeLista').addEventListener('click', e => {
  if (e.target.closest('[data-hoje-fechar]')) { hojeAberto = null; renderHoje(); return; }
  const b = e.target.closest('[data-hoje]');
  if (!b) return;
  const ir = JSON.parse(b.dataset.hoje);
  if (ir.target) { document.querySelector(`.modulos [data-target="${ir.target}"]`).click(); return; }
  irPara(ir.tela);
  if (ir.maq) { maqAberta = ir.maq; renderSenhas(); }
});

// ---------- senhas das máquinas (lógica dos avisos em senhas.js, no processo principal)
let maquinas = [];
let editando = null;   // { maq, senha } : senha = id em edição ou 'nova'
let buscaMaq = '';     // busca de senha pelo nome dentro da máquina aberta
let maqAberta = null;  // máquina aberta (lista das senhas dela); null = cartões de todas
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function diasAte(venc) {   // igual ao senhas.js: 0 = vence hoje, negativo = vencida
  const [a, m, d] = String(venc || '').split('-').map(Number);
  if (!a) return null;
  const h = new Date();
  return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(h.getFullYear(), h.getMonth(), h.getDate())) / 864e5);
}
const situacao = dias => dias === null ? '' : dias < 0 ? 'erro' : dias <= 5 ? 'aviso' : 'ok';
const prazo = dias => dias === null ? 'Sem data' : dias < 0 ? `Vencida há ${-dias} dia(s)` : dias === 0 ? 'Vence hoje' : `Faltam ${dias} dia(s)`;

let gravacoesSenhas = 0;   // leitura que começou antes de uma gravação traz a lista velha: é descartada
async function carregarSenhas() {
  const g = gravacoesSenhas;
  const lidas = (await api.lerSenhas()).maquinas || [];
  if (g !== gravacoesSenhas) return;
  maquinas = lidas;
  renderSenhas();
  mostrarLocalSenhas();
}

// onde as senhas estão: a subpasta Senhas da pasta das notas (da equipe ou só deste computador)
async function mostrarLocalSenhas() {
  const { dir, compartilhada } = await api.senhasPasta();
  $('localSenhas').innerHTML = compartilhada
    ? `<span class="ponto ok"></span>Compartilhadas com a equipe · <span class="caminho">${esc(dir)}</span>`
    : '<span class="ponto aviso"></span>Só neste computador: a pasta da equipe ainda não foi escolhida (Empréstimo → Configurações).';
  $('senhasLocalAtual').innerHTML = compartilhada
    ? `<b>Pasta da equipe, subpasta Senhas</b><span class="caminho">${esc(dir)}</span>`
    : `<b>Só este computador</b><span>Enquanto a pasta da equipe não for escolhida em Empréstimo → Configurações, as notas e as senhas ficam neste computador:</span><span class="caminho">${esc(dir)}</span>`;
}
$('btnPastaEquipe').addEventListener('click', () => {
  $('quadroTarget').src = '../target/dist/index.html?embutido#/configuracoes/emprestimos';
  irPara('target', 'configuracoes/emprestimos');
});
// o que um colega grava aparece sozinho (a cada 30 s e quando a janela volta ao foco), se ninguém estiver editando aqui
const podeReler = () => $('tela-senhas').classList.contains('ativa') && !editando && $('formMaquina').hidden;
setInterval(() => { if (podeReler()) carregarSenhas(); }, 30000);
addEventListener('focus', () => { if (podeReler()) carregarSenhas(); });
async function salvarSenhas() {
  gravacoesSenhas++;
  try { await api.gravarSenhas({ maquinas }); } catch (e) { toast('Não foi possível salvar: ' + e.message); }
  renderSenhas();
}

// nomes que começam com número vêm primeiro (2 antes de 10), depois a ordem alfabética
const porNome = (a, b) => a.localeCompare(b, 'pt-BR', { numeric: true, sensitivity: 'base' });
const senhasEmOrdem = m => [...m.senhas].sort((a, b) => porNome(a.nome, b.nome) || a.vencimento.localeCompare(b.vencimento));

// senhas repetidas na mesma máquina (mesmo nome e vencimento), inclusive as salvas antes do bloqueio da 0.22.3
const chaveSenha = s => `${s.nome.trim().toLowerCase()}|${s.vencimento}`;
function repetidas(m) {
  const n = {};
  for (const s of m.senhas) n[chaveSenha(s)] = (n[chaveSenha(s)] || 0) + 1;
  return new Set(Object.keys(n).filter(k => n[k] > 1));
}

function renderSenhas() {
  const todas = maquinas.flatMap(m => m.senhas.map(s => diasAte(s.vencimento)));
  const vencendo = todas.filter(d => d !== null && d >= 0 && d <= 5).length;
  const vencidas = todas.filter(d => d !== null && d < 0).length;
  $('sMaquinas').textContent = maquinas.length;
  $('sNoPrazo').textContent = todas.filter(d => d > 5).length;
  $('sVencendo').textContent = vencendo;
  $('sVencidas').textContent = vencidas;
  const comRepetida = maquinas.filter(m => repetidas(m).size).length;
  const alerta = vencendo + vencidas + comRepetida;
  alertaSenhas = alerta;
  $('modInfoSenhas').hidden = !alerta;
  renderNav();
  renderHoje();
  $('modInfoSenhas').textContent = [vencidas && `${vencidas} vencida(s)`, vencendo && `${vencendo} vencendo`, comRepetida && `senha repetida em ${comRepetida} máquina(s)`].filter(Boolean).join(' · ');

  const q = $('buscaSenhas').value.trim().toLowerCase();
  const visiveis = [...maquinas].sort((a, b) => porNome(a.modelo, b.modelo) || porNome(a.serie, b.serie)).filter(m => !q || `${m.modelo} ${m.serie} ${m.senhas.map(s => s.nome).join(' ')}`.toLowerCase().includes(q));
  const aberta = maquinas.find(m => m.id === maqAberta);
  if (!aberta) maqAberta = null;
  $('vazioSenhas').hidden = maquinas.length > 0;
  $('filtroSenhas').hidden = !!aberta || !maquinas.length;
  $('listaMaquinas').className = aberta ? 'maquinas' : 'maq-cartoes';
  $('listaMaquinas').innerHTML = aberta ? detalheMaquina(aberta)
    : visiveis.map(cartaoMaquina).join('') || (maquinas.length ? '<p class="vazio">Nada encontrado com essa busca.</p>' : '');
  // a largura vai pelo JS: a política de segurança da página bloqueia style="" escrito no HTML
  document.querySelectorAll('.barra i[data-pct]').forEach(i => { i.style.width = i.dataset.pct + '%'; });
  filtrarSenhasMaq();
  const campo = document.querySelector('.form-senha input[name="nome"]');
  if (campo && !campo.value) campo.focus();
}

// cartão de uma máquina: clicar abre a lista de senhas dela
function cartaoMaquina(m) {
  const dias = m.senhas.map(s => diasAte(s.vencimento)).filter(d => d !== null).sort((a, b) => a - b);
  const vencidas = dias.filter(d => d < 0).length, vencendo = dias.filter(d => d >= 0 && d <= 5).length;
  const resumo = vencidas ? `${vencidas} vencida(s)` : vencendo ? `${vencendo} vencendo` : dias.length ? 'Tudo no prazo' : 'Sem senhas';
  const proxima = [...m.senhas].sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
  return `<button class="maq-cartao ${situacao(dias.length ? dias[0] : null)}" data-acao="abrir-maq" data-maq="${esc(m.id)}">
    <span class="maq-cartao-topo"><span class="maq-cartao-icone">${document.querySelector('.modulo.senhas .mod-icone').innerHTML}</span>
      <span class="prazo ${situacao(dias.length ? dias[0] : null)}">${esc(resumo)}</span></span>
    <strong>${esc(m.modelo)}</strong>
    <span class="maq-cartao-serie">Nº de série ${esc(m.serie)}</span>
    ${repetidas(m).size ? '<span class="prazo aviso maq-repetida">Tem senha repetida: abra para excluir a cópia</span>' : ''}
    <span class="maq-cartao-rodape"><span>${m.senhas.length} senha(s)</span>
      <span>${proxima ? `Próximo vencimento ${esc(dataBr(proxima.vencimento))}` : 'Adicione a primeira senha'}</span></span>
  </button>`;
}

// filtra as linhas sem redesenhar a tela (redesenhar tiraria o cursor do campo de busca)
function filtrarSenhasMaq() {
  const campo = document.querySelector('.busca-senha-maq');
  if (!campo) return;
  campo.value = buscaMaq;
  const q = buscaMaq.trim().toLowerCase();
  let n = 0;
  document.querySelectorAll('.tabela-senhas tbody tr[data-nome]').forEach(tr => { const ok = !q || tr.dataset.nome.includes(q); tr.hidden = !ok; n += ok; });
  const nada = document.querySelector('.busca-senha-nada');
  if (nada) nada.hidden = !q || n > 0;
}

function detalheMaquina(m) {
  return [m].map(m => {
    const senhas = senhasEmOrdem(m);
    const rep = repetidas(m);
    const dPior = senhas.map(s => diasAte(s.vencimento)).filter(d => d !== null);
    const pior = dPior.length ? Math.min(...dPior) : null;
    const form = (s = {}) => `
      <form class="form-linha form-senha" data-maq="${esc(m.id)}" data-senha="${esc(s.id || 'nova')}">
        <label class="campo">Nome da senha<input type="text" name="nome" value="${esc(s.nome || '')}" placeholder="ex.: Senha 1" required></label>
        <label class="campo">Vencimento<input type="date" name="vencimento" value="${esc(s.vencimento || '')}" required></label>
        <button class="btn primario" type="submit">Salvar senha</button>
        <button class="btn" type="button" data-acao="cancelar">Cancelar</button>
      </form>`;
    const linhas = senhas.map(s => {
      if (editando?.maq === m.id && editando.senha === s.id) return `<tr><td colspan="4">${form(s)}</td></tr>`;
      const dias = diasAte(s.vencimento);
      // barra: do dia em que a senha foi incluída até o vencimento
      const total = s.incluida ? diasAte(s.vencimento) - diasAte(s.incluida) : 0;
      const pct = total > 0 ? Math.min(100, Math.max(0, 100 * (total - Math.max(dias, 0)) / total)) : (dias <= 0 ? 100 : 0);
      return `<tr class="${situacao(dias)}" data-nome="${esc(s.nome.trim().toLowerCase())}">
        <td><strong>${esc(s.nome)}</strong>${rep.has(chaveSenha(s)) ? ' <span class="prazo aviso" title="Mesmo nome e vencimento de outra senha desta máquina">Repetida</span>' : ''}</td>
        <td>${esc(dataBr(s.vencimento))}<span class="semana">${esc(diaSemana(s.vencimento))}</span></td>
        <td><span class="prazo ${situacao(dias)}">${esc(prazo(dias))}</span><span class="barra ${situacao(dias)}"><i data-pct="${pct.toFixed(0)}"></i></span></td>
        <td><div class="acoes-linha">
          <button class="btn mini" data-acao="editar-senha" data-maq="${esc(m.id)}" data-senha="${esc(s.id)}">Editar</button>
          <button class="btn mini perigo" data-acao="excluir-senha" data-maq="${esc(m.id)}" data-senha="${esc(s.id)}">Excluir</button>
        </div></td></tr>`;
    }).join('');
    return `<button class="link voltar" data-acao="voltar">← Todas as máquinas</button>
    <div class="maquina ${situacao(pior)}">
      <div class="maq-topo">
        <div class="maq-nome"><strong>${esc(m.modelo)}</strong><span>Nº de série ${esc(m.serie)}</span></div>
        <span class="maq-qtd">${senhas.length} senha(s)</span>
        <div class="acoes-linha">
          <button class="btn mini primario" data-acao="nova-senha" data-maq="${esc(m.id)}">+ Senha</button>
          <button class="btn mini" data-acao="editar-maq" data-maq="${esc(m.id)}">Editar máquina</button>
          <button class="btn mini perigo" data-acao="excluir-maq" data-maq="${esc(m.id)}">Excluir</button>
        </div>
      </div>
      ${rep.size ? `<p class="aviso-repetida">⚠ ${rep.size === 1 ? 'Uma senha está registrada' : `${rep.size} senhas estão registradas`} mais de uma vez nesta máquina (mesmo nome e vencimento). Exclua a cópia marcada como <strong>Repetida</strong>.</p>` : ''}
      ${editando?.maq === m.id && editando.senha === 'nova' ? form() : ''}
      ${senhas.length > 1 ? '<input type="search" class="busca-senha-maq" placeholder="Procurar senha pelo nome" aria-label="Procurar senha pelo nome">' : ''}
      ${senhas.length ? `<p class="vazio pequeno busca-senha-nada" hidden>Nenhuma senha com esse nome nesta máquina.</p><table class="tabela-senhas"><thead><tr><th>Senha</th><th>Vencimento</th><th>Contagem</th><th></th></tr></thead><tbody>${linhas}</tbody></table>`
        : '<p class="vazio pequeno">Nenhuma senha nesta máquina ainda. Clique em <strong>+ Senha</strong>.</p>'}
    </div>`;
  }).join('');
}

// uma linha por senha (máquina sem senha também entra), por equipamento e nome da senha
$('btnExportarSenhas').addEventListener('click', async () => {
  if (!maquinas.length) return toast('Nenhuma máquina cadastrada para exportar');
  const linhas = [];
  for (const m of [...maquinas].sort((a, b) => porNome(a.modelo, b.modelo) || porNome(a.serie, b.serie))) {
    const senhas = senhasEmOrdem(m);
    if (!senhas.length) linhas.push([m.modelo, m.serie, '', '', 'Sem senhas']);
    for (const s of senhas) {
      const dias = diasAte(s.vencimento);
      linhas.push([m.modelo, m.serie, s.nome, s.vencimento, prazo(dias), dias ?? '', s.incluida || '']);
    }
  }
  const r = await api.exportarExcel({ nome: 'Senhas das máquinas', aba: 'Senhas', linhas,
    colunas: ['Equipamento', 'Nº de série', 'Senha', 'Vencimento', 'Situação', 'Dias para vencer', 'Incluída em'] });
  if (r.erro) toast('Não foi possível exportar: ' + r.erro);
  else if (r.caminho) toast(`${linhas.length} linha(s) exportada(s) para o Excel`);
});

$('btnNovaMaquina').addEventListener('click', () => {
  $('maqId').value = ''; $('maqModelo').value = ''; $('maqSerie').value = '';
  $('formMaquina').hidden = false; $('maqModelo').focus();
});
$('btnCancelarMaquina').addEventListener('click', () => { $('formMaquina').hidden = true; });
$('formMaquina').addEventListener('submit', async e => {
  e.preventDefault();
  const modelo = $('maqModelo').value.trim(), serie = $('maqSerie').value.trim();
  const id = $('maqId').value;
  if (maquinas.some(m => m.id !== id && m.modelo.toLowerCase() === modelo.toLowerCase() && m.serie.toLowerCase() === serie.toLowerCase())) {
    toast('Essa máquina (equipamento e nº de série) já está cadastrada'); return;
  }
  const m = maquinas.find(x => x.id === id);
  if (m) Object.assign(m, { modelo, serie });
  else { const nova = { id: novoId(), modelo, serie, senhas: [] }; maquinas.push(nova); maqAberta = nova.id; editando = { maq: nova.id, senha: 'nova' }; }
  $('formMaquina').hidden = true;
  await salvarSenhas();
  toast(m ? 'Máquina atualizada' : 'Máquina cadastrada: agora adicione as senhas dela');
});
$('buscaSenhas').addEventListener('input', renderSenhas);
$('listaMaquinas').addEventListener('input', e => { if (e.target.matches('.busca-senha-maq')) { buscaMaq = e.target.value; filtrarSenhasMaq(); } });
$('listaMaquinas').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, m = maquinas.find(x => x.id === f.dataset.maq);
  const nome = f.nome.value.trim(), vencimento = f.vencimento.value;
  if (!m || !nome || !vencimento) return;
  const s = m.senhas.find(x => x.id === f.dataset.senha);
  if (m.senhas.some(x => x.id !== s?.id && x.nome.trim().toLowerCase() === nome.toLowerCase() && x.vencimento === vencimento)) {
    toast(`Não é possível salvar: a senha "${nome}" com vencimento ${dataBr(vencimento)} já está registrada para esta máquina`); return;
  }
  if (s) Object.assign(s, { nome, vencimento });
  else m.senhas.push({ id: novoId(), nome, vencimento, incluida: hojeIso() });
  editando = null;
  await salvarSenhas();
  toast(s ? 'Senha atualizada' : 'Senha adicionada');
});
$('listaMaquinas').addEventListener('click', async e => {
  const b = e.target.closest('button[data-acao]');
  if (!b) return;
  const m = maquinas.find(x => x.id === b.dataset.maq);
  const acao = b.dataset.acao;
  if (acao === 'cancelar') { editando = null; renderSenhas(); }
  if (acao === 'abrir-maq') {
    // veio de uma busca pelo nome da senha: já abre filtrando por ela
    const q = $('buscaSenhas').value.trim().toLowerCase();
    buscaMaq = q && m.senhas.some(s => s.nome.toLowerCase().includes(q)) ? q : '';
    maqAberta = m.id; editando = null; renderSenhas();
  }
  if (acao === 'voltar') { maqAberta = null; editando = null; buscaMaq = ''; renderSenhas(); }
  if (acao === 'nova-senha') { editando = { maq: m.id, senha: 'nova' }; renderSenhas(); }
  if (acao === 'editar-senha') { editando = { maq: m.id, senha: b.dataset.senha }; renderSenhas(); }
  if (acao === 'editar-maq') {
    $('maqId').value = m.id; $('maqModelo').value = m.modelo; $('maqSerie').value = m.serie;
    $('formMaquina').hidden = false; $('maqModelo').focus();
  }
  if (acao === 'excluir-senha') {
    const s = m.senhas.find(x => x.id === b.dataset.senha);
    if (!await api.confirmar(`Excluir a senha "${s.nome}" do ${m.modelo} (nº de série ${m.serie})?`)) return;
    // a janela volta ao foco quando a confirmação fecha e a lista é relida da pasta: procura de novo pelo id
    const atual = maquinas.find(x => x.id === m.id);
    if (atual) atual.senhas = atual.senhas.filter(x => x.id !== s.id);
    await salvarSenhas();
  }
  if (acao === 'excluir-maq') {
    if (!await api.confirmar(`Excluir o ${m.modelo} (nº de série ${m.serie}) e as ${m.senhas.length} senha(s) dele?`)) return;
    maquinas = maquinas.filter(x => x.id !== m.id);
    maqAberta = null;
    await salvarSenhas();
  }
});
// clique na notificação de senha abre esta tela; a contagem muda de um dia para o outro
api.onIr(tela => irPara(tela));
setInterval(() => { if (maquinas.length) renderSenhas(); }, 60 * 60 * 1000);

document.querySelectorAll('input[name="tema"]').forEach(r => r.addEventListener('change', () => escolherTema(r.value)));
$('btnTema').addEventListener('click', () => escolherTema(temaEfetivo() === 'claro' ? 'escuro' : 'claro'));

// ---------- sem barra de rolagem: faixa e seta embaixo avisam que há mais conteúdo
{
  const main = document.querySelector('main');
  const ver = () => {
    document.body.classList.toggle('mais-abaixo', main.scrollTop + main.clientHeight < main.scrollHeight - 4);
    document.body.classList.toggle('mais-acima', main.scrollTop > 4);
  };
  main.addEventListener('scroll', ver, { passive: true });
  const ro = new ResizeObserver(ver);   // as telas mudam de tamanho quando o conteúdo muda
  ro.observe(main);
  document.querySelectorAll('.tela').forEach(t => ro.observe(t));
}

// ---------- ligações
document.addEventListener('click', async ev => {
  const t = ev.target.closest('button, input[type="checkbox"]');
  if (!t) return;

  if (t.dataset.tela) irPara(t.dataset.tela);
  if (t.dataset.target) {
    $('quadroTarget').src = '../target/dist/index.html?embutido#/' + t.dataset.target;   // só troca a página (sem recarregar)
    irPara('target', t.dataset.target);
  }
  if (t.dataset.ir) irPara(t.dataset.ir);
  if (t.dataset.abrir) {
    const r = await api.abrir(t.dataset.abrir);
    if (r) toast(r);
  }
  if (t.dataset.backup) api.abrirBackup(t.dataset.backup);
  if (t.dataset.editar !== undefined) abrirEditor(Number(t.dataset.editar));
  if (t.dataset.alternar !== undefined) {
    const r = config.regras[Number(t.dataset.alternar)];
    r.ativa = t.checked;
    await salvarConfig(`Regra “${r.nome}” ${r.ativa ? 'ativada' : 'pausada'}`);
  }
  if (t.dataset.modo) {
    const querTeste = t.dataset.modo === 'teste';
    if (querTeste === !!config.modo_teste) return;
    if (!querTeste && !confirm('Ligar o modo REAL?\n\nA partir de agora o Nexus altera a FATURAMENTO de verdade (sempre com backup antes), sem marcar em amarelo.\n\nConfira antes, na cópia de teste, se os resultados estão certos.')) return;
    config.modo_teste = querTeste;
    await salvarConfig(querTeste ? 'Modo teste ligado' : 'Modo real ligado');
  }
});

$('btnMotor').addEventListener('click', async () => {
  if (status.rodando) await api.parar(); else await api.iniciar();
});

$('btnTestar').addEventListener('click', async () => {
  const b = $('btnTestar');
  b.disabled = true;
  b.textContent = 'Testando...';
  await api.testar();
  b.disabled = false;
  b.textContent = 'Testar e-mail selecionado';
  irPara('atividade');
});

$('btnFerias').addEventListener('click', async () => {
  const de = $('feriasDe').value, ate = $('feriasAte').value;
  if (!de || !ate || ate < de) { toast('Escolha o período: a data "Até" vem depois da "De".'); return; }
  const b = $('btnFerias');
  b.disabled = true;
  b.textContent = 'Relendo os e-mails...';
  try { await api.ferias(de, ate); }
  catch (e) { toast(e.message); }
  b.disabled = false;
  b.textContent = 'Recuperar período';
  irPara('atividade');
});

$('btnNovaRegra').addEventListener('click', () => abrirEditor(-1));

// o Nexus não vem mais com regras: elas passam de um computador para outro por arquivo
$('btnExportarRegras').addEventListener('click', async () => {
  const r = await api.exportarRegras();
  if (r?.erro) toast('Não foi possível exportar: ' + r.erro);
  else if (r?.caminho) toast(`${(config?.regras || []).length} regra(s) exportada(s) para ${r.caminho}`);
});
$('btnImportarRegras').addEventListener('click', async () => {
  const r = await api.importarRegras();
  if (!r) return;
  if (r.erro) return toast('Não foi possível importar: ' + r.erro);
  const nomes = r.regras.map(x => '• ' + x.nome).join('\n');
  if (!confirm(`Trocar as regras deste computador pelas do arquivo?\n\n${nomes}\n\nAs regras atuais serão substituídas (exporte antes se quiser guardar).`)) return;
  config.regras = r.regras;
  if (r.contas) config.contas = r.contas;
  await salvarConfig(`${r.regras.length} regra(s) importada(s)`);
});

for (const id of ['btnAtualizar', 'btnAtualizarInicio', 'btnAtualizarConfig']) $(id).addEventListener('click', () => {
  $(id).disabled = true;
  $(id).textContent = 'Atualizando...';
  api.atualizar();
});

$('dlgSalvar').addEventListener('click', async () => {
  let regra;
  try { regra = JSON.parse($('dlgTexto').value); } catch (e) { $('dlgErro').textContent = 'JSON inválido: ' + e.message; return; }
  const erro = validarRegra(regra);
  if (erro) { $('dlgErro').textContent = erro; return; }
  if (regraEditando >= 0) config.regras[regraEditando] = regra; else config.regras.push(regra);
  $('dlgRegra').close();
  await salvarConfig('Regra salva');
});

$('dlgExcluir').addEventListener('click', async () => {
  const r = config.regras[regraEditando];
  if (!confirm(`Excluir a regra “${r.nome}”?`)) return;
  config.regras.splice(regraEditando, 1);
  $('dlgRegra').close();
  await salvarConfig('Regra excluída');
});

$('btnEscolher').addEventListener('click', async () => {
  const p = await api.escolherPlanilha();
  if (p) $('cfgCaminho').value = p;
});

$('btnSalvarConfig').addEventListener('click', async () => {
  lerFormConfig();
  await salvarConfig('Configurações salvas');
  await checarPlanilha();
});

// ---------- módulos ocultos (preferência deste computador)
const lerOcultos = () => { try { return JSON.parse(lerLocal('modulosOcultos', '[]')); } catch { return []; } };
const modOculto = k => lerOcultos().includes(k);
const botoesModulo = () => [...document.querySelectorAll('.modulos .modulo')];
const chaveModulo = b => [...b.classList].find(c => c !== 'modulo');
function aplicarModulos() {
  const ocultos = lerOcultos();
  for (const b of botoesModulo()) b.hidden = ocultos.includes(chaveModulo(b));
  $('modulosVazio').hidden = botoesModulo().some(b => !b.hidden);
  $('cfgModulos').innerHTML = botoesModulo().map(b => {
    const k = chaveModulo(b);
    return `<label class="opcao-modulo ${k}"><input type="checkbox" value="${k}"${ocultos.includes(k) ? '' : ' checked'}>
      <span class="mini-mod">${b.querySelector('.mod-icone').innerHTML}</span>${esc(b.querySelector('.mod-titulo').textContent)}</label>`;
  }).join('');
}
$('cfgModulos').addEventListener('change', e => {
  const k = e.target.value, ocultos = lerOcultos().filter(x => x !== k);
  if (!e.target.checked) ocultos.push(k);
  gravarLocal('modulosOcultos', JSON.stringify(ocultos));
  aplicarModulos();
  renderHoje();
  toast(e.target.checked ? 'Módulo de volta no Início' : 'Módulo oculto do Início');
});
aplicarModulos();

$('cfgAutostart').addEventListener('change', async e => {
  e.target.checked = await api.setAutostart(e.target.checked);
  toast(e.target.checked ? 'O Nexus vai abrir com o Windows' : 'Não abre mais com o Windows');
});

$('busca').addEventListener('input', renderTudoEventos);
$('filtroNivel').addEventListener('change', renderTudoEventos);

api.onEvento(e => { eventos.push(e); renderTudoEventos(); });
api.onStatus(aplicarStatus);
api.onReset(() => { eventos = []; renderTudoEventos(); });

// ---------- início
(async () => {
  config = await api.lerConfig();
  eventos = await api.eventosHoje();
  aplicarStatus(await api.status());
  preencherConfig();
  renderRegras();
  renderTudoEventos();
  $('cfgAutostart').checked = await api.autostart();
  checarPlanilha();
  checarChaveAgenda();
  consultarAgendaSozinho();
  carregarSenhas();   // números do cartão Senhas no Início e do menu
})();
