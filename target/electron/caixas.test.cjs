const { test } = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { zipSync, unzipSync } = require("fflate")
const { trocarValor, valorDaCaixa, gravarCaixas, trocarTextoEMF, textoDoEMF } = require("./caixas.cjs")

const bin = n => new Uint8Array(readFileSync(`${__dirname}/fixtures/caixa-${n}.bin`))

test("caixa do template: lê e troca o texto, ajustando os tamanhos", () => {
  const esp = bin("especialidade")
  assert.equal(valorDaCaixa(esp), "Cardiologia")
  const novo = trocarValor(esp, "Imagem Geral")
  assert.equal(valorDaCaixa(novo), "Imagem Geral")
  assert.equal(valorDaCaixa(trocarValor(novo, "Cardiologia")), "Cardiologia")
  // o que vem depois do valor (fonte da caixa) continua igual
  assert.equal(Buffer.from(novo).subarray(-24).toString("latin1"), Buffer.from(esp).subarray(-24).toString("latin1"))

  assert.equal(valorDaCaixa(bin("modelo")), "V8")
  assert.equal(valorDaCaixa(trocarValor(bin("modelo"), "HERA Z20")), "HERA Z20")
  assert.equal(valorDaCaixa(trocarValor(bin("pagamento"), "OUTROS")), "OUTROS")
  assert.equal(valorDaCaixa(trocarValor(bin("pagamento"), "Clínica Particular")), "Clínica Particular") // acento (1 byte)
})

test("grava as caixas dentro do .xlsm pelo nome", () => {
  const txt = s => new TextEncoder().encode(s)
  const xlsm = zipSync({
    "xl/workbook.xml": txt('<workbook><sheets><sheet name="Pedido de Vendas" sheetId="2" r:id="rId3"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": txt('<Relationships><Relationship Id="rId3" Type="x" Target="worksheets/sheet1.xml"/></Relationships>'),
    "xl/worksheets/sheet1.xml": txt('<worksheet><controls><control shapeId="1" r:id="rId9" name="ComboBox9"><controlPr/></control></controls></worksheet>'),
    "xl/worksheets/_rels/sheet1.xml.rels": txt('<Relationships><Relationship Id="rId9" Type="c" Target="../activeX/activeX14.xml"/></Relationships>'),
    "xl/activeX/_rels/activeX14.xml.rels": txt('<Relationships><Relationship Id="rId1" Type="b" Target="activeX14.bin"/></Relationships>'),
    "xl/activeX/activeX14.bin": bin("especialidade"),
  })
  const r = gravarCaixas(xlsm, { ComboBox9: "Imagem Geral", ComboBox99: "x" })
  assert.equal(valorDaCaixa(unzipSync(r.xlsm)["xl/activeX/activeX14.bin"]), "Imagem Geral")
  assert.deepEqual(r.registro.map(c => [c.nome, c.ok]), [["ComboBox9", true], ["ComboBox99", false]])
})

test("script do Excel: UTF-8 com uma única marca BOM (o PowerShell 5 precisa dela para ler os acentos)", () => {
  const b = readFileSync(`${__dirname}/excel-fill.ps1`)
  assert.deepEqual([...b.subarray(0, 3)], [0xef, 0xbb, 0xbf])
  assert.notDeepEqual([...b.subarray(3, 6)], [0xef, 0xbb, 0xbf])
  assert.equal(b.subarray(3, 4).toString(), "#")
})

test("imagem da caixa (EMF): troca o texto que o Excel mostra com as macros desligadas", () => {
  const emf = new Uint8Array(readFileSync(`${__dirname}/fixtures/imagem-especialidade.emf`))
  assert.equal(textoDoEMF(emf), "Cardiologia")
  const novo = trocarTextoEMF(emf, "Imagem Geral")
  assert.equal(textoDoEMF(novo), "Imagem Geral")
  assert.equal(Buffer.from(novo).readUInt32LE(48), novo.length) // tamanho no cabeçalho
  assert.equal(textoDoEMF(trocarTextoEMF(novo, "Clínica Particular")), "Clínica Particular")
  assert.equal(trocarTextoEMF(new Uint8Array(200), "x"), null) // não é EMF
})

test("grava a imagem da caixa só se ela mostra o valor antigo daquela caixa", () => {
  const txt = s => new TextEncoder().encode(s)
  const montar = imagem => zipSync({
    "xl/workbook.xml": txt('<workbook><sheets><sheet name="Pedido de Vendas" sheetId="2" r:id="rId3"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": txt('<Relationships><Relationship Id="rId3" Type="x" Target="worksheets/sheet1.xml"/></Relationships>'),
    "xl/worksheets/sheet1.xml": txt('<worksheet><mc:Choice><control shapeId="1" r:id="rId9" name="ComboBox9"><controlPr linkedCell="M8" r:id="rId10"/></control></mc:Choice><mc:Fallback><control shapeId="1" r:id="rId9" name="ComboBox9"/></mc:Fallback></worksheet>'),
    "xl/worksheets/_rels/sheet1.xml.rels": txt('<Relationships><Relationship Id="rId9" Type="c" Target="../activeX/activeX14.xml"/><Relationship Id="rId10" Type="i" Target="../media/image14.emf"/></Relationships>'),
    "xl/activeX/_rels/activeX14.xml.rels": txt('<Relationships><Relationship Id="rId1" Type="b" Target="activeX14.bin"/></Relationships>'),
    "xl/activeX/activeX14.bin": bin("especialidade"),
    "xl/media/image14.emf": imagem,
  })
  const emf = new Uint8Array(readFileSync(`${__dirname}/fixtures/imagem-especialidade.emf`))
  const r = gravarCaixas(montar(emf), { ComboBox9: "Imagem Geral" })
  assert.equal(textoDoEMF(unzipSync(r.xlsm)["xl/media/image14.emf"]), "Imagem Geral")
  assert.equal(r.registro[0].imagem, "imagem atualizada")
  // imagem de outra caixa (texto diferente do valor antigo): não mexe
  const outra = trocarTextoEMF(emf, "Pessoa Física")
  const r2 = gravarCaixas(montar(outra), { ComboBox9: "Imagem Geral" })
  assert.equal(textoDoEMF(unzipSync(r2.xlsm)["xl/media/image14.emf"]), "Pessoa Física")
})
