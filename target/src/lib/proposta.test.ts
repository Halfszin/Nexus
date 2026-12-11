import { test } from "node:test"
import assert from "node:assert/strict"
import {
  extenso, valorComExtenso, lerValor, codigoTransdutor, telefone, lerPedidoProposta, garantiaDoPedido, tratamentoESaudacao, linhasCliente,
  nomeArquivoProposta, escolherModelo, dadosReceita, itensPadrao, acharItem, acharEquipamento, qtdExtenso, type AbaLP,
} from "./proposta.ts"

test("valor por extenso como nas propostas", () => {
  assert.equal(extenso(199300), "cento e noventa e nove mil e trezentos reais")
  assert.equal(extenso(190750), "cento e noventa mil, setecentos e cinquenta reais")
  assert.equal(extenso(168800), "cento e sessenta e oito mil e oitocentos reais")
  assert.equal(extenso(185000), "cento e oitenta e cinco mil reais")
  assert.equal(extenso(555000), "quinhentos e cinquenta e cinco mil reais")
  assert.equal(extenso(3933), "três mil, novecentos e trinta e três reais")
  assert.equal(extenso(2000000), "dois milhões de reais")
  assert.equal(extenso(1100000), "um milhão e cem mil reais")
  assert.equal(valorComExtenso(258000), "R$ 258.000,00 (duzentos e cinquenta e oito mil reais)")
  assert.equal(qtdExtenso(3), "03 (três)")
})

test("valor do pedido em todos os formatos que já apareceram", () => {
  assert.equal(lerValor("Valor R$ 258.000,00."), 258000)
  assert.equal(lerValor("R$ 260mil"), 260000)
  assert.equal(lerValor("130k"), 130000)
  assert.equal(lerValor("190,750"), 190750)
  assert.equal(lerValor("$ 160.000,00"), 160000)
  assert.equal(lerValor("150.000"), 150000)
})

test("código do transdutor e telefone normalizados", () => {
  assert.equal(codigoTransdutor("Linear LA 4-18 A"), "LA4-18A")
  assert.equal(codigoTransdutor("Convexo CA 1-7S"), "CA1-7S")
  assert.equal(telefone("11- 9 1234.5678"), "(11) 91234-5678")
  assert.equal(telefone("+55 11 9 1234-5678"), "(11) 91234-5678")
})

// LP de teste com a estrutura de uma aba real (5.2): blocos que começam com C = "Descrição"
const V8: AbaLP = {
  aba: "V8 (10.26)", nome: "V8", inclusos: "INCLUSO NO SISTEMA: ...",
  blocos: [
    { nome: "V8 EX", itens: [{ sku: "USS-V8", descricao: "V8 4P CW KBD SWE V1.07 BR" }, { sku: "USP-CA17", descricao: "TRANSDUTOR CONVEXO CA1-7S" }, { sku: "USP-EA2", descricao: "TRANSDUTOR ENDOCAVITARIO EA2-11AV" }] },
    { nome: "V8 LV KIT", itens: [{ sku: "USP-CV18", descricao: "TRANSDUTOR CONVEXO VOLUMÉTRICO CV1-8AD" }, { sku: "USO-LVKIT", descricao: "V8 LV KIT BRA" }, { sku: "", descricao: "S/W Smart 4D" }] },
    { nome: "V8 CV KIT", itens: [{ sku: "USP-PA", descricao: "TRANSDUTOR SETORIAL PA1-5A" }, { sku: "USO-CVKIT", descricao: "V8 CV KIT BRA" }, { sku: "", descricao: "ECG" }] },
    { nome: "TRANSDUTORES", itens: [{ sku: "USP-LA214", descricao: "TRANSDUTOR LINEAR LA2-14A", avulso: 30000 }, { sku: "USP-LA418", descricao: "TRANSDUTOR LINEAR LA4-18A" }] },
    { nome: "FUNÇÕES", itens: [{ sku: "USO-CEUS", descricao: "S/W CEUS+", avulso: 8000 }, { sku: "USO-CRY", descricao: "S/W CrystalVue", avulso: 3933 }] },
  ],
}
const vendedores = [
  { nome: "Ana Vendedora", email: "ana.vendedora@exemplo.com.br", fone: "Fones (11) 90000-0001" },
  { nome: "Bruno Vendedor", email: "bruno.vendedor@exemplo.com.br", fone: "Fone (91) 90000-0002" },
  { nome: "Carla Vendedora", email: "carla.vendedora@exemplo.com.br", fone: "Fones (11) 90000-0003" },
]

