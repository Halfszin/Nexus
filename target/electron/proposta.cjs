// Propostas comerciais: preenche uma CÓPIA do modelo .docx (o original nunca é alterado), como o proposta.py validado
// com o comercial (PROPOSTAS.md, seções 3 a 5 e 8). O modelo não tem campos: o texto da proposta antiga é achado por
// âncoras ("São Paulo,", "A", "Prezad", "Atenciosamente,", "R$ … (") e trocado, mantendo a formatação: o texto novo
// vai no primeiro w:t do parágrafo e os outros w:t ficam vazios.
const { unzipSync, zipSync, strFromU8, strToU8 } = require("fflate")
const { DOMParser, XMLSerializer } = require("@xmldom/xmldom")

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
const XML_NS = "http://www.w3.org/XML/1998/namespace"
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

const lista = nl => Array.from(nl || [])
const filhos = (el, nome) => lista(el.childNodes).filter(n => n.nodeName === nome)
const desc = (el, nome) => lista(el.getElementsByTagName(nome))
const texto = el => desc(el, "w:t").map(t => t.textContent || "").join("")

function abrir(bytes) {
  const z = unzipSync(bytes)
  const xml = n => new DOMParser().parseFromString(strFromU8(z[n]), "text/xml")
  const doc = xml("word/document.xml")
  const rels = z["word/_rels/document.xml.rels"] ? xml("word/_rels/document.xml.rels") : null
  return { z, doc, rels, body: doc.getElementsByTagName("w:body")[0] }
}
function fechar(d) {
  const s = new XMLSerializer()
  d.z["word/document.xml"] = strToU8(s.serializeToString(d.doc))
  if (d.rels) d.z["word/_rels/document.xml.rels"] = strToU8(s.serializeToString(d.rels))
  return zipSync(d.z)
}

const novo = (doc, nome) => doc.createElementNS(W, nome)
const paragrafos = d => filhos(d.body, "w:p") // como o python-docx: só os do corpo (sem os de dentro de tabelas)
const tabelas = d => filhos(d.body, "w:tbl")
const proximoEl = el => { let n = el.nextSibling; while (n && n.nodeType !== 1) n = n.nextSibling; return n }
const anteriorEl = el => { let n = el.previousSibling; while (n && n.nodeType !== 1) n = n.previousSibling; return n }
const depois = (ref, el) => ref.parentNode.insertBefore(el, ref.nextSibling)
const remover = el => el.parentNode && el.parentNode.removeChild(el)

function setTexto(p, t) {
  const ts = desc(p, "w:t")
  if (!ts.length) {
    const r = novo(p.ownerDocument, "w:r"), tt = novo(p.ownerDocument, "w:t")
    r.appendChild(tt); p.appendChild(r); ts.push(tt)
  }
  ts[0].textContent = t
  ts[0].setAttributeNS(XML_NS, "xml:space", "preserve")
  for (const x of ts.slice(1)) x.textContent = ""
}
const primeiro = (d, pred, nome) => {
  const p = paragrafos(d).find(p => pred(texto(p).trim()))
  if (!p) throw new Error(`não achei no modelo: ${nome}`)
  return p
}
function relAlvo(d, rid, alvo) {
  if (!d.rels || !rid) return
  const r = desc(d.rels, "Relationship").find(x => x.getAttribute("Id") === rid)
  if (r) { r.setAttribute("Target", alvo); r.setAttribute("TargetMode", "External") }
}
const ridDe = h => h.getAttributeNS(REL, "id") || h.getAttribute("r:id")

// ---------- passos (numeração igual à do proposta.py)

// 1. a linha "Proposta NN - NNNN" sai; se tem a quebra de página da capa, só o texto sai
function tirarNumero(d) {
  for (const p of paragrafos(d).slice(0, 40)) {
    const s = texto(p).trim()
    if (!(s.startsWith("Proposta") && s.length < 30)) continue
    const quebra = desc(p, "w:br").some(b => b.getAttribute("w:type") === "page") || desc(p, "w:pageBreakBefore").length
    if (quebra) for (const t of desc(p, "w:t")) t.textContent = ""
    else remover(p)
  }
}

