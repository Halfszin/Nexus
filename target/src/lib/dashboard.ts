// Dashboard da planilha FATURAMENTO: lê as abas PEDIDOS (em andamento) e 30,06 (faturados) e soma por mês, vendedor,
// equipamento e etapa. Os nomes dos cabeçalhos e os textos da planilha variam (espaço sobrando, acento, minúscula),
// então tudo é comparado por uma chave normalizada e mostrado como aparece primeiro na planilha.
import type { Aba } from "./xlsx"

export type Linha = {
  bo: string; cliente: string; equipamento: string; vendedor: string; status: string; valor: number; mes: number | null; quarter: string; ano: string; entrega: string | null; aba: "faturado" | "aberto"
  linha: number; quantidade: number; cidade: string; estado: string; forma: string
  /** Todas as células da linha pelo cabeçalho como está na planilha (para editar). */
  bruto: Record<string, string>
}
export type Fatia = { nome: string; valor: number; n: number }
export type Entrega = { data: string; bo: string; cliente: string; equipamento: string; vendedor: string; dias: number }

export const MESES = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"]
export const ETAPAS = ["Sem status", "Aguardando pedido assinado", "Pedido enviado", "Cadastro", "Aguardando faturamento", "Faturado", "Pago", "Comissão paga", "Outros"] as const

const chave = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, "")
const limpo = (s: string) => s.trim().replace(/\s+/g, " ")
const col = (ref: string) => ref.replace(/\d+$/, "")
const lin = (ref: string) => Number(ref.replace(/^[A-Z]+/, ""))

/** Número de uma célula: o valor gravado ou um texto "R$ 1.234,56". */
export function numero(s: string): number {
  if (!s) return 0
  if (/^-?\d+(\.\d+)?(E[-+]?\d+)?$/i.test(s)) return Number(s)
  const n = Number(s.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", "."))
  return Number.isFinite(n) ? n : 0
}

/** Data ISO (aaaa-mm-dd) de um número de série do Excel ou de um texto dd/mm/aaaa. */
export function data(s: string): string | null {
  if (!s) return null
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return m[0]
  const n = Number(s)
  if (!Number.isFinite(n) || n < 30000 || n > 80000) return null
  return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5).toISOString().slice(0, 10)
}

/** Etapa do funil pelo texto do STATUS (a ordem dos testes importa: "PAGO COMISSÃO" antes de "PAGO"). */
export function etapa(status: string): (typeof ETAPAS)[number] {
  const s = chave(status)
  if (!s) return "Sem status"
  if (/COMI/.test(s)) return "Comissão paga"
  if (/PAGO/.test(s)) return "Pago"
  if (/FATURADO/.test(s)) return "Faturado"
  if (/FATURAMENTO/.test(s)) return "Aguardando faturamento"
  if (/CADASTRO/.test(s)) return "Cadastro"
  if (/AGUAR.*(ASSINADO|PEDIDO)/.test(s)) return "Aguardando pedido assinado"
  if (/ENVIAD|ASSINADO/.test(s)) return "Pedido enviado"
  return "Outros"
}

/** Linhas de uma aba (cabeçalho na linha 1), só as que têm BO. */
const ordemColuna = (a: string, b: string) => a.length - b.length || a.localeCompare(b)

/** Os nomes do cabeçalho (linha 1) na ordem das colunas, como estão na planilha. */
export function cabecalho(aba: Aba): string[] {
  return [...aba.valores].filter(([ref, v]) => lin(ref) === 1 && v.trim()).sort((a, b) => ordemColuna(col(a[0]), col(b[0]))).map(([, v]) => v)
}

export function linhasDaAba(aba: Aba, tipo: Linha["aba"]): Linha[] {
  const cab = new Map<string, string>() // chave do cabeçalho → coluna
  const nomes = new Map<string, string>() // coluna → cabeçalho como está
  const linhas = new Map<number, Map<string, string>>()
  for (const [ref, v] of aba.valores) {
    const r = lin(ref)
    if (r === 1) { if (v.trim() && !cab.has(chave(v))) (cab.set(chave(v), col(ref)), nomes.set(col(ref), v)) }
    else if (v !== "") {
      if (!linhas.has(r)) linhas.set(r, new Map())
      linhas.get(r)!.set(col(ref), v)
    }
  }
  const c = (l: Map<string, string>, nome: string) => l.get(cab.get(chave(nome)) ?? "") ?? ""
  return [...linhas.entries()].sort((a, b) => a[0] - b[0]).filter(([, l]) => /^BO/i.test(c(l, "BO").trim())).map(([linha, l]) => {
    const mes = MESES.findIndex(m => chave(m) === chave(c(l, "MÊS")))
    const q = limpo(c(l, "QUARTER")).toUpperCase()
    const ano = /\b(19|20)\d{2}\b/.exec(c(l, "ANO"))?.[0] ?? ""   // coluna ANO é opcional ("" = sem ano)
    return {
      bo: c(l, "BO").trim(), cliente: limpo(c(l, "CLIENTE")), equipamento: limpo(c(l, "EQUIPAMENTO")).toUpperCase(), vendedor: limpo(c(l, "VENDEDOR")).toUpperCase(),
      status: limpo(c(l, "STATUS")), valor: numero(c(l, "VALOR")), mes: mes < 0 ? null : mes, ano,
      quarter: /^Q[1-4]$/.test(q) ? q : mes < 0 ? "" : `Q${Math.floor(mes / 3) + 1}`, entrega: data(c(l, "PREVISÃO DE ENTREGA")), aba: tipo,
      linha, quantidade: numero(c(l, "QUANTIDADE")), cidade: limpo(c(l, "CIDADE")), estado: limpo(c(l, "ESTADO")).toUpperCase(), forma: limpo(c(l, "FORMA DE PAGAMENTO")),
      bruto: Object.fromEntries([...nomes].map(([letra, nome]) => [nome, l.get(letra) ?? ""])),
    }
  })
}