test("lê o pedido do 1º exemplo do PROPOSTAS.md (vendedora Ana, V8)", () => {
  const r = lerPedidoProposta(`Ana
Por favor elaborar proposta conforme abaixo:
Clínica Exemplo Sociedade Simples
12.345.678/0001-95
Att. Sra. Maria
11- 9 1234.5678
contato@exemplo.com.br
V8
Convexo CA 1-7S
Endocavitário EA 2-11 AV
Linear LA 2-14 A
Linear LA 4-18 A
Valor R$ 258.000,00.
Garantia 02 anos.`, [V8], vendedores)
  assert.equal(r.vendedor, "Ana Vendedora")
  assert.equal(r.nome, "Clínica Exemplo Sociedade Simples")
  assert.equal(r.doc, "12.345.678/0001-95")
  assert.equal(r.ac, "Sra. Maria")
  assert.equal(r.telefone, "(11) 91234-5678")
  assert.equal(r.email, "contato@exemplo.com.br")
  assert.equal(r.equipamento, "V8 (10.26)")
  assert.deepEqual(r.variante, { lv: false, cv: false })
  assert.equal(r.itens.length, 4)
  assert.equal(r.valor, 258000)
  assert.equal(r.garantia, "") // 2 anos: fica a do modelo
  // os transdutores extras são achados na LP pelo código
  assert.equal(acharItem(V8, "Linear LA 4-18 A")?.sku, "USP-LA418")
  assert.equal(acharItem(V8, "CEUS")?.sku, "USO-CEUS")
})

test("lê o 2º exemplo (pessoa física, data de nascimento ignorada, vendedor bruno)", () => {
  const Z20: AbaLP = { aba: "Z20 (10.26)", nome: "Z20", inclusos: "", blocos: [{ nome: "HERA Z20", itens: [] }] }
  const r = lerPedidoProposta(`HERA Z20 EX...450.000,00
- João Exemplo da Silva.
- 529.982.247-25.
     15/05/1981.
- joao@email.com
 - Avenida Exemplo 100 - Centro - Cidade/PA - 68000000
vendedor bruno`, [Z20], vendedores)
  assert.equal(r.equipamento, "Z20 (10.26)")
  assert.equal(r.valor, 450000)
  assert.equal(r.nome, "João Exemplo da Silva.")
  assert.equal(r.doc, "529.982.247-25")
  assert.deepEqual(r.extras, ["Avenida Exemplo 100 - Centro - Cidade/PA - 68000000"])
  assert.equal(r.vendedor, "Bruno Vendedor")
  assert.ok(!JSON.stringify(r).includes("1981"))
})

test("garantia diferenciada vira o texto da 4.4; tratamento e saudação pelo A/c", () => {
  assert.equal(garantiaDoPedido(["03 anos no aparelho", "02 anos transdutores normais", "01 ano transdutores volumétricos."]),
    "Garantia de 36 (trinta e seis) meses para a unidade base após a data de instalação; 24 (vinte e quatro) meses para os transdutores convencionais (2D) e 12 (doze) meses para os transdutores volumétricos (3D/4D). No 3º ano é necessária revisão preventiva anual pela assistência técnica autorizada Samsung.")
  assert.equal(garantiaDoPedido(["Garantia 02 anos."]), "")
  assert.deepEqual(tratamentoESaudacao("Dra. Ana", false), { tratamento: "À", saudacao: "Prezada," })
  assert.deepEqual(tratamentoESaudacao("", false), { tratamento: "À", saudacao: "Prezados," })
})

test("bloco do cliente (PJ e PF), pendências e nome do arquivo", () => {
  assert.deepEqual(linhasCliente({ nome: "Clínica Exemplo Ltda", doc: "12.345.678/0001-95", ac: "Dra. Ana", telefone: "(11) 91234-5678", email: "ana@x.com.br", extras: [] }),
    ["CLÍNICA EXEMPLO LTDA", "CNPJ: 12.345.678/0001-95", "A/c Dra. Ana", "(11) 91234-5678 / ana@x.com.br"])
  assert.deepEqual(linhasCliente({ nome: "Dr. João", doc: "529.982.247-25", ac: "", telefone: "", email: "j@x.com", extras: ["Rua X, 1"] }),
    ["Dr. João", "CPF: 529.982.247-25", "Rua X, 1", "j@x.com"])
  assert.deepEqual(linhasCliente({ nome: "", doc: "", ac: "", telefone: "", email: "", extras: [] }), ["[NOME DO CLIENTE]", "CNPJ/CPF: [preencher]", "[contato / e-mail]"])
  assert.equal(nomeArquivoProposta("Clínica Exemplo", "", "V8 EX LV CV"), "Proposta CLÍNICA EXEMPLO, V8 EX LV CV")
  assert.equal(nomeArquivoProposta("", "12.345.678/0001-95", "V8 EX"), "Proposta (CNPJ 12.345.678-0001-95), V8 EX")
})

