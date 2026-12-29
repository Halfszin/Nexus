import { test } from "node:test"
import assert from "node:assert/strict"
import { cabecalho, colunasLidas, data, etapa, fase, filtrar, montarPainel, nomePeriodo, numero, periodoAnterior, quantidades, somarDupla, somarPor } from "./dashboard.ts"
import type { Aba } from "./xlsx.ts"

// planilha fictícia: cada linha é um array na ordem das colunas A, B, C…
const aba = (linhas: (string | number)[][]): Aba => {
  const valores = new Map<string, string>()
  linhas.forEach((l, i) => l.forEach((v, j) => valores.set(String.fromCharCode(65 + j) + (i + 1), String(v))))
  return { valores, numeros: new Set(), controles: new Map() }
}

test("número, data e etapa", () => {
  assert.equal(numero("150000"), 150000)
  assert.equal(numero("R$ 1.234,56"), 1234.56)
  assert.equal(numero(""), 0)
  assert.equal(data("46381"), "2026-12-25")
  assert.equal(data("5/1/2027"), "2027-01-05")
  assert.equal(data("abc"), null)
  assert.equal(etapa("PAGO COMIISSÃO"), "Comissão paga")
  assert.equal(etapa("FATURADO/PAGO"), "Pago")
  assert.equal(etapa("AGUARADANDO FATURAMENTO"), "Aguardando faturamento")
  assert.equal(etapa("aguardando pedido assinado"), "Aguardando pedido assinado")
  assert.equal(etapa("PEDIDO ASSINADO E ENVIADO"), "Pedido enviado")
  assert.equal(etapa("CADASTRO CRIADO"), "Cadastro")
  assert.equal(etapa(""), "Sem status")
  assert.equal(etapa("CREDITO SAMSUNG"), "Outros")
})

test("monta o painel das duas abas", () => {
  const abas = new Map([
    ["PEDIDOS", aba([
      ["BO", "CLIENTE", "EQUIPAMENTO ", "VALOR", "VENDEDOR", "STATUS", "PREVISÃO DE ENTREGA"],
      ["BO_1", "CLINICA A", "V5", 100, "ANA", "AGUARDANDO CADASTRO", "46375"],
      ["BO_2", "CLINICA B", "v5 ", 50, "ana", "", "10/12/2026"],
      ["", "linha sem BO", "", 999, "", "", ""],
    ])],
    ["30,06", aba([
      ["BO", "CLIENTE", "EQUIPAMENTO", "VALOR", "VENDEDOR", "STATUS", "MÊS", "QUARTER"],
      ["BO_3", "CLINICA C", "R20", 200, "BETO", "PAGO COMISSÃO", "JANEIRO", "Q1"],
      ["BO_4", "CLINICA D", "V5", 300, "ANA", "FATURADO", "MARCO", ""],
    ])],
  ])
  const p = montarPainel(abas, "2026-12-16")
  assert.deepEqual(cabecalho(abas.get("PEDIDOS")!), ["BO", "CLIENTE", "EQUIPAMENTO ", "VALOR", "VENDEDOR", "STATUS", "PREVISÃO DE ENTREGA"])
  assert.deepEqual(p.aberto[0].bruto, { BO: "BO_1", CLIENTE: "CLINICA A", "EQUIPAMENTO ": "V5", VALOR: "100", VENDEDOR: "ANA", STATUS: "AGUARDANDO CADASTRO", "PREVISÃO DE ENTREGA": "46375" })
  assert.equal(p.aberto.length, 2)
  assert.deepEqual(p.porMes.map(m => m.valor), [200, 0, 300]) // até março
  assert.deepEqual(p.porQuarter.map(q => q.valor), [500, 0, 0, 0]) // março sem QUARTER vira Q1
  assert.deepEqual(somarPor([...p.aberto, ...p.faturado], l => l.equipamento).map(f => [f.nome, f.valor, f.n]), [["V5", 450, 3], ["R20", 200, 1]])
  assert.deepEqual(p.funil.map(f => f.nome), ["Sem status", "Cadastro", "Faturado", "Comissão paga"])
  assert.deepEqual(p.proximas.map(e => [e.bo, e.dias]), [["BO_1", 3]])
  assert.deepEqual(p.passaram.map(e => [e.bo, e.dias]), [["BO_2", -6]])
})