// 3. bloco do cliente: linhas depois de "A"/"À"; linhas a mais clonam a última e tiram linhas vazias da carta
function blocoCliente(d, linhas, compactar = 0) {
  const ps = paragrafos(d)
  const i = ps.findIndex(p => ["A", "À", "Ao"].includes(texto(p).trim()))
  if (i < 0) throw new Error('não achei no modelo: o "A" antes do cliente')
  let cli = []
  for (const p of ps.slice(i + 1, i + 8)) {
    if (texto(p).trim().startsWith("Prezad")) break
    if (texto(p).trim()) cli.push(p)
  }
  cli = cli.slice(0, 4)
  if (!cli.length) throw new Error("não achei no modelo: as linhas do cliente")
  let extras = 0
  while (cli.length < linhas.length) {
    const n = cli[cli.length - 1].cloneNode(true)
    depois(cli[cli.length - 1], n)
    cli.push(n)
    extras++
  }
  extras += compactar
  if (extras) compensar(cli[cli.length - 1], extras)
  cli.forEach((p, k) => setTexto(p, k < linhas.length ? linhas[k] : "")) // linha que sobra fica vazia, não sai
  for (const p of cli) {
    const m = texto(p).match(/[\w.+-]+@[\w-]+\.[\w.]+/)
    for (const h of desc(p, "w:hyperlink")) {
      if (m) relAlvo(d, ridDe(h), "mailto:" + m[0])
      else { // linha sem e-mail: tira o link e mantém o texto
        for (const ch of lista(h.childNodes)) h.parentNode.insertBefore(ch, h)
        remover(h)
      }
    }
    if (!m) tirarEstiloLink(p, cli[0])
  }
  return i
}
// apaga linhas vazias entre o cliente e a assinatura (grupos de 2+ primeiro), para a assinatura não pular de página
function compensar(ultima, extras) {
  const grupos = []
  let atual = [], viuAtenc = false
  for (let el = proximoEl(ultima); el; el = proximoEl(el)) {
    const t = texto(el).trim()
    if (t.startsWith("Atenciosamente")) viuAtenc = true
    else if (viuAtenc && t) break
    const vazio = el.nodeName === "w:p" && !t && !desc(el, "w:drawing").length && !desc(el, "w:sectPr").length
    if (vazio) atual.push(el)
    else if (atual.length) { grupos.push(atual); atual = [] }
  }
  if (atual.length) grupos.push(atual)
  for (let k = 0; k < extras; k++) {
    let cand = grupos.filter(g => g.length >= 2)
    if (!cand.length) cand = grupos.slice(2, -1).filter(g => g.length)
    if (!cand.length) break
    const g = [...cand].reverse().reduce((a, b) => (b.length > a.length ? b : a)) // maior; empate = mais perto da assinatura
    remover(g.pop())
  }
}
function tirarEstiloLink(p, ref) {
  const rPrRef = desc(ref, "w:r").find(r => (texto(r) || "").trim())?.getElementsByTagName("w:rPr")[0]
  for (const r of desc(p, "w:r")) {
    const rPr = filhos(r, "w:rPr")[0]
    const st = rPr && filhos(rPr, "w:rStyle")[0]
    if (!st || !/yperlink/.test(st.getAttribute("w:val") || "")) continue
    if (rPrRef) r.replaceChild(rPrRef.cloneNode(true), rPr)
    else { remover(st); for (const x of [...filhos(rPr, "w:u"), ...filhos(rPr, "w:color")]) remover(x) }
  }
}

// 4. assinatura: 3 linhas depois de "Atenciosamente," (nome, e-mail com mailto, telefone)
function assinatura(d, [nome, email, fone]) {
  const ps = paragrafos(d)
  const j = ps.findIndex(p => texto(p).trim() === "Atenciosamente,")
  if (j < 0) throw new Error('não achei no modelo: "Atenciosamente,"')
  const sig = ps.slice(j + 1, j + 14).filter(p => texto(p).trim() || desc(p, "w:hyperlink").length).slice(0, 3)
  if (sig.length < 3) throw new Error("não achei no modelo: as 3 linhas da assinatura")
  setTexto(sig[0], nome)
  setTexto(sig[1], email)
  for (const h of desc(sig[1], "w:hyperlink")) relAlvo(d, ridDe(h), "mailto:" + email)
  setTexto(sig[2], fone)
}

// 5. trocas de texto (correções do modelo): no run; se o texto está quebrado em vários runs, no parágrafo
function trocar(d, pares) {
  for (const [velho, novoTxt] of pares) {
    for (const p of paragrafos(d)) {
      let achou = false
      for (const t of desc(p, "w:t")) if ((t.textContent || "").includes(velho)) { t.textContent = t.textContent.split(velho).join(novoTxt); achou = true }
      if (!achou && texto(p).includes(velho)) setTexto(p, texto(p).split(velho).join(novoTxt))
    }
  }
}

