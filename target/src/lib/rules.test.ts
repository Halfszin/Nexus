import { test } from "node:test"
import assert from "node:assert/strict"
import "./fixtures/planilhas-teste.ts"
import {
  avisoDoDia, formatarValor, garantiaPadrao, normalizarBO, sugerirLocal, eventoPara, validarDoc, centavos, nomeArquivo, pendencias, novoPedido,
  situacao, situacaoDe, obrigatorios, parcelas, prazoValido, mascaraDoc, hojeSP, serialExcel, lerTexto, type Pedido,
} from "./rules.ts"

test("BO", () => {
  assert.equal(normalizarBO("20260000000001"), "BO_20260000000001")
  assert.equal(normalizarBO("bo_0001"), "BO_0001")
  assert.equal(normalizarBO("BO_BO_0001"), "BO_0001")
  assert.equal(normalizarBO("BO 12a"), null)
})

test("LOCAL", () => {
  assert.deepEqual(sugerirLocal("Hospital São Lucas Ltda"), { local: "", tipo: "hospital" })
  assert.equal(sugerirLocal("Irmandade da Santa Casa de Santos").tipo, "hospital")
  assert.equal(sugerirLocal("Materiais Hospitalares Silva").tipo, "ambiguo")
  assert.equal(sugerirLocal("Comércio de Produtos para Hospital").tipo, "ambiguo")
  assert.deepEqual(sugerirLocal("Clínica Exemplo"), { local: "Clínica Particular", tipo: "clinica" })
})

test("evento", () => {
  assert.deepEqual(eventoPara("Carla Escola"), { evento: "ESCOLA EXEMPLO", precisaConfirmar: true })
  assert.deepEqual(eventoPara("Joao Teste"), { evento: "", precisaConfirmar: false }) // I9 só leva nome de escola/evento
})

test("CPF/CNPJ", () => {
  assert.equal(validarDoc("529.982.247-25").ok, true)
  assert.equal(validarDoc("529.982.247-24").ok, false)
  assert.equal(validarDoc("111.111.111-11").ok, false)
  assert.equal(validarDoc("11.222.333/0001-81").ok, true)
  assert.equal(validarDoc("11.222.333/0001-80").ok, false)
  assert.equal(validarDoc("12.ABC.345/01DE-35").ok, true) // exemplo oficial do CNPJ alfanumérico
  assert.equal(validarDoc("123").tipo, "")
})

test("máscara de CPF/CNPJ", () => {
  assert.equal(mascaraDoc("52998224725"), "529.982.247-25")
  assert.equal(mascaraDoc("529982"), "529.982")
  assert.equal(mascaraDoc("5299"), "529.9")
  assert.equal(mascaraDoc("11222333000181"), "11.222.333/0001-81")
  assert.equal(mascaraDoc("112223330001819999"), "11.222.333/0001-81") // corta em 14
  assert.equal(mascaraDoc("ab11.222-333/0001x81"), "11.222.333/0001-81") // só números
  assert.equal(mascaraDoc(""), "")
})

test("valores", () => {
  assert.equal(centavos("R$ 350.000,00"), 35000000)
  assert.equal(centavos("1234,5"), 123450)
  assert.equal(centavos("12,345"), null)
  assert.equal(centavos(""), null)
})

test("nome do arquivo", () => {
  const base = { bo: "20260000000001", cidade: "Belém", uf: "PA" }
  assert.equal(nomeArquivo({ ...base, cliente: "Maria Oliveira Souza", maquina: "V6", config: { ex: true, cardio: false, d4: false } }), "PEDIDO_BO_20260000000001_MARIA OLIVEIRA SOUZA_BELÉM PA_V6 EX")
  assert.equal(nomeArquivo({ ...base, cliente: 'Clínica "A/B"_x', maquina: "V4", config: { ex: true, cardio: true, d4: true } }), "PEDIDO_BO_20260000000001_CLÍNICA A B X_BELÉM PA_V4 CV LV")
  assert.equal(garantiaPadrao("HERA Z20"), "GARANTIA 3 ANOS")
  assert.equal(garantiaPadrao("V6"), "GARANTIA 2 ANOS")
})

