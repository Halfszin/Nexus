// TARGET dentro do Nexus: validar pedido, empréstimos, novo pedido (TANGO) e CEP.
// Veio do electron/main.cjs do TARGET; a janela, a bandeja e a atualização são as do Nexus.
// Os canais do IPC começam com "target:" para não misturar com os do Nexus.
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, ClipboardItem } = require("electron")
const path = require("node:path")
const fs = require("node:fs/promises")
const fsSync = require("node:fs")
const { execFile } = require("node:child_process")
const { gravarCaixas } = require("./caixas.cjs")
const { armazem, caminhoNF } = require("./dados.cjs")

// ajustes deste computador (tema, módulos, pasta compartilhada): %APPDATA%\Nexus\target
const DADOS = () => path.join(app.getPath("userData"), "target")

// Quem já usava o TARGET instalado: traz os ajustes dele (pasta compartilhada, template, LP) uma vez.
// Os empréstimos e as NFs já estão em Documentos\TARGET (ou na pasta compartilhada) e continuam lá.
function migrarDoTarget() {
  const antigo = path.join(app.getPath("appData"), "TARGET")
  for (const n of ["ajustes.json", "catalogo.json", "lp.json"]) {
    const de = path.join(antigo, n), para = path.join(DADOS(), n)
    try {
      if (fsSync.existsSync(de) && !fsSync.existsSync(para)) {
        fsSync.mkdirSync(DADOS(), { recursive: true })
        fsSync.copyFileSync(de, para)
      }
    } catch { /* sem acesso: começa do zero, nada se perde no TARGET antigo */ }
  }
}

// Dados de clientes ficam em Documentos/TARGET, nunca dentro da instalação (manual, item 11).
const pasta = (...p) => path.join(app.getPath("documents"), "TARGET", ...p)
const ajustes = () => path.join(DADOS(), "ajustes.json")

async function lerJSON(arquivo, padrao) {
  try {
    return JSON.parse(await fs.readFile(arquivo, "utf8"))
  } catch (e) {
    if (e.code === "ENOENT") return padrao
    throw e // JSON corrompido: não sobrescrever com vazio
  }
}

async function gravarJSON(arquivo, dados) {
  await fs.mkdir(path.dirname(arquivo), { recursive: true })
  const tmp = `${arquivo}.tmp`
  await fs.writeFile(tmp, JSON.stringify(dados, null, 2), "utf8")
  await fs.rename(tmp, arquivo) // troca atômica: não perde o arquivo se faltar energia no meio
}

const ts = () => new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(/:/g, "").slice(0, 15)

// CEP: Busca CEP dos Correios e, se ele não achar ou estiver fora do ar, a API do ViaCEP (viacep.com.br).
async function buscarCEP(cep) {
  const d = String(cep).replace(/\D/g, "")
  if (d.length !== 8) return { ok: false, erro: "CEP deve ter 8 dígitos" }
  let correios = "fora do ar"
  try {
    const r = await fetch("https://buscacepinter.correios.com.br/app/endereco/carrega-cep-endereco.php", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: "https://buscacepinter.correios.com.br/app/endereco/index.php" },
      body: `pesquisa=${d}&tipoCEP=ALL`,
      signal: AbortSignal.timeout(10000),
    })
    const j = await r.json()
    const x = j?.dados?.[0]
    if (j?.erro === false && x) {
      return { ok: true, fonte: "Correios", endereco: String(x.logradouroDNEC || "").split(" - ")[0], bairro: x.bairro || "", cidade: x.localidade || "", uf: x.uf || "" }
    }
    if (j?.erro === false || j?.total === 0) correios = "não encontrou"
  } catch {
    /* Correios fora do ar: tenta o ViaCEP */
  }
  try {
    const r = await fetch(`https://viacep.com.br/ws/${d}/json/`, { signal: AbortSignal.timeout(10000) })
    const x = await r.json()
    // semDados: os Correios responderam que não têm o CEP (o pedido não segue, mesmo que o ViaCEP tenha)
    const semDados = correios === "não encontrou"
    if (x.erro) return { ok: false, semDados, erro: "CEP não encontrado nos Correios nem no ViaCEP" }
    return { ok: true, semDados, fonte: `ViaCEP (Correios ${correios})`, endereco: x.logradouro || "", bairro: x.bairro || "", cidade: x.localidade || "", uf: x.uf || "" }
  } catch {
    const semDados = correios === "não encontrou"
    return { ok: false, semDados, erro: semDados ? "CEP não encontrado nos Correios (ViaCEP sem resposta)" : "Sem conexão com os Correios nem com o ViaCEP" }
  }
}