test("itens: EX + kits inteiros (com sub-itens sem SKU); modelo pela variante", () => {
  assert.deepEqual(itensPadrao(V8, { lv: true, cv: false }).map(i => i.sku || i.descricao), ["USS-V8", "USP-CA17", "USP-EA2", "USP-CV18", "USO-LVKIT", "S/W Smart 4D"])
  const arqs = ["V8/Proposta V8 EX.docx", "V8/Proposta V8 CV.docx", "V8/Proposta V8 LV.docx", "V5/PROPOSTA V5 EX CV.docx", "HM70 EVO/Proposta HM70 Evo Premium EX.docx", "HM70 EVO/Proposta HM70 Evo STD EX.docx"]
  assert.equal(escolherModelo(arqs, "V8", { lv: false, cv: false }), "V8/Proposta V8 EX.docx")
  assert.equal(escolherModelo(arqs, "V8", { lv: true, cv: true }), "V8/Proposta V8 CV.docx") // o "CV" do V8 é o de LV+CV
  assert.equal(escolherModelo(arqs, "V8", { lv: true, cv: false }), "V8/Proposta V8 LV.docx")
  assert.equal(escolherModelo(arqs, "HM70 EVO P", { lv: false, cv: false }), "HM70 EVO/Proposta HM70 Evo Premium EX.docx")
  const v5 = ["V5/Proposta Opcionais R20.docx", "V5/Proposta R20 avulsos.docx", "V5/Proposta V5 EX LV.docx", "V5/PROPOSTA V5 EX CV.docx", "V5/Proposta V5 EX.docx"]
  assert.equal(escolherModelo(v5, "V5", { lv: false, cv: false }), "V5/Proposta V5 EX.docx")
  assert.equal(escolherModelo(v5, "V5", { lv: true, cv: false }), "V5/Proposta V5 EX LV.docx")
  assert.equal(escolherModelo(["V5/Proposta Opcionais R20.docx", "V5/Proposta antiga R20.docx", "V5/Proposta V5 EX LV.docx"], "V5", { lv: false, cv: false }), "V5/Proposta V5 EX LV.docx", "nunca o de opcionais nem o de outro equipamento")
  assert.equal(acharEquipamento("Evo Q10 com Track all", [{ aba: "Q10 T.Ball SWI (10.26)", nome: "Q10 T.Ball SWI", blocos: [], inclusos: "" }])?.nome, "Q10 T.Ball SWI")
})

test("LV pedido numa linha separada do equipamento", () => {
  const abas: AbaLP[] = [{ aba: "V5 (1.01)", nome: "V5", blocos: [], inclusos: "" }]
  assert.deepEqual(lerPedidoProposta("Clinica Teste Ltda\nV5 EX\nKit LV\nR$ 180.000,00", abas, []).variante, { lv: true, cv: false })
  assert.deepEqual(lerPedidoProposta("Clinica Teste Ltda\nV5 EX LV 180.000,00", abas, []).variante, { lv: true, cv: false })
  assert.deepEqual(lerPedidoProposta("Clinica Teste Ltda\nV5 EX\n180.000,00", abas, []).variante, { lv: false, cv: false })
})

test("dados da Receita: nome oficial, avisos de nome diferente, situação e endereço", () => {
  const c = { razao: "CLÍNICA EXEMPLO LTDA", situacao: "ATIVA", endereco: "RUA X, 1, CENTRO, SAO PAULO/SP, CEP 01000-000" }
  assert.deepEqual(dadosReceita("", c).nome, "CLÍNICA EXEMPLO LTDA")
  assert.equal(dadosReceita("Clinica Exemplo Ltda.", c).avisos.filter(a => a.startsWith("Nome trocado")).length, 0, "mesmo nome sem acento/pontuação não avisa")
  assert.match(dadosReceita("Clínica Ex", c).avisos[0], /^Nome trocado .*"Clínica Ex"/)
  assert.match(dadosReceita("x", { ...c, situacao: "BAIXADA" }).avisos.join(" "), /ATENÇÃO: o CNPJ está BAIXADA/)
  assert.deepEqual(dadosReceita("Clínica Ex", { erro: "sem conexão com a consulta de CNPJ" }), { nome: "Clínica Ex", avisos: ["Não consegui consultar o CNPJ na Receita (sem conexão com a consulta de CNPJ)."] })
})
