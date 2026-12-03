// Grava o valor das caixas de seleção (ActiveX ComboBox do MS Forms) direto no .xlsm gerado.
// Com as macros desligadas o Excel não atualiza essas caixas; o valor que elas mostram fica salvo em
// xl/activeX/activeXN.bin (formato MS-OFORMS, "MorphDataControl"). Só o texto da caixa muda: layout, linhas,
// células e impressão do template ficam como estão.
const { unzipSync, zipSync } = require("fflate")

// ordem e tamanho dos campos do bloco de dados, pelos bits da máscara (MS-OFORMS 2.2.5.2/2.2.5.3)
const CAMPOS = [
  [0, 4], [1, 4], [2, 4], [3, 4], // VariousPropertyBits, BackColor, ForeColor, MaxLength
  [4, 1], [5, 1], [6, 1], [7, 1], // BorderStyle, ScrollBars, DisplayStyle, MousePointer
  [9, 2], [10, 4], [11, 2], [12, 2], [13, 2], [14, 2], [15, 2], // PasswordChar, ListWidth, BoundColumn, TextColumn, ColumnCount, ListRows, cColumnInfo
  [16, 1], [17, 1], [18, 1], [20, 1], [21, 1], // MatchEntry, ListStyle, ShowDropButtonWhen, DropButtonStyle, MultiSelect
  [22, 4, "valor"], [23, 4, "titulo"], [24, 4], [25, 4], [26, 4], [27, 2], [28, 2], [29, 2], // Value, Caption, PicturePosition, BorderColor, SpecialEffect, MouseIcon, Picture, Accelerator
]
const CLSID_COMBOBOX = "301dd28b42ecce119e0d00aa006002f3" // {8BD21D30-EC42-11CE-9E0D-00AA006002F3}
const alinha = (n, a) => Math.ceil(n / a) * a

/** Lê o texto que a caixa mostra. */
function valorDaCaixa(bin) {
  const p = partes(bin)
  return p && Buffer.from(bin.subarray(p.ini, p.ini + p.tam)).toString("latin1")
}

function partes(bin) {
  if (Buffer.from(bin.subarray(0, 16)).toString("hex") !== CLSID_COMBOBOX) return null
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength)
  const base = 16 // depois do CLSID: versão (2), cbMorphData (2), máscara (8)
  const mascara = dv.getUint32(base + 4, true)
  if (dv.getUint32(base + 8, true) & 1) return null // fGroupName: formato não previsto
  let o = 0
  let tamValor = null
  let pos = base + 12
  for (const [bit, tam, nome] of CAMPOS) {
    if (!(mascara & (1 << bit))) continue
    o = alinha(o, tam)
    if (nome === "valor") tamValor = { em: pos + o, v: dv.getUint32(pos + o, true) }
    if (nome === "titulo") return null // caixa com legenda: formato não previsto
    o += tam
  }
  if (!tamValor) return null
  const extra = pos + alinha(o, 4)
  const ini = extra + (mascara & (1 << 8) ? 8 : 0) // Size (largura/altura) vem antes do valor
  return { base, ini, tam: tamValor.v & 0x7fffffff, comprimido: !!(tamValor.v & 0x80000000), emTam: tamValor.em }
}

/** Devolve uma cópia do .bin da caixa mostrando `texto` (null se o formato não for o esperado). */
function trocarValor(bin, texto) {
  const p = partes(bin)
  if (!p || !p.comprimido) return null
  const novo = Buffer.from(texto, "latin1") // o template usa texto de 1 byte por letra (Windows-1252)
  if (novo.toString("latin1") !== texto) return null
  const antes = alinha(p.tam, 4)
  const depois = alinha(novo.length, 4)
  const fimMorph = p.base + 4 + new DataView(bin.buffer, bin.byteOffset).getUint16(p.base + 2, true)
  const out = Buffer.concat([
    Buffer.from(bin.subarray(0, p.ini)),
    Buffer.concat([novo, Buffer.alloc(depois - novo.length)]),
    Buffer.from(bin.subarray(p.ini + antes)),
  ])
  out.writeUInt32LE((novo.length | 0x80000000) >>> 0, p.emTam)
  out.writeUInt16LE(fimMorph - p.base - 4 + depois - antes, p.base + 2)
  return new Uint8Array(out)
}

