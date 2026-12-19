import { test } from "node:test"
import assert from "node:assert/strict"
import "./fixtures/planilhas-teste.ts"
import { caixasDoPedido, celulas, itensDisponiveis, secaoDoItem, secoesDoPedido, itensDoPedido, pendenciasTango, sondasEX, tx, LISTAS, MODELOS } from "./tango.ts"
import { PADRAO } from "./rules.ts"
import { pedidoCompleto } from "./rules.test.ts"

test("valores padrão existem nas listas do template", () => {
  assert.ok(LISTAS.meio.includes(PADRAO.meio))
  assert.ok(LISTAS.especialidade.includes(PADRAO.especialidade))
  assert.ok(LISTAS.local.includes(PADRAO.local))
  assert.ok(MODELOS.includes("V4"))
  assert.equal(sondasEX("V4"), 3)
})

test("texto no formato do template", () => {
  assert.equal(tx("Clínica São José / Ação_1 (ºA)"), "CLINICA SAO JOSE ACAO 1 A")
})

test("células do pedido V4 à vista", () => {
  const p = pedidoCompleto()
  p.cliente.nome = "Clínica de Diagnóstico por Imagem Santa Clara Exemplo"
  p.cliente.cep = "01310-100"
  const c = celulas(p)
  assert.equal(c.J4, "BO_20260000000001")
  assert.equal(c.D15, "CLINICA DE DIAGNOSTICO POR IMAGEM")
  assert.equal(c.H15, "SANTA CLARA EXEMPLO")
  assert.equal(c.D16, 11222333000181) // número: o formato da célula mostra 11.222.333/0001-81
  assert.equal(c.K16, undefined) // CPF vazio: célula continua vazia (senão a macro de salvar bloqueia)
  assert.equal(c.J20, 1310100) // o formato 00000-000 da célula mostra 01310-100
  assert.equal(c.J22, "BRASIL")
  assert.equal(c.M8, "Imagem Geral")
  assert.deepEqual([c.C47, c.E47, c.H47, c.K47, c.F47], ["V4", "SIM", "NÃO", "NÃO", 1])
  assert.deepEqual([c.E98, c.E99, c.L98, c.L99, c.E100], ["ANTECIPADO", 300000, 0, 0, 0])
  assert.equal(c.L94, undefined) // total é fórmula do template
  assert.equal(c.D27, "O MESMO DE FATURAMENTO")
  assert.equal(c.D30, undefined)
  assert.deepEqual(pendenciasTango(p), [])
  assert.deepEqual(itensDoPedido(p).map(i => i.codigo), ["USS-V4NKF0E4BR", "USP-C028N7B/WR", "USP-EK2BN1B/WR", "USP-L03GN4B/WR"])
})

test("caixa Contribuinte?: Pessoa Física no CPF", () => {
  const p = pedidoCompleto()
  assert.deepEqual(caixasDoPedido(p), {}) // CNPJ: fica como no template
  p.cliente.doc = "529.982.247-25"
  assert.deepEqual(caixasDoPedido(p), { ComboBox15: "Pessoa Física", ComboBox17: "Pessoa Física" })
})

test("conflitos do template viram pendência", () => {
  const p = pedidoCompleto()
  p.qtdMaquinas = 2
  assert.ok(pendenciasTango(p).some(m => m.includes("B52")))
  // HERA Z20: o EX da LP tem 5 sondas e é o padrão do modelo, sem pendência
  const h = pedidoCompleto(); h.modelo = "HERA Z20"
  assert.ok(!pendenciasTango(h).some(m => m.includes("sonda")))
  const e = pedidoCompleto(); e.modelo = "V8 Echo"; e.config.cardio = true
  assert.ok(pendenciasTango(e).some(m => m.includes("KIT CV")))
  const x = pedidoCompleto(); x.cliente.complemento = "Sala 1203 Bloco B"; x.cliente.doc = "12.ABC.345/01DE-35"
  assert.ok(pendenciasTango(x).some(m => m.includes("complemento")))
  assert.ok(pendenciasTango(x).some(m => m.includes("alfanumérico")))
})