const existe = f => fs.access(f).then(() => true, () => false)

// Preenche uma cópia do TANGO no Excel nativo (eventos e macros desligados), grava o texto das caixas de seleção
// direto no .xlsm (o Excel não atualiza as caixas sem macros) e exporta o PDF do arquivo pronto.
const powershell = job =>
  new Promise(resolve => {
    const script = path.join(__dirname, "excel-fill.ps1").replace("app.asar", "app.asar.unpacked")
    execFile("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-Job", job], { timeout: 180000 }, (err, out, stderr) =>
      resolve(err ? { ok: false, erro: (stderr || err.message).trim() } : { ok: true, out: out.trim() }),
    )
  })

async function gerar(_e, { base, celulas, total, controles, caixas = {}, versao, secoes = null }) {
  if (process.platform !== "win32") return { ok: false, erro: "Gerar exige o Excel no Windows." }
  // o template da pasta comum (o mesmo para todos); senão o escolhido neste computador
  const comum = await Promise.all(["xlsm", "xlsx"].map(async x => path.join(await raiz(), "Planilhas", `template.${x}`)))
  const template = (await Promise.all(comum.map(async f => ((await existe(f)) ? f : null)))).find(Boolean) ?? (await lerJSON(ajustes(), {})).template
  if (!template) return { ok: false, erro: "Escolha o template TANGO em Configurações → Planilhas de referência." }
  // pedidos vão para Downloads; se o nome já existe, ganha " (2)", " (3)"…: nada é sobrescrito
  const dir = app.getPath("downloads")
  let nome = base
  for (let n = 2; (await existe(path.join(dir, `${nome}.xlsm`))) || (await existe(path.join(dir, `${nome}.pdf`))); n++) nome = `${base} (${n})`
  const xlsm = path.join(dir, `${nome}.xlsm`)
  const pdf = path.join(dir, `${nome}.pdf`)
  const job = path.join(app.getPath("temp"), `target-job-${Date.now()}.json`)
  const log = pasta("logs", `geracao-${ts()}.log`) // o que foi gravado em cada caixa de seleção
  const registro = [`Nexus - ${xlsm}`]
  const fim = async r => {
    await fs.rm(job, { force: true })
    registro.push(r.ok ? "resultado: gerado" : `resultado: falhou - ${r.erro}`)
    await fs.mkdir(path.dirname(log), { recursive: true }).then(() => fs.writeFile(log, registro.join("\r\n"), "utf8")).catch(() => {})
    return { ...r, pasta: dir, log }
  }

  // 1. células (Excel)
  await gravarJSON(job, { modo: "preencher", template, xlsm, pdf, celulas, total, controles, versao, secoes })
  const r1 = await powershell(job)
  if (!r1.ok) return fim(r1)

  // 2. caixas de seleção: o mesmo texto da célula embaixo de cada uma, e as caixas sem célula (Pessoa Física)
  let avisos = []
  try {
    const textos = { ...JSON.parse(r1.out.split(/\r?\n/).pop() || "{}"), ...caixas }
    const r = gravarCaixas(new Uint8Array(await fs.readFile(xlsm)), textos)
    await fs.writeFile(xlsm, r.xlsm)
    for (const c of r.registro) registro.push(c.ok ? `${c.nome}: '${c.antes}' -> '${c.depois}' (${c.imagem})` : `${c.nome}: NÃO gravada (${c.motivo})`)
    avisos = r.registro.filter(c => !c.ok).map(c => `a caixa ${c.nome} não pôde ser gravada (${c.motivo}): confira no Excel`)
  } catch (e) {
    avisos.push(`as caixas de seleção não puderam ser gravadas (${e.message}): confira no Excel`)
    registro.push(`caixas: ERRO - ${e.message}`)
  }

  // 3. PDF do arquivo pronto (Excel, só leitura)
  await gravarJSON(job, { modo: "pdf", xlsm, pdf, versao })
  const r3 = await powershell(job)
  if (!r3.ok) return fim({ ok: false, erro: `o Excel foi salvo em ${xlsm}, mas o PDF falhou: ${r3.erro}` })
  return fim({ ok: true, xlsm, pdf, avisos: avisos.join("\n") })
}

