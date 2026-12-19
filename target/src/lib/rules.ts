// Regras do robô Pedidos TARGET (manual de 16/11/2026) e do controle de empréstimos.
// Tudo que é regra de negócio fica aqui, sem React, para ser testado com `npm test`.

// lista de vendedores cadastrada em Configurações (o app não vem com nomes).
// Sem lista salva valem os incluídos na versão antiga (que guardava só os extras).
let listaAtual: string[] = []
export function usarVendedores(lista: string[] | undefined, extrasAntigos: string[] = []) {
  listaAtual = lista ?? [...extrasAntigos]
}
/** Vendedores autorizados hoje. */
export const vendedores = (): string[] => listaAtual

// Valores escritos exatamente como nas listas do template TANGO (aba Datas).
export const PADRAO = {
  rep: "TARGET",
  intencao: "Consumo",
  demo: "Não",
  uso: "Humano",
  especialidade: "Imagem Geral",
  meio: "Visita",
  local: "Clínica Particular",
  entregaMesma: "O MESMO DE FATURAMENTO",
}

export type Endereco = {
  endereco: string
  numero: string // número ou SN
  complemento: string
  bairro: string
  cep: string
  cidade: string
  uf: string
  cepValidado: boolean // validado nos Correios para o CEP atual
  cepSemDados?: boolean // os Correios responderam que não têm dados deste CEP: o pedido não segue
}

/** Item da configuração personalizada do equipamento (bloco: EX, LV, CV, OPCIONAL ou ADICIONAL). */
export type ItemPedido = { codigo: string; descricao: string; nota: string; qtd: number; bloco: string }

export type Pedido = {
  bo: string
  vendedor: string
  evento: string
  eventoConfirmado: boolean
  especialidade: string
  meio: string
  local: string
  localConfirmado: boolean
  cliente: Endereco & {
    nome: string
    doc: string
    ie: string // número ou ISENTO
    contato: string
    telefone: string
    celular: string
    email: string
  }
  entregaMesma: boolean
  entrega: Endereco & { destinatario: string; doc: string; contato: string; telefone: string; email: string }
  modelo: string // um da lista de modelos do template; os componentes vêm do catálogo dele
  qtdMaquinas: number
  config: { ex: boolean; cardio: boolean; d4: boolean } // EX, KIT CV, KIT LV
  // lista de componentes editada (itens tirados do kit ou adicionados da LP); sem ela valem os kits do catálogo
  itens?: ItemPedido[] | null
  configConfirmada: boolean
  compatibilidadeConfirmada: boolean
  valorGlobal: string // texto digitado, ex. "350.000,00"
  pagamento: "avista" | "outro"
  forma: string // forma de pagamento da lista do template (à vista = ANTECIPADO)
  antecipado: string
  sinal: string
  financiamento: string
  outros: string
  banco: string
  pagamentoConfirmado: boolean
  observacoes: string
  garantia: string // uma opção da caixa de garantia do template (C358)
  ficha?: Record<string, string> // ficha do pedido para o e-mail (campos editados à mão; o resto vem do pedido)
  resumoConfirmado: boolean
}

const endVazio = (): Endereco => ({ endereco: "", numero: "", complemento: "", bairro: "", cep: "", cidade: "", uf: "", cepValidado: false })

export function novoPedido(): Pedido {
  return {
    bo: "",
    vendedor: "",
    evento: "",
    eventoConfirmado: false,
    especialidade: PADRAO.especialidade,
    meio: PADRAO.meio,
    local: PADRAO.local,
    localConfirmado: false,
    cliente: { ...endVazio(), nome: "", doc: "", ie: "", contato: "", telefone: "", celular: "", email: "" },
    entregaMesma: true,
    entrega: { ...endVazio(), destinatario: "", doc: "", contato: "", telefone: "", email: "" },
    modelo: "",
    qtdMaquinas: 1,
    config: { ex: true, cardio: false, d4: false }, // sugere EX, mas exige confirmação
    configConfirmada: false,
    compatibilidadeConfirmada: false,
    valorGlobal: "",
    pagamento: "avista", // sugere à vista, mas exige confirmação
    forma: "ANTECIPADO",
    antecipado: "",
    sinal: "",
    financiamento: "",
    outros: "",
    banco: "",
    pagamentoConfirmado: false,
    observacoes: "",
    garantia: "GARANTIA 2 ANOS",
    resumoConfirmado: false,
  }
}

