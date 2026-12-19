import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { chaveValida, lerNF } from "./nf.ts"

const danfe = readFileSync(new URL("./fixtures/danfe.txt", import.meta.url), "utf8")

test("DANFE: preenche o empréstimo", () => {
  const r = lerNF(danfe)
  assert.equal(r.nf, "12345")
  assert.equal(r.serie, "1")
  assert.equal(r.dataNF, "2026-11-03") // a emissão, não a data do protocolo nem a de saída
  assert.equal(r.cliente, "CLINICA EXEMPLO LTDA")
  assert.equal(r.cnpj, "11.222.333/0001-81")
  assert.equal(r.equipamento, "APARELHO DE ULTRASSOM V4 SN 12345")
  assert.equal(r.natureza, "REMESSA EM COMODATO")
  assert.equal(r.valorTotal, "350.000,00")
  assert.equal(r.cidade, "SÃO PAULO")
  assert.equal(r.uf, "SP")
  assert.deepEqual(r.avisos, [])
})

test("DANFE: modelo e número de série", () => {
  const r = lerNF(danfe, ["V8", "V4", "V4 Echo", "HERA Z20"])
  assert.equal(r.modelo, "V4")
  assert.equal(r.numeroSerie, "12345")
  const echo = lerNF(danfe.replace("ULTRASSOM V4 SN 12345", "ULTRASSOM V4 ECHO S/N: A1B2C3D4"), ["V4", "V4 Echo"])
  assert.equal(echo.modelo, "V4 Echo") // o nome mais longo vence
  assert.equal(echo.numeroSerie, "A1B2C3D4")
  const z20 = lerNF(danfe.replace("ULTRASSOM V4 SN 12345", "ULTRASSOM Z20 Nº DE SÉRIE: 0Z20XB123"), ["HERA Z20", "V4"])
  assert.equal(z20.modelo, "HERA Z20")
  assert.equal(z20.numeroSerie, "0Z20XB123")
  // série Samsung: começa com S, ~15 caracteres, mesmo sem rótulo
  const s = lerNF(danfe.replace("ULTRASSOM V4 SN 12345", "ULTRASSOM V4 S0V4D7712000045"), ["V4"])
  assert.equal(s.numeroSerie, "S0V4D7712000045")
})

test("chave de acesso: dígito verificador e conferência da data", () => {
  const r = lerNF(danfe)
  assert.ok(chaveValida(r.chave))
  assert.ok(!chaveValida(r.chave.slice(0, 43) + ((Number(r.chave[43]) + 1) % 10)))
  const outraData = lerNF(danfe.replace("       03/11/2026", "       03/10/2026"))
  assert.ok(outraData.avisos.some(a => a.includes("não bate com o mês/ano da chave")))
})

test("sem chave: número pelo rótulo e aviso", () => {
  const r = lerNF(danfe.replace(/CHAVE DE ACESSO[\s\S]*?NOTA FISCAL ELETRÔNICA/, "x"))
  assert.equal(r.nf, "12345")
  assert.ok(r.avisos.some(a => a.includes("chave de acesso")))
})

test("DANFE sem rótulos no lugar: data pelo mês/ano da chave e CNPJ que não é o do emitente", () => {
  const semRotulos = danfe
    .replace("NOME / RAZÃO SOCIAL                                   CNPJ / CPF               DATA DA EMISSÃO", "DESTINATARIO")
    .replace("135260000000000 - 02/11/2026 10:22:11", "135260000000000 - 02/10/2026 10:22:11") // protocolo em outro mês
    .replace("Nº 000.012.345", "Nº 000.012.345   EMITENTE CNPJ 11.222.333/0001-81") // o emitente (o da chave) aparece antes
    .replace("CLINICA EXEMPLO LTDA                                  11.222.333/0001-81", "CLINICA EXEMPLO LTDA                                  45.997.418/0001-53")
  const r = lerNF(semRotulos)
  assert.equal(r.dataNF, "2026-11-03")
  assert.equal(r.cnpj, "45.997.418/0001-53")
})

test("nota de empréstimo (layout de outro emissor): ultrassom entre os transdutores, série S, valor, cidade e período", () => {
  const r = lerNF(readFileSync(new URL("./fixtures/nf-emprestimo.txt", import.meta.url), "utf8"), ["V4", "V6", "V7", "V8", "HERA Z20"])
  assert.equal(r.nf, "1730")
  assert.equal(r.dataNF, "2026-02-09")
  assert.equal(r.cliente, "LABORATORIO EXEMPLO")
  assert.equal(r.cnpj, "45.997.418/0001-53")
  assert.equal(r.equipamento, "Ultrassom V7")
  assert.equal(r.modelo, "V7")
  assert.equal(r.numeroSerie, "S2AAA1AA000001Y") // a do ultrassom, não a dos transdutores (K0…)
  assert.equal(r.valorTotal, "120.000,00")
  assert.equal(r.cidade, "BELEM")
  assert.equal(r.uf, "PA")
  assert.equal(r.prazo, 90)
  assert.equal(r.natureza, "REMESSA PARA EMPRESTIMO")
})
