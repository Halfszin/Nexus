// Propostas comerciais (PROPOSTAS.md): leitura do pedido do vendedor, da LP (blocos de cada aba) e montagem do que vai
// para o Word. O Word em si é preenchido no processo principal (electron/proposta.cjs).
import type { Aba } from "./xlsx.ts"
import { mascaraDoc, validarDoc } from "./rules.ts"

// ---------- números e texto

const UNID = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"]
const DEZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"]
const CEM = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"]
function ate999(n: number): string {
  if (n === 100) return "cem"
  const c = Math.floor(n / 100), r = n % 100
  const d = r < 20 ? UNID[r] : DEZ[Math.floor(r / 10)] + (r % 10 ? " e " + UNID[r % 10] : "")
  return [CEM[c], d].filter(Boolean).join(" e ")
}
/** Por extenso em reais, como nas propostas: "cento e noventa mil, setecentos e cinquenta reais". */
export function extenso(valor: number): string {
  const reais = Math.floor(valor), cent = Math.round((valor - reais) * 100)
  const partes: { txt: string; q: number }[] = []
  let resto = reais
  for (const [base, um, varios] of [[1e9, "bilhão", "bilhões"], [1e6, "milhão", "milhões"], [1e3, "mil", "mil"], [1, "", ""]] as const) {
    const q = Math.floor(resto / base)
    resto %= base
    if (q) partes.push({ txt: base === 1e3 && q === 1 ? "mil" : `${ate999(q)}${um ? " " + (q === 1 ? um : varios) : ""}`, q })
  }
  // "e" antes da última parte quando ela é menor que cem ou centena redonda ("mil e trezentos"); senão vírgula
  const txt = partes.map((p, i) => (i === 0 ? "" : i === partes.length - 1 && (p.q < 100 || p.q % 100 === 0) ? " e " : ", ") + p.txt).join("")
  const r = reais ? `${txt}${reais >= 1e6 && reais % 1e6 === 0 ? " de" : ""} ${reais === 1 ? "real" : "reais"}` : ""
  const c = cent ? `${ate999(cent)} ${cent === 1 ? "centavo" : "centavos"}` : ""
  return [r, c].filter(Boolean).join(" e ") || "zero reais"
}
export const moeda = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const valorComExtenso = (v: number) => `${moeda(v)} (${extenso(v)})`
const QTD = ["", "uma", "duas", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"]
/** Quantidade de unidades: "03 (três)", "02 (duas)" (feminino, de "unidades"). */
export const qtdExtenso = (n: number) => `${String(n).padStart(2, "0")} (${n <= 10 ? QTD[n] : extenso(n).replace(/ reais?$/, "")})`

/** Valor do pedido em qualquer formato que já apareceu: "258.000,00", "R$ 260mil", "130k", "190,750", "$ 160.000,00". */
export function lerValor(s: string): number | null {
  const cands: number[] = []
  for (const m of s.matchAll(/(\d[\d.,]*)\s*(mil\b|k\b)?/gi)) {
    let t = m[1].replace(/[.,]$/, "")
    let n: number
    if (m[2]) n = Number(t.replace(/\./g, "").replace(",", ".")) * 1000
    else if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) n = Number(t.replace(/\./g, "").replace(",", "."))
    else if (/^\d{1,3}(,\d{3})+$/.test(t)) n = Number(t.replace(/,/g, "")) // vírgula como separador de milhar
    else if (/^\d+,\d{1,2}$/.test(t)) n = Number(t.replace(",", "."))
    else n = Number(t.replace(/[.,]/g, ""))
    if (isFinite(n) && n >= 1000) cands.push(n)
  }
  return cands.length ? Math.max(...cands) : null
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "")
const chave = (s: string) => semAcento(s).toUpperCase().replace(/\s+/g, " ").trim()
/** Código do transdutor sem espaços: "LA 4-18 A" → "LA4-18A". */
export const codigoTransdutor = (s: string) => {
  const m = semAcento(s).toUpperCase().match(/\b([A-Z]{1,4})\s*(\d{1,2})\s*-\s*(\d{1,2})\s*([A-Z]{0,3})\b/)
  return m ? `${m[1]}${m[2]}-${m[3]}${m[4]}` : null
}
export function telefone(s: string) {
  let d = s.replace(/\D/g, "")
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return s.trim()
}