/** BO_NUMERAÇÃO: aceita com ou sem BO_, sem duplicar o prefixo e preservando zeros à esquerda. */
export function normalizarBO(s: string): string | null {
  const n = s.trim().toUpperCase().replace(/\s+/g, "").replace(/^(BO_?)+/, "")
  return /^\d+$/.test(n) ? `BO_${n}` : null
}

/**
 * LOCAL pela razão social. "hospital": o manual pede HOSPITAL genérico, mas o template só tem Hospital Particular e
 * Hospital Público e o manual proíbe presumir qual; o LOCAL fica vazio até o responsável escolher.
 * "ambiguo": indício fraco (hospitalar, fornecedor), fica Clínica Particular mas exige confirmação.
 */
export function sugerirLocal(razao: string): { local: string; tipo: "clinica" | "hospital" | "ambiguo" } {
  const r = semAcento(razao).toUpperCase()
  const fornecedor = /\b(MATERIA(L|IS)|PRODUTOS?|COMERCIO|DISTRIBUI\w*|SUPRIMENTOS?|EQUIPAMENTOS?|ARTIGOS?)\b/.test(r)
  if (/\b(HOSPITAL|SANTA CASA)\b/.test(r) && !fornecedor) return { local: "", tipo: "hospital" }
  if (/\b(HOSPITAL|SANTA CASA|HOSPITALAR(ES)?)\b/.test(r)) return { local: PADRAO.local, tipo: "ambiguo" }
  return { local: PADRAO.local, tipo: "clinica" }
}

/**
 * Nome escola/evento (I9): só recebe o nome da escola ou do evento (obrigatório quando o meio é Escola ou Evento).
 * O vendedor da escola parceira (Configurações → Vendedores) vende por ela (Escola, evento = nome da escola) ou fora
 * dela (Visita, sem escola/evento): o app sugere a escola e pede a confirmação; os demais começam sem evento.
 */
export const pedeNomeEvento = (meio: string) => /^(escola|evento)$/i.test(meio.trim())
let escolaAtual = { vendedor: "", nome: "" }
export function usarEscola(e?: { vendedor?: string; nome?: string }) {
  escolaAtual = { vendedor: e?.vendedor?.trim() ?? "", nome: e?.nome?.trim() ?? "" }
}
export const escola = () => escolaAtual
export const ehDaEscola = (vendedor = "") => !!escolaAtual.nome && !!vendedor && vendedor === escolaAtual.vendedor
/** O texto cita a escola parceira (sem diferenciar maiúsculas e acentos). */
export const citaEscola = (texto: string) => !!escolaAtual.nome && semAcento(texto).toUpperCase().includes(semAcento(escolaAtual.nome).toUpperCase())
export function eventoPara(vendedor: string): { evento: string; precisaConfirmar: boolean } {
  return ehDaEscola(vendedor) ? { evento: escolaAtual.nome, precisaConfirmar: true } : { evento: "", precisaConfirmar: false }
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "")
const digitos = (s: string) => s.replace(/\D/g, "")

/**
 * Máscara do campo CPF/CNPJ: só números, no máximo 14. Até 11 dígitos formata como CPF (000.000.000-00),
 * de 12 a 14 como CNPJ (00.000.000/0000-00), conforme a pessoa digita.
 */
export function mascaraDoc(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 14)
  const molde = d.length <= 11 ? "000.000.000-00" : "00.000.000/0000-00"
  let out = "", i = 0
  for (const ch of molde) {
    if (i >= d.length) break
    out += ch === "0" ? d[i++] : ch
  }
  return out
}

/** CPF ou CNPJ (inclusive o CNPJ alfanumérico de 2026) com dígitos verificadores. */
export function validarDoc(doc: string): { ok: boolean; tipo: "CPF" | "CNPJ" | "" } {
  const d = doc.toUpperCase().replace(/[.\-/\s]/g, "")
  if (/^\d{11}$/.test(d)) return { ok: cpfOk(d), tipo: "CPF" }
  if (/^[0-9A-Z]{12}\d{2}$/.test(d)) return { ok: cnpjOk(d), tipo: "CNPJ" }
  return { ok: false, tipo: "" }
}

