// Extrai os campos de um pedido (template de pedido, hoje o TANGO): do Excel pela célula; do PDF ou da imagem (OCR) pelo rótulo impresso.
import { lerTexto } from "./rules.ts"
import { LISTAS } from "./tango.ts"

// lidas na hora (o template de pedido pode ter sido trocado em Configurações)
const LISTAS_CONTROLE = { intencao: () => ["Consumo", "Revenda"], forma: () => LISTAS.formaPagamento }

export type Campos = Record<string, string>
export type ItemLido = { qtd: string; descricao: string }
/** doc "outro": não é o pedido (cartão CNPJ, e-mail…), só complementa. */
export type Lido = { campos: Campos; itens: ItemLido[]; doc: "pedido" | "outro" }

export const SECOES = ["Cabeçalho", "Faturamento", "Entrega", "Equipamento", "Pagamento"] as const
export type Secao = (typeof SECOES)[number]
type Def = { k: string; nome: string; cel?: string; rot?: string; secao?: Secao }
const cab: Def[] = [
  { k: "versao", nome: "Versão do template", cel: "J3" },
  { k: "bo", nome: "BO", cel: "J4" },
  { k: "data", nome: "Data", cel: "M3" },
  { k: "rep", nome: "REP", cel: "I7", rot: "REP:" },
  { k: "_regional", nome: "", rot: "REGIONAL:" },
  { k: "meio", nome: "Meio de conhecimento", cel: "I8", rot: "CONHECIMENTO:" },
  { k: "especialidade", nome: "Especialidade", cel: "M8", rot: "ESPECIALIDADE:" },
  { k: "evento", nome: "Nome escola/evento", cel: "I9", rot: "EVENTO:" },
  { k: "vendedor", nome: "Vendedor", cel: "M9", rot: "VENDEDOR:" },
  { k: "intencao", nome: "Intenção", cel: "I10", rot: "INTENCAO:" },
  { k: "local", nome: "LOCAL", cel: "M10", rot: "LOCAL:" },
  { k: "demo", nome: "Demo", cel: "I11", rot: "DEMO:" },
  { k: "uso", nome: "Uso", cel: "M11", rot: "USO:" },
]

// faturamento (linhas 15–23) e entrega (27–35) têm o mesmo desenho, 12 linhas abaixo
const cadastro = (p: string, d: number, titulo: string) =>
  [
    { k: p + "razao", nome: `${titulo}: razão social`, cel: `D${15 + d}+H${15 + d}`, rot: "RAZAO SOCIAL\\s*/\\s*NOME:" },
    { k: p + "cnpj", nome: `${titulo}: CNPJ`, cel: `D${16 + d}`, rot: "CNPJ:" },
    { k: p + "cpf", nome: `${titulo}: CPF`, cel: `K${16 + d}`, rot: "CPF:" },
    { k: p + "ie", nome: `${titulo}: IE`, cel: `D${17 + d}`, rot: "IE\\s*(?:/\\s*RG\\s*)?:" },
    { k: "_contribuinte", nome: "", rot: "CONTRIBUINTE DE ICMS:" }, // não é conferido; só separa o valor da IE
    { k: "_rg", nome: "", rot: "RG:" },
    { k: p + "endereco", nome: `${titulo}: endereço`, cel: `D${18 + d}`, rot: "ENDERECO:" },
    { k: p + "email", nome: `${titulo}: e-mail`, cel: `J${18 + d}`, rot: "E-MAIL:" },
    { k: p + "complemento", nome: `${titulo}: complemento`, cel: `D${19 + d}`, rot: "COMPLEMENTO:" },
    { k: p + "numero", nome: `${titulo}: número`, cel: `J${19 + d}`, rot: "N[º°O]\\s*:" },
    { k: p + "bairro", nome: `${titulo}: bairro`, cel: `D${20 + d}`, rot: "BAIRRO:" },
    { k: p + "cep", nome: `${titulo}: CEP`, cel: `J${20 + d}`, rot: "CEP:" },
    { k: p + "cidade", nome: `${titulo}: cidade`, cel: `D${21 + d}`, rot: "CIDADE:" },
    { k: p + "uf", nome: `${titulo}: UF`, cel: `J${21 + d}`, rot: "UF:" },
    { k: p + "contato", nome: `${titulo}: contato`, cel: `D${22 + d}`, rot: "CONTATO:" },
    { k: p + "pais", nome: `${titulo}: país`, cel: `J${22 + d}`, rot: "PAIS:" },
    { k: p + "tel", nome: `${titulo}: DDD-telefone`, cel: `D${23 + d}`, rot: "DDD-TEL:" },
    { k: p + "cel", nome: `${titulo}: DDD-celular`, cel: `J${23 + d}`, rot: "DDD-CEL:" },
  ] as Def[]