// a carta cita o equipamento ("Ultrassom HS40 EX CV da Samsung"): modelo salvo por cima de outro cita o errado (4.5)
function cartaEquipamento(d, nome) {
  const p = paragrafos(d).find(p => /Nesta proposta/i.test(texto(p)) && /Ultrassom\s+.+?\s+da\s+Samsung/i.test(texto(p)))
  const velho = p && texto(p).match(/Ultrassom\s+(.+?)\s+da\s+Samsung/i)[1]
  if (velho && velho !== nome) trocar(d, [[`Ultrassom ${velho} da`, `Ultrassom ${nome} da`]])
}

// 6. tabela de configuração (5.5): título, uma linha por item (SKU | descrição), SKU do kit mesclado com os sub-itens,
// só 2 colunas, SKU sem quebrar, largura útil da página e a tabela inteira na mesma página do título
const MIN_SKU = 2200
function tabelaConfig(d, titulo, itens) {
  const t = tabelas(d)[0]
  if (!t) throw new Error("não achei no modelo: a tabela de configuração")
  const linhas = () => filhos(t, "w:tr")
  const celulas = tr => filhos(tr, "w:tc")
  for (const tr of linhas()) for (const tc of celulas(tr)) for (const pr of filhos(tc, "w:tcPr")) for (const v of filhos(pr, "w:vMerge")) remover(v)
  // linha de título = 1ª linha com uma célula só (mesclada); o V4 CV não tem título e os itens começam na 1ª linha
  const H = celulas(linhas()[0]).length === 1 ? 1 : 0
  if (H && titulo) {
    const tc0 = celulas(linhas()[0])[0]
    setTexto(filhos(tc0, "w:p")[0], titulo)
    for (const tc of celulas(linhas()[0]).slice(1)) for (const p of filhos(tc, "w:p")) if (desc(p, "w:t").length) setTexto(p, "")
  }
  if (linhas().length <= H) throw new Error("a tabela de configuração do modelo não tem linha de item")
  const base = linhas()[H] // cópia de uma linha de item comum (nunca da última, que costuma ter outra formatação)
  while (linhas().length - H < itens.length) t.appendChild(base.cloneNode(true))
  for (const tr of linhas().slice(itens.length + H)) remover(tr)
  itens.forEach(([sku, descricao], k) => {
    const cs = celulas(linhas()[k + H])
    for (const c of cs.slice(0, 2)) for (const extra of filhos(c, "w:p").slice(1)) remover(extra)
    setTexto(filhos(cs[0], "w:p")[0], sku)
    setTexto(filhos(cs[1], "w:p")[0], descricao)
    for (const c of cs.slice(2)) for (const p of filhos(c, "w:p")) if (desc(p, "w:t").length) setTexto(p, "")
  })
  // 6.1 mesma fonte em todas as linhas, pela 1ª linha de item
  for (const col of [0, 1]) {
    const ref = desc(celulas(linhas()[H])[col], "w:r").find(r => texto(r).trim())?.getElementsByTagName("w:rPr")[0]
    if (!ref) continue
    for (const tr of linhas().slice(H)) for (const r of desc(celulas(tr)[col], "w:r")) {
      for (const o of filhos(r, "w:rPr")) remover(o)
      r.insertBefore(ref.cloneNode(true), r.firstChild)
    }
  }
  // 6a. SKU do kit mesclado verticalmente com as linhas sem SKU logo abaixo
  const trs = linhas()
  for (let k = 0; k < itens.length;) {
    let j = k + 1
    while (j < itens.length && !itens[j][0]) j++
    if (itens[k][0] && j > k + 1) {
      vmerge(celulas(trs[k + H])[0], "restart")
      for (let m = k + 1; m < j; m++) vmerge(celulas(trs[m + H])[0], null)
    }
    k = j
  }
  // 6b. só SKU e descrição: as outras colunas saem e a largura vai para a descrição
  const grid = filhos(t, "w:tblGrid")[0]
  let cols = grid ? filhos(grid, "w:gridCol") : []
  const larg = el => Number(el.getAttribute("w:w")) || 0
  if (cols.length > 2) {
    cols[1].setAttribute("w:w", String(larg(cols[1]) + cols.slice(2).reduce((s, c) => s + larg(c), 0)))
    for (const c of cols.slice(2)) remover(c)
    for (const tr of linhas()) {
      const tcs = celulas(tr)
      let soma = 0
      for (const tc of tcs.slice(2)) { const w = tcW(tc); if (w) soma += larg(w); remover(tc) }
      const w1 = tcs[1] && tcW(tcs[1])
      if (w1 && soma) w1.setAttribute("w:w", String(larg(w1) + soma))
    }
  }
  // 6c. coluna do SKU com largura mínima (o código não quebra em 2 linhas)
  cols = grid ? filhos(grid, "w:gridCol") : []
  if (cols.length === 2 && larg(cols[0]) < MIN_SKU) {
    const delta = MIN_SKU - larg(cols[0])
    cols[0].setAttribute("w:w", String(MIN_SKU))
    cols[1].setAttribute("w:w", String(larg(cols[1]) - delta))
    for (const tr of linhas()) {
      const tcs = celulas(tr)
      if (tcs.length === 2) tcs.forEach((tc, i) => { const w = tcW(tc); if (w && (w.getAttribute("w:type") || "dxa") === "dxa") w.setAttribute("w:w", cols[i].getAttribute("w:w")) })
    }
  }
  // 6c2. a tabela ocupa a largura útil da página
  const sect = desc(d.body, "w:sectPr").pop()
  const pg = sect && filhos(sect, "w:pgSz")[0], mg = sect && filhos(sect, "w:pgMar")[0]
  if (pg && mg && cols.length === 2) {
    const util = Number(pg.getAttribute("w:w")) - Number(mg.getAttribute("w:left")) - Number(mg.getAttribute("w:right"))
    const tot = larg(cols[0]) + larg(cols[1])
    if (tot < util - 400) {
      const alvo = util - 200
      cols[1].setAttribute("w:w", String(alvo - larg(cols[0])))
      for (const tr of linhas()) {
        const tcs = celulas(tr)
        tcs.forEach((tc, i) => {
          const w = tcW(tc)
          if (!w) return
          w.setAttribute("w:type", "dxa")
          w.setAttribute("w:w", tcs.length === 1 ? String(alvo) : cols[Math.min(i, 1)].getAttribute("w:w"))
        })
      }
      const tw = desc(t, "w:tblW")[0]
      if (tw) { tw.setAttribute("w:type", "dxa"); tw.setAttribute("w:w", String(alvo)) }
    }
  }
  // 6d. a tabela não quebra entre páginas e fica junto do título da seção (no máximo 1 linha vazia entre eles)
  const todas = linhas()
  for (const tr of todas.slice(0, -1)) for (const p of desc(tr, "w:p")) keepNext(p)
  for (const tr of todas) {
    let trPr = filhos(tr, "w:trPr")[0]
    if (!trPr) { trPr = novo(d.doc, "w:trPr"); tr.insertBefore(trPr, filhos(tr, "w:tblPrEx")[0] ? proximoEl(filhos(tr, "w:tblPrEx")[0]) : tr.firstChild) }
    if (!filhos(trPr, "w:cantSplit").length) trPr.insertBefore(novo(d.doc, "w:cantSplit"), trPr.firstChild)
  }
  let vazios = 0
  for (let prev = anteriorEl(t); prev && prev.nodeName === "w:p";) {
    const ant = anteriorEl(prev)
    const tx = texto(prev).trim()
    if (!tx && vazios >= 1) remover(prev)
    else { keepNext(prev); if (tx) break; vazios++ }
    prev = ant
  }
}
const tcW = tc => { const pr = filhos(tc, "w:tcPr")[0]; return pr && filhos(pr, "w:tcW")[0] }
function vmerge(tc, val) {
  let pr = filhos(tc, "w:tcPr")[0]
  if (!pr) { pr = novo(tc.ownerDocument, "w:tcPr"); tc.insertBefore(pr, tc.firstChild) }
  for (const o of filhos(pr, "w:vMerge")) remover(o)
  const el = novo(tc.ownerDocument, "w:vMerge")
  if (val) el.setAttribute("w:val", val)
  // ordem do schema: tcW, gridSpan, hMerge, vMerge, ...
  const antes = lista(pr.childNodes).filter(n => ["w:cnfStyle", "w:tcW", "w:gridSpan", "w:hMerge"].includes(n.nodeName)).pop()
  pr.insertBefore(el, antes ? antes.nextSibling : pr.firstChild)
  if (val) {
    for (const o of filhos(pr, "w:vAlign")) remover(o)
    const va = novo(tc.ownerDocument, "w:vAlign"); va.setAttribute("w:val", "center"); pr.appendChild(va)
  }
}
function keepNext(p) {
  let pPr = filhos(p, "w:pPr")[0]
  if (!pPr) { pPr = novo(p.ownerDocument, "w:pPr"); p.insertBefore(pPr, p.firstChild) }
  if (filhos(pPr, "w:keepNext").length) return
  const st = filhos(pPr, "w:pStyle")[0]
  pPr.insertBefore(novo(p.ownerDocument, "w:keepNext"), st ? st.nextSibling : pPr.firstChild)
}