function cpfOk(d: string) {
  if (/^(\d)\1{10}$/.test(d)) return false
  const dv = (n: number) => {
    let s = 0
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i)
    const r = (s * 10) % 11
    return r === 10 ? 0 : r
  }
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10])
}

function cnpjOk(d: string) {
  if (/^(\d)\1{13}$/.test(d)) return false
  const val = (c: string) => c.charCodeAt(0) - 48 // regra da Receita para o CNPJ alfanumérico
  const dv = (n: number) => {
    let s = 0
    for (let i = 0; i < n; i++) s += val(d[i]) * (((n - 1 - i) % 8) + 2)
    const r = s % 11
    return r < 2 ? 0 : 11 - r
  }
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13])
}

/** "R$ 1.234,56" → centavos (inteiro). Texto vazio ou inválido → null. */
export function centavos(s: string): number | null {
  const t = s.replace(/R\$|\s/g, "")
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(t)) return null
  const [int, dec = ""] = t.replace(/\./g, "").split(",")
  return Number(int) * 100 + Number(dec.padEnd(2, "0"))
}

/** Valor digitado ("350000", "350000,5", "R$ 350.000") no padrão brasileiro: "350.000,00". Ilegível: devolve como veio. */
export function formatarValor(s: string): string {
  const t = s.replace(/R\$|\s/g, "")
  const c = centavos(t) ?? (/^\d+\.\d{1,2}$/.test(t) ? Math.round(Number(t) * 100) : null) // "350000.50" também
  return c === null ? s : (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })

/** Sufixo do nome do arquivo pelos recursos contratados: kits CV/LV; só EX quando não há kit (exemplo do manual: "V4 CV LV"). */
export function sufixoConfig(c: Pedido["config"]): string {
  const kits = [c.cardio && "CV", c.d4 && "LV"].filter(Boolean).join(" ")
  return kits || (c.ex ? "EX" : "")
}

/** PEDIDO - NOME DO CLIENTE - MÁQUINA CONFIGURAÇÃO, em maiúsculas, com acentos e sem caracteres proibidos. */
// eslint-disable-next-line no-control-regex -- caracteres de controle são proibidos em nomes de arquivo
const limpaNome = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f_]/g, " ").replace(/\s+/g, " ").trim().toLocaleUpperCase("pt-BR")
const equipamentoDoNome = (maquina: string, config: Pedido["config"]) => {
  const tokens = limpaNome(maquina).split(" ").filter(Boolean)
  for (const s of sufixoConfig(config).split(" ")) if (s && !tokens.includes(s)) tokens.push(s)
  return tokens.join(" ")
}
/** Nome do .xlsm e do .pdf: PEDIDO_BO_NOME DO CLIENTE_CIDADE UF_EQUIPAMENTO (ex.: PEDIDO_BO_2026…_CLINICA X_BELEM PA_V6 EX). */
export function nomeArquivo(d: { bo: string; cliente: string; cidade: string; uf: string; maquina: string; config: Pedido["config"] }): string {
  const partes = ["PEDIDO", normalizarBO(d.bo) ?? limpaNome(d.bo), limpaNome(d.cliente), limpaNome(`${d.cidade} ${d.uf}`), equipamentoDoNome(d.maquina, d.config)]
  return partes.filter(Boolean).join("_").replace(/[. ]+$/, "")
}
/** Formato antigo do manual (item 10): PEDIDO - NOME DO CLIENTE - MÁQUINA CONFIGURAÇÃO. Aceito na validação. */
export const nomeArquivoManual = (cliente: string, maquina: string, config: Pedido["config"]) =>
  `PEDIDO - ${limpaNome(cliente)} - ${equipamentoDoNome(maquina, config)}`.replace(/[. ]+$/, "")

/** Garantia padrão: HERA Z20 tem 3 anos; os demais, 2 anos (pode mudar por acordo comercial). */
export const garantiaPadrao = (modelo: string) => (/\bZ20\b/i.test(modelo) ? "GARANTIA 3 ANOS" : "GARANTIA 2 ANOS")

