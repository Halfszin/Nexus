import { test } from "node:test"
import assert from "node:assert/strict"
import { VENDEDORES_TESTE } from "./fixtures/planilhas-teste.ts"
import { readFileSync } from "node:fs"
import { lerDocumento, lerPlanilha } from "./leitura.ts"
import { acharModelo, exibir, juntar, validar, valorNum, type Achado, type CEPInfo } from "./validar.ts"
import { celulas, itensDoPedido } from "./tango.ts"
import { pedidoCompleto } from "./rules.test.ts"

const SP: CEPInfo = { ok: true, fonte: "Correios", endereco: "Avenida Paulista", bairro: "Bela Vista", cidade: "São Paulo", uf: "SP" }

/** O pedido como o Excel o mostraria: as células que o app escreve + o que as fórmulas do template calculam. */
function planilha(mudar: (m: Record<string, string>) => void = () => {}) {
  const p = pedidoCompleto()
  Object.assign(p.cliente, { cep: "01310-100", complemento: "SALA 12" })
  const m: Record<string, string> = {}
  const cel = celulas(p)
  for (const [k, v] of Object.entries(cel)) m[k] = String(v).replace(/^'/, "")
  itensDoPedido(p).forEach((it, i) => ((m[`B${49 + i}`] = String(it.qtd)), (m[`F${49 + i}`] = it.descricao)))
  Object.assign(m, { J3: "Versão Teste 1.00", L94: "300000", C358: "GARANTIA 2 ANOS" })
  const mexidas = new Set<string>() // célula que o teste muda vira texto digitado
  mudar(new Proxy(m, { set: (o, k: string, v) => (mexidas.add(k), (o[k] = v), true) }))
  // CPF, CNPJ e CEP vão como número (o formato da célula mostra pontos e zeros)
  return lerPlanilha(r => m[r] ?? "", r => typeof cel[r] === "number" && !mexidas.has(r))
}
const erros = (l: ReturnType<typeof planilha>, cep: CEPInfo | undefined = SP) => validar(l.campos, l.itens, cep).filter(a => a.status === "erro")

test("valores em dinheiro", () => {
  assert.equal(valorNum("300000"), 30000000)
  assert.equal(valorNum("R$ 300.000,00"), 30000000)
  assert.equal(valorNum("R$ 300,000.00"), 30000000)
  assert.equal(valorNum("R$ -"), 0)
})

test("pedido certo no Excel passa sem erro", () => {
  assert.deepEqual(erros(planilha()), [])
})

test("erros clássicos são apontados", () => {
  const msgs = (f: (m: Record<string, string>) => void, cep?: CEPInfo) => erros(planilha(f), cep).map(a => `${a.campo}: ${a.msg}`).join("\n")
  assert.match(msgs(m => (m.J20 = "1310100")), /7 dígitos; o CEP tem 8/) // CEP digitado como texto sem o zero
  assert.match(msgs(m => (m.M9 = "Fulano de Tal")), /vendedores autorizados/)
  assert.match(msgs(m => (m.L50 = "1000")), /preços individuais/)
  assert.match(msgs(m => (m.B52 = "2")), /quantidade 2, esperado 1/)
  assert.match(msgs(m => (m.E99 = "250000")), /R\$\s?300\.000,00, mas financiado \+ antecipado \+ sinal \+ outros dá R\$\s?250\.000,00/)
  assert.match(msgs(m => (m.F50 = "TRANSDUTOR INVENTADO X1")), /fora do catálogo|não consta na LP/)
  assert.match(msgs(m => (m.D15 = "Clínica São José")), /maiúsculo, sem acento/)
  assert.match(msgs(m => (m.J4 = "Versão Teste 1.00")), /BO/)
  assert.match(msgs(m => (m.D16 = "11222333000180")), /dígitos verificadores/)
  assert.match(msgs(() => {}, { ...SP, cidade: "Campinas" }), /CEP é de Campinas/)
  assert.doesNotMatch(msgs(m => ((m.L98 = "100000"), (m.E99 = "200000"), (m.E98 = "ANTECIPADO + BB"), (m.L100 = "Nome do banco"))), /banco/i) // "Financiado por" não é conferido
})

test("ajustes pedidos: ICMS não é conferido, BR vale como país, CEP número mantém o zero", () => {
  assert.deepEqual(erros(planilha(m => ((m.H17 = "P6"), (m.J22 = "BR")))), [])
  // a mesma célula guardada como NÚMERO: o Excel mostra 01310100 pelo formato da célula
  const lido = lerPlanilha(r => (r === "J20" ? "1310100" : ""), r => r === "J20")
  assert.equal(lido.campos.cep, "01310100")
})

test("pedido no CPF não precisa de IE", () => {
  const cpf = planilha(m => ((m.D16 = ""), (m.K16 = "52998224725"), (m.D17 = "")))
  assert.deepEqual(erros(cpf), [])
  assert.ok(erros(planilha(m => (m.D17 = ""))).some(a => a.k === "ie")) // no CNPJ continua obrigatória
})

test("entrega O MESMO DE FATURAMENTO: vale no endereço ou na razão social, sempre para conferir", () => {
  const casos: ((m: Record<string, string>) => void)[] = [() => {}, m => ((m.D30 = ""), (m.D27 = "O MESMO DE FATURAMENTO"))]
  for (const mudar of casos) {
    const l = planilha(mudar)
    const a: Achado[] = validar(l.campos, l.itens, SP).filter(x => x.secao === "Entrega")
    assert.equal(a.length, 1)
    assert.equal(a[0].status, "aviso")
    assert.match(a[0].msg, /confirme/)
  }
})

test("modelo pelo nome do equipamento: Z20 = HERA Z20, HS40 P = HS40 PREMIUM", () => {
  assert.equal(acharModelo("Z20"), "HERA Z20")
  assert.equal(acharModelo("hera z20"), "HERA Z20")
  assert.equal(acharModelo("HS40 P"), "HS40 PREMIUM")
  assert.equal(acharModelo("HS40 STD"), "HS40")
  assert.equal(acharModelo("V8"), "V8") // não confunde com V8 Echo
  assert.equal(acharModelo("XYZ"), undefined)
})

test("Intenção e forma de pagamento: valem as caixas de seleção, mesmo com a célula vazia", () => {
  const controles = new Map([["ComboBox13", "\x00\x01Consumo\x00Arial"], ["ComboBox8", "ANTECIPADO + BBJ\x00Calibri"]])
  const l = lerPlanilha(() => "", () => false, controles)
  assert.equal(l.campos.intencao, "Consumo")
  assert.equal(l.campos.forma, "ANTECIPADO + BB") // a opção mais longa que aparece
})

test("LP: item avulso permitido é aviso; item que não está na LP do modelo é erro", () => {
  const avulso = erros(planilha(m => ((m.B53 = "1"), (m.F53 = "TRANSDUTOR MICRO CONVEXO CA4-10M"))))
  assert.deepEqual(avulso, [])
  const l = planilha(m => ((m.B53 = "1"), (m.F53 = "TRANSDUTOR MICRO CONVEXO CA4-10M")))
  const outro = validar(l.campos, l.itens, SP)
  assert.ok(outro.some(a => a.status === "aviso" && /transdutor adicional.*CA4-10M.*opcional/.test(a.msg))) // além do EX padrão: perguntar pelo opcional
  // transdutor que existe na LP de outro modelo (Z20), mas não na do V4
  assert.ok(erros(planilha(m => ((m.B53 = "1"), (m.F53 = "TRANSDUTOR MATRICIAL LM2-18")))).some(a => /não consta na LP do V4/.test(a.msg)))
})

test("nome do arquivo: acentos, espaços e maiúsculas não contam; nome errado pede conferência", () => {
  const l = planilha()
  const arq = (n: string) => validar(l.campos, l.itens, SP, [n]).filter(a => a.k === "arquivo")
  assert.equal(arq("PEDIDO - Clínica  Exemplo - V4 EX.xlsm")[0].status, "ok")
  assert.equal(arq("PEDIDO - CLINICA EXEMPLO - V4.pdf")[0].status, "aviso")
  assert.match(arq("PEDIDO - CLINICA EXEMPLO - V4.pdf")[0].msg, /PEDIDO_BO_20260000000001_CLINICA EXEMPLO_SAO PAULO SP_V4 EX|PEDIDO_BO_/)
  // formato novo: PEDIDO_BO_CLIENTE_CIDADE UF_EQUIPAMENTO
  const novo = arq("PEDIDO_BO_20260000000001_CLINICA EXEMPLO_SÃO PAULO SP_V4 EX.pdf")
  assert.equal(novo[0]?.status, "ok", JSON.stringify(novo))
})

test("cartão CNPJ: telefone diferente não é divergência", () => {
  const cartao = { campos: { cnpj: "11.222.333/0001-81", tel: "(11) 4000-0000" }, itens: [], doc: "outro" as const }
  const j = juntar([{ nome: "pedido.xlsm", tipo: "excel", lido: planilha() }, { nome: "cartao.pdf", tipo: "pdf", lido: cartao }])
  assert.deepEqual(j.achados, [])
})

test("PDF do pedido: lê os campos pelos rótulos", () => {
  // texto do PDF do pedido preenchido; o LibreOffice desenhou os controles ActiveX por cima (V8V4, SIMSIM): o Excel não faz isso
  const t = readFileSync(new URL("./fixtures/pedido-pdf.txt", import.meta.url), "utf8")
    .replace("V8V4", "V4").replace("EX: SIMSIM", "EX: SIM").replace("KIT LV: SIMNÃO", "KIT LV: NÃO").replace("KIT CV: SIMSIM", "KIT CV: NÃO").replace("CardiologiaImagem Geral", "Imagem Geral")
  const { campos: c, itens } = lerDocumento(t)
  assert.equal(c.bo, "BO_20260000000001")
  assert.equal(c.razao, "CLINICA DE DIAGNOSTICO POR IMAGEM SANTA CLARA EXEMPLO")
  assert.equal(c.cnpj, "11222333000181")
  assert.equal(c.cep, "01310100")
  assert.equal(c.cidade, "SAO PAULO")
  assert.equal(c.uf, "SP")
  assert.equal(c.email, "A@B.COM")
  assert.equal(c.numero, "1000")
  assert.equal(c.vendedor, "Joao Teste")
  assert.equal(c.modelo, "V4")
  assert.equal(c.ex, "SIM")
  assert.equal(c.qtd, "1")
  assert.equal(c.e_endereco, "O MESMO DE FATURAMENTO")
  assert.equal(valorNum(c.total), 30000000)
  assert.equal(c.forma, "ANTECIPADO")
  assert.deepEqual(itens.slice(0, 4).map(i => i.qtd), ["1", "1", "1", "1"])
  assert.match(itens[1].descricao, /TRANSDUTOR CONVEXO/)
  assert.equal(c.data, "2026-11-16") // o PDF de teste saiu como 11/16/2026
})

test("valor impresso duas vezes (célula + controle) vira um só", () => {
  const t = "1. DADOS PARA FATURAMENTO\n*UF:  SPSP\n2. DADOS PARA ENTREGA\nDESCRIÇÃO DO EQUIPAMENTO\nMODELO: V4  EX: SIMSIM  1\n*VALOR TOTAL (R$): 10\n*FORMAS DE PAGAMENTO:ANTECIPADOANTECIPADO"
  const { campos } = lerDocumento(t)
  assert.equal(campos.uf, "SP")
  assert.equal(campos.ex, "SIM")
  assert.equal(campos.qtd, "1")
  assert.equal(campos.forma, "ANTECIPADO")
})

test("OCR de imagem: pega o principal e diverge do Excel só como aviso", () => {
  const ocr = lerDocumento(readFileSync(new URL("./fixtures/pedido-ocr.txt", import.meta.url), "utf8"))
  assert.equal(ocr.campos.cnpj, "11222333000181")
  assert.match(ocr.campos.razao ?? "", /CLINICA DE DIAGNOSTICO/)
  const j = juntar([
    { nome: "pedido.xlsm", tipo: "excel", lido: planilha() },
    { nome: "foto.png", tipo: "imagem", lido: ocr },
  ])
  assert.equal(j.campos.cnpj, "11222333000181") // vale o Excel
  assert.ok(j.achados.length > 0)
  assert.ok(j.achados.every(a => a.status === "aviso"))
})

test("divergência entre Excel e PDF é erro", () => {
  const pdf = planilha(m => (m.J20 = "01310200"))
  const j = juntar([{ nome: "a.xlsm", tipo: "excel", lido: planilha() }, { nome: "a.pdf", tipo: "pdf", lido: pdf }])
  assert.equal(j.achados.length, 1)
  assert.equal(j.achados[0].status, "erro")
  assert.match(j.achados[0].msg, /01310100.*01310200/)
})

test("vendedores editáveis: incluído passa a valer, removido deixa de valer", async () => {
  const { usarVendedores } = await import("./rules.ts")
  const l = planilha(m => (m.M9 = "Maria Nova"))
  assert.ok(erros(l).some(a => a.k === "vendedor"))
  usarVendedores(undefined, ["Maria Nova"]) // versão antiga guardava só os extras
  assert.ok(!erros(l).some(a => a.k === "vendedor"))
  const vend = planilha().campos.vendedor
  usarVendedores(VENDEDORES_TESTE.filter(v => v.toUpperCase() !== vend?.toUpperCase())) // saiu da empresa
  assert.ok(erros(planilha()).some(a => a.k === "vendedor"))
  usarVendedores(VENDEDORES_TESTE)
})

test("pedido gerado pelo app em caixa alta (VISITA, IMAGEM GERAL, CONSUMO) passa no validador", () => {
  const l = planilha(m => Object.assign(m, { I8: "VISITA", M8: "IMAGEM GERAL", I10: "CONSUMO", I11: "NÃO", M11: "HUMANO", M10: "CLÍNICA PARTICULAR", M9: "JOAO TESTE" }))
  assert.deepEqual(erros(l), [])
})

test("LP: valor igual ou abaixo da promoção pede aprovação de preço", () => {
  // V4 EX na promoção da LP: R$ 120.000; o pedido de teste vale R$ 300.000 (acima): sem alerta
  const acima = planilha()
  assert.ok(!validar(acima.campos, acima.itens, SP).some(a => /aprovação de preço/.test(a.msg)))
  for (const valor of ["120000", "110000"]) {
    const l = planilha(m => Object.assign(m, { L94: valor, E99: valor }))
    const a: Achado | undefined = validar(l.campos, l.itens, SP).find(x => /aprovação de preço/.test(x.msg))
    assert.ok(a, `R$ ${valor} deveria pedir aprovação`)
    assert.equal(a.status, "aviso")
    assert.match(a.msg, /V4 EX \(R\$\s?120\.000,00\)/)
  }
  const kit = planilha(m => Object.assign(m, { L94: "130000", E99: "130000", K47: "SIM", L47: "1", B53: "1", F53: "TRANSDUTOR SETORIAL ADULTO PA1-5AED", B54: "1", F54: "[HW/SW] V4 CV KIT BR" }))
  assert.match(validar(kit.campos, kit.itens, SP).find(x => /aprovação/.test(x.msg))?.msg ?? "", /EX \+ KIT CV \(R\$\s?130\.000,00\)/)
})

test("valores mostrados no padrão brasileiro", () => {
  assert.equal(exibir("cep", "05874030"), "05874-030")
  assert.equal(exibir("e_cep", "5874030"), "5874030") // 7 dígitos: mostra como está (o erro aponta)
  assert.equal(exibir("cnpj", "11222333000181"), "11.222.333/0001-81")
  assert.match(exibir("total", "300000"), /^R\$\s?300\.000,00$/)
  assert.equal(exibir("forma", "ANTECIPADO"), "ANTECIPADO")
})

test("Carla: pedido fora da ESCOLA EXEMPLO (Visita, sem escola/evento) é válido; da ESCOLA EXEMPLO pede conferência", () => {
  const fora = planilha(m => ((m.M9 = "Carla Escola"), (m.I8 = "Visita"), delete m.I9))
  const achados = validar(fora.campos, fora.itens, SP).filter(a => /evento/i.test(a.campo))
  assert.ok(!achados.some(a => a.status === "erro"), JSON.stringify(achados))
  const daEscola = planilha(m => ((m.M9 = "Carla Escola"), (m.I8 = "Escola"), (m.I9 = "ESCOLA EXEMPLO")))
  assert.ok(validar(daEscola.campos, daEscola.itens, SP).some(a => /evento/i.test(a.campo) && a.status === "aviso"))
})