// Largura das letras na Arial (unidades de 1/1000 da fonte), para espaçar o texto novo na imagem da caixa.
const ARIAL = Object.fromEntries(
  [..." !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~"].map((c, i) => [c, [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
    667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
    556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
  ][i]]),
)
const largura = c => ARIAL[c] ?? ARIAL[c.normalize("NFD")[0]] ?? 556 // letra acentuada: a largura da letra sem acento

/**
 * Imagem da caixa (EMF): o Excel, com as macros desligadas, não liga as caixas e mostra esta imagem pronta, com o
 * texto escrito dentro ("Cardiologia"). Troca esse texto (registro EMR_EXTTEXTOUTW) mantendo fonte, posição e corte;
 * o espaçamento das letras segue a Arial na mesma escala do texto antigo. Devolve null se o formato não for o esperado.
 */
function trocarTextoEMF(emf, texto) {
  const b = Buffer.from(emf)
  if (b.readUInt32LE(0) !== 1 || b.readUInt32LE(40) !== 0x464d4520) return null // cabeçalho EMF (" EMF")
  const partes = []
  let o = 0, trocou = false
  while (o < b.length) {
    const tipo = b.readUInt32LE(o), tam = b.readUInt32LE(o + 4)
    if (!tam || o + tam > b.length) return null
    let reg = b.subarray(o, o + tam)
    const n = tipo === 84 ? reg.readUInt32LE(44) : 0
    if (tipo === 84 && n > 0 && !trocou) {
      const antigo = reg.subarray(reg.readUInt32LE(48), reg.readUInt32LE(48) + 2 * n).toString("utf16le")
      const offDx = reg.readUInt32LE(72)
      let somaDx = 0
      for (let i = 0; i < n; i++) somaDx += reg.readInt32LE(offDx + 4 * i)
      const escala = somaDx / [...antigo].reduce((s, c) => s + largura(c), 0)
      const letras = [...texto]
      const str = Buffer.from(texto, "utf16le")
      const offStr = 76, novoOffDx = offStr + Math.ceil(str.length / 4) * 4
      const novo = Buffer.alloc(novoOffDx + 4 * letras.length)
      reg.copy(novo, 0, 0, 76) // tipo, limites, modo, escala, ponto de referência, opções e retângulo de corte
      str.copy(novo, offStr)
      letras.forEach((c, i) => novo.writeInt32LE(Math.round(largura(c) * escala), novoOffDx + 4 * i))
      novo.writeUInt32LE(novo.length, 4)
      novo.writeUInt32LE(letras.length, 44)
      novo.writeUInt32LE(offStr, 48)
      novo.writeUInt32LE(novoOffDx, 72)
      reg = novo
      trocou = true
    }
    partes.push(reg)
    o += tam
  }
  if (!trocou) return null
  const out = Buffer.concat(partes)
  out.writeUInt32LE(out.length, 48) // nBytes do cabeçalho
  return new Uint8Array(out)
}

/** Texto escrito na imagem da caixa (EMF), ou null. */
function textoDoEMF(emf) {
  const b = Buffer.from(emf)
  for (let o = 0; o < b.length; ) {
    const tipo = b.readUInt32LE(o), tam = b.readUInt32LE(o + 4)
    if (!tam) break
    if (tipo === 84 && b.readUInt32LE(o + 44) > 0) return b.subarray(o + b.readUInt32LE(o + 48), o + b.readUInt32LE(o + 48) + 2 * b.readUInt32LE(o + 44)).toString("utf16le")
    o += tam
  }
  return null
}