/** Tudo que impede a emissão. Lista vazia = pode emitir. */
/**
 * Campos obrigatórios em todo pedido, com a chave do campo na tela (data-campo) para levar o usuário até ele.
 * Vazio ou em formato inválido conta como faltando.
 */
/** Tem o que montar no equipamento: algum kit marcado ou a lista personalizada com itens. */
export const temConfig = (p: Pedido) => (p.itens ? p.itens.length > 0 : p.config.ex || p.config.cardio || p.config.d4)

export function obrigatorios(p: Pedido): { campo: string; msg: string }[] {
  const c = p.cliente
  const lista: [string, unknown, string][] = [
    ["bo", normalizarBO(p.bo), "BO (ex.: BO_20260000000001)"],
    ["vendedor", vendedores().includes(p.vendedor), "Vendedor"],
    ["especialidade", p.especialidade.trim(), "Especialidade"],
    ["meio", p.meio.trim(), "Meio de conhecimento"],
    ["evento", !pedeNomeEvento(p.meio) || p.evento.trim(), "Nome da escola ou do evento"],
    ["local", p.local.trim(), "LOCAL"],
    ["nome", c.nome.trim(), "Nome / razão social"],
    ["doc", validarDoc(c.doc).ok, "CPF / CNPJ válido"],
    ["cep", digitos(c.cep).length === 8 && !c.cepSemDados, c.cepSemDados ? "CEP que os Correios conheçam (este não tem dados)" : "CEP (8 dígitos)"],
    ["endereco", c.endereco.trim(), "Endereço"],
    ["numero", c.numero.trim(), "Número (ou SN)"],
    ["bairro", c.bairro.trim(), "Bairro"],
    ["cidade", c.cidade.trim(), "Cidade"],
    ["uf", /^[A-Z]{2}$/.test(c.uf), "UF"],
    ["contato", c.contato.trim(), "Contato"],
    ["telefone", digitos(c.telefone).length >= 10 || digitos(c.celular).length >= 10, "Telefone ou celular com DDD"],
    ["email", /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email.trim()), "E-mail válido"],
    ["modelo", p.modelo.trim(), "Modelo do equipamento"],
    ["config", temConfig(p), "Configuração (EX, KIT LV, KIT CV ou itens escolhidos)"],
    ["valor", (centavos(p.valorGlobal) ?? 0) > 0, "Valor do pedido"],
    ["garantia", p.garantia.trim(), "Garantia"],
  ]
  // entrega em outro endereço: os mesmos obrigatórios do faturamento (chaves com "e_")
  if (!p.entregaMesma) {
    const e = p.entrega
    lista.push(
      ["e_destinatario", e.destinatario.trim(), "Entrega: destinatário"],
      ["e_doc", validarDoc(e.doc).ok, "Entrega: CPF / CNPJ válido"],
      ["e_cep", digitos(e.cep).length === 8 && !e.cepSemDados, e.cepSemDados ? "Entrega: CEP que os Correios conheçam (este não tem dados)" : "Entrega: CEP (8 dígitos)"],
      ["e_endereco", e.endereco.trim(), "Entrega: endereço"],
      ["e_numero", e.numero.trim(), "Entrega: número (ou SN)"],
      ["e_bairro", e.bairro.trim(), "Entrega: bairro"],
      ["e_cidade", e.cidade.trim(), "Entrega: cidade"],
      ["e_uf", /^[A-Z]{2}$/.test(e.uf), "Entrega: UF"],
      ["e_contato", e.contato.trim(), "Entrega: contato"],
      ["e_telefone", digitos(e.telefone).length >= 10, "Entrega: telefone com DDD"],
      ["e_email", /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.email.trim()), "Entrega: e-mail válido"],
    )
  }
  return lista.filter(([, ok]) => !ok).map(([campo, , msg]) => ({ campo, msg }))
}

/** Banco/financiadora que a forma de pagamento já diz ("100% DLL" → DLL, "ANTECIPADO + BB" → BB). */
export const bancoDaForma = (forma: string) => (/^(OUTROS|ANTECIPADO)$/i.test(forma.trim()) ? "" : forma.replace(/^100%\s*|^ANTECIPADO\s*\+\s*/i, "").trim())