// 6e/6f. tabelas antigas (ex.: opcionais de outro cliente) e parágrafos que saem
function removerTabelas(d, indices) {
  for (const idx of [...indices].sort((a, b) => b - a)) {
    const tb = tabelas(d)[idx]
    if (!tb) continue
    for (let prev = anteriorEl(tb); prev && prev.nodeName === "w:p" && !texto(prev).trim() && !desc(prev, "w:sectPr").length;) {
      const a = anteriorEl(prev); remover(prev); prev = a
    }
    remover(tb)
  }
}
function removerParagrafos(d, inicios) {
  for (const alvo of inicios) for (const p of paragrafos(d)) if (texto(p).trim().startsWith(alvo)) remover(p)
}

// 6g. "OPCIONAIS NÃO INCLUSOS NA PROPOSTA" no fim (SKU | descrição | valor AVULSO da LP), com a tabela de um modelo que a tem
const brl = v => "R$ " + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function tabelaOpcionais(d, opcionais, modeloOpcionais) {
  const src = abrir(modeloOpcionais)
  const ot = tabelas(src).find(tb => texto(filhos(filhos(tb, "w:tr")[0], "w:tc")[0] || tb).toUpperCase().includes("OPCIONAIS"))
  if (!ot) throw new Error("o modelo escolhido para os opcionais não tem a tabela OPCIONAIS NÃO INCLUSOS")
  const el = d.doc.importNode(ot, true)
  const trs = filhos(el, "w:tr")
  const modelo = trs[1]
  for (const tr of trs.slice(1)) remover(tr)
  for (const [sku, descricao, valor] of opcionais) {
    const nl = modelo.cloneNode(true)
    el.appendChild(nl)
    filhos(nl, "w:tc").forEach((tc, i) => {
      const ts = desc(tc, "w:t")
      if (!ts.length) return
      ts[0].textContent = [sku, descricao, typeof valor === "number" ? brl(valor) : valor][i] ?? ""
      for (const x of ts.slice(1)) x.textContent = ""
    })
  }
  const fim = filhos(d.body, "w:sectPr")[0]
  const esp = novo(d.doc, "w:p")
  if (fim) { d.body.insertBefore(esp, fim); d.body.insertBefore(el, fim) }
  else { d.body.appendChild(esp); d.body.appendChild(el) }
}