// ---------- LP: cada aba tem blocos; um bloco começa na linha em que C = "Descrição" e B = nome do bloco (5.2)

export type ItemLP = { sku: string; descricao: string; avulso?: number }
export type BlocoLP = { nome: string; itens: ItemLP[] }
export type AbaLP = { aba: string; nome: string; blocos: BlocoLP[]; inclusos: string }

export function lerLPProposta(abas: Map<string, Aba>): AbaLP[] {
  const out: AbaLP[] = []
  for (const [nome, aba] of abas) {
    const linhas = new Map<number, Map<number, string>>()
    for (const [ref, v] of aba.valores) {
      const m = ref.match(/^([A-Z]+)(\d+)$/)
      if (!m || !String(v).trim()) continue
      const col = [...m[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0)
      ;(linhas.get(+m[2]) ?? linhas.set(+m[2], new Map()).get(+m[2])!).set(col, String(v).trim())
    }
    const blocos: BlocoLP[] = []
    let atual: BlocoLP | null = null, colAvulso = 0, inclusos: string[] = []
    for (const [, cs] of [...linhas.entries()].sort((a, b) => a[0] - b[0])) {
      const B = cs.get(2) ?? "", C = cs.get(3) ?? ""
      if (/^descri[cç][aã]o$/i.test(C)) {
        atual = { nome: B, itens: [] }
        blocos.push(atual)
        for (const [col, v] of cs) if (/avulso/i.test(v)) colAvulso = col
        continue
      }
      for (const [col, v] of cs) if (!colAvulso && /avulso/i.test(v)) colAvulso = col
      if (!atual) { inclusos.push([B, C].filter(Boolean).join(" ")); continue }
      if (!B && !C) continue
      const preco = colAvulso ? Number(String(cs.get(colAvulso) ?? "").replace(/[^\d.,-]/g, "").replace(/\.(?=\d{3})/g, "").replace(",", ".")) : NaN
      atual.itens.push({ sku: /^US[A-Z]-/i.test(B) ? B : "", descricao: C || B, ...(isFinite(preco) && preco > 0 && { avulso: preco }) })
    }
    if (blocos.length) out.push({ aba: nome, nome: nome.replace(/\s*\([\d.]+\)\s*$/, "").trim(), blocos, inclusos: inclusos.join(" ") })
  }
  return out
}

// nome do equipamento como sai na proposta (título da tabela, carta, nome do arquivo)
const NOME_EQUIP: Record<string, string> = { "HS40 P": "HS40 PREMIUM", "HS40 STD": "HS40", "HM70 EVO P": "HM70 EVO PREMIUM", "HM70 EVO STD": "HM70 EVO STD", Z20: "HERA Z20", W10: "HERA W10" }
export const nomeEquipamento = (abaNome: string) => NOME_EQUIP[abaNome] ?? (/^Q10/i.test(abaNome) ? "EVO Q10" : abaNome)

/** Sinônimos do pedido → aba da LP (5.1). */
export function acharEquipamento(texto: string, abas: AbaLP[]): AbaLP | undefined {
  const t = chave(texto).replace(/HSR40/g, "HS40")
  const tem = (re: RegExp) => re.test(t)
  const por = (re: RegExp) => abas.find(a => re.test(chave(a.nome)))
  if (tem(/\bZ20\b/)) return por(/^Z20|HERA Z20/)
  if (tem(/\bQ10\b/)) return tem(/T\.?\s*PAD/) ? por(/^Q10 T\.?PAD/) : por(/^Q10 T\.?BALL/) ?? por(/^Q10/)
  if (tem(/\bHM70\b/)) return tem(/\bSTD\b/) ? por(/^HM70.*STD/) : por(/^HM70.*\bP\b|^HM70.*PREMIUM/) ?? por(/^HM70/)
  if (tem(/\bHS40\b/)) return tem(/PREMIUM|\bP\b/) ? por(/^HS40 P\b/) : por(/^HS40 STD|^HS40$/) ?? por(/^HS40/)
  for (const m of ["RS85", "R20", "W10", "W9", "V8", "V7", "V5", "V4"]) if (new RegExp(`\\b${m}\\b`).test(t)) return por(new RegExp(`^${m}\\b`)) ?? por(new RegExp(`\\b${m}\\b`))
  return undefined
}

export type Variante = { lv: boolean; cv: boolean }
export const textoVariante = (v: Variante) => ["EX", v.lv && "LV", v.cv && "CV"].filter(Boolean).join(" ")
const ehKit = (b: BlocoLP, k: "LV" | "CV") => new RegExp(`\\b${k}\\b`).test(chave(b.nome)) && /KIT/.test(chave(b.nome))
const OPCIONAIS_BLOCO = /^(TRANSDUTORES|FUNC|PACOTE|ACESS|.*FUSION)/

/** Itens da tabela: bloco EX + kits pedidos (inteiros, com os sub-itens sem SKU), como na 5.3. */
export function itensPadrao(a: AbaLP, v: Variante): ItemLP[] {
  const base = a.blocos.find(b => !OPCIONAIS_BLOCO.test(chave(b.nome)) && !ehKit(b, "LV") && !ehKit(b, "CV"))
  return [
    ...(base?.itens ?? []),
    ...(v.lv ? a.blocos.find(b => ehKit(b, "LV"))?.itens ?? [] : []),
    ...(v.cv ? a.blocos.find(b => ehKit(b, "CV"))?.itens ?? [] : []),
  ]
}
export const temKitLP = (a: AbaLP, k: "LV" | "CV") => a.blocos.some(b => ehKit(b, k))

/** Busca um item pedido por nome livre na aba: código do transdutor ou palavras do software (5.3). */
export function acharItem(a: AbaLP, pedido: string): ItemLP | undefined {
  const todos = a.blocos.flatMap(b => b.itens).filter(i => i.sku)
  const cod = codigoTransdutor(pedido)
  if (cod) return todos.find(i => chave(i.descricao).replace(/\s+/g, "").includes(cod))
  const ALIAS: [RegExp, RegExp][] = [
    [/CEUS|CEUS\+/, /CEUS/], [/MV.?FLOW|LUMIFLOW/, /MV-?FLOW/], [/5D FOLLICLE/, /5D FOLLICLE/], [/XI STIC/, /XI STIC/], [/CRYSTAL ?VUE/, /CRYSTALVUE/],
    [/MICRO CONVEX/, /CA4-10M|MICRO ?CONVEX/], [/ENDOCAVITARIO VOLUMETRICO/, /ENDOCAVITARIO VOLUMETRICO/],
  ]
  const p = chave(pedido)
  for (const [q, alvo] of ALIAS) if (q.test(p)) return todos.find(i => alvo.test(chave(i.descricao)))
  const palavras = p.split(/[^A-Z0-9+]+/).filter(w => w.length >= 3 && !["S/W", "SW", "TRANSDUTOR", "COM", "PARA"].includes(w))
  return palavras.length ? todos.find(i => palavras.every(w => chave(i.descricao).includes(w))) : undefined
}

// ---------- pedido do vendedor (texto livre)

export type Vendedor = { nome: string; email: string; fone: string }
export type PedidoProposta = {
  nome: string; doc: string; ac: string; telefone: string; email: string; extras: string[]
  equipamento: string; variante: Variante; itens: string[]; remover: string[]; opcionais: string[]
  quantidade: number; valor: number | null; garantia: string; vendedor: string
}

export function lerPedidoProposta(texto: string, abas: AbaLP[], vendedores: Vendedor[]): PedidoProposta {
  const r: PedidoProposta = { nome: "", doc: "", ac: "", telefone: "", email: "", extras: [], equipamento: "", variante: { lv: false, cv: false }, itens: [], remover: [], opcionais: [], quantidade: 1, valor: null, garantia: "", vendedor: "" }
  const linhas = texto.split(/\r?\n/).map(l => l.replace(/^[\s\-•*]+/, "").trim()).filter(Boolean)
  const garantias: string[] = []
  const achaVend = (s: string) => {
    const w = chave(s).replace(/^VENDEDOR\s+/, "").replace(/[^A-Z ]/g, "").trim()
    if (!w || w.split(" ").length > 2) return ""
    return vendedores.find(v => chave(v.nome).split(" ").some(p => p === w || w.split(" ").includes(p)))?.nome ?? ""
  }
  for (const l of linhas) {
    const u = chave(l)
    if (/^(POR FAVOR|OLA|BOM DIA|BOA TARDE)/.test(u)) continue
    if (/^\d{1,2}\/\d{1,2}\/\d{4}\.?$/.test(l)) continue // data de nascimento: nunca entra
    const docM = l.match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}|\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/)
    if (docM && validarDoc(docM[0]).ok && !r.doc) { r.doc = mascaraDoc(docM[0].replace(/\D/g, "")); if (l.replace(docM[0], "").replace(/[\s.:-]|CNPJ|CPF/gi, "") === "") continue }
    const em = l.match(/[\w.+-]+@[\w-]+\.[\w.]+/)
    if (em) { r.email = em[0]; continue }
    if (/^(ATT\.?|A\/+C|AC:)\s*/.test(u)) { r.ac = l.replace(/^(att\.?|a\/+c|ac:)\s*/i, "").trim(); continue }
    if (/^VENDEDOR\b/.test(u) || (!r.vendedor && achaVend(l) && l.split(/\s+/).length <= 2)) { r.vendedor = achaVend(l) || r.vendedor; if (r.vendedor) continue }
    if (/GARANTIA|\bANOS?\b/.test(u) && /\d/.test(u)) { garantias.push(l); continue }
    if (/QUANT/.test(u)) { const q = u.match(/QUANT\w*\.?\s*(\d+)/); if (q) r.quantidade = Number(q[1]) }
    if (/^(REMOVER|RETIRAR|NAO COLOCAR|SEM )/.test(u)) { r.remover.push(l.replace(/^(remover|retirar|não colocar|nao colocar|sem)\s*/i, "")); continue }
    if (/OPCIONA/.test(u) && /NAO INCLUS/.test(u)) { r.opcionais.push(l.replace(/^.*?:\s*/, "")); continue }
    const eq = acharEquipamento(l, abas)
    if (eq && !r.equipamento) {
      r.equipamento = eq.aba
      r.variante = { lv: /\bLV\b/.test(u), cv: /\bCV\b|CARDIO/.test(u) }
      const v = lerValor(l.replace(/\b(V\d|HS40|HM70|Z20|Q10|R20|RS85|W10)\b/gi, ""))
      if (v) r.valor = v
      continue
    }
    if (/\bCV ADULTO\b/.test(u)) { r.variante.cv = true; continue }
    if (/^(KIT\s+)?LV$|\bKIT LV\b|^(KIT\s+)?4D$/.test(u)) { r.variante.lv = true; continue } // "V5 EX" numa linha e "Kit LV" em outra
    if (/^(KIT\s+)?CV$|\bKIT CV\b/.test(u)) { r.variante.cv = true; continue }
    if (/VALOR|R\$|\$|\bMIL\b|\d\s*K\b/.test(u) || (/^\d[\d.,]*$/.test(l) && lerValor(l))) { const v = lerValor(l); if (v) { r.valor = v; continue } }
    if (/^(\+?55)?[\s(]*\d{2}[\s)-]*9?[\s.]*\d{4}[\s.-]*\d{4}$/.test(l.replace(/\s+/g, " "))) { r.telefone = telefone(l); continue }
    // transdutor antes do endereço: o "AV" de "EA 2-11 AV" não é avenida
    if (codigoTransdutor(l) || /TRANSDUTOR|CONVEX|LINEAR|ENDOCAV|SETORIAL|VOLUMETRIC|CEUS|FLOW|FOLLICLE|STIC|S\/W|SOFTWARE|CRYSTAL/.test(u)) { r.itens.push(l); continue }
    if (/\b(RUA|AV\.?|AVENIDA|RODOVIA|ALAMEDA|TRAVESSA|CEP)\b/.test(u)) { r.extras.push(l); continue }
    if (/^(REFERENCIA|LOCAL DE ENTREGA)/.test(u)) { r.extras.push(l); continue }
    if (!r.nome && !/\d{3}/.test(l) && l.length > 3) { r.nome = l; continue }
  }
  if (!r.vendedor) { const ult = linhas[linhas.length - 1]; if (ult) r.vendedor = achaVend(ult) }
  r.garantia = garantiaDoPedido(garantias)
  return r
}