/**
 * Parcelas do pagamento em centavos (o total do template é financiado + antecipado + sinal + outros). Com tudo em
 * branco e forma de um pagador só ("100% DLL", "100% BANCO PROPRIO", "CREDITO SAMSUNG"), o valor todo é o financiamento;
 * as formas "ANTECIPADO + …" pedem a divisão. null se algum valor digitado for inválido.
 */
export function parcelas(p: Pedido): { antecipado: number; sinal: number; financiamento: number; outros: number; banco: string } | null {
  const campos = [p.antecipado, p.sinal, p.financiamento, p.outros]
  const v = campos.map(x => (x.trim() ? centavos(x) : 0))
  if (v.some(x => x === null)) return null
  const [antecipado, sinal, financiamento, outros] = v as number[]
  const banco = p.banco.trim() || bancoDaForma(p.forma)
  if (campos.every(x => !x.trim()) && /^(100%|CREDITO SAMSUNG)/i.test(p.forma.trim()))
    return { antecipado: 0, sinal: 0, financiamento: centavos(p.valorGlobal) ?? 0, outros: 0, banco }
  return { antecipado, sinal, financiamento, outros, banco }
}

export function pendencias(p: Pedido): string[] {
  const out: string[] = []
  const falta = (cond: unknown, msg: string) => !cond && out.push(msg)

  falta(normalizarBO(p.bo), "BO ausente ou inválida")
  falta(vendedores().includes(p.vendedor), "Vendedor não selecionado da lista autorizada")
  if (ehDaEscola(p.vendedor)) falta(p.eventoConfirmado, `Confirmar com o vendedor: pedido da ${escolaAtual.nome} (Escola) ou fora da ${escolaAtual.nome} (Visita)`)
  if (pedeNomeEvento(p.meio)) falta(p.evento.trim(), `Informar o nome ${/escola/i.test(p.meio) ? "da escola" : "do evento"}`)
  falta(p.garantia.trim(), "Garantia")
  const loc = sugerirLocal(p.cliente.nome).tipo
  falta(p.local, "LOCAL: escolher na lista do template")
  if (loc === "hospital") falta(p.localConfirmado, "LOCAL: o manual pede HOSPITAL, mas o template só tem Hospital Particular/Público; confirmar a escolha com o responsável")
  if (loc === "ambiguo") falta(p.localConfirmado, "LOCAL ambíguo pela razão social: confirmar")

  const c = p.cliente
  falta(c.nome.trim(), "Cliente: nome/razão social")
  falta(validarDoc(c.doc).ok, "Cliente: CPF/CNPJ inválido")
  if (validarDoc(c.doc).tipo !== "CPF") falta(c.ie.trim(), "Cliente: inscrição estadual ou ISENTO") // no CPF não há IE
  out.push(...pendEndereco("Cliente", c))
  falta(c.contato.trim(), "Cliente: nome do contato")
  falta(digitos(c.telefone).length >= 10 || digitos(c.celular).length >= 10, "Cliente: telefone ou celular com DDD")
  falta(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email.trim()), "Cliente: e-mail")

  if (!p.entregaMesma) {
    const e = p.entrega
    falta(e.destinatario.trim(), "Entrega: destinatário")
    out.push(...pendEndereco("Entrega", e))
    falta(e.contato.trim() && digitos(e.telefone).length >= 10, "Entrega: contato e telefone do destinatário")
  }

  falta(p.modelo.trim(), "Equipamento: modelo")
  falta(Number.isInteger(p.qtdMaquinas) && p.qtdMaquinas >= 1, "Equipamento: quantidade de máquinas")
  falta(temConfig(p), "Equipamento: nenhuma configuração escolhida")
  if (p.itens) falta(p.itens.every(i => Number.isInteger(i.qtd) && i.qtd >= 1), "Equipamento: quantidade de cada item (1 ou mais)")
  falta(p.configConfirmada, "Confirmar a configuração")
  falta(p.compatibilidadeConfirmada, "Confirmar a compatibilidade técnica dos componentes")

  const total = centavos(p.valorGlobal)
  falta(total && total > 0, "Valor do pedido")
  if (p.pagamento === "outro" && total) {
    falta(p.forma && p.forma !== "ANTECIPADO", "Pagamento: escolher a forma de pagamento")
    const pc = parcelas(p)
    if (!pc) out.push("Pagamento: valor inválido")
    else if (pc.financiamento + pc.antecipado + pc.sinal + pc.outros !== total)
      out.push(/^ANTECIPADO \+/.test(p.forma) ? `Pagamento: informe quanto é antecipado e quanto é financiado (${p.forma})` : "Pagamento: as parcelas não somam o valor global")
    else if (pc.financiamento > 0) falta(pc.banco, "Pagamento: informar o banco do financiamento")
  }
  falta(p.pagamentoConfirmado, "Confirmar a condição de pagamento")
  return out
}

