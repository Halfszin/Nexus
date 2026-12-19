// BOs da FATURAMENTO: as linhas das abas PEDIDOS e 30,06 agrupadas por BO. O Nexus não guarda nada; o que a tela
// insere ou corrige vai direto para a planilha, pelo motor.
// Um BO pode ter mais de uma linha (vários equipamentos, linha repetida, nas duas abas): por isso itens é uma lista.
import { MESES, data, numero, type Linha } from "./dashboard.ts"

export type Item = Pick<Linha, "linha" | "cliente" | "equipamento" | "quantidade" | "valor" | "vendedor" | "status" | "cidade" | "estado" | "forma" | "entrega" | "bruto"> & { aba: "PEDIDOS" | "30,06" }
export type BO = { id: string; itens: Item[] }

const ABA = { aberto: "PEDIDOS", faturado: "30,06" } as const

/** Agrupa as linhas por BO (o BO é comparado sem diferença de maiúscula). */
export function agrupar(linhas: Linha[]): BO[] {
  const porBO = new Map<string, Item[]>()
  for (const l of linhas) {
    const id = l.bo.toUpperCase()
    const item: Item = { aba: ABA[l.aba], linha: l.linha, cliente: l.cliente, equipamento: l.equipamento, quantidade: l.quantidade, valor: l.valor, vendedor: l.vendedor, status: l.status, cidade: l.cidade, estado: l.estado, forma: l.forma, entrega: l.entrega, bruto: l.bruto }
    porBO.set(id, [...(porBO.get(id) ?? []), item])
  }
  return [...porBO].map(([id, itens]) => ({ id, itens }))
}

const primeiro = (b: BO, campo: "cliente" | "vendedor" | "cidade" | "estado") => b.itens.find(i => i[campo])?.[campo] ?? ""
export const resumo = (b: BO) => ({
  cliente: primeiro(b, "cliente"), vendedor: primeiro(b, "vendedor"), cidade: primeiro(b, "cidade"), estado: primeiro(b, "estado"),
  equipamentos: [...new Set(b.itens.map(i => i.equipamento).filter(Boolean))].join(", "),
  valor: b.itens.reduce((s, i) => s + i.valor, 0),
  faturado: b.itens.some(i => i.aba === "30,06"),
})

/** O que vale conferir na planilha. */
export function pendencias(b: BO): string[] {
  const p: string[] = []
  const abas = new Set(b.itens.map(i => i.aba))
  if (abas.size > 1) p.push("Está nas duas abas (PEDIDOS e 30,06)")
  for (const aba of abas) {
    const n = b.itens.filter(i => i.aba === aba).length
    if (n > 1) p.push(`${n} linhas na aba ${aba}`)
  }
  const vendedores = [...new Set(b.itens.map(i => i.vendedor).filter(Boolean))]
  if (vendedores.length > 1) p.push(`Vendedores diferentes: ${vendedores.join(", ")}`)
  if (!vendedores.length) p.push("Sem vendedor")
  if (b.itens.some(i => !i.status)) p.push("Sem status")
  if (b.itens.some(i => !i.valor && !/OPCIONAL|PROBE/.test(i.equipamento))) p.push("Sem valor")
  return p
}

// ----- formulários da tela (novo BO, editar linha, mover para a 30,06)
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
/** Mesmo critério do motor (Get-TipoColuna): VALOR/QUANTIDADE são número; DATA…/PREVISÃO… são data. */
export const tipoColuna = (nome: string): "data" | "numero" | "texto" =>
  /valor|quantidade|qtd/.test(semAcento(nome)) ? "numero" : /data|previsao/.test(semAcento(nome)) ? "data" : "texto"

/** Valor da célula como vai no campo (data em aaaa-mm-dd, para o calendário). */
export const paraCampo = (nome: string, bruto: string) => (tipoColuna(nome) === "data" ? data(bruto) ?? bruto : bruto)

/** Valor do campo como vai para o motor: data dd/mm/aaaa, número sem milhar ("150000.5"), texto sem espaço sobrando. */
export function paraPlanilha(nome: string, v: string): string {
  const t = v.trim()
  if (!t) return ""
  if (tipoColuna(nome) === "data") return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t.split("-").reverse().join("/") : t
  if (tipoColuna(nome) === "numero") return String(numero(t))
  return t
}

/** Só os campos que mudaram (para editar), já no formato da planilha. */
export function mudancas(campos: string[], antes: Record<string, string>, depois: Record<string, string>): Record<string, string> {
  const m: Record<string, string> = {}
  for (const c of campos) {
    const a = paraPlanilha(c, paraCampo(c, antes[c] ?? "")), d = paraPlanilha(c, depois[c] ?? "")
    if (a.toUpperCase() !== d.toUpperCase()) m[c] = d
  }
  return m
}

/** Valor da célula para o Excel exportado: data dd/mm/aaaa, número como número, texto como está. */
export function paraExportar(nome: string, bruto = ""): string | number | undefined {
  const t = bruto.trim()
  if (!t) return undefined
  if (tipoColuna(nome) === "data") { const iso = data(t); return iso ? iso.split("-").reverse().join("/") : t }
  if (tipoColuna(nome) === "numero") { const n = Number(t); return Number.isFinite(n) ? n : t }
  return t
}

/** MÊS e QUARTER como a planilha escreve ("DEZEMBRO", "Q4") para uma data aaaa-mm-dd. */
export const mesQuarter = (iso: string) => {
  const m = Number(iso.slice(5, 7)) - 1
  return { mes: MESES[m], quarter: `Q${Math.floor(m / 3) + 1}` }
}
