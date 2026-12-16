import { test } from "node:test"
import assert from "node:assert/strict"
import { agrupar, pendencias, resumo } from "./bos.ts"
import type { Linha } from "./dashboard.ts"

const l = (bo: string, aba: Linha["aba"], status: string, extra: Partial<Linha> = {}): Linha => ({
  bo, aba, status, cliente: "CLINICA TESTE", equipamento: "V5", vendedor: "ANA", valor: 100, mes: null, quarter: "", entrega: null,
  linha: 2, quantidade: 1, cidade: "", estado: "", forma: "", ...extra,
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