function pendEndereco(onde: string, e: Endereco): string[] {
  const out: string[] = []
  if (!e.endereco.trim() || !e.numero.trim() || !e.bairro.trim() || !e.cidade.trim() || !/^[A-Z]{2}$/.test(e.uf)) out.push(`${onde}: endereço, número (ou SN), bairro, cidade e UF`)
  if (digitos(e.cep).length !== 8) out.push(`${onde}: CEP`)
  // os Correios responderam que não há dados do CEP: não segue (sem conexão não bloqueia; aí o endereço é digitado)
  else if (e.cepSemDados) out.push(`${onde}: os Correios não têm dados deste CEP; confira o CEP com o cliente (o pedido não pode seguir)`)
  return out
}

// ---------- datas (fuso America/Sao_Paulo) ----------

/** Hoje em São Paulo, AAAA-MM-DD. */
export function hojeSP(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora)
}

const utc = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return Date.UTC(y, m - 1, d)
}

export const diasEntre = (de: string, ate: string) => Math.round((utc(ate) - utc(de)) / 86400000)

export function somaDias(iso: string, n: number): string {
  return new Date(utc(iso) + n * 86400000).toISOString().slice(0, 10)
}

export const isoParaBR = (iso: string) => iso.split("-").reverse().join("/")

/** Número de série de data do Excel (evita a troca dia/mês do Excel via COM). */
export const serialExcel = (iso: string) => diasEntre("1899-12-30", iso)

// ---------- empréstimos ----------

export const PRAZO_DIAS = 30 // padrão de cada empréstimo
export const PRAZO_MAX = 60
export const AVISO_DIAS = 5 // "prestes a expirar" nos últimos dias do prazo
export const prazoValido = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= PRAZO_MAX

export type Emprestimo = {
  id: string
  nf: string
  dataNF: string // data de emissão da NF: o dia 0 da contagem
  cliente: string
  cnpj?: string
  equipamento: string
  modelo?: string // V4, V6, HERA Z20…
  numeroSerie?: string
  devolvido: boolean
  dataDevolucao?: string
  obs: string
  arquivoNF?: string // cópia da NF anexada, em Documentos/TARGET/NFs
  prazo?: number // dias (1 a 60); sem valor = 30
  valorNF?: string // valor total da nota, "350.000,00"
  cidade?: string // onde o equipamento está (município e UF do destinatário)
  uf?: string
}

/** Marca (ou desfaz) a devolução de um empréstimo, com a data de hoje. */
export const alternarDevolucao = (lista: Emprestimo[], id: string, hoje = hojeSP()) =>
  lista.map(x => (x.id === id ? { ...x, devolvido: !x.devolvido, dataDevolucao: x.devolvido ? undefined : hoje } : x))

/** Situação de um empréstimo: a contagem para no dia da devolução. */
export function situacaoDe(e: Emprestimo, hoje = hojeSP()) {
  const s = situacao(e.dataNF, e.devolvido && e.dataDevolucao ? e.dataDevolucao : hoje, e.prazo ?? PRAZO_DIAS)
  return { ...s, devolvido: e.devolvido, noPrazo: s.dia <= s.prazo }
}