const MESES_EXT = (anos: number) => ({ 1: "12 (doze)", 2: "24 (vinte e quatro)", 3: "36 (trinta e seis)", 4: "48 (quarenta e oito)", 5: "60 (sessenta)" } as Record<number, string>)[anos]
/** Garantia do pedido: vazia = a do modelo (2 anos também fica a do modelo); diferenciada vira o texto da 4.4. */
export function garantiaDoPedido(linhas: string[]): string {
  if (!linhas.length) return ""
  const anos = (re: RegExp) => { const l = linhas.find(x => re.test(chave(x))); const m = l && chave(l).match(/(\d+)\s*ANOS?/); return m ? Number(m[1]) : 0 }
  const base = anos(/APARELHO|UNIDADE|EQUIPAMENTO|SISTEMA/) || anos(/GARANTIA/) || anos(/ANOS?/)
  const conv = anos(/NORMAIS|CONVENCIONAIS|2D/), vol = anos(/VOLUMETRIC|3D|4D/)
  if (conv || vol) {
    const partes = [`${MESES_EXT(base)} meses para a unidade base após a data de instalação`]
    if (conv) partes.push(`${MESES_EXT(conv)} meses para os transdutores convencionais (2D)`)
    if (vol) partes.push(`${MESES_EXT(vol)} meses para os transdutores volumétricos (3D/4D)`)
    const ultima = partes.length > 2 ? `${partes.slice(0, -1).join("; ")} e ${partes[partes.length - 1]}` : partes.join("; ")
    return `Garantia de ${ultima}.${base >= 3 ? ` No ${base}º ano é necessária revisão preventiva anual pela assistência técnica autorizada Samsung.` : ""}`
  }
  return base && base !== 2 && MESES_EXT(base) ? `Garantia de ${MESES_EXT(base)} meses após a data de instalação.` : ""
}