const fat = cadastro("", 0, "Faturamento")
const ent = cadastro("e_", 12, "Entrega")

const equip: Def[] = [
  { k: "modelo", nome: "Modelo", cel: "C47", rot: "MODELO:" },
  { k: "ex", nome: "EX", cel: "E47", rot: "EX:" },
  { k: "qtd", nome: "Quantidade (EX)", cel: "F47" },
  { k: "lv", nome: "KIT LV", cel: "H47", rot: "KIT LV:" },
  { k: "qtdLV", nome: "Quantidade (KIT LV)", cel: "I47" },
  { k: "cv", nome: "KIT CV", cel: "K47", rot: "KIT CV:" },
  { k: "qtdCV", nome: "Quantidade (KIT CV)", cel: "L47" },
  { k: "_opcional", nome: "", rot: "(?:FUSION/OPC|OPCIONAL):" },
]

const pag: Def[] = [
  { k: "total", nome: "Valor do pedido", cel: "L94", rot: "VALOR TOTAL \\(R\\$\\):" },
  { k: "forma", nome: "Forma de pagamento", cel: "E98", rot: "FORMAS DE PAGAMENTO:" },
  { k: "financiado", nome: "Valor financiado", cel: "L98", rot: "VALOR FINANCIADO \\(R\\$\\):" },
  { k: "antecipado", nome: "Valor antecipado", cel: "E99", rot: "VALOR ANTECIPADO \\(R\\$\\):" },
  { k: "sinal", nome: "Sinal", cel: "L99", rot: "SINAL:" },
  { k: "outros", nome: "Outros", cel: "E100", rot: "OUTROS:" },
  { k: "banco", nome: "Financiado por", cel: "L100", rot: "FINANCIADO POR:" },
  { k: "_dados", nome: "", rot: "DADOS BANCARIOS SAMSUNG:" },
  { k: "obs", nome: "Observações", cel: "C109", rot: "OBS:" },
  { k: "garantia", nome: "Garantia", cel: "C358" },
]

const com = (secao: Secao, defs: Def[]) => defs.map(d => ({ ...d, secao }))
export const CAMPOS = [...com("Cabeçalho", cab), ...com("Faturamento", fat), ...com("Entrega", ent), ...com("Equipamento", equip), ...com("Pagamento", pag)].filter(d => !d.k.startsWith("_"))
export const nomeCampo = (k: string) => CAMPOS.find(d => d.k === k)?.nome ?? k
export const secaoCampo = (k: string): Secao => CAMPOS.find(d => d.k === k)?.secao ?? "Equipamento"

const isoDeSerial = (n: number) => new Date(Date.UTC(1899, 11, 30) + n * 86400000).toISOString().slice(0, 10)

// tamanho oficial: quando a célula guarda NÚMERO o Excel some com o zero à esquerda, mas o formato da célula o mostra
const TAMANHO: Record<string, number> = { cep: 8, cnpj: 14, cpf: 11 }

/**
 * Pedido no Excel (aba "Pedido de Vendas"), pela célula. `numero`: a célula guarda número (não texto).
 * `controles`: texto das caixas de seleção ActiveX; as que não são ligadas a célula mostram o valor só nelas.
 */