/**
 * Situação pelo prazo do empréstimo (contado da emissão da nota, dia 0):
 * ok (verde) na primeira metade, meio (amarelo) da metade em diante, alerta (vermelho, prestes a expirar) nos
 * últimos 5 dias, vencido depois do prazo.
 */
export function situacao(dataNF: string, hoje = hojeSP(), prazo = PRAZO_DIAS) {
  const dia = diasEntre(dataNF, hoje)
  const vence = somaDias(dataNF, prazo)
  const restam = prazo - dia
  const status: "ok" | "meio" | "alerta" | "vencido" = dia > prazo ? "vencido" : restam <= AVISO_DIAS ? "alerta" : dia >= prazo / 2 ? "meio" : "ok"
  return { dia, vence, restam, status, prazo }
}
/**
 * Notificação do Windows para um empréstimo em aberto: nos 5 dias antes de vencer (faltam 5, 4, 3, 2, 1) e uma vez
 * no dia seguinte ao vencimento. Fora desses dias (inclusive vencidos há mais tempo), nenhuma: não polui a barra.
 */
export function avisoDoDia(s: ReturnType<typeof situacao>): { titulo: string; texto: string } | null {
  if (s.restam >= 1 && s.restam <= AVISO_DIAS)
    return { titulo: s.restam === 1 ? "Empréstimo vence amanhã" : `Empréstimo vence em ${s.restam} dias`, texto: `vence em ${s.restam} dia(s) (dia ${s.dia} de ${s.prazo})` }
  if (s.restam === -1) return { titulo: "Empréstimo vencido", texto: `venceu ontem (prazo de ${s.prazo} dias)` }
  return null
}

/** Texto da situação de um empréstimo em aberto. */
export function textoSituacao(s: ReturnType<typeof situacao>) {
  if (s.status === "vencido") return `Vencido há ${-s.restam} dia(s)`
  if (s.status === "alerta") return s.restam === 0 ? "Vence hoje" : `Expira em ${s.restam} dia(s)`
  return `No prazo · faltam ${s.restam} dia(s)`
}
/** Cor na tela de cada situação (verde, amarelo, vermelho). */
export const corSituacao = { ok: "ok", meio: "alerta", alerta: "vencido", vencido: "vencido" } as const

// ---------- leitura de texto (a "IA simples"): sugere, o usuário confere ----------

export function lerTexto(t: string) {
  const achar = (re: RegExp) => t.match(re)?.[1]?.trim() ?? ""
  const dataBR = (s: string) => (s ? s.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1") : "")
  // o primeiro CPF/CNPJ com dígitos verificadores válidos (números de BO e NF também têm 11–14 dígitos)
  const docs = [...t.matchAll(/\b([0-9A-Z]{2}\.?[0-9A-Z]{3}\.?[0-9A-Z]{3}\/?[0-9A-Z]{4}-?\d{2}|\d{3}\.?\d{3}\.?\d{3}-?\d{2})\b/g)].map(m => m[1])
  const vendedor = vendedores().find(v => semAcento(t).toUpperCase().includes(semAcento(v).toUpperCase())) ?? ""
  return {
    bo: normalizarBO(achar(/\bBO[_\s:-]*(\d{6,})/i)) ?? "",
    doc: docs.find(d => validarDoc(d).ok) ?? "",
    cep: achar(/\b(\d{5}-?\d{3})\b/),
    email: achar(/([^\s@]+@[^\s@]+\.[a-z]{2,})/i),
    telefone: achar(/(?<![\d./-])(\(?\d{2}\)?\s?9?\d{4}-?\d{4})(?!\d)/), // não pega pedaços de BO, CNPJ ou NF
    vendedor,
    nome: achar(/(?:raz[aã]o social|nome\s*\/\s*raz[aã]o social|destinat[aá]rio)\s*[:\n]?\s*([^\n]{3,80})/i),
    nf: achar(/N[ºo°.]?\s*[:.]?\s*(\d{3}\.\d{3}\.\d{3}|\d{1,9})\b/i),
    dataNF: dataBR(achar(/data\s+d[ae]\s+emiss[aã]o[\s\S]{0,80}?(\d{2}\/\d{2}\/\d{4})/i) || achar(/(\d{2}\/\d{2}\/\d{4})/)),
  }
}