export function pedidoCompleto(): Pedido {
  const p = novoPedido()
  const end = { endereco: "Av. Paulista", numero: "1000", complemento: "", bairro: "Bela Vista", cep: "01310-100", cidade: "São Paulo", uf: "SP", cepValidado: true }
  Object.assign(p, {
    bo: "20260000000001", vendedor: "Joao Teste", evento: "VISITA", modelo: "V4", configConfirmada: true,
    compatibilidadeConfirmada: true, valorGlobal: "300.000,00", pagamentoConfirmado: true,
  })
  Object.assign(p.cliente, end, { nome: "Clínica Exemplo", doc: "11.222.333/0001-81", ie: "ISENTO", contato: "Ana", telefone: "(11) 3333-4444", celular: "(11) 91234-5678", email: "a@b.com" })
  return p
}

test("pendências", () => {
  assert.deepEqual(pendencias(pedidoCompleto()), [])
  assert.ok(pendencias(novoPedido()).length > 10)

  const sem = pedidoCompleto(); sem.config.ex = false
  assert.ok(pendencias(sem).some(m => m.includes("nenhuma configuração")))

  const hosp = pedidoCompleto(); hosp.cliente.nome = "Hospital Bom Jesus"; hosp.local = ""
  assert.ok(pendencias(hosp).some(m => m.includes("escolher na lista")))
  hosp.local = "Hospital Particular"
  assert.ok(pendencias(hosp).some(m => m.includes("Particular/Público")))
  hosp.localConfirmado = true
  assert.deepEqual(pendencias(hosp), [])

  const daEscola = pedidoCompleto(); daEscola.vendedor = "Carla Escola"
  assert.ok(pendencias(daEscola).some(m => m.includes("ESCOLA EXEMPLO")))
  // fora da ESCOLA EXEMPLO: Visita, sem escola/evento, confirmado com ela → sem pendência de evento
  Object.assign(daEscola, { evento: "", meio: "Visita", eventoConfirmado: true })
  assert.ok(!pendencias(daEscola).some(m => /ESCOLA EXEMPLO|escola|evento/i.test(m)), pendencias(daEscola).join("; "))
  assert.ok(!obrigatorios(daEscola).some(o => o.campo === "evento"))
  // da ESCOLA EXEMPLO: Escola com o nome do evento
  Object.assign(daEscola, { evento: "ESCOLA EXEMPLO", meio: "Escola" })
  assert.ok(!pendencias(daEscola).some(m => /ESCOLA EXEMPLO|escola|evento/i.test(m)))

  const parcelado = pedidoCompleto()
  Object.assign(parcelado, { pagamento: "outro", forma: "ANTECIPADO + BB", sinal: "100.000,00", financiamento: "150.000,00" })
  assert.ok(pendencias(parcelado).some(m => m.includes("quanto é antecipado e quanto é financiado")))
  Object.assign(parcelado, { outros: "50.000,00" })
  assert.deepEqual(pendencias(parcelado), []) // o banco vem da forma (BB)
  // forma que não diz o banco: com financiamento, o banco é obrigatório
  parcelado.forma = "OUTROS"
  assert.ok(pendencias(parcelado).some(m => m.includes("banco")))
  parcelado.banco = "BB"
  assert.deepEqual(pendencias(parcelado), [])

  // CEP que os Correios não acham é preenchido à mão e não bloqueia
  const cep = pedidoCompleto(); cep.cliente.cepValidado = false
  assert.deepEqual(pendencias(cep), [])
  // entrega em outro endereço: obrigatórios espelham os do faturamento
  const ent = pedidoCompleto(); ent.entregaMesma = false
  assert.ok(obrigatorios(ent).some(f => f.campo === "e_endereco") && obrigatorios(ent).some(f => f.campo === "e_cep"))
})

test("empréstimo de 30 dias: verde, amarelo na metade, alerta nos últimos 5, vencido depois", () => {
  assert.equal(situacao("2026-11-01", "2026-11-14").status, "ok") // dia 13
  assert.equal(situacao("2026-11-01", "2026-11-16").status, "meio") // dia 15 (metade)
  assert.equal(situacao("2026-11-01", "2026-11-25").status, "meio") // dia 24
  assert.equal(situacao("2026-11-01", "2026-11-26").status, "alerta") // dia 25: faltam 5
  assert.deepEqual(situacao("2026-11-01", "2026-12-01"), { dia: 30, vence: "2026-12-01", restam: 0, status: "alerta", prazo: 30 })
  assert.equal(situacao("2026-11-01", "2026-12-02").status, "vencido")
  assert.equal(situacao("2026-02-01", "2026-03-03").vence, "2026-03-03") // fevereiro
})