export function lerPlanilha(get: (ref: string) => string, numero: (ref: string) => boolean = () => false, controles = new Map<string, string>()): Lido {
  const campos: Campos = {}
  for (const d of CAMPOS) {
    if (!d.cel) continue
    let v = d.cel.split("+").map(r => get(r).trim()).filter(Boolean).join(" ")
    const n = TAMANHO[d.k.replace(/^e_/, "")]
    if (n && numero(d.cel) && /^\d+$/.test(v)) v = v.padStart(n, "0")
    if (v) campos[d.k] = v
  }
  // Intenção (I10) e forma de pagamento (E98): vale o que a caixa de seleção mostra, que é o que sai impresso
  for (const [k, controle, lista] of [["intencao", "ComboBox13", LISTAS_CONTROLE.intencao()], ["forma", "ComboBox8", LISTAS_CONTROLE.forma()]] as const) {
    const texto = (controles.get(controle) ?? "").toUpperCase()
    const achado = lista.filter(o => texto.includes(o.toUpperCase())).sort((a, b) => b.length - a.length)[0]
    if (achado) campos[k] = achado
  }
  if (/^\d+(\.\d+)?$/.test(campos.data ?? "")) campos.data = isoDeSerial(Math.floor(Number(campos.data)))
  // preços individuais são proibidos: L49:L93 deve estar vazio
  const precos = Array.from({ length: 45 }, (_, i) => get(`L${49 + i}`).trim()).filter(Boolean)
  if (precos.length) campos.precos = precos.join(", ")

  const itens: ItemLido[] = []
  for (let r = 49; r <= 93; r++) {
    const descricao = get(`F${r}`).trim()
    if (descricao && descricao !== "-") itens.push({ qtd: get(`B${r}`).trim(), descricao })
  }
  return { campos, itens, doc: "pedido" }
}

/** Agrupa os pedaços de texto do PDF em linhas (mesma altura); células separadas por dois espaços. */
export function montarLinhas(itens: { str: string; x: number; y: number; w: number }[]): string {
  const linhas: { y: number; itens: typeof itens }[] = []
  for (const it of [...itens].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const l = linhas.find(l => Math.abs(l.y - it.y) < 3)
    if (l) l.itens.push(it)
    else linhas.push({ y: it.y, itens: [it] })
  }
  return linhas
    .map(l => {
      let fim = -Infinity
      return l.itens
        .sort((a, b) => a.x - b.x)
        .map(it => {
          const sep = fim === -Infinity ? "" : it.x - fim > 4 ? "  " : it.x - fim > 0.5 ? " " : ""
          fim = it.x + it.w
          return sep + it.str
        })
        .join("")
    })
    .join("\n")
}

/** Normaliza para achar rótulos: maiúsculo e sem acento, com o MESMO comprimento (os índices valem no texto original). */
const norm = (s: string) => [...s].map(ch => (ch.normalize("NFD")[0] ?? ch).toUpperCase()).join("")

function limpar(v: string) {
  const t = v.replace(/^[\s:|*"“”'[\]]+|[\s|*"“”[\]]+$/g, "").replace(/\s+/g, " ")
  return t.match(/^(.+?) ?\1$/i)?.[1] ?? t // célula + controle ActiveX imprimem o mesmo valor duas vezes
}

function porRotulos(texto: string, defs: Def[], out: Campos) {
  const res = defs.filter(d => d.rot).map(d => ({ d, re: new RegExp(`(?<![A-Z])${d.rot}`, "g") }))
  for (const linha of texto.split("\n")) {
    const n = norm(linha)
    const achados = res.flatMap(({ d, re }) => [...n.matchAll(re)].map(m => ({ d, ini: m.index, fim: m.index + m[0].length }))).sort((a, b) => a.ini - b.ini)
    achados.forEach((a, i) => {
      const v = limpar(linha.slice(a.fim, achados[i + 1]?.ini ?? linha.length))
      if (v && !a.d.k.startsWith("_") && !out[a.d.k]) out[a.d.k] = v
    })
  }
}