/** Soma por um campo; nomes iguais pela chave normalizada viram um só. Maior valor primeiro. */
export function somarPor(linhas: Linha[], campo: (l: Linha) => string, vazio = "(sem nome)"): Fatia[] {
  const m = new Map<string, Fatia>()
  for (const l of linhas) {
    const nome = campo(l) || vazio, k = chave(nome)
    const f = m.get(k) ?? m.set(k, { nome, valor: 0, n: 0 }).get(k)!
    f.valor += l.valor
    f.n++
  }
  return [...m.values()].sort((a, b) => b.valor - a.valor || b.n - a.n)
}

export const pegaAba = (abas: Map<string, Aba>, nome: string) => [...abas.entries()].find(([n]) => chave(n) === chave(nome))?.[1]

/** As linhas das duas abas, ou null se falta uma delas (planilha no meio de uma gravação, aba renomeada). */
export function linhasDaPlanilha(abas: Map<string, Aba>): Linha[] | null {
  const ped = pegaAba(abas, "PEDIDOS"), fat = pegaAba(abas, "30,06")
  return ped && fat ? [...linhasDaAba(ped, "aberto"), ...linhasDaAba(fat, "faturado")] : null
}

const diasEntre = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / 864e5)

export type Painel = {
  faturado: Linha[]; aberto: Linha[]
  porMes: Fatia[]; porQuarter: Fatia[]; funil: Fatia[]
  proximas: Entrega[]; passaram: Entrega[]
}

/** Tudo o que a tela mostra, a partir das abas lidas. `hoje` em aaaa-mm-dd. */
export function montarPainel(abas: Map<string, Aba>, hoje: string): Painel {
  const fat = pegaAba(abas, "30,06"), ped = pegaAba(abas, "PEDIDOS")
  return painelDe(fat ? linhasDaAba(fat, "faturado") : [], ped ? linhasDaAba(ped, "aberto") : [], hoje)
}

/** As contas do Dashboard para as linhas já filtradas. */
export function painelDe(faturado: Linha[], aberto: Linha[], hoje: string): Painel {
  const porMes = MESES.map((nome, i) => {
    const ls = faturado.filter(l => l.mes === i)
    return { nome, valor: ls.reduce((s, l) => s + l.valor, 0), n: ls.length }
  })
  while (porMes.length && !porMes[porMes.length - 1].n) porMes.pop() // até o último mês com lançamento
  const porQuarter = ["Q1", "Q2", "Q3", "Q4"].map(q => {
    const ls = faturado.filter(l => l.quarter === q)
    return { nome: q, valor: ls.reduce((s, l) => s + l.valor, 0), n: ls.length }
  })
  const todas = [...aberto, ...faturado]
  const funil = ETAPAS.map(nome => {
    const ls = todas.filter(l => etapa(l.status) === nome)
    return { nome, valor: ls.reduce((s, l) => s + l.valor, 0), n: ls.length }
  }).filter(f => f.n)
  const entregas = todas.filter(l => l.entrega).map(l => ({ data: l.entrega!, bo: l.bo, cliente: l.cliente, equipamento: l.equipamento, vendedor: l.vendedor, dias: diasEntre(hoje, l.entrega!) }))
  return {
    faturado, aberto, porMes, porQuarter, funil,
    proximas: entregas.filter(e => e.dias >= 0).sort((a, b) => a.dias - b.dias),
    passaram: entregas.filter(e => e.dias < 0 && e.dias >= -30).sort((a, b) => b.dias - a.dias),
  }
}

// ----- filtros e cores do Dashboard
/** Como o filtro do Excel: cada lista vazia (ou ausente) = todos; marcando itens, só eles. */
export type Filtro = { anos?: string[]; meses?: number[]; vendedores?: string[]; equipamentos?: string[] }
const naLista = (v: string, lista?: string[]) => !lista?.length || lista.some(x => chave(x) === chave(v))
/** Período (ANO/MÊS/QUARTER) só existe nos faturados (ano "" = linha sem ANO); vendedor e equipamento valem para as duas abas. Linha sem MÊS mas com
 *  QUARTER entra quando os três meses do quarter estão marcados. */
