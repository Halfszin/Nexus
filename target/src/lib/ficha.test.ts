import { test } from "node:test"
import assert from "node:assert/strict"
import { fichaHtml, fichaPadrao, fichaTexto, linhasFicha, textoTipoVenda, usarAprovador } from "./ficha.ts"
import { pedidoCompleto } from "./rules.test.ts"

test("ficha do pedido sai do pedido e pode ser editada", () => {
  usarAprovador("Pessoa Aprovadora")
  const p = pedidoCompleto()
  Object.assign(p, { modelo: "HM70 EVO PREMIUM", pagamento: "outro", forma: "100% DLL", valorGlobal: "120.000,00" })
  Object.assign(p.cliente, { nome: "Pedro Exemplo", endereco: "Rua das Acacias", numero: "50", complemento: "Bloco 1 Apto 10", bairro: "Centro", cidade: "Belem", uf: "PA", cep: "66000000" })
  const f = fichaPadrao(p)
  assert.equal(f.maquina, "HM70 EVO PREMIUM")
  assert.equal(f.cliente, "PEDRO EXEMPLO")
  assert.equal(f.valor.replace(/\s/g, " "), "R$ 120.000,00")
  assert.equal(f.condicao, "100% DLL")
  assert.equal(f.endereco, "RUA DAS ACACIAS, 50 BLOCO 1 APTO 10, CENTRO, BELEM/PA 66000-000")
  assert.equal(f.svc, "USO HUMANO")
  p.ficha = { aprovado: "OUTRA PESSOA", brs: "BR-1" } // "Preço Aprovado por" é fixo: a edição não vale
  const l = linhasFicha(p)
  assert.equal(l.find(x => x.chave === "brs")!.valor, "BR-1")
  assert.deepEqual(l.map(x => x.rotulo), ["MÁQUINA", "NOME DO CLIENTE", "Tipo Venda", "VALOR TOTAL", "Condição de pagamento definida", "BRs", "Confirmação do Endereço", "SVC_Info", "Preço Aprovado por", "Início da Negociação"])
  assert.equal(l.find(x => x.chave === "aprovado")!.valor, "PESSOA APROVADORA")
  assert.match(textoTipoVenda("Consumo"), /Revenda \( {4}\).*Consumo \( X \)/)
  // a tabela copiada: HTML com as células azuis e o texto com TAB (o motor lê "NOME DO CLIENTE<TAB>valor")
  const html = fichaHtml(l)
  assert.match(html, /<td style="background:#5B9BD5[^"]*">MÁQUINA<\/td><td width="420" style="[^"]*">HM70 EVO PREMIUM<\/td>/)
  assert.match(html, /font-weight:bold">100% DLL</)
  assert.match(fichaTexto(l), /^NOME DO CLIENTE\tPEDRO EXEMPLO$/m)
  assert.ok(!fichaHtml([{ chave: "x", rotulo: "A<B", valor: "C&D" }]).includes("A<B"))
})