/** Pedido em PDF ou imagem (texto do pdf.js ou do OCR), pelos rótulos do template. Outro documento: o básico. */
export function lerDocumento(texto: string): Lido {
  const n = norm(texto)
  const pos = (re: RegExp, de = 0) => {
    const i = n.slice(de).search(re)
    return i < 0 ? -1 : de + i
  }
  const iFat = pos(/DADOS PARA FATURAMENTO/)
  const campos: Campos = {}
  const itens: ItemLido[] = []

  if (iFat < 0) {
    // não é o pedido TANGO (cartão CNPJ, e-mail…): só o que dá para reconhecer sem rótulo
    const r = lerTexto(texto)
    const doc = r.doc.replace(/\D/g, "")
    Object.assign(campos, r.bo && { bo: r.bo }, r.nome && { razao: r.nome }, r.cep && { cep: r.cep }, r.email && { email: r.email },
      r.telefone && { tel: r.telefone }, doc && { [doc.length === 11 ? "cpf" : "cnpj"]: r.doc }, r.vendedor && { vendedor: r.vendedor })
    return { campos, itens, doc: "outro" }
  }

  const iEnt = pos(/DADOS PARA ENTREGA/, iFat)
  const iEq = pos(/DESCRICAO DO EQUIPAMENTO|ATENCAO: POR FAVOR|INCLUSO NO SISTEMA/, Math.max(iEnt, iFat))
  const iPag = pos(/VALOR TOTAL/, Math.max(iEq, iFat))
  const fatia = (a: number, b: number) => (a < 0 ? "" : texto.slice(a, b < 0 ? undefined : b))
  porRotulos(texto.slice(0, iFat), cab, campos)
  porRotulos(fatia(iFat, iEnt), fat, campos)
  porRotulos(fatia(iEnt, iEq), ent, campos)
  const eq = fatia(iEq, iPag)
  porRotulos(eq, equip, campos)
  porRotulos(fatia(iPag, -1), pag, campos)

  // "EX: SIM 1": a quantidade vem logo depois do SIM/NÃO
  for (const [k, q] of [["ex", "qtd"], ["lv", "qtdLV"], ["cv", "qtdCV"]]) {
    const m = campos[k]?.match(/^(SIM|NAO|NÃO)(?:\1)?\b\s*(\d+)?/i)
    if (!m) continue
    campos[k] = m[1].toUpperCase()
    if (m[2]) campos[q] = m[2]
  }
  // campos numéricos: só o primeiro número (o OCR costuma grudar ruído depois)
  for (const k of Object.keys(campos))
    if (/(^|_)(cnpj|cpf|cep|tel|cel|numero)$/.test(k) && !/^SN\b/i.test(campos[k])) {
      const num = campos[k].replace(/(?<=^|[\d\s.\-/])[oO](?=[\d\s.\-/]|$)/g, "0").match(/\d[\d.\-/()\s]*\d|\d/)?.[0].trim() // OCR lê 0 como "o"
      if (num) campos[k] = num
      else delete campos[k]
    }
  const bo = n.match(/BO_?\s*(\d{8,})/)
  if (bo) campos.bo = `BO_${bo[1]}`
  const data = texto.slice(0, iFat).match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/)
  // dd/mm/aaaa; se o "mês" passa de 12, o PDF saiu de um Excel em inglês (mm/dd/aaaa)
  if (data) campos.data = Number(data[2]) > 12 ? `${data[3]}-${data[1]}-${data[2]}` : `${data[3]}-${data[2]}-${data[1]}`
  const gar = n.match(/GARANTIA\s+(\d+)\s+ANOS?/)
  if (gar) campos.garantia = gar[0]

  // itens: depois do cabeçalho QTDE./DESCRIÇÃO, linhas "quantidade descrição"
  const iQt = norm(eq).search(/QTDE\.?\s+DESCRICAO/)
  if (iQt >= 0)
    for (const l of eq.slice(iQt).split("\n").slice(1)) {
      const m = l.match(/^\s*(\d+)\s+(\S.*?)\s*$/)
      if (m && m[2] !== "-") itens.push({ qtd: m[1], descricao: m[2] })
    }
  return { campos, itens, doc: "pedido" }
}

