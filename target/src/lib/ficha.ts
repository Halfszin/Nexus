// Ficha do pedido para o e-mail de pedido formalizado: tabela de duas colunas (rótulo | valor), igual à usada no
// e-mail "PEDIDO NOVO". Os rótulos são os que o motor do Outlook lê (MÁQUINA, NOME DO CLIENTE, VALOR TOTAL,
// "Condição de pagamento definida"), então o e-mail enviado com ela continua sendo lido para a FATURAMENTO.
import { PADRAO, brl, centavos, type Pedido } from "./rules.ts"

export type LinhaFicha = { chave: string; rotulo: string; valor: string; negrito?: boolean; fixo?: boolean }
// "fixo": não muda por pedido nem é editado (quem aprova os preços vem de Configurações → Vendedores)
let aprovador = ""
export function usarAprovador(nome?: string) { aprovador = (nome ?? "").trim().toLocaleUpperCase("pt-BR") }
const CAMPOS: { chave: string; rotulo: string; negrito?: boolean; fixo?: boolean }[] = [
  { chave: "maquina", rotulo: "MÁQUINA" },
  { chave: "cliente", rotulo: "NOME DO CLIENTE" },
  { chave: "tipo", rotulo: "Tipo Venda" },
  { chave: "valor", rotulo: "VALOR TOTAL" },
  { chave: "condicao", rotulo: "Condição de pagamento definida", negrito: true },
  { chave: "brs", rotulo: "BRs" },
  { chave: "endereco", rotulo: "Confirmação do Endereço", negrito: true },
  { chave: "svc", rotulo: "SVC_Info" },
  { chave: "aprovado", rotulo: "Preço Aprovado por", fixo: true },
  { chave: "inicio", rotulo: "Início da Negociação" },
]

/** "Revenda (   )   Consumo ( X )" a partir de "Consumo" / "Revenda". */
export const textoTipoVenda = (tipo: string) =>
  `Revenda ( ${/revenda/i.test(tipo) ? "X" : "  "} )          Consumo ( ${/revenda/i.test(tipo) ? "  " : "X"} )`

const cep = (c: string) => { const d = c.replace(/\D/g, ""); return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : c.trim() }

/** Valores que saem do pedido (endereço de entrega, ou o do cliente quando é o mesmo). */
export function fichaPadrao(p: Pedido): Record<string, string> {
  const e = p.entregaMesma ? p.cliente : p.entrega
  const local = [e.cidade && e.uf ? `${e.cidade}/${e.uf}` : e.cidade || e.uf, cep(e.cep)].filter(Boolean).join(" ")
  const endereco = [e.endereco, [e.numero, e.complemento].filter(s => s.trim()).join(" "), e.bairro, local].map(s => s.trim()).filter(Boolean).join(", ")
  const total = centavos(p.valorGlobal)
  return {
    maquina: p.modelo.toLocaleUpperCase("pt-BR"),
    cliente: p.cliente.nome.trim().toLocaleUpperCase("pt-BR"),
    tipo: PADRAO.intencao,
    valor: total ? brl(total) : "",
    condicao: p.pagamento === "avista" ? "ANTECIPADO" : p.forma,
    brs: "",
    endereco: endereco.toLocaleUpperCase("pt-BR"),
    svc: `USO ${PADRAO.uso.toLocaleUpperCase("pt-BR")}`,
    aprovado: aprovador,
    inicio: "",
  }
}

/** Linhas da ficha: o que foi editado à mão vale; o resto vem do pedido. */
export function linhasFicha(p: Pedido): LinhaFicha[] {
  const base: Record<string, string> = { ...fichaPadrao(p), ...(p.ficha ?? {}), aprovado: aprovador }
  return CAMPOS.map(c => ({ ...c, valor: c.chave === "tipo" ? textoTipoVenda(base.tipo) : base[c.chave] ?? "" }))
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
// espaços seguidos (ex.: "Revenda (   )      Consumo ( X )") não podem ser juntados pelo HTML
const espacos = (s: string) => s.replace(/ {2,}/g, m => " " + "&nbsp;".repeat(m.length - 1))
/** Tabela em HTML com estilo em linha (o Outlook e o Excel colam como tabela, com as células azuis). */
export function fichaHtml(linhas: LinhaFicha[]): string {
  const rot = "background:#5B9BD5;color:#FFFFFF;font-weight:bold;border:1px solid #FFFFFF;padding:3px 8px;white-space:nowrap;vertical-align:middle"
  const val = "background:#FFFFFF;color:#000000;border:1px solid #9BC2E6;padding:3px 8px;vertical-align:middle"
  const tr = linhas.map(l => `<tr><td style="${rot}">${esc(l.rotulo)}</td><td width="420" style="${val}${l.negrito ? ";font-weight:bold" : ""}">${espacos(esc(l.valor)) || "&nbsp;"}</td></tr>`).join("")
  return `<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt">${tr}</table>`
}
/** A mesma ficha em texto (rótulo TAB valor), para onde não aceita tabela. */
export const fichaTexto = (linhas: LinhaFicha[]) => linhas.map(l => `${l.rotulo}\t${l.valor}`).join("\r\n")