/** Tratamento ("A"/"À"/"Ao") e saudação pelo A/c e pelo tipo de cliente (4.3). */
export function tratamentoESaudacao(ac: string, pf: boolean): { tratamento: string; saudacao: string } {
  const a = chave(ac)
  if (/^(SRA|DRA)\b/.test(a)) return { tratamento: "À", saudacao: "Prezada," }
  if (/^(SR|DR)\b/.test(a)) return { tratamento: pf ? "Ao" : "À", saudacao: "Prezado," }
  return pf ? { tratamento: "A", saudacao: "Prezado(a)," } : { tratamento: "À", saudacao: "Prezados," }
}

/** Linhas do bloco do cliente (4.3): PJ = nome / CNPJ / A/c / contato; PF = nome / CPF / endereço / contato. */
export function linhasCliente(p: Pick<PedidoProposta, "nome" | "doc" | "ac" | "telefone" | "email" | "extras">): string[] {
  const tipo = validarDoc(p.doc).tipo
  const nome = p.nome.trim() ? (tipo === "CPF" ? p.nome.trim() : p.nome.trim().toLocaleUpperCase("pt-BR")) : "[NOME DO CLIENTE]"
  const doc = p.doc ? `${tipo === "CPF" ? "CPF" : "CNPJ"}: ${p.doc}` : "CNPJ/CPF: [preencher]"
  const contato = [p.telefone, p.email].filter(Boolean).join(" / ")
  if (tipo === "CPF") return [nome, doc, ...p.extras, ...(contato ? [contato] : [])]
  return [nome, doc, ...(p.ac ? [`A/c ${p.ac}`] : []), ...(contato ? [contato] : ["[contato / e-mail]"]), ...p.extras]
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]
export const dataProposta = (d = new Date()) => `${String(d.getDate()).padStart(2, "0")} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`

