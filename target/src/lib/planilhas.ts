// Extração do que o validador precisa das planilhas que outro time atualiza: o template de pedido (catálogo e listas)
// e a lista de preços LP (o que pode entrar no pedido de cada modelo). Preços não são guardados.
import type { Aba } from "./xlsx.ts"

export type ItemCat = { codigo: string; descricao: string; nota: string }
export type Catalogo = {
  versao: string
  modelos: Record<string, Record<"EX" | "LV" | "CV" | "OPCIONAL", ItemCat[]>>
  listas: Record<"meio" | "especialidade" | "local" | "formaPagamento" | "contribuinte" | "opcional", string[]> & { garantia?: string[] }
}
export type ItemLP = ItemCat & { secao: string }
/** Preço de PROMOÇÃO (R$) da aba PRECIFICAÇÃO, por modelo: EX padrão e kits. Só a promoção é guardada. */
export type PromoLP = Partial<Record<"EX" | "LV" | "CV", number>>
export type ListaLP = { versao: string; modelos: Record<string, ItemLP[]>; promocao?: Record<string, PromoLP> }

const celula = (ref: string) => {
  const m = ref.match(/^([A-Z]+)(\d+)$/)
  return m ? { col: [...m[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0), lin: Number(m[2]) } : null
}
/** Linhas da aba com as células em ordem de coluna. */
function linhas(aba: Aba) {
  const out = new Map<number, { col: number; v: string }[]>()
  for (const [ref, v] of aba.valores) {
    const c = celula(ref)
    if (c && v.trim()) (out.get(c.lin) ?? out.set(c.lin, []).get(c.lin)!).push({ col: c.col, v: v.trim() })
  }
  return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([lin, cs]) => ({ lin, cs: cs.sort((a, b) => a.col - b.col) }))
}

/** Catálogo e listas do template de pedido (abas "Pedido de Vendas", "Datas" e "List Price"). */
export function catalogoDoTemplate(abas: Map<string, Aba>): { catalogo?: Catalogo; problemas: string[] } {
  const faltam = ["Pedido de Vendas", "Datas", "List Price"].filter(n => !abas.has(n))
  if (faltam.length) return { problemas: [`não é o template de pedido: faltam as abas ${faltam.join(", ")}`] }
  const datas = abas.get("Datas")!.valores
  const col = (c: string, a: number, b: number) =>
    Array.from({ length: b - a + 1 }, (_, i) => (datas.get(`${c}${a + i}`) ?? "").trim()).filter(Boolean)

  const itens = new Map<string, ItemCat>()
  for (const { cs } of linhas(abas.get("List Price")!)) {
    const chave = cs.find(c => c.col === 1)?.v ?? ""
    const v = (n: number) => cs.find(c => c.col === n)?.v ?? ""
    if (/\d+$/.test(chave) && v(5)) itens.set(chave, { codigo: v(5), descricao: v(6), nota: v(7) })
  }
  const bloco = (m: string, nome: string, n: number) =>
    Array.from({ length: n }, (_, i) => itens.get(`${m} ${nome}${i + 1}`)).filter((x): x is ItemCat => !!x)

  const modelos: Catalogo["modelos"] = {}
  for (const m of col("R", 3, 25)) modelos[m] = { EX: bloco(m, "EX", 16), LV: bloco(m, "LV KIT", 9), CV: bloco(m, "CV KIT", 6), OPCIONAL: bloco(m, "OPCIONAL", 7) }
  const catalogo: Catalogo = {
    versao: abas.get("Pedido de Vendas")!.valores.get("J3") ?? "",
    modelos,
    listas: {
      meio: col("O", 3, 8), especialidade: col("P", 3, 18), local: col("T", 3, 7),
      formaPagamento: col("L", 3, 18), contribuinte: col("Y", 3, 5), opcional: col("S", 3, 5),
      // opções da caixa de garantia (ComboBox10 em C358), sem o "Selecionar Garantia"
      garantia: Array.from({ length: 7 }, (_, i) => (abas.get("Garantia")?.valores.get(`N${i + 1}`) ?? "").trim()).filter(v => /^GARANTIA\s+\d/i.test(v)),
    },
  }
  const problemas: string[] = []
  if (!catalogo.versao) problemas.push("célula J3 (versão do template) vazia")
  if (!Object.keys(modelos).length) problemas.push("nenhum modelo na lista de equipamentos (Datas!R3:R25)")
  for (const [m, b] of Object.entries(modelos)) if (!b.EX.length) problemas.push(`${m}: nenhum item de EX no List Price`)
  for (const [k, l] of Object.entries(catalogo.listas)) if (!l.length && k !== "opcional") problemas.push(`lista "${k}" vazia na aba Datas`)
  return { catalogo, problemas }
}

const CODIGO = /^US[A-Z]-[A-Z0-9]+(\/[A-Z]{2})?$/

