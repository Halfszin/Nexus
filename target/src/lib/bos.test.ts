import { test } from "node:test"
import assert from "node:assert/strict"
import { agrupar, mesQuarter, mudancas, paraCampo, paraPlanilha, pendencias, resumo, tipoColuna } from "./bos.ts"
import type { Linha } from "./dashboard.ts"

const l = (bo: string, aba: Linha["aba"], status: string, extra: Partial<Linha> = {}): Linha => ({
  bo, aba, status, cliente: "CLINICA TESTE", equipamento: "V5", vendedor: "ANA", valor: 100, mes: null, quarter: "", ano: "", entrega: null,
  linha: 2, quantidade: 1, cidade: "", estado: "", forma: "", bruto: {}, ...extra,
})

test("agrupa as linhas por BO e resume", () => {
  const bos = agrupar([l("BO_1", "aberto", "PEDIDO ENVIADO"), l("bo_1", "faturado", "FATURADO", { equipamento: "R20" }), l("BO_2", "aberto", "")])
  assert.deepEqual(bos.map(b => [b.id, b.itens.length]), [["BO_1", 2], ["BO_2", 1]])
  assert.deepEqual(resumo(bos[0]), { cliente: "CLINICA TESTE", vendedor: "ANA", cidade: "", estado: "", equipamentos: "V5, R20", valor: 200, faturado: true })
  assert.equal(resumo(bos[1]).faturado, false)
})

test("pendências de conferência", () => {
  const [b] = agrupar([
    l("BO_9", "aberto", "PEDIDO ENVIADO", { vendedor: "ANA" }),
    l("BO_9", "aberto", "PEDIDO ENVIADO", { vendedor: "BETO", linha: 5 }),
    l("BO_9", "faturado", "", { valor: 0 }),
  ])
  assert.deepEqual(pendencias(b), ["Está nas duas abas (PEDIDOS e 30,06)", "2 linhas na aba PEDIDOS", "Vendedores diferentes: ANA, BETO", "Sem status", "Sem valor"])
  assert.deepEqual(pendencias(agrupar([l("BO_8", "aberto", "OK")])[0]), [])
})

test("formulários: tipos, conversão e só o que mudou", () => {
  assert.deepEqual(["VALOR", "QUANTIDADE", "PREVISÃO DE ENTREGA", "DATA DE ENVIO DOPAGAMENTO", "VENDEDOR"].map(tipoColuna), ["numero", "numero", "data", "data", "texto"])
  assert.equal(paraCampo("PREVISÃO DE ENTREGA", "46381"), "2026-12-25")
  assert.equal(paraPlanilha("PREVISÃO DE ENTREGA", "2026-12-25"), "25/12/2026")
  assert.equal(paraPlanilha("VALOR", "R$ 137.516,50"), "137516.5")
  assert.equal(paraPlanilha("CLIENTE", "  clinica  "), "clinica")
  const antes = { VENDEDOR: "ANA", VALOR: "150000", "PREVISÃO DE ENTREGA": "46381", OBS: "x", STATUS: "PAGO" }
  const depois = { VENDEDOR: "ana", VALOR: "150.000,00", "PREVISÃO DE ENTREGA": "2026-12-26", OBS: "", STATUS: "FATURADO" }
  assert.deepEqual(mudancas(Object.keys(antes), antes, depois), { "PREVISÃO DE ENTREGA": "26/12/2026", OBS: "", STATUS: "FATURADO" })
  assert.deepEqual(mesQuarter("2026-12-16"), { mes: "DEZEMBRO", quarter: "Q4" })
  assert.deepEqual(mesQuarter("2027-03-01"), { mes: "MARÇO", quarter: "Q1" })
})

test("valor para o Excel exportado: data, número e texto", async () => {
  const { paraExportar } = await import("./bos.ts")
  assert.equal(paraExportar("PREVISÃO DE ENTREGA", "46381"), "25/12/2026")
  assert.equal(paraExportar("VALOR", "150000.5"), 150000.5)
  assert.equal(paraExportar("CLIENTE", " CLINICA X "), "CLINICA X")
  assert.equal(paraExportar("CLIENTE", ""), undefined)
})