// OCR de imagens (PNG/JPEG) offline, em português; o motor é criado uma vez e reaproveitado.
let ocrWorker
async function ocr(_e, imagem) {
  if (!ocrWorker) {
    const { createWorker } = require("tesseract.js")
    // no Electron o tesseract trava ao carregar o idioma do pacote; com o arquivo já no cache ele lê direto do disco
    const cache = path.join(DADOS(), "ocr")
    const destino = path.join(cache, "por.traineddata")
    if (!(await fs.stat(destino).catch(() => null))) {
      const gz = path.join(path.dirname(require.resolve("@tesseract.js-data/por")), "4.0.0", "por.traineddata.gz").replace("app.asar", "app.asar.unpacked")
      await fs.mkdir(cache, { recursive: true })
      await fs.writeFile(`${destino}.tmp`, require("node:zlib").gunzipSync(await fs.readFile(gz)))
      await fs.rename(`${destino}.tmp`, destino)
    }
    ocrWorker = createWorker("por", 1, { cachePath: cache })
    ocrWorker.catch(() => (ocrWorker = undefined)) // falhou: tenta de novo na próxima imagem
  }
  const { data } = await (await ocrWorker).recognize(Buffer.from(imagem))
  return data.text
}

ipcMain.handle("target:cep", (_e, cep) => buscarCEP(cep))
ipcMain.handle("target:ocr", ocr)
// Pasta de dados da equipe: a compartilhada (OneDrive, SharePoint, Google Drive), se escolhida; senão Documentos\TARGET.
// Ficam nela empréstimos, NFs, planilhas de referência e vendedores. Tema, módulos, rascunhos e registros ficam no computador.
const raiz = async () => (await lerJSON(ajustes(), {})).pastaCompartilhada || pasta()
let arm = null
const emprestimos = async () => {
  const r = await raiz()
  if (arm?.raiz !== r) arm = { raiz: r, ...armazem(r) }
  return arm
}
const config = async () => path.join(await raiz(), "config.json") // vendedores autorizados, iguais para todos