/** Nome do modelo na PRECIFICAÇÃO → comparável com o template ("EVO Q10 (T. Pad noSWI)" = "Q10 T.Pad"). */
export const chavePreco = (s: string) =>
  modeloBase(s.replace(/[()]/g, " ")).replace(/^EVO\s+(?=Q10)/, "").replace(/\bNOSWI\b/, "").replace(/T\.\s+/, "T.").replace(/\s+/g, " ").trim()

/**
 * Aba PRECIFICAÇÃO: coluna B com o modelo (linha própria) e, abaixo, EX / KIT LV / KIT CV; C = lista, D = promoção.
 * Modelos de linha única (HERA) trazem o preço na própria linha (vale como EX).
 */
function promocoes(aba: Aba): Record<string, PromoLP> {
  const out: Record<string, PromoLP> = {}
  let atual = ""
  for (const { cs } of linhas(aba)) {
    const b = cs.find(c => c.col === 2)?.v ?? ""
    const promo = Number(cs.find(c => c.col === 4)?.v)
    if (!b) continue
    const bloco = /^EX\b/i.test(b) ? "EX" : /^KIT\s*LV/i.test(b) ? "LV" : /^KIT\s*CV/i.test(b) ? "CV" : null
    if (!bloco) {
      atual = chavePreco(b)
      out[atual] = {}
      if (promo > 0) out[atual].EX = promo
    } else if (atual && promo > 0) out[atual][bloco] = promo
  }
  return out
}

/** Lista de preços: uma aba por modelo ("V4 (10.26)"); cada linha com código Samsung é um item permitido. */
export function lpDaPlanilha(abas: Map<string, Aba>): { lp?: ListaLP; problemas: string[] } {
  const modelos: ListaLP["modelos"] = {}
  const versoes = new Set<string>()
  const precificacao = [...abas.entries()].find(([n]) => /^precifica/i.test(n.normalize("NFD").replace(/[\u0300-\u036f]/g, "")))?.[1]
  for (const [nome, aba] of abas) {
    if (aba === precificacao) continue
    const versao = nome.match(/\(([\d.]+)\)\s*$/)?.[1]
    if (versao) versoes.add(versao)
    let secao = ""
    const lista: ItemLP[] = []
    for (const { cs } of linhas(aba)) {
      const i = cs.findIndex(c => /^descri[cç][aã]o$/i.test(c.v))
      if (i > 0) {
        secao = cs[i - 1].v
        continue
      }
      const j = cs.findIndex(c => CODIGO.test(c.v))
      if (j < 0) continue
      const prox = (n: number) => (cs[j + n] && cs[j + n].col === cs[j].col + n && !/^[\d.]+$/.test(cs[j + n].v) ? cs[j + n].v : "")
      lista.push({ codigo: cs[j].v, descricao: prox(1), nota: prox(2), secao })
    }
    if (lista.length) modelos[nome.replace(/\s*\([\d.]+\)\s*$/, "").trim()] = lista
  }
  const problemas: string[] = []
  if (!Object.keys(modelos).length) problemas.push("nenhuma aba com itens (código USS-/USP-/USO-) encontrada")
  if (versoes.size > 1) problemas.push(`abas com versões diferentes: ${[...versoes].join(", ")}`)
  const promocao = precificacao ? promocoes(precificacao) : undefined
  if (!promocao) problemas.push("sem a aba PRECIFICAÇÃO: o alerta de aprovação de preço fica desligado")
  return { lp: { versao: [...versoes].join(", "), modelos, ...(promocao && { promocao }) }, problemas }
}

/** O que mudou de uma versão para a outra (para mostrar ao trocar a planilha). */
export function diferencas<T>(antes: Record<string, T[]>, depois: Record<string, T[]>, chave: (t: T) => string): string[] {
  const out: string[] = []
  for (const m of Object.keys(depois)) if (!(m in antes)) out.push(`modelo novo: ${m}`)
  for (const m of Object.keys(antes)) if (!(m in depois)) out.push(`modelo removido: ${m}`)
  for (const m of Object.keys(depois)) {
    if (!(m in antes)) continue
    const a = new Set(antes[m].map(chave)), d = new Set(depois[m].map(chave))
    const novos = [...d].filter(x => !a.has(x)), saiu = [...a].filter(x => !d.has(x))
    if (novos.length) out.push(`${m}: ${novos.length} item(ns) novo(s) — ${novos.slice(0, 4).join(", ")}${novos.length > 4 ? "…" : ""}`)
    if (saiu.length) out.push(`${m}: ${saiu.length} item(ns) removido(s) — ${saiu.slice(0, 4).join(", ")}${saiu.length > 4 ? "…" : ""}`)
  }
  return out
}

/** Nome do equipamento comparável entre versões e planilhas ("HERA Z20" = "Z20", "HS40 STD" = "HS40", "HS40 P" = "HS40 PREMIUM"). */
export const modeloBase = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/^HERA\s+/, "").replace(/\s+P$/, " PREMIUM").replace(/\s+STD$/, "").replace(/\s+/g, " ").trim()