test("texto livre em caixa alta; listas com o texto exato da opção do template", () => {
  const p = pedidoCompleto()
  Object.assign(p, { vendedor: "Joao Teste", observacoes: "entregar pela manhã", meio: "Visita", especialidade: "Imagem Geral" })
  Object.assign(p.cliente, { nome: "clínica são josé", email: "contato@clinica.com.br", contato: "ana" })
  const c = celulas(p)
  const listas = ["I7", "I8", "M8", "M10", "I10", "I11", "M11", "C47", "E47", "H47", "K47", "N47", "E98", "C358"]
  for (const [k, v] of Object.entries(c)) if (typeof v === "string" && !listas.includes(k)) assert.equal(v, v.toLocaleUpperCase("pt-BR"), `${k} = ${v}`)
  assert.equal(c.M9, "JOAO TESTE")
  assert.equal(c.C109, "ENTREGAR PELA MANHÃ")
  assert.equal(c.I8, "Visita") // opção da lista, como a caixa do template mostra
  assert.equal(c.M8, "Imagem Geral") // antes ia "IMAGEM GERAL" e a caixa continuava em "Cardiologia"
  assert.equal(c.C358, "GARANTIA 2 ANOS")
  assert.equal(c.D15, "CLINICA SAO JOSE")
  assert.equal(c.J18, "CONTATO@CLINICA.COM.BR")
})

test("não escreve em célula protegida do template (M3, a data, tem =HOJE())", () => {
  assert.equal(celulas(pedidoCompleto()).M3, undefined)
})

test("telefone vai como número (formato da célula) e IE/número sem apóstrofo", () => {
  const p = pedidoCompleto()
  Object.assign(p.cliente, { telefone: "(11) 3000-0000", celular: "11 98765-4321", ie: "0123.456.789", numero: "100" })
  const c = celulas(p)
  assert.equal(c.D23, 1130000000)
  assert.equal(c.J23, 11987654321)
  assert.equal(c.D17, "0123456789") // texto: o script marca a célula como texto e o zero fica
  assert.equal(c.J19, "100")
  for (const v of Object.values(c)) if (typeof v === "string") assert.ok(!v.startsWith("'"), `apóstrofo em ${v}`)
})

test("configuração personalizada: cada item vai para a sua parte (EX, KIT LV, KIT CV, OPCIONAL)", () => {
  const p = pedidoCompleto()
  const padrao = itensDoPedido(p)
  assert.ok(padrao.length >= 2)
  p.itens = padrao.slice(1) // tirou o primeiro item do EX
  const extra = itensDisponiveis(p.modelo).find(i => i.bloco === "ADICIONAL")!
  assert.ok(extra, "a LP do V4 tem itens para acrescentar")
  p.itens.push({ ...extra, bloco: "OPCIONAL", qtd: 2 })
  const s = secoesDoPedido(p)!
  assert.deepEqual(s.EX.map(i => i.descricao), padrao.slice(1).map(i => i.descricao))
  assert.deepEqual(s.OPCIONAL, [{ qtd: 2, descricao: extra.descricao }])
  assert.deepEqual([s.LV, s.CV], [[], []])
  const c = celulas(p)
  assert.deepEqual([c.E47, c.H47, c.K47, c.N47], ["SIM", "NÃO", "NÃO", "SIM"]) // OPCIONAL: SIM no cabeçalho
  assert.equal(c.F49, undefined) // as linhas de itens são escritas pelo script, que respeita os títulos das partes
  // com a lista personalizada a B52 é escrita pelo app: duas máquinas não é mais pendência
  p.qtdMaquinas = 2
  assert.ok(!pendenciasTango(p).some(m => m.includes("B52")))
  // sem lista personalizada não há partes (o template monta pelos kits) e OPCIONAL fica NÃO
  assert.equal(secoesDoPedido(pedidoCompleto()), null)
  assert.equal(celulas(pedidoCompleto()).N47, "NÃO")
  assert.equal(secaoDoItem("ADICIONAL"), "OPCIONAL")
})

test("itens disponíveis: kits e opcionais do template e a LP do modelo, sem repetir", () => {
  const l = itensDisponiveis("V4")
  assert.ok(l.some(i => i.bloco === "EX"))
  assert.equal(new Set(l.map(i => i.codigo)).size, l.length)
})

test("100% DLL com as parcelas em branco: o template recebe o valor todo como financiado e o banco DLL", () => {
  const p = pedidoCompleto()
  Object.assign(p, { pagamento: "outro", forma: "100% DLL", antecipado: "", sinal: "", financiamento: "", outros: "", banco: "" })
  const c = celulas(p)
  assert.deepEqual([c.E98, c.E99, c.L98, c.L99, c.E100, c.L100], ["100% DLL", 0, 300000, 0, 0, "DLL"])
})