ipcMain.handle("target:ajustes:ler", async () => {
  const local = await lerJSON(ajustes(), {})
  const comum = await lerJSON(await config(), {})
  return { ...local, vendedores: comum.vendedores ?? local.vendedores, listaVendedores: comum.listaVendedores ?? local.listaVendedores, escola: comum.escola, aprovador: comum.aprovador }
})
ipcMain.handle("target:ajustes:gravar", async (_e, patch) => {
  const { vendedores, listaVendedores, escola, aprovador, ...resto } = patch // vendedores (e a escola parceira) são da equipe: vão para a pasta comum
  if (vendedores || listaVendedores || escola || aprovador !== undefined) {
    const comum = await lerJSON(await config(), {})
    await gravarJSON(await config(), { ...comum, ...(vendedores && { vendedores }), ...(listaVendedores && { listaVendedores }), ...(escola && { escola }), ...(aprovador !== undefined && { aprovador }) })
  }
  const novo = { ...(await lerJSON(ajustes(), {})), ...resto }
  await gravarJSON(ajustes(), novo)
  const comum = await lerJSON(await config(), {})
  return { ...novo, vendedores: comum.vendedores ?? novo.vendedores, listaVendedores: comum.listaVendedores ?? novo.listaVendedores, escola: comum.escola, aprovador: comum.aprovador }
})
ipcMain.handle("target:emprestimos:ler", async () => (await emprestimos()).ler())
ipcMain.handle("target:emprestimos:gravar", async (_e, lista) => (await emprestimos()).gravar(lista))
ipcMain.handle("target:emprestimos:excluir", async (_e, id) => (await emprestimos()).excluir(id))
// NF anexada ao empréstimo: uma cópia na pasta de dados (NFs/), aberta no visualizador do sistema
ipcMain.handle("target:nf:guardar", async (_e, id, nome, bytes) => {
  const rel = `NFs/${String(id).replace(/[^\w-]/g, "")}${path.extname(nome).toLowerCase().replace(/[^.\w]/g, "")}`
  const arq = path.join(await raiz(), rel)
  await fs.mkdir(path.dirname(arq), { recursive: true })
  await fs.writeFile(arq, Buffer.from(bytes))
  return rel // relativo: cada computador tem a pasta num caminho diferente
})
ipcMain.handle("target:nf:abrir", async (_e, arq) => {
  const alvo = caminhoNF(await raiz(), arq)
  if (!alvo) return "arquivo fora da pasta de NFs"
  return (await existe(alvo)) ? shell.openPath(alvo) : "a nota ainda não está nesta pasta (a sincronização pode não ter terminado)"
})
ipcMain.handle("target:nf:apagar", async (_e, arq) => {
  const alvo = caminhoNF(await raiz(), arq)
  if (alvo) await fs.rm(alvo, { force: true })
})

