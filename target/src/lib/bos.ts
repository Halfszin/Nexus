// Base de BOs do Nexus (passo 1 para sair do Excel). Cada BO é um registro com:
// - itens: as linhas que ele tem hoje na FATURAMENTO (a planilha continua mandando nesses dados, só leitura aqui);
// - historico: cada mudança de aba/status que o Nexus viu, com a data (o que a planilha não guarda);
// - pagamentos e obs: só do Nexus, preenchidos na tela.
// Um BO pode ter mais de uma linha (vários equipamentos, ou linha repetida): por isso itens é uma lista.
import type { Linha } from "./dashboard"

export type Item = Pick<Linha, "linha" | "cliente" | "equipamento" | "quantidade" | "valor" | "vendedor" | "status" | "cidade" | "estado" | "forma" | "entrega"> & { aba: "PEDIDOS" | "30,06" }
export type Pagamento = { id: string; data: string; valor: number; forma: string; obs: string }
export type Registro = {
  id: string
  itens: Item[]
  naPlanilha: boolean
  historico: { em: string; situacao: string }[]
  pagamentos: Pagamento[]
  obs: string
  atualizadoEm?: string
}

const ABA = { aberto: "PEDIDOS", faturado: "30,06" } as const
export const FORA = "Fora da planilha"

/** Aba e status de cada linha, sem repetir: "PEDIDOS: CADASTRO CRIADO · 30,06: FATURADO". */
export const situacao = (itens: Item[]) =>
  [...new Set(itens.map(i => `${i.aba}: ${i.status.toUpperCase() || "SEM STATUS"}`))].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0)).join(" · ")

const primeiro = (r: Registro, campo: "cliente" | "vendedor" | "cidade" | "estado" | "forma") => r.itens.find(i => i[campo])?.[campo] ?? ""
export const resumo = (r: Registro) => ({
  cliente: primeiro(r, "cliente"), vendedor: primeiro(r, "vendedor"), cidade: primeiro(r, "cidade"), estado: primeiro(r, "estado"), forma: primeiro(r, "forma"),
  equipamentos: [...new Set(r.itens.map(i => i.equipamento).filter(Boolean))].join(", "),
  valor: r.itens.reduce((s, i) => s + i.valor, 0),
  pago: r.pagamentos.reduce((s, p) => s + p.valor, 0),
  faturado: r.itens.some(i => i.aba === "30,06"),
  entrega: r.itens.map(i => i.entrega).filter(Boolean).sort().pop() ?? null,
})

/**
 * Leva a planilha para a base: atualiza os itens de cada BO, anota no histórico quando a situação muda e marca os que
 * saíram da planilha (nunca apaga: pagamentos e observações são só daqui). Registro sem mudança volta o mesmo objeto.
 */
export function sincronizar(base: Registro[], linhas: Linha[], agora: string): Registro[] {
  const porBO = new Map<string, Item[]>()
  for (const l of linhas) {
    const id = l.bo.toUpperCase()
    const item: Item = { aba: ABA[l.aba], linha: l.linha, cliente: l.cliente, equipamento: l.equipamento, quantidade: l.quantidade, valor: l.valor, vendedor: l.vendedor, status: l.status, cidade: l.cidade, estado: l.estado, forma: l.forma, entrega: l.entrega }
    porBO.set(id, [...(porBO.get(id) ?? []), item])
  }
  const anotar = (r: Registro, s: string) => (r.historico.at(-1)?.situacao === s ? r.historico : [...r.historico, { em: agora, situacao: s }])
  const saida: Registro[] = []
  for (const r of base) {
    const itens = porBO.get(r.id)
    porBO.delete(r.id)
    const novo: Registro = itens
      ? { ...r, itens, naPlanilha: true, historico: anotar(r, situacao(itens)) }
      : { ...r, naPlanilha: false, historico: anotar(r, FORA) }
    saida.push(JSON.stringify(novo) === JSON.stringify(r) ? r : novo)
  }
  for (const [id, itens] of porBO) saida.push({ id, itens, naPlanilha: true, historico: [{ em: agora, situacao: situacao(itens) }], pagamentos: [], obs: "" })
  return saida
}

/** O que precisa de conferência antes de a base deixar de depender da planilha. */
export function pendencias(r: Registro): string[] {
  const p: string[] = []
  const abas = new Set(r.itens.map(i => i.aba))
  if (!r.naPlanilha) p.push("Saiu da planilha")
  if (abas.size > 1) p.push("Está nas duas abas (PEDIDOS e 30,06)")
  for (const aba of abas) {
    const n = r.itens.filter(i => i.aba === aba).length
    if (n > 1) p.push(`${n} linhas na aba ${aba}`)
  }
  const vendedores = [...new Set(r.itens.map(i => i.vendedor).filter(Boolean))]
  if (vendedores.length > 1) p.push(`Vendedores diferentes: ${vendedores.join(", ")}`)
  if (!vendedores.length) p.push("Sem vendedor")
  if (r.itens.some(i => !i.status)) p.push("Sem status")
  if (r.itens.some(i => !i.valor && !/OPCIONAL|PROBE/.test(i.equipamento))) p.push("Sem valor")
  return p
}