/** Caixa (nome) → caminho do .bin dentro do .xlsm, pela planilha "Pedido de Vendas". */
function mapaDasCaixas(arquivos, planilha = "Pedido de Vendas") {
  const txt = n => arquivos[n] && Buffer.from(arquivos[n]).toString("utf8")
  const relDe = (xml, id) => xml.match(new RegExp(`<Relationship[^>]*Id="${id}"[^>]*Target="([^"]+)"`))?.[1] ?? xml.match(new RegExp(`<Relationship[^>]*Target="([^"]+)"[^>]*Id="${id}"`))?.[1]
  const wb = txt("xl/workbook.xml")
  const idAba = wb.match(new RegExp(`<sheet [^>]*name="${planilha}"[^>]*r:id="(rId\\d+)"`))?.[1]
  const aba = "xl/" + relDe(txt("xl/_rels/workbook.xml.rels"), idAba).replace(/^\/?xl\//, "")
  const relsAba = txt(aba.replace(/worksheets\//, "worksheets/_rels/") + ".rels")
  const out = {}
  const imagens = {} // caixa → imagens EMF que o Excel mostra no lugar dela
  const xmlAba = txt(aba)
  // só o <control …> com conteúdo (o da versão nova); o <control …/> da cópia de reserva (mc:Fallback) não tem a imagem dele
  for (const m of xmlAba.matchAll(/<control [^>]*r:id="(rId\d+)"[^>]*name="([^"]+)"[^>]*?(?<!\/)>/g)) {
    const ax = "xl/" + relDe(relsAba, m[1]).replace(/^\.\.\//, "")
    const relsAx = txt(ax.replace(/activeX\//, "activeX/_rels/") + ".rels")
    const bin = relsAx && relDe(relsAx, "rId1")
    if (bin) out[m[2]] = "xl/activeX/" + bin.split("/").pop()
    // a imagem do controlPr (logo depois do <control …> com esse nome)
    const depois = xmlAba.slice(m.index, m.index + 600).match(/<controlPr[^>]*r:id="(rId\d+)"/)
    const img = depois && relDe(relsAba, depois[1])
    if (img) (imagens[m[2]] ??= new Set()).add("xl/" + img.replace(/^\.\.\//, ""))
  }
  // a mesma caixa no desenho antigo (VML): <v:shape id="ComboBox9"> … o:relid="rIdN"
  const vml = relsAba.match(/Target="\.\.\/drawings\/(vmlDrawing\d+\.vml)"/)?.[1]
  const xmlVml = vml && txt(`xl/drawings/${vml}`)
  const relsVml = vml && txt(`xl/drawings/_rels/${vml}.rels`)
  if (xmlVml && relsVml)
    for (const m of xmlVml.matchAll(/<v:shape id="([^"]+)"[\s\S]*?o:relid="(rId\d+)"/g)) {
      const img = relDe(relsVml, m[2])
      if (img) (imagens[m[1]] ??= new Set()).add("xl/" + img.replace(/^\.\.\//, ""))
    }
  Object.defineProperty(out, "imagens", { value: imagens }) // não aparece ao listar as caixas
  return out
}

/**
 * Grava os valores nas caixas do .xlsm (bytes) e devolve o arquivo novo e o que foi feito em cada caixa.
 * `valores`: { ComboBox9: "Imagem Geral", ... }.
 */
function gravarCaixas(xlsm, valores) {
  const arquivos = unzipSync(xlsm)
  const mapa = mapaDasCaixas(arquivos)
  const registro = []
  for (const [nome, texto] of Object.entries(valores)) {
    const caminho = mapa[nome]
    if (!caminho || !arquivos[caminho]) {
      registro.push({ nome, ok: false, motivo: "caixa não encontrada no arquivo" })
      continue
    }
    const antes = valorDaCaixa(arquivos[caminho])
    const novo = trocarValor(arquivos[caminho], String(texto))
    if (!novo) {
      registro.push({ nome, ok: false, antes, motivo: "formato da caixa não reconhecido" })
      continue
    }
    arquivos[caminho] = novo
    // a imagem que o Excel mostra com as macros desligadas: o mesmo texto
    let imagem = "sem imagem"
    for (const img of mapa.imagens[nome] ?? []) {
      // trava: só reescreve a imagem que mostra o valor antigo desta caixa
      if (!arquivos[img] || !img.endsWith(".emf") || textoDoEMF(arquivos[img]) !== antes) continue
      const emf = trocarTextoEMF(arquivos[img], String(texto))
      if (emf) (arquivos[img] = emf), (imagem = "imagem atualizada")
      else imagem = "imagem não reconhecida"
    }
    registro.push({ nome, ok: imagem !== "imagem não reconhecida", antes, depois: valorDaCaixa(novo), imagem, motivo: imagem === "imagem não reconhecida" ? "a imagem da caixa não pôde ser atualizada" : undefined })
  }
  return { xlsm: zipSync(arquivos, { level: 6 }), registro }
}

module.exports = { gravarCaixas, trocarValor, valorDaCaixa, mapaDasCaixas, trocarTextoEMF, textoDoEMF }