// escolher a pasta compartilhada e, se quiser, levar para ela o que já existe neste computador (sem sobrescrever nada)
ipcMain.handle("target:pasta:escolher", async e => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: "Pasta da equipe (OneDrive, SharePoint ou Google Drive)",
    properties: ["openDirectory", "createDirectory"],
  })
  focar(e)
  return r.canceled ? null : r.filePaths[0]
})
ipcMain.handle("target:pasta:usar", async (_e, destino, levar) => {
  if (destino) {
    const teste = path.join(destino, `.target-teste-${process.pid}`)
    try {
      await fs.writeFile(teste, "ok")
      await fs.rm(teste)
    } catch (err) {
      return { ok: false, erro: `não foi possível gravar na pasta: ${err.message}` }
    }
  }
  const origem = await raiz()
  let copiados = 0
  if (destino && levar && path.resolve(destino) !== path.resolve(origem)) {
    await armazem(origem).ler() // converte a lista antiga, se houver
    const copiar = async (de, para) => {
      for (const n of await fs.readdir(de).catch(() => [])) {
        const a = path.join(de, n), b = path.join(para, n)
        if ((await fs.stat(a)).isDirectory()) await copiar(a, b)
        else if (!(await existe(b))) {
          await fs.mkdir(para, { recursive: true })
          await fs.copyFile(a, b)
          copiados++
        }
      }
    }
    for (const d of ["Emprestimos", "NFs", "Planilhas", "Senhas"]) await copiar(path.join(origem, d), path.join(destino, d))
    // vendedores: junta a lista deste computador com a que já está na pasta (ninguém some da lista)
    const daqui = { ...(await lerJSON(ajustes(), {})), ...(await lerJSON(path.join(origem, "config.json"), {})) }
    const comum = await lerJSON(path.join(destino, "config.json"), {})
    const junta = k => [...new Set([...(comum[k] ?? []), ...(daqui[k] ?? [])])]
    const novo = { ...comum, vendedores: junta("vendedores"), ...((comum.listaVendedores || daqui.listaVendedores) && { listaVendedores: junta("listaVendedores") }) }
    await gravarJSON(path.join(destino, "config.json"), novo)
  }
  await gravarJSON(ajustes(), { ...(await lerJSON(ajustes(), {})), pastaCompartilhada: destino || undefined })
  arm = null
  return { ok: true, copiados }
})
// planilhas de referência (template de pedido e LP): o usuário escolhe, o renderer confere, e só então guardamos uma cópia
ipcMain.handle("target:planilha:escolher", async (_e, tipo) => {
  const r = await dialog.showOpenDialog({
    title: tipo === "lp" ? "Lista de preços (LP)" : "Template de pedido",
    filters: [{ name: "Excel", extensions: tipo === "lp" ? ["xlsx", "xlsm"] : ["xlsm", "xlsx"] }],
    properties: ["openFile"],
  })
  if (r.canceled) return null
  return { nome: path.basename(r.filePaths[0]), bytes: new Uint8Array(await fs.readFile(r.filePaths[0])) }
})
ipcMain.handle("target:planilha:guardar", async (_e, tipo, nome, bytes) => {
  const arq = path.join(await raiz(), "Planilhas", `${tipo === "lp" ? "lp" : "template"}${path.extname(nome).toLowerCase().replace(/[^.\w]/g, "")}`)
  await fs.mkdir(path.dirname(arq), { recursive: true })
  await fs.writeFile(arq, Buffer.from(bytes))
  return arq
})
// catálogo e LP lidos das planilhas: na pasta comum (todos usam a mesma versão); a cópia antiga do computador vale de reserva
const dados = async nome => path.join(await raiz(), "Planilhas", `${nome === "lp" ? "lp" : "catalogo"}.json`)
// a planilha que o usuário já escolheu (cópia na pasta da equipe, ou a escolhida neste computador): o app lê dela
// quando ainda não há a leitura salva. Não procura planilha em nenhum outro lugar.
ipcMain.handle("target:planilha:configurada", async (_e, tipo) => {
  const base = tipo === "lp" ? "lp" : "template"
  const comum = await Promise.all(["xlsm", "xlsx"].map(async x => path.join(await raiz(), "Planilhas", `${base}.${x}`)))
  const escolhida = (await lerJSON(ajustes(), {}).catch(() => ({})))[base]
  for (const f of [...comum, escolhida].filter(Boolean)) if (await existe(f)) return { nome: path.basename(f), bytes: new Uint8Array(await fs.readFile(f)) }
  return null
})
ipcMain.handle("target:dados:ler", async (_e, nome) => (await lerJSON(await dados(nome), null)) ?? lerJSON(path.join(DADOS(), `${nome === "lp" ? "lp" : "catalogo"}.json`), null))
ipcMain.handle("target:dados:gravar", async (_e, nome, valor) => gravarJSON(await dados(nome), valor))
ipcMain.handle("target:rascunho:salvar", async (_e, nome, pedido) => {
  const arq = pasta("Rascunhos", `RASCUNHO - ${nome.replace(/[<>:"/\\|?*]/g, " ")} - ${ts()}.json`)
  await gravarJSON(arq, pedido)
  return arq
})
ipcMain.handle("target:rascunho:abrir", async () => {
  await fs.mkdir(pasta("Rascunhos"), { recursive: true })
  const r = await dialog.showOpenDialog({ defaultPath: pasta("Rascunhos"), filters: [{ name: "Rascunho", extensions: ["json"] }], properties: ["openFile"] })
  return r.canceled ? null : lerJSON(r.filePaths[0], null)
})
// devolve o teclado à janela: no Windows, depois de um diálogo ou do Excel na frente, os campos podem parar de aceitar digitação
const focar = e => {
  const w = BrowserWindow.fromWebContents(e.sender)
  if (!w) return
  if (w.isMinimized()) w.restore()
  w.focus()
  w.webContents.focus()
}
ipcMain.handle("target:gerar", async (e, job) => {
  const r = await gerar(e, job)
  focar(e)
  return r
})
// confirmação e aviso no diálogo nativo (o confirm()/alert() do navegador trava os campos no Windows depois de fechar)
ipcMain.handle("target:confirmar", async (e, mensagem, botao = "OK") => {
  const w = BrowserWindow.fromWebContents(e.sender)
  const r = await dialog.showMessageBox(w, { type: "question", title: "Nexus", message: String(mensagem), buttons: [String(botao), "Cancelar"], defaultId: 1, cancelId: 1, noLink: true })
  focar(e)
  return r.response === 0
})
ipcMain.handle("target:avisar", async (e, mensagem) => {
  await dialog.showMessageBox(BrowserWindow.fromWebContents(e.sender), { type: "warning", title: "Nexus", message: String(mensagem), buttons: ["OK"] })
  focar(e)
})
ipcMain.handle("target:abrir", (_e, p) => shell.openPath(p))
// Electron 45: a área de transferência recebe ClipboardItem (HTML + texto); o formato antigo ({ html, text }) foi recusado
ipcMain.handle("target:copiar", (_e, { html, texto }) => clipboard.write([new ClipboardItem({ "text/html": html, "text/plain": texto })]))