test("filtros, soma faturado × em andamento e fases", () => {
  const abas = new Map([
    ["PEDIDOS", aba([["BO", "EQUIPAMENTO", "VALOR", "VENDEDOR", "STATUS"], ["BO_1", "V5", 100, "ANA", "CADASTRO CRIADO"], ["BO_2", "R20", 50, "BETO", ""]])],
    ["30,06", aba([["BO", "EQUIPAMENTO", "VALOR", "VENDEDOR", "STATUS", "MÊS", "QUARTER"], ["BO_3", "V5", 200, "ana", "PAGO", "JANEIRO", "Q1"], ["BO_4", "V5", 300, "ANA", "FATURADO", "MAIO", "Q2"]])],
  ])
  const p = montarPainel(abas, "2026-12-16")
  const todas = [...p.faturado, ...p.aberto]
  assert.deepEqual(filtrar(todas, { vendedores: ["Ana"] }).map(l => l.bo), ["BO_3", "BO_4", "BO_1"])
  assert.deepEqual(filtrar(todas, { meses: [0, 1, 2] }).map(l => l.bo), ["BO_3", "BO_1", "BO_2"]) // período não corta os em andamento
  assert.deepEqual(filtrar(todas, { meses: [4], equipamentos: ["v5"] }).map(l => l.bo), ["BO_4", "BO_1"])
  assert.deepEqual(filtrar(todas, { vendedores: ["ANA", "BETO"], equipamentos: ["R20", "V5"] }).length, 4) // vários marcados, como no Excel
  assert.deepEqual(filtrar(todas, { vendedores: [] }).length, 4) // lista vazia = todos
  assert.deepEqual(somarDupla(p.faturado, p.aberto, l => l.vendedor), [{ nome: "ANA", faturado: 500, aberto: 100, n: 3 }, { nome: "BETO", faturado: 0, aberto: 50, n: 1 }])
  assert.deepEqual(["Aguardando pedido assinado", "Cadastro", "Aguardando faturamento", "Faturado", "Comissão paga", "Sem status"].map(fase), ["pedido", "cadastro", "cadastro", "faturado", "pago", "neutro"])
})

test("colunas lidas: acha pelo nome sem acento/espaço e aponta as que faltam", () => {
  const r = colunasLidas(["BO", "CLIENTE", "EQUIPAMENTO ", "Valor", "VENDEDOR", "STATUS", "MES"])
  assert.deepEqual(r.filter(c => !c.achou).map(c => c.nome), ["QUARTER", "PREVISÃO DE ENTREGA"])
})

test("período marcado: nome, período anterior e quantidade por equipamento × vendedor", () => {
  assert.equal(nomePeriodo([]), "Ano todo")
  assert.equal(nomePeriodo([5, 3, 4]), "Q2")
  assert.equal(nomePeriodo([2]), "Março")
  assert.equal(nomePeriodo([0, 2]), "Jan, Mar")
  assert.deepEqual(periodoAnterior([2]), [1])
  assert.deepEqual(periodoAnterior([3, 4, 5]), [0, 1, 2])
  assert.equal(periodoAnterior([0]), null)
  assert.equal(periodoAnterior([0, 2]), null)
  const l = (equipamento: string, vendedor: string, quantidade: number) => ({ equipamento, vendedor, quantidade }) as never
  const q = quantidades([l("Q10", "ANA", 2), l("Q10 CV", "ANA", 0), l("Q10", "BETO", 1), l("Q10", "ANA", 1)])
  assert.deepEqual(q.equipamentos, ["Q10", "Q10 CV"])
  assert.deepEqual(q.vendedores, ["ANA", "BETO"])
  assert.equal(q.qtd("Q10", "ANA"), 3)
  assert.equal(q.qtd("Q10 CV", "ANA"), 1) // QUANTIDADE vazia conta 1
  assert.equal(q.semQtd, 1)
  assert.equal(q.total, 5)
})

test("coluna ANO opcional: filtro de ano só nos faturados", () => {
  const abas = new Map([
    ["PEDIDOS", aba([["BO", "VALOR", "STATUS"], ["BO_1", 100, ""]])],
    ["30,06", aba([["BO", "VALOR", "MÊS", "ANO"], ["BO_2", 200, "JANEIRO", "2026"], ["BO_3", 300, "JANEIRO", 2027], ["BO_4", 50, "MAIO", ""]])],
  ])
  const p = montarPainel(abas, "2026-12-16")
  assert.deepEqual(p.faturado.map(l => l.ano), ["2026", "2027", ""])
  const todas = [...p.faturado, ...p.aberto]
  assert.deepEqual(filtrar(todas, { anos: ["2027"] }).map(l => l.bo), ["BO_3", "BO_1"])
  assert.deepEqual(filtrar(todas, { anos: [""] }).map(l => l.bo), ["BO_4", "BO_1"]) // "Sem ano"
  assert.deepEqual(filtrar(todas, { anos: ["2026"], meses: [0] }).map(l => l.bo), ["BO_2", "BO_1"])
})
