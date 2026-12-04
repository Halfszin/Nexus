const { test } = require("node:test")
const assert = require("node:assert/strict")
const { zipSync, unzipSync, strToU8, strFromU8 } = require("fflate")
const { gerarProposta, vendedoresDoModelos, textoDoDocx, abrir, tabelas, filhos, texto } = require("./proposta.cjs")

// modelo sintético com a mesma estrutura das propostas reais (PROPOSTAS.md, 3.2): proposta antiga salva por cima
const p = (t, extra = "") => `<w:p>${extra}<w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`
const link = (t, rid) => `<w:p><w:hyperlink r:id="${rid}"><w:r><w:rPr><w:rStyle w:val="Hyperlink"/><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr><w:t>${t}</w:t></w:r></w:hyperlink></w:p>`
const vazio = "<w:p/>"
const tc = (t, w, span = "") => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span}</w:tcPr><w:p><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t>${t}</w:t></w:r></w:p></w:tc>`
const linha = (a, b, c) => `<w:tr>${tc(a, 1500)}${tc(b, 4000)}${tc(c, 2000)}</w:tr>`
function modelo({ opcionais = false } = {}) {
  const corpo = [
    `<w:p><w:r><w:t>V7 EX LV</w:t></w:r><w:r><w:t>v1.0</w:t></w:r><w:r><w:t>4</w:t></w:r></w:p>`,
    `<w:p><w:r><w:br w:type="page"/><w:t>Proposta 12 - 2025</w:t></w:r></w:p>`,
    p("São Paulo, 10 de março de 2025"),
    vazio, p("A"), p("CLINICA ANTIGA LTDA"), p("CNPJ: 11.111.111/0001-11"), p("A/c Sr. Fulano"), link("antigo@cliente.com.br", "rId9"),
    vazio, p("Prezado,"),
    p("Nesta proposta comercial apresentamos o equipamento Ultrassom HS40 EX CV da Samsung."),
    vazio, vazio, vazio, vazio, p("Atenciosamente,"), vazio,
    p("Vendedor Antigo"), link("vendedor.antigo@exemplo.com.br", "rId10"), p("Fones (11) 0000-0000"),
    p("Configuração do Equipamento"), vazio, vazio,
    `<w:tbl><w:tblPr><w:tblW w:w="7500" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="1500"/><w:gridCol w:w="4000"/><w:gridCol w:w="2000"/></w:tblGrid>` +
      `<w:tr>${tc("V7 EX ANTIGO", 7500, '<w:gridSpan w:val="3"/>')}</w:tr>` +
      linha("USS-ANTIGO", "UNIDADE ANTIGA", "obs") + linha("USP-X", "TRANSDUTOR X", "obs") + linha("USP-Y", "TRANSDUTOR Y", "obs") + `</w:tbl>`,
    p("Valor unitário do Equipamento"), p("R$ 215.,000,00 (duzentos e quinze mil reais)"),
    p("Garantia de 24 (vinte e quatro) meses após a instalação."),
    opcionais ? `<w:tbl><w:tblGrid><w:gridCol w:w="2000"/><w:gridCol w:w="4000"/><w:gridCol w:w="1500"/></w:tblGrid><w:tr>${tc("OPCIONAIS NÃO INCLUSOS NA PROPOSTA", 7500, '<w:gridSpan w:val="3"/>')}</w:tr><w:tr>${tc("USO-OLD", 2000)}${tc("S/W ANTIGO", 4000)}${tc("R$ 1,00", 1500)}</w:tr></w:tbl>` : "",
    `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:left="1134" w:right="1134" w:top="1134" w:bottom="1134"/></w:sectPr>`,
  ].join("")
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${corpo}</w:body></w:document>`
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="mailto:antigo@cliente.com.br" TargetMode="External"/><Relationship Id="rId10" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="mailto:vendedor.antigo@exemplo.com.br" TargetMode="External"/></Relationships>`
  return zipSync({ "word/document.xml": strToU8(doc), "word/_rels/document.xml.rels": strToU8(rels), "[Content_Types].xml": strToU8("<Types/>") })
}

const cfg = {
  data: "04 de dezembro de 2026",
  tratamento: "À",
  cliente: ["CLÍNICA EXEMPLO IMAGEM LTDA", "CNPJ: 12.345.678/0001-90", "A/c Dra. Ana Exemplo", "(11) 91234-5678 / ana@clinicaexemplo.com.br"],
  saudacao: "Prezada,",
  vendedor: ["Ana Vendedora", "ana.vendedora@exemplo.com.br", "Fones (11) 90000-0001"],
  equipamento_carta: "V7 EX LV",
  titulo_tabela: "V7 EX LV",
  itens: [["USS-V7", "V7 4P CW KBD SWE V1.07 BR"], ["USP-CA", "TRANSDUTOR CONVEXO CA1-7SD"], ["USO-KIT", "V7 LV KIT BRA"], ["", "S/W Smart 4D"], ["", "S/W XI STIC"], ["USO-MV", "S/W MV-Flow & LumiFlow Pkg"]],
  valor: "R$ 199.300,00 (cento e noventa e nove mil e trezentos reais)",
}

test("preenche a cópia do modelo como o proposta.py: número some, data, cliente, assinatura, carta e valor", () => {
  const { bytes, avisos } = gerarProposta(modelo(), cfg)
  assert.deepEqual(avisos, [])
  const t = textoDoDocx(bytes)
  assert.ok(!t.some(l => l.startsWith("Proposta 12")), "a linha Proposta NN sai")
  assert.equal(t[1], "", "mas o parágrafo da quebra de página da capa fica")
  assert.ok(t.includes(" São Paulo, 04 de dezembro de 2026"))
  assert.ok(t.includes("À"))
  for (const l of cfg.cliente) assert.ok(t.includes(l), l)
  assert.ok(t.includes("Prezada,"))
  assert.ok(t.includes("Nesta proposta comercial apresentamos o equipamento Ultrassom V7 EX LV da Samsung."))
  assert.ok(t.includes("Ana Vendedora") && t.includes("ana.vendedora@exemplo.com.br") && t.includes("Fones (11) 90000-0001"))
  assert.ok(t.includes(cfg.valor))
  assert.ok(!t.some(l => l.includes("215.,000")))
  // links: o e-mail do cliente e o do vendedor apontam para os novos
  const rels = strFromU8(unzipSync(bytes)["word/_rels/document.xml.rels"])
  assert.match(rels, /mailto:ana@clinicaexemplo\.com\.br/)
  assert.match(rels, /mailto:ana\.vendedora@exemplo\.com\.br/)
})

test("tabela: título, itens, SKU do kit mesclado com os sub-itens, só 2 colunas e largura útil da página", () => {
  const d = abrir(gerarProposta(modelo(), cfg).bytes)
  const tb = tabelas(d)[0]
  const trs = filhos(tb, "w:tr")
  assert.equal(trs.length, 1 + cfg.itens.length)
  assert.equal(texto(trs[0]), "V7 EX LV")
  assert.deepEqual(trs.slice(1).map(tr => filhos(tr, "w:tc").map(texto)), cfg.itens)
  const vm = tr => filhos(tr, "w:tc")[0].getElementsByTagName("w:vMerge")[0]
  assert.equal(vm(trs[3]).getAttribute("w:val"), "restart") // USO-KIT
  assert.ok(vm(trs[4]) && !vm(trs[4]).getAttribute("w:val")) // sub-item continua a mescla
  assert.ok(!vm(trs[6])) // MV-Flow tem SKU próprio
  const cols = filhos(filhos(tb, "w:tblGrid")[0], "w:gridCol").map(c => Number(c.getAttribute("w:w")))
  assert.equal(cols.length, 2)
  assert.ok(cols[0] >= 2200, "SKU não quebra")
  assert.equal(cols[0] + cols[1], 11906 - 1134 - 1134 - 200, "largura útil da página")
  assert.ok(trs.every(tr => tr.getElementsByTagName("w:cantSplit").length), "linha não quebra entre páginas")
})

test("linha de e-mail vira linha sem e-mail: tira o link e a formatação azul", () => {
  const c = { ...cfg, cliente: ["DR. JOÃO EXEMPLO", "CPF: 123.456.789-09", "Rua Exemplo, 100 - Centro", "(11) 91234-5678"] }
  const d = abrir(gerarProposta(modelo(), c).bytes)
  const linhaFone = Array.from(d.body.getElementsByTagName("w:p")).find(p => texto(p) === "(11) 91234-5678")
  assert.equal(linhaFone.getElementsByTagName("w:hyperlink").length, 0)
  assert.equal(linhaFone.getElementsByTagName("w:rStyle").length, 0)
})

test("mais linhas de cliente que o modelo: clona a última e tira linhas vazias da carta", () => {
  const c = { ...cfg, cliente: [...cfg.cliente, "Referência: RFP nº 1234", "Local de entrega: São Paulo – SP"] }
  const antes = textoDoDocx(gerarProposta(modelo(), cfg).bytes).length
  const t = textoDoDocx(gerarProposta(modelo(), c).bytes)
  assert.ok(t.includes("Local de entrega: São Paulo – SP"))
  assert.equal(t.length, antes, "as 2 linhas a mais são compensadas com 2 linhas vazias a menos")
})

test("quantidade, garantia diferenciada, pendências em amarelo e opcionais não inclusos", () => {
  const c = {
    ...cfg, cliente: ["[NOME DO CLIENTE]", "CNPJ/CPF: [preencher]"],
    valor: "Valor unitário: R$ 185.000,00 (cento e oitenta e cinco mil reais) por equipamento",
    linhas_valor: ["Quantidade: 03 (três) unidades V7 EX LV", "Valor total (03 unidades V7 EX LV): R$ 555.000,00 (quinhentos e cinquenta e cinco mil reais)"],
    garantia: "Garantia de 36 (trinta e seis) meses para a unidade base após a data de instalação.",
    opcionais: [["USO-CV", "S/W CrystalVue", 3933]],
  }
  const { bytes, avisos } = gerarProposta(modelo(), c, modelo({ opcionais: true }))
  assert.deepEqual(avisos, [])
  const t = textoDoDocx(bytes)
  const i = t.indexOf(c.valor)
  assert.deepEqual(t.slice(i, i + 3), [c.valor, ...c.linhas_valor])
  assert.ok(t.includes(c.garantia))
  const d = abrir(bytes)
  const pend = Array.from(d.body.getElementsByTagName("w:p")).find(p => texto(p) === "[NOME DO CLIENTE]")
  assert.equal(pend.getElementsByTagName("w:highlight")[0].getAttribute("w:val"), "yellow")
  const op = tabelas(d).pop()
  assert.deepEqual(filhos(op, "w:tr").slice(1).map(tr => filhos(tr, "w:tc").map(texto)), [["USO-CV", "S/W CrystalVue", "R$ 3.933,00"]])
  // sem o modelo dos opcionais: avisa em vez de falhar
  assert.match(gerarProposta(modelo(), c).avisos[0], /opcionais/)
})

test("vendedores do MODELOS.docx: blocos nome / e-mail / telefone", () => {
  const corpo = [p("Assinaturas"), p("Ana Vendedora"), p("ana.vendedora@exemplo.com.br"), p("Fones (11) 90000-0001"), vazio, p("Bruno Vendedor"), p("bruno.vendedor@exemplo.com.br"), p("Fone (91) 90000-0002")].join("")
  const doc = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${corpo}</w:body></w:document>`
  const v = vendedoresDoModelos(zipSync({ "word/document.xml": strToU8(doc) }))
  assert.deepEqual(v, [
    { nome: "Ana Vendedora", email: "ana.vendedora@exemplo.com.br", fone: "Fones (11) 90000-0001" },
    { nome: "Bruno Vendedor", email: "bruno.vendedor@exemplo.com.br", fone: "Fone (91) 90000-0002" },
  ])
})

test("modelo sem a âncora: erro claro (não gera documento errado)", () => {
  const ruim = zipSync({ "word/document.xml": strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p/></w:body></w:document>') })
  assert.throws(() => gerarProposta(ruim, cfg), /não achei no modelo/)
})