// 7. valor: o 1º parágrafo que começa com "R$" e tem "("; com quantidade, linha em negrito + quantidade + total
function valor(d, linhaValor, linhasExtra = []) {
  const vp = primeiro(d, s => s.startsWith("R$") && s.includes("("), "o parágrafo do valor (R$ … (por extenso))")
  setTexto(vp, linhaValor)
  if (!linhasExtra.length) return
  negrito(vp, true)
  let cur = vp
  for (const l of linhasExtra) {
    const n = vp.cloneNode(true)
    depois(cur, n)
    setTexto(n, l)
    negrito(n, false)
    cur = n
  }
}
function negrito(p, sim) {
  for (const r of desc(p, "w:r")) {
    let rPr = filhos(r, "w:rPr")[0]
    if (!rPr) { rPr = novo(p.ownerDocument, "w:rPr"); r.insertBefore(rPr, r.firstChild) }
    for (const b of filhos(rPr, "w:b")) remover(b)
    if (sim) rPr.insertBefore(novo(p.ownerDocument, "w:b"), rPr.firstChild)
    else { const b = novo(p.ownerDocument, "w:b"); b.setAttribute("w:val", "0"); rPr.insertBefore(b, rPr.firstChild) }
  }
}

// tratamento "A" / "À" / "Ao": troca só o run da letra
function tratamento(d, t) {
  const p = paragrafos(d).find(p => ["A", "À", "Ao"].includes(texto(p).trim()))
  if (!p) return
  const tt = desc(p, "w:t").find(x => ["A", "À", "Ao"].includes((x.textContent || "").trim()))
  if (tt) tt.textContent = tt.textContent.replace(/A[oO]?|À/, t)
}