export function filtrar(linhas: Linha[], f: Filtro): Linha[] {
  const m = f.meses?.length ? new Set(f.meses) : null
  const noPeriodo = (l: Linha) => !m || (l.mes != null ? m.has(l.mes) : /^Q[1-4]$/.test(l.quarter) && [0, 1, 2].every(k => m.has((Number(l.quarter[1]) - 1) * 3 + k)))
  return linhas.filter(l => naLista(l.vendedor, f.vendedores) && naLista(l.equipamento, f.equipamentos) && (l.aba === "aberto" || (noPeriodo(l) && (!f.anos?.length || f.anos.includes(l.ano)))))
}
/** Os meses de um quarter ("Q2" → [3, 4, 5]). */
export const mesesDo = (q: string) => [0, 1, 2].map(k => (Number(q.slice(1)) - 1) * 3 + k)
/** Nome do período marcado: "Ano todo", "Q2", "Março" ou "Mar, Abr, Jun". */
export function nomePeriodo(meses?: number[]): string {
  if (!meses?.length || meses.length === 12) return "Ano todo"
  const ms = [...meses].sort((a, b) => a - b)
  const q = ["Q1", "Q2", "Q3", "Q4"].find(q => mesesDo(q).join() === ms.join())
  if (q) return q
  const nome = (i: number) => MESES[i].charAt(0) + MESES[i].slice(1).toLowerCase()
  return ms.length === 1 ? nome(ms[0]) : ms.map(i => nome(i).slice(0, 3)).join(", ")
}
/** O período antes do marcado, para comparar: o mês anterior (um mês marcado) ou o quarter anterior (um quarter inteiro). */
export function periodoAnterior(meses?: number[]): number[] | null {
  if (!meses?.length) return null
  const ms = [...meses].sort((a, b) => a - b)
  if (ms.length === 1) return ms[0] > 0 ? [ms[0] - 1] : null
  const q = ["Q2", "Q3", "Q4"].find(q => mesesDo(q).join() === ms.join())
  return q ? mesesDo(`Q${Number(q[1]) - 1}`) : null
}

/** Quantidade (coluna QUANTIDADE; vazia conta 1) por equipamento × vendedor, com os totais. Maior total primeiro. */
export function quantidades(linhas: Linha[]) {
  const cel = new Map<string, number>(), porE = new Map<string, number>(), porV = new Map<string, number>()
  let semQtd = 0
  for (const l of linhas) {
    const e = l.equipamento || "(sem equipamento)", v = l.vendedor || "(sem vendedor)", q = l.quantidade > 0 ? l.quantidade : (semQtd++, 1)
    cel.set(`${e}\u0000${v}`, (cel.get(`${e}\u0000${v}`) ?? 0) + q)
    porE.set(e, (porE.get(e) ?? 0) + q)
    porV.set(v, (porV.get(v) ?? 0) + q)
  }
  const ordem = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k)
  return {
    equipamentos: ordem(porE), vendedores: ordem(porV), porE, porV, semQtd,
    total: [...porE.values()].reduce((s, q) => s + q, 0),
    qtd: (e: string, v: string) => cel.get(`${e}\u0000${v}`) ?? 0,
  }
}

export type Dupla = { nome: string; faturado: number; aberto: number; n: number }
/** Soma por um campo separando faturado e em andamento (barra com as duas partes). Maior total primeiro. */
export function somarDupla(faturado: Linha[], aberto: Linha[], campo: (l: Linha) => string, vazio = "(sem nome)"): Dupla[] {
  const m = new Map<string, Dupla>()
  for (const l of [...faturado, ...aberto]) {
    const nome = campo(l) || vazio, k = chave(nome)
    const d = m.get(k) ?? m.set(k, { nome, faturado: 0, aberto: 0, n: 0 }).get(k)!
    d[l.aba] += l.valor
    d.n++
  }
  return [...m.values()].sort((a, b) => b.faturado + b.aberto - (a.faturado + a.aberto) || b.n - a.n)
}

/** Fase de cada etapa (a cor do funil e do selo na tela BOs): mais escura quanto mais adiantado. */
export const FASES = ["pedido", "cadastro", "faturado", "pago"] as const
export function fase(e: (typeof ETAPAS)[number] | string): (typeof FASES)[number] | "neutro" {
  if (/Aguardando pedido|Pedido enviado/.test(e)) return "pedido"
  if (/Cadastro|Aguardando faturamento/.test(e)) return "cadastro"
  if (e === "Faturado") return "faturado"
  if (/Pago|Comissão/.test(e)) return "pago"
  return "neutro"
}

/** As colunas que o Dashboard lê de cada aba (MÊS e QUARTER só existem na 30,06), e se o cabeçalho as tem. */
export const COLUNAS_LIDAS = ["BO", "CLIENTE", "EQUIPAMENTO", "VENDEDOR", "VALOR", "STATUS", "MÊS", "QUARTER", "PREVISÃO DE ENTREGA"]
export function colunasLidas(cab: string[]): { nome: string; achou: boolean }[] {
  const tem = new Set(cab.map(chave))
  return COLUNAS_LIDAS.map(nome => ({ nome, achou: tem.has(chave(nome)) }))
}