test("empréstimo de 60 dias: alerta 5 dias antes (dia 55), amarelo a partir do dia 30", () => {
  assert.equal(situacao("2026-09-01", "2026-09-30", 60).status, "ok") // dia 29
  assert.equal(situacao("2026-09-01", "2026-10-01", 60).status, "meio") // dia 30
  assert.equal(situacao("2026-09-01", "2026-10-25", 60).status, "meio") // dia 54
  assert.equal(situacao("2026-09-01", "2026-10-26", 60).status, "alerta") // dia 55
  assert.equal(situacao("2026-09-01", "2026-10-31", 60).vence, "2026-10-31")
  assert.equal(situacao("2026-09-01", "2026-11-01", 60).status, "vencido") // dia 61
  assert.ok(prazoValido(60) && prazoValido(1) && !prazoValido(61) && !prazoValido(0) && !prazoValido(2.5))
})

test("empréstimo devolvido: a contagem para na devolução", () => {
  const e = { id: "1", nf: "1", dataNF: "2026-10-01", cliente: "", equipamento: "", devolvido: true, dataDevolucao: "2026-10-20", obs: "" }
  assert.deepEqual(situacaoDe(e, "2026-11-16"), { dia: 19, vence: "2026-10-31", restam: 11, status: "meio", prazo: 30, devolvido: true, noPrazo: true })
  assert.equal(situacaoDe({ ...e, devolvido: false, prazo: 60 }, "2026-11-16").status, "meio") // dia 46 de 60
  assert.equal(situacaoDe({ ...e, dataDevolucao: "2026-11-05" }, "2026-11-16").noPrazo, false)
  assert.equal(situacaoDe({ ...e, devolvido: false }, "2026-11-16").status, "vencido")
})

test("campos obrigatórios do pedido", () => {
  const vazio = obrigatorios(novoPedido()).map(o => o.campo)
  for (const c of ["bo", "vendedor", "nome", "doc", "cep", "endereco", "numero", "bairro", "cidade", "uf", "contato", "telefone", "email", "modelo", "valor"]) assert.ok(vazio.includes(c), c)
  assert.ok(!vazio.includes("garantia")) // já vem com GARANTIA 2 ANOS
  assert.ok(!vazio.includes("evento")) // meio Visita: sem nome de evento
  assert.deepEqual(obrigatorios(pedidoCompleto()), [])
  const escola = pedidoCompleto(); escola.meio = "Escola"; escola.evento = ""
  assert.deepEqual(obrigatorios(escola).map(o => o.campo), ["evento"])
  const semConfig = pedidoCompleto(); semConfig.config = { ex: false, cardio: false, d4: false }
  assert.deepEqual(obrigatorios(semConfig).map(o => o.campo), ["config"])
})

test("criação: pedido no CPF não pede IE", () => {
  const p = pedidoCompleto(); p.cliente.doc = "529.982.247-25"; p.cliente.ie = ""
  assert.ok(!pendencias(p).some(m => m.includes("inscrição estadual")))
  p.cliente.doc = "11.222.333/0001-81"
  assert.ok(pendencias(p).some(m => m.includes("inscrição estadual")))
})

test("datas em São Paulo", () => {
  assert.equal(hojeSP(new Date("2026-11-17T02:30:00Z")), "2026-11-16") // 23h30 em SP
  assert.equal(serialExcel("2026-11-16"), 46342)
})

test("leitura de texto", () => {
  const r = lerTexto("BO 20260000000001\nRazão Social: Hospital Teste Ltda\nCNPJ 11.222.333/0001-81 CEP 01310-100\nvendedora carla escola")
  assert.equal(r.bo, "BO_20260000000001")
  assert.equal(r.doc, "11.222.333/0001-81")
  assert.equal(r.cep, "01310-100")
  assert.equal(r.vendedor, "Carla Escola")
  assert.equal(r.nome, "Hospital Teste Ltda")
  assert.equal(r.telefone, "")
  assert.equal(lerTexto("BO 20260000000001 tel (11) 91234-5678").telefone, "(11) 91234-5678")
  const nf = lerTexto("DANFE Nº 000.123.456 SÉRIE 1 ... DATA DA EMISSÃO\n 03/11/2026")
  assert.equal(nf.dataNF, "2026-11-03")
  assert.equal(nf.nf, "000.123.456")
})