app.commandLine.appendSwitch("lang", "pt-BR") // datas dd/mm/aaaa e textos nativos em português
// ---------- propostas comerciais (PROPOSTAS.md): modelos .docx e MODELOS.docx só são lidos; a saída vai para Downloads
const { gerarProposta, vendedoresDoModelos } = require("./proposta.cjs")
const confProposta = async () => {
  const a = await lerJSON(ajustes(), {})
  const lpComum = (await Promise.all(["xlsx", "xlsm"].map(async x => path.join(await raiz(), "Planilhas", `lp.${x}`)))).find(f => fsSync.existsSync(f))
  return {
    pastaModelos: a.propostaModelos || "",
    vendedores: a.propostaVendedores || (a.propostaModelos ? path.join(a.propostaModelos, "MODELOS.docx") : ""),
    lp: a.propostaLP || lpComum || "",
    saida: a.propostaSaida || app.getPath("downloads"),
  }
}
ipcMain.handle("target:proposta:config", confProposta)
ipcMain.handle("target:proposta:escolher", async (e, tipo) => {
  const pasta = tipo === "modelos" || tipo === "saida"
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: { modelos: "Pasta MODELO DE PROPOSTAS", saida: "Onde salvar as propostas", vendedores: "MODELOS.docx (assinaturas dos vendedores)", lp: "Lista de preços (LP)" }[tipo],
    properties: pasta ? ["openDirectory"] : ["openFile"],
    filters: pasta ? undefined : tipo === "lp" ? [{ name: "Excel", extensions: ["xlsx", "xlsm"] }] : [{ name: "Word", extensions: ["docx"] }],
  })
  focar(e)
  if (r.canceled) return null
  const chave = { modelos: "propostaModelos", saida: "propostaSaida", vendedores: "propostaVendedores", lp: "propostaLP" }[tipo]
  await gravarJSON(ajustes(), { ...(await lerJSON(ajustes(), {})), [chave]: r.filePaths[0] })
  return confProposta()
})
// modelos .docx da pasta (relativos), sem as subpastas de arquivo morto e sem temporários do Word
ipcMain.handle("target:proposta:arquivos", async () => {
  const { pastaModelos } = await confProposta()
  if (!pastaModelos) return []
  const out = []
  const andar = async (dir, rel, nivel) => {
    for (const n of await fs.readdir(dir).catch(() => [])) {
      if (/^~\$/.test(n) || /^(arquivo|antigo|samsung)$/i.test(n)) continue
      const p = path.join(dir, n)
      const st = await fs.stat(p).catch(() => null)
      if (st?.isDirectory() && nivel < 2) await andar(p, rel ? `${rel}/${n}` : n, nivel + 1)
      else if (st?.isFile() && /\.docx$/i.test(n) && !/^MODELOS\.docx$/i.test(n)) out.push(rel ? `${rel}/${n}` : n)
    }
  }
  await andar(pastaModelos, "", 0)
  return out.sort()
})
ipcMain.handle("target:proposta:vendedores", async () => {
  const { vendedores } = await confProposta()
  if (!vendedores || !fsSync.existsSync(vendedores)) return []
  return vendedoresDoModelos(new Uint8Array(await fs.readFile(vendedores)))
})
ipcMain.handle("target:proposta:lp", async () => {
  const { lp } = await confProposta()
  return lp && fsSync.existsSync(lp) ? { nome: path.basename(lp), bytes: new Uint8Array(await fs.readFile(lp)) } : null
})
// dados do CNPJ (BrasilAPI, dados públicos da Receita): razão social, situação, endereço, cidade/UF.
// A BrasilAPI limita consultas por minuto (429): tenta de novo depois de alguns segundos.
ipcMain.handle("target:proposta:cnpj", async (_e, cnpj) => {
  const d = String(cnpj).replace(/\D/g, "")
  for (const espera of [0, 3000, 8000]) {
    if (espera) await new Promise(r => setTimeout(r, espera))
    try {
      // sem User-Agent próprio a BrasilAPI responde 403 (o fetch do Node manda "node")
      const r = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${d}`, { headers: { "User-Agent": "Nexus (consulta de CNPJ)" }, signal: AbortSignal.timeout(10000) })
      if (r.status === 429 || r.status >= 500) continue
      if (!r.ok) return { erro: r.status === 404 ? "CNPJ não encontrado na Receita" : `consulta respondeu ${r.status}` }
      const j = await r.json()
      const cep = String(j.cep || "").replace(/\D/g, "")
      const rua = [j.descricao_tipo_de_logradouro, j.logradouro].filter(Boolean).join(" ")
      const endereco = rua ? [[rua, j.numero].filter(Boolean).join(", ") + (j.complemento ? ` - ${j.complemento}` : ""), j.bairro, `${j.municipio}/${j.uf}`, cep && `CEP ${cep.replace(/^(\d{5})(\d{3})$/, "$1-$2")}`].filter(Boolean).join(", ") : ""
      return { razao: j.razao_social || "", fantasia: j.nome_fantasia || "", cidade: j.municipio || "", uf: j.uf || "", situacao: j.descricao_situacao_cadastral || "", endereco }
    } catch {
      return { erro: "sem conexão com a consulta de CNPJ" }
    }
  }
  return { erro: "a consulta de CNPJ está recebendo muitos pedidos agora; tente de novo em 1 minuto" }
})
const pdfPeloWord = (docx, pdf) =>
  new Promise(resolve => {
    if (process.platform !== "win32") return resolve({ ok: false, erro: "o PDF é gerado pelo Word, no Windows" })
    const script = path.join(__dirname, "docx-pdf.ps1").replace("app.asar", "app.asar.unpacked")
    execFile("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-Docx", docx, "-Pdf", pdf], { timeout: 180000 }, (err, _out, stderr) =>
      resolve(err ? { ok: false, erro: (stderr || err.message).trim() } : { ok: true }))
  })
ipcMain.handle("target:proposta:gerar", async (e, { modelo, cfg, nome }) => {
  const c = await confProposta()
  if (!c.pastaModelos) return { ok: false, erro: "Escolha a pasta dos modelos em Propostas → Configurações." }
  const arqModelo = path.join(c.pastaModelos, modelo)
  if (!path.resolve(arqModelo).startsWith(path.resolve(c.pastaModelos))) return { ok: false, erro: "modelo fora da pasta dos modelos" }
  let r
  try {
    const opc = path.join(c.pastaModelos, "EVO Q10", "Proposta EVO Q10 EX.docx") // a tabela de opcionais vem deste modelo (4.7)
    r = gerarProposta(new Uint8Array(await fs.readFile(arqModelo)), cfg, cfg.opcionais?.length && fsSync.existsSync(opc) ? new Uint8Array(await fs.readFile(opc)) : null)
  } catch (err) {
    return { ok: false, erro: `não foi possível preencher o modelo ${modelo}: ${err.message}` }
  }
  // nada é sobrescrito: se o nome já existe (talvez editado à mão), ganha " (2)", " (3)"…
  let base = nome
  for (let n = 2; (await existe(path.join(c.saida, `${base}.docx`))) || (await existe(path.join(c.saida, `${base}.pdf`))); n++) base = `${nome} (${n})`
  const docx = path.join(c.saida, `${base}.docx`), pdf = path.join(c.saida, `${base}.pdf`)
  await fs.writeFile(docx, Buffer.from(r.bytes))
  const p = await pdfPeloWord(docx, pdf)
  focar(e)
  return { ok: true, docx, pdf: p.ok ? pdf : null, avisos: [...r.avisos, ...(p.ok ? [] : [`o Word foi salvo, mas o PDF não: ${p.erro}`])], pasta: c.saida }
})

// pasta de dados (a da equipe ou Documentos\TARGET) para o Nexus guardar as senhas na subpasta Senhas
const infoPasta = async () => ({ pasta: await raiz(), compartilhada: !!(await lerJSON(ajustes(), {})).pastaCompartilhada })
// Faturamento na pasta da equipe: a cópia da FATURAMENTO (o Nexus de quem tem a planilha atualiza) e a comissão
// paga de cada BO, marcada à mão (um arquivo por BO: duas pessoas marcando BOs diferentes não geram conflito na nuvem).
const pastaFaturamento = async () => path.join(await raiz(), "Faturamento")
const copiaFaturamento = async () => path.join(await pastaFaturamento(), "FATURAMENTO (cópia do Nexus).xlsx")
const ISO = /^\d{4}-\d{2}-\d{2}$/
ipcMain.handle("target:comissoes:ler", async () => {
  const dir = path.join(await pastaFaturamento(), "Comissoes")
  const porBO = {}
  for (const n of (await fs.readdir(dir).catch(() => [])).filter(n => n.endsWith(".json"))) {
    const c = await lerJSON(path.join(dir, n), null).catch(() => null) // arquivo pela metade: ignora
    if (!c?.bo) continue
    // cópia de conflito da nuvem ("BO_1-PC.json"): vale a mais recente
    if (!porBO[c.bo] || (c.atualizadoEm ?? "") > (porBO[c.bo].atualizadoEm ?? "")) porBO[c.bo] = { paga: !!c.paga, data: c.data ?? "", atualizadoEm: c.atualizadoEm }
  }
  return porBO
})
ipcMain.handle("target:comissoes:gravar", async (_e, bo, c) => {
  bo = String(bo ?? "").trim().toUpperCase()
  if (!/^BO_[\w-]+$/.test(bo) || (c?.data && !ISO.test(c.data))) throw new Error("BO ou data inválidos.")
  const reg = { bo, paga: !!c?.paga, data: c?.paga ? c.data || "" : "", atualizadoEm: new Date().toISOString() }
  // desmarcar grava "paga: false" (nunca apaga arquivo em pasta sincronizada)
  await gravarJSON(path.join(await pastaFaturamento(), "Comissoes", `${bo.replace(/[^\w-]/g, "")}.json`), reg)
  return reg
})

module.exports = { migrarDoTarget, infoPasta, copiaFaturamento }