// garantia diferenciada: o parágrafo que começa com "Garantia de" recebe o texto pedido
function garantia(d, txt) {
  const p = paragrafos(d).find(p => /^Garantia de\b/i.test(texto(p).trim()))
  if (!p) return false
  setTexto(p, txt)
  return true
}

// campos a preencher ([...]) em amarelo
function realcarPendentes(d) {
  for (const p of paragrafos(d)) {
    if (!/\[[^\]]+\]/.test(texto(p))) continue
    for (const r of desc(p, "w:r")) {
      if (!texto(r).trim()) continue
      let rPr = filhos(r, "w:rPr")[0]
      if (!rPr) { rPr = novo(p.ownerDocument, "w:rPr"); r.insertBefore(rPr, r.firstChild) }
      for (const h of filhos(rPr, "w:highlight")) remover(h)
      const h = novo(p.ownerDocument, "w:highlight"); h.setAttribute("w:val", "yellow"); rPr.appendChild(h)
    }
  }
}

/**
 * Gera a proposta. cfg: { data, tratamento?, cliente: [linhas], saudacao, vendedor: [nome, email, fone], trocas?,
 * titulo_tabela (null = modelo sem título), itens: [[sku, descricao]], valor, linhas_valor?, garantia?, remover_tabelas?,
 * remover_paragrafos?, opcionais?: [[sku, descricao, valor]], compactar? }; modeloOpcionais: bytes do modelo com a
 * tabela de opcionais (EVO Q10 EX). Devolve { bytes, avisos }.
 */
function gerarProposta(modelo, cfg, modeloOpcionais) {
  const d = abrir(modelo)
  const avisos = []
  tirarNumero(d)
  setTexto(primeiro(d, s => s.startsWith("São Paulo,"), '"São Paulo, <data>"'), " São Paulo, " + cfg.data)
  blocoCliente(d, cfg.cliente, cfg.compactar || 0)
  setTexto(primeiro(d, s => s.startsWith("Prezad"), '"Prezado(a),"'), cfg.saudacao || "Prezado,")
  if (cfg.tratamento) tratamento(d, cfg.tratamento)
  assinatura(d, cfg.vendedor)
  if (cfg.equipamento_carta) cartaEquipamento(d, cfg.equipamento_carta)
  trocar(d, cfg.trocas || [])
  tabelaConfig(d, cfg.titulo_tabela, cfg.itens)
  removerTabelas(d, cfg.remover_tabelas || [])
  removerParagrafos(d, cfg.remover_paragrafos || [])
  if (cfg.opcionais?.length) {
    if (modeloOpcionais) tabelaOpcionais(d, cfg.opcionais, modeloOpcionais)
    else avisos.push("os opcionais não inclusos não entraram: falta o modelo com a tabela de opcionais (EVO Q10 EX)")
  }
  valor(d, cfg.valor, cfg.linhas_valor || [])
  if (cfg.garantia && !garantia(d, cfg.garantia)) avisos.push('a garantia pedida não entrou: o modelo não tem o parágrafo "Garantia de …"')
  realcarPendentes(d)
  return { bytes: fechar(d), avisos }
}

/** Vendedores do MODELOS.docx: blocos de 3 linhas (nome / e-mail / telefone). */
function vendedoresDoModelos(bytes) {
  const d = abrir(bytes)
  const linhas = [...paragrafos(d), ...desc(d.body, "w:tc").flatMap(tc => filhos(tc, "w:p"))].map(p => texto(p).trim()).filter(Boolean)
  const out = []
  linhas.forEach((l, i) => {
    const email = l.match(/^[\w.+-]+@[\w-]+\.[\w.]+$/)
    if (!email || i === 0) return
    const nome = linhas[i - 1], fone = linhas[i + 1] || ""
    if (/fone|\(\d{2}\)/i.test(fone) && !out.some(v => v.email === l)) out.push({ nome, email: l, fone })
  })
  return out
}

/** Texto do documento (para conferir o que saiu e para os testes). */
const textoDoDocx = bytes => { const d = abrir(bytes); return paragrafos(d).map(texto) }

module.exports = { gerarProposta, vendedoresDoModelos, textoDoDocx, abrir, tabelas, filhos, texto }
