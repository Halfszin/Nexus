import { test } from "node:test"
import assert from "node:assert/strict"
import { FORA, pendencias, resumo, sincronizar, type Registro } from "./bos.ts"
import type { Linha } from "./dashboard.ts"

const l = (bo: string, aba: Linha["aba"], status: string, extra: Partial<Linha> = {}): Linha => ({
  bo, aba, status, cliente: "CLINICA TESTE", equipamento: "V5", vendedor: "ANA", valor: 100, mes: null, quarter: "", entrega: null,
  linha: 2, quantidade: 1, cidade: "", estado: "", forma: "", ...extra,
})

test("sincroniza: cria, anota mudança de situação e marca quem saiu da planilha", () => {
  let base = sincronizar([], [l("BO_1", "aberto", "AGUARDANDO CADASTRO"), l("BO_2", "aberto", "")], "2026-12-01T10:00")
  assert.deepEqual(base.map(r => [r.id, r.historico.length]), [["BO_1", 1], ["BO_2", 1]])
  assert.equal(base[1].historico[0].situacao, "PEDIDOS: SEM STATUS")

  // nada mudou: os mesmos objetos voltam (nada para gravar)
  const igual = sincronizar(base, [l("BO_1", "aberto", "AGUARDANDO CADASTRO"), l("BO_2", "aberto", "")], "2026-12-02T10:00")
  assert.ok(igual.every((r, i) => r === base[i]))

  base = base.map(r => (r.id === "BO_1" ? { ...r, obs: "ligar amanhã", pagamentos: [{ id: "p1", data: "2026-12-03", valor: 40, forma: "PIX", obs: "" }] } : r))
  base = sincronizar(base, [l("bo_1", "faturado", "FATURADO")], "2026-12-05T08:00")
  const [b1, b2] = base
  assert.deepEqual(b1.historico.map(h => h.situacao), ["PEDIDOS: AGUARDANDO CADASTRO", "30,06: FATURADO"])
  assert.equal(b1.obs, "ligar amanhã") // o que é só do Nexus fica
  assert.deepEqual(resumo(b1).pago, 40)
  assert.equal(resumo(b1).faturado, true)
  assert.equal(b2.naPlanilha, false)
  assert.equal(b2.historico.at(-1)?.situacao, FORA)
})

test("pendências de conferência", () => {
  const [r] = sincronizar([], [
    l("BO_9", "aberto", "PEDIDO ENVIADO", { vendedor: "ANA" }),
    l("BO_9", "aberto", "PEDIDO ENVIADO", { vendedor: "BETO", linha: 5 }),
    l("BO_9", "faturado", "", { valor: 0 }),
  ], "2026-12-01T10:00")
  assert.deepEqual(pendencias(r as Registro), ["Está nas duas abas (PEDIDOS e 30,06)", "2 linhas na aba PEDIDOS", "Vendedores diferentes: ANA, BETO", "Sem status", "Sem valor"])
  assert.deepEqual(pendencias(sincronizar([], [l("BO_8", "aberto", "OK")], "x")[0]), [])
})
