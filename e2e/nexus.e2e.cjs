// Testes de ponta a ponta: abre o Nexus de verdade (Electron) e clica nas telas como uma pessoa.
// Rodam no Windows do GitHub antes de gerar o instalador (npm run e2e, depois de npm run target).
// Pegam o tipo de defeito que os testes de função não pegam: excluir que não exclui, copiar que falha, tela que não abre.
const { test, before, after } = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { _electron } = require('playwright-core')

const raiz = path.join(__dirname, '..')
const versao = require('../package.json').version
let app, win
const erros = []

before(async () => {
  // no Linux (teste local) a pasta pessoal vai para uma pasta temporária; no Windows do GitHub a máquina já é nova
  const env = { ...process.env }
  if (process.platform === 'linux') env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-e2e-'))
  app = await _electron.launch({ args: [raiz, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], cwd: raiz, env })
  // confirmações: responde "Excluir" sozinho (a caixa do Windows travaria o teste). Como no Windows, a janela recebe
  // o foco quando a caixa fecha: foi isso que fazia o excluir senha não excluir (0.22.7).
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async w => {
      w.webContents.executeJavaScript("dispatchEvent(new Event('focus'))")
      await new Promise(r => setTimeout(r, 300))
      return { response: 0 }
    }
  })
  win = await app.firstWindow()
  win.on('pageerror', e => erros.push(e.message))
  await win.waitForSelector('.modulo.senhas')
})

after(async () => {
  if (app) await app.evaluate(({ app }) => app.exit(0)).catch(() => {})   // fechar a janela só esconde na bandeja
})

const inicio = () => win.click('.inicio-btn')
const toast = async () => (await win.waitForSelector('#toast.visivel')).textContent()
const pastaSenhas = async () => path.join(await app.evaluate(({ app }) => app.getPath('documents')), 'TARGET', 'Senhas')
const naPasta = async serie => {
  const dir = await pastaSenhas()
  const lidas = fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => n.endsWith('.json')).map(n => JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'))) : []
  return lidas.find(m => m.serie === serie)
}

test('abre no Início com os módulos e o quadro Hoje', async () => {
  assert.ok((await win.$$('.modulos .modulo')).length >= 6)
  await win.waitForSelector('#hojeCartoes > *')
})

test('senhas: cadastra, bloqueia repetida e exclui de verdade (senha e máquina)', async () => {
  const serie = 'E2E-' + Date.now()
  await win.click('.modulo.senhas')
  await win.click('#btnNovaMaquina')
  await win.fill('#maqModelo', 'TESTE E2E')
  await win.fill('#maqSerie', serie)
  await win.click('#formMaquina button[type=submit]')
  const nova = async nome => {
    if (!(await win.$('.form-senha'))) await win.click('[data-acao="nova-senha"]')
    await win.fill('.form-senha input[name=nome]', nome)
    await win.fill('.form-senha input[name=vencimento]', '2030-01-15')
    await win.click('.form-senha button[type=submit]')
    return toast()
  }
  assert.match(await nova('Senha 1'), /adicionada/)
  await win.waitForTimeout(300)
  assert.match(await nova('senha 1 '), /já está registrada/)
  await win.click('.form-senha [data-acao="cancelar"]')
  assert.match(await nova('Senha 2'), /adicionada/)
  await win.waitForTimeout(300)
  assert.deepStrictEqual((await naPasta(serie)).senhas.map(s => s.nome).sort(), ['Senha 1', 'Senha 2'])

  await win.click('.tabela-senhas tr:has-text("Senha 1") [data-acao="excluir-senha"]')
  await win.waitForTimeout(800)
  assert.deepStrictEqual((await naPasta(serie)).senhas.map(s => s.nome), ['Senha 2'], 'a senha excluída continua na pasta')

  await win.click('[data-acao="excluir-maq"]')
  await win.waitForTimeout(800)
  assert.strictEqual(await naPasta(serie), undefined, 'a máquina excluída continua na pasta')
})

test('empréstimos: o quadro do TARGET abre e fala com o Nexus', async () => {
  await inicio()
  await win.click('.modulo.emprestimo')
  const q = await (await win.waitForSelector('#quadroTarget')).contentFrame()
  await q.waitForSelector('h1:has-text("Empréstimos")')
  await q.waitForSelector('text=Novo empréstimo')
})

test('copiar a ficha do pedido grava tabela e texto na área de transferência', async () => {
  const q = await (await win.$('#quadroTarget')).contentFrame()
  await q.evaluate(() => parent.target.copiar({ html: '<table><tr><td>MÁQUINA</td><td>E2E</td></tr></table>', texto: 'MÁQUINA\tE2E' }))
  // Electron 45: a leitura também é por ClipboardItem (readText/readHTML não existem mais)
  const lido = await app.evaluate(async ({ clipboard }) => {
    const [item] = await clipboard.read()
    const ler = async t => { const v = await item.getType(t); return typeof v === 'string' ? v : await v.text() }
    return { texto: await ler('text/plain'), html: await ler('text/html') }
  })
  assert.strictEqual(lido.texto, 'MÁQUINA\tE2E')
  assert.match(lido.html, /<td>E2E<\/td>/)
})

test('Configurações gerais mostram a versão e a seção Atualização', async () => {
  await inicio()
  await win.click('.inicio-acoes [data-tela="geral"]')
  assert.strictEqual(await win.textContent('#atuInstalada'), 'v' + versao)
  assert.ok((await win.textContent('#atuEstado')).length > 0)
})

test('nenhum erro de JavaScript nas telas', () => {
  assert.deepStrictEqual(erros, [])
})