/** Nome do arquivo: "Proposta <CLIENTE>, <EQUIPAMENTO VARIANTE>" sem caracteres inválidos no Windows (6). */
export function nomeArquivoProposta(nome: string, doc: string, titulo: string) {
  const cli = nome.trim() ? nome.trim().toLocaleUpperCase("pt-BR") : doc ? `(${validarDoc(doc).tipo ?? "CNPJ"} ${doc.replace(/\//g, "-")})` : "(CLIENTE A DEFINIR)"
  return `Proposta ${cli}, ${titulo}`.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim()
}

/** Modelo .docx do equipamento e da variante (3.1), entre os arquivos da pasta dos modelos (caminhos relativos). */
export function escolherModelo(arquivos: string[], abaNome: string, v: Variante): string | undefined {
  const PASTA: [RegExp, RegExp][] = [
    [/^HS40 P/, /^HS40 PREMIUM\//i], [/^HS40/, /^HS40\//i], [/^HM70/, /^HM70 EVO\//i], [/^Q10/, /^EVO Q10\//i], [/^Z20/, /^HERA Z20\//i],
    [/^W10|^W9/, /^HERA W(10|9)/i], [/^R20/, /^R20\//i], [/^RS85/, /^RS85\//i], [/^V4/, /^V4\//i], [/^V5/, /^V5\//i], [/^V7/, /^V7\//i], [/^V8/, /^V8\//i],
  ]
  const pasta = PASTA.find(([eq]) => eq.test(chave(abaNome)))?.[1]
  const nome = (a: string) => chave(a.split(/[\\/]/).pop()!.replace(/\.docx$/i, ""))
  // proposta de opcionais/avulsos/acessórios não é modelo de equipamento (já saiu "opcionais para o R20" num pedido de V5)
  let cands = arquivos.filter(a => (!pasta || pasta.test(a.replace(/\\/g, "/"))) && /\.docx$/i.test(a) && !/OPCION|AVULS|ACESS/.test(nome(a)))
  // arquivo que cita o equipamento no nome (ex.: "V5") vence o que cita outro (ex.: um "R20" esquecido na pasta V5)
  const cod = chave(abaNome).match(/[A-Z]*\d+/)?.[0]
  if (cod && cands.some(a => new RegExp(`\\b${cod}\\b`).test(nome(a)))) cands = cands.filter(a => new RegExp(`\\b${cod}\\b`).test(nome(a)))
  if (/^HM70/.test(chave(abaNome))) cands = cands.filter(a => (/STD/i.test(a) ? /STD/.test(chave(abaNome)) : !/STD/.test(chave(abaNome))))
  if (!cands.length) return undefined
  if (cands.length === 1) return cands[0]
  // o "Proposta V8 CV.docx" é o modelo de LV+CV
  const temLV = (a: string) => /\bLV\b/.test(nome(a)) || (/^V8/.test(chave(abaNome)) && /\bCV\b/.test(nome(a)))
  const temCV = (a: string) => /\bCV\b/.test(nome(a))
  return cands.find(a => temLV(a) === v.lv && temCV(a) === v.cv) ?? cands.find(a => temLV(a) === v.lv) ?? cands.find(a => !temLV(a) && !temCV(a)) ?? cands[0]
}

/** Nome do cliente pela Receita (razão social oficial) e os avisos da consulta: nome diferente do pedido, CNPJ não ativo, endereço. */
export function dadosReceita(nomePedido: string, c: { razao?: string; situacao?: string; endereco?: string; erro?: string }): { nome: string; avisos: string[] } {
  if (!c.razao) return { nome: nomePedido, avisos: [`Não consegui consultar o CNPJ na Receita (${c.erro || "sem resposta"}).`] }
  const igual = (a: string) => chave(a).replace(/[^A-Z0-9 ]/g, "").replace(/\s+/g, " ").trim()
  const avisos: string[] = []
  if (!nomePedido.trim()) avisos.push(`Razão social pela Receita: ${c.razao}.`)
  else if (igual(nomePedido) !== igual(c.razao)) avisos.push(`Nome trocado pela razão social da Receita: "${c.razao}" (o pedido dizia "${nomePedido.trim()}").`)
  if (c.situacao && chave(c.situacao) !== "ATIVA") avisos.push(`ATENÇÃO: o CNPJ está ${c.situacao} na Receita. Confirme com o vendedor antes de enviar a proposta.`)
  if (c.endereco) avisos.push(`Endereço na Receita: ${c.endereco}.`)
  return { nome: c.razao, avisos }
}