test("valor digitado vira o padrão brasileiro", () => {
  assert.equal(formatarValor("350000"), "350.000,00")
  assert.equal(formatarValor("350000,5"), "350.000,50")
  assert.equal(formatarValor("R$ 1.234.567,89"), "1.234.567,89")
  assert.equal(formatarValor("350000.50"), "350.000,50")
  assert.equal(formatarValor("abc"), "abc")
})

test("notificação: 5, 4, 3, 2, 1 dia(s) antes e só no dia seguinte ao vencimento", () => {
  // prazo de 30 dias a partir de 01/11: vence em 01/12
  const dia = (d: string) => avisoDoDia(situacao("2026-11-01", d, 30))?.titulo ?? null
  assert.equal(dia("2026-11-25"), null) // faltam 6
  assert.equal(dia("2026-11-26"), "Empréstimo vence em 5 dias")
  assert.equal(dia("2026-11-29"), "Empréstimo vence em 2 dias")
  assert.equal(dia("2026-11-30"), "Empréstimo vence amanhã")
  assert.equal(dia("2026-12-01"), null) // dia do vencimento: fora da lista pedida
  assert.equal(dia("2026-12-02"), "Empréstimo vencido") // 1 dia depois
  assert.equal(dia("2026-12-03"), null) // não repete depois
  assert.equal(dia("2028-12-01"), null) // vencido há muito tempo (ex.: dia 783 de 60): nada
})

test("CEP sem dados nos Correios bloqueia o pedido; sem conexão não bloqueia", () => {
  const p = pedidoCompleto()
  assert.deepEqual(pendencias(p).filter(m => m.includes("CEP")), [])
  p.cliente.cepSemDados = true
  assert.ok(pendencias(p).some(m => m.includes("Correios não têm dados")))
  assert.ok(obrigatorios(p).some(f => f.campo === "cep"))
  p.cliente.cepSemDados = false // CEP trocado ou Correios fora do ar: segue
  assert.ok(!obrigatorios(p).some(f => f.campo === "cep"))
})

test("lista personalizada vazia não conta como configuração", () => {
  const p = pedidoCompleto()
  p.itens = []
  assert.ok(pendencias(p).some(m => m.includes("nenhuma configuração")))
  p.itens = [{ codigo: "X", descricao: "TRANSDUTOR", nota: "", qtd: 0, bloco: "ADICIONAL" }]
  assert.ok(pendencias(p).some(m => m.includes("quantidade de cada item")))
})

test("pagamento 100% (DLL, banco próprio, crédito Samsung): só valor e forma bastam", () => {
  const p = pedidoCompleto()
  Object.assign(p, { pagamento: "outro", forma: "100% DLL", antecipado: "", sinal: "", financiamento: "", outros: "", banco: "", pagamentoConfirmado: true })
  assert.ok(!pendencias(p).some(m => /Pagamento/.test(m)), pendencias(p).join("; "))
  assert.deepEqual(parcelas(p), { antecipado: 0, sinal: 0, financiamento: centavos(p.valorGlobal), outros: 0, banco: "DLL" })
  p.forma = "100% PLATAFORMA SANTANDER"
  assert.equal(parcelas(p)?.banco, "PLATAFORMA SANTANDER")
  // ANTECIPADO + DLL: precisa da divisão
  p.forma = "ANTECIPADO + DLL"
  assert.ok(pendencias(p).some(m => /quanto é antecipado e quanto é financiado/.test(m)))
  Object.assign(p, { antecipado: "100.000,00", financiamento: "200.000,00" })
  assert.ok(!pendencias(p).some(m => /Pagamento/.test(m)), pendencias(p).join("; ")) // banco vem da forma (DLL)
  // OUTROS sem parcelas continua pedindo a soma
  Object.assign(p, { forma: "OUTROS", antecipado: "", financiamento: "" })
  assert.ok(pendencias(p).some(m => /não somam/.test(m)))
})
