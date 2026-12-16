// BOs da FATURAMENTO, só leitura: as linhas das abas PEDIDOS e 30,06 agrupadas por BO (nada é gravado).
// Um BO pode ter mais de uma linha (vários equipamentos, linha repetida, nas duas abas): por isso itens é uma lista.
import type { Linha } from "./dashboard"

export type Item = Pick<Linha, "linha" | "cliente" | "equipamento" | "quantidade" | "valor" | "vendedor" | "status" | "cidade" | "estado" | "forma" | "entrega"> & { aba: "PEDIDOS" | "30,06" }
export type BO = { id: string; itens: Item[] }

const ABA = { aberto: "PEDIDOS", faturado: "30,06" } as const

/** Agrupa as linhas por BO (o BO é comparado sem diferença de maiúscula). */
export function agrupar(linhas: Linha[]): BO[] {
  const porBO = new Map<string, Item[]>()
  for (const l of linhas) {
    const id = l.bo.toUpperCase()
    const item: Item = { aba: ABA[l.aba], linha: l.linha, cliente: l.cliente, equipamento: l.equipamento, quantidade: l.quantidade, valor: l.valor, vendedor: l.vendedor, status: l.status, cidade: l.cidade, estado: l.estado, forma: l.forma, entrega: l.entrega }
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
