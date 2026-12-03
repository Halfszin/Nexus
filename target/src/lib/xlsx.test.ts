import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { lerXlsx } from "./xlsx.ts"

test("lê células da aba pelo nome", () => {
  const get = lerXlsx(new Uint8Array(readFileSync(new URL("./fixtures/mini.xlsx", import.meta.url))), "Pedido de Vendas")
  assert.ok(get)
  assert.equal(get("J4"), "BO_20260000416692")
  assert.equal(get("D15"), "CLINICA & CIA <TESTE>")
  assert.equal(get("J20"), "01310100") // texto: zero à esquerda mantido
  assert.equal(get("F47"), "2")
  assert.equal(get("A16"), "TRUE")
  assert.equal(get("L94"), "300000.5")
  assert.equal(get("Z99"), "")
  assert.equal(lerXlsx(new Uint8Array(readFileSync(new URL("./fixtures/mini.xlsx", import.meta.url))), "Nao existe"), null)
})
