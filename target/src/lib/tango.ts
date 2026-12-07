// Template de pedido (hoje o TANGO, "Versão Padrão 10.26_TANGO") e lista de preços LP.
// Vêm padrões gerados por scripts/padroes.ts; Configurações troca pelas planilhas novas (usarPlanilhas).
import catalogoPadrao from "./catalogo.json" with { type: "json" }
import lpPadrao from "./lp.json" with { type: "json" }
import { chavePreco, modeloBase, type Catalogo, type ItemCat, type ListaLP } from "./planilhas.ts"
import { PADRAO, centavos, normalizarBO, parcelas, validarDoc, type ItemPedido, type Pedido } from "./rules.ts"

export let CATALOGO = catalogoPadrao as Catalogo
// template salvo antes de existir a lista de garantia: usa as opções do template 10.26
const GARANTIAS = ["GARANTIA 5 ANOS", "GARANTIA 4 ANOS", "GARANTIA 3 ANOS", "GARANTIA 2 ANOS", "GARANTIA 1 ANO"]
const comGarantia = (l: Catalogo["listas"]) => ({ ...l, garantia: l.garantia?.length ? l.garantia : GARANTIAS })
export let LISTAS = comGarantia(CATALOGO.listas)
export let MODELOS = Object.keys(CATALOGO.modelos)
export let LP = lpPadrao as ListaLP
export function usarPlanilhas(p: { catalogo?: Catalogo; lp?: ListaLP }) {
  if (p.catalogo) {
    CATALOGO = p.catalogo
    LISTAS = comGarantia(p.catalogo.listas)
    MODELOS = Object.keys(p.catalogo.modelos)
  }
  if (p.lp) LP = p.lp
}
type Bloco = "EX" | "LV" | "CV"

/**
 * Referência de preço da LP (aba PRECIFICAÇÃO): promoção do EX padrão + kits escolhidos, vezes as máquinas.
 * null quando não dá para calcular (sem EX, modelo sem promoção ou kit sem preço). Valor em centavos.
 */
export function referenciaPromo(modelo: string, cfg: { ex: boolean; lv: boolean; cv: boolean }, qtd = 1) {
  const p = LP.promocao?.[chavePreco(modelo)]
  if (!p?.EX || !cfg.ex) return null // a promoção vale para o EX padrão
  const partes: [string, number | undefined][] = [["EX", p.EX], ...(cfg.lv ? [["KIT LV", p.LV]] as [string, number | undefined][] : []), ...(cfg.cv ? [["KIT CV", p.CV]] as [string, number | undefined][] : [])]
  if (partes.some(([, v]) => !v)) return null
  const vezes = Math.max(1, qtd)
  return { centavos: Math.round(partes.reduce((s, [, v]) => s + v!, 0) * 100) * vezes, descricao: `${partes.map(([n]) => n).join(" + ")}${vezes > 1 ? ` × ${vezes}` : ""}` }
}
/** Valor igual ou abaixo da promoção da LP: precisa de possível aprovação de preço. */
export const precisaAprovacao = (totalCentavos: number | null, ref: ReturnType<typeof referenciaPromo>) =>
  !!ref && totalCentavos != null && totalCentavos > 0 && totalCentavos <= ref.centavos
export const blocoDe = (modelo: string, b: Bloco): ItemCat[] => CATALOGO.modelos[modelo]?.[b] ?? []

export const sondasEX = (modelo: string) => blocoDe(modelo, "EX").filter(i => /TRANSDUTOR/i.test(i.descricao)).length
export const temKit = (modelo: string, b: Bloco) => blocoDe(modelo, b).length > 0

/** Componentes dos kits marcados, como o template monta sozinho (linhas 49 a 93), com a quantidade total. */
export function itensPadrao(p: Pick<Pedido, "modelo" | "config" | "qtdMaquinas">): ItemPedido[] {
  const blocos: [Bloco, boolean][] = [["EX", p.config.ex], ["LV", p.config.d4], ["CV", p.config.cardio]]
  return blocos.flatMap(([b, on]) => (on ? blocoDe(p.modelo, b).map(i => ({ ...i, bloco: b, qtd: p.qtdMaquinas })) : []))
}
/** O que vai no pedido: a lista personalizada (se houver) ou os kits do catálogo. Sem preços. */
export const itensDoPedido = (p: Pedido): ItemPedido[] => p.itens ?? itensPadrao(p)

// linhas de itens do "Pedido de Vendas" (49 a 93): B = quantidade, F = descrição (as mesmas que a validação lê).
// Elas são divididas pelos títulos CONFIGURAÇÃO DE KIT LV / KIT CV / OPCIONAL; o script do Excel acha os títulos.
export type Secao = "EX" | "LV" | "CV" | "OPCIONAL"
/** Parte do template onde o item entra: os acrescentados da LP vão para CONFIGURAÇÃO DE OPCIONAL. */
export const secaoDoItem = (bloco: string): Secao => (bloco === "EX" || bloco === "LV" || bloco === "CV" ? bloco : "OPCIONAL")
/** Lista personalizada separada pelas partes do template; null sem lista personalizada (o template monta pelos kits). */
export function secoesDoPedido(p: Pedido): Record<Secao, { qtd: number; descricao: string }[]> | null {
  if (!p.itens) return null
  const out: Record<Secao, { qtd: number; descricao: string }[]> = { EX: [], LV: [], CV: [], OPCIONAL: [] }
  for (const i of p.itens) out[secaoDoItem(i.bloco)].push({ qtd: i.qtd, descricao: i.descricao })
  return out
}
const NOME_BLOCO: Record<string, string> = { EX: "EX", LV: "KIT LV", CV: "KIT CV", OPCIONAL: "Opcional" }

/** Itens que podem entrar na configuração do modelo: os dos kits e opcionais do template e os da LP do modelo. */
export function itensDisponiveis(modelo: string): (ItemCat & { secao: string; bloco: string })[] {
  const vistos = new Set<string>()
  const out: (ItemCat & { secao: string; bloco: string })[] = []
  const add = (i: ItemCat, secao: string, bloco: string) => {
    const chave = i.codigo || i.descricao
    if (!chave || vistos.has(chave)) return
    vistos.add(chave)
    out.push({ codigo: i.codigo, descricao: i.descricao, nota: i.nota, secao, bloco })
  }
  for (const b of ["EX", "LV", "CV", "OPCIONAL"] as const) for (const i of CATALOGO.modelos[modelo]?.[b] ?? []) add(i, NOME_BLOCO[b], b)
  const lp = Object.entries(LP.modelos).find(([m]) => modeloBase(m) === modeloBase(modelo))?.[1] ?? []
  for (const i of lp) add(i, i.secao ? `LP · ${i.secao}` : "Lista de preços", "ADICIONAL")
  return out
}

/**
 * Texto aceito pelo template: maiúsculo, sem acento nem cedilha e só com os caracteres que as validações da planilha
 * (colunas A/P) e a macro Worksheet_Change aceitam juntas.
 */
export const tx = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9 .,\-&'#*]/g, " ").replace(/\s+/g, " ").trim()
const dig = (s: string) => s.replace(/\D/g, "")
// telefone vai como número: a célula do template tem o formato de telefone, que só se aplica a número
const fone = (s: string) => { const d = dig(s); return /^[1-9]\d*$/.test(d) ? Number(d) : d }

/** Divide a razão social entre D15 (34) e H15 (o resto, até 68), na última palavra que couber. */
function dividirNome(nome: string): [string, string] {
  const t = tx(nome)
  if (t.length <= 34) return [t, ""]
  const corte = t.lastIndexOf(" ", 34)
  const i = corte > 0 ? corte : 34
  return [t.slice(0, i).trim(), t.slice(i).trim()]
}

/**
 * Caixas de seleção (ActiveX) do template por cima das células que o app escreve (mapeado na 10.26_TANGO).
 * A caixa guarda o próprio valor e é ele que aparece e sai no PDF; mesmo as ligadas a célula não se atualizam
 * com as macros desligadas. Por isso o script ajusta todas para o valor escrito na célula.
 * shortcut: nomes fixos desta versão do template; se mudar, o Excel acusa controle inexistente (vira aviso).
 */
export const CONTROLES = {
  ComboBox6: "I7", ComboBox7: "I8", ComboBox9: "M8", ComboBox11: "M10", ComboBox13: "I10", ComboBox14: "I11", ComboBox12: "M11",
  ComboBox1: "C47", ComboBox2: "E47", ComboBox3: "H47", ComboBox4: "K47", ComboBox5: "N47", ComboBox8: "E98", ComboBox10: "C358",
}
// células de lista: vão com o texto exato da opção do template (a caixa só aceita/mostra a opção como está na lista)
const DE_LISTA = new Set(Object.values(CONTROLES))

/** O que o template não aceita (validações das colunas A/P e a macro que bloqueia o salvamento). */
export function pendenciasTango(p: Pedido): string[] {
  const out: string[] = []
  const falta = (cond: unknown, msg: string) => !cond && out.push(msg)

  if (p.modelo) {
    falta(MODELOS.includes(p.modelo), "Template: modelo fora da lista do template")
    // o EX da LP/catálogo é o padrão do modelo (ex.: HERA Z20 com 5 sondas): não precisa de autorização
    if (p.config.d4) falta(temKit(p.modelo, "LV"), `O catálogo não tem KIT LV para ${p.modelo}`)
    if (p.config.cardio) falta(temKit(p.modelo, "CV"), `O catálogo não tem KIT CV para ${p.modelo}`)
    // B52 tem quantidade fixa 1 no template (as vizinhas seguem F47): com mais de uma máquina a 4ª linha do EX sai errada.
    // Com a lista personalizada o app escreve todas as quantidades, inclusive a B52.
    if (!p.itens && p.config.ex && p.qtdMaquinas > 1 && blocoDe(p.modelo, "EX").length >= 4)
      out.push("Template: a célula B52 tem quantidade fixa 1; pedido com mais de 1 máquina exige ajuste autorizado no template")
  }

  const blocoCadastro = (onde: string, e: { endereco: string; complemento: string; bairro: string; cidade: string; numero: string; contato: string }) => {
    falta(tx(e.endereco).length <= 34, `${onde}: endereço com mais de 34 caracteres (abrevie)`)
    falta(tx(e.complemento).length <= 10, `${onde}: complemento com mais de 10 caracteres (abrevie)`)
    falta(tx(e.bairro).length <= 34 && tx(e.cidade).length <= 34 && tx(e.contato).length <= 34, `${onde}: bairro, cidade ou contato com mais de 34 caracteres`)
    falta(!e.numero.trim() || /^SN$/i.test(e.numero.trim()) || /^\d{1,9}$/.test(e.numero.trim()), `${onde}: número deve ser só algarismos (até 9) ou SN`)
  }
  const c = p.cliente
  falta(tx(c.nome).length <= 68, "Cliente: razão social com mais de 68 caracteres")
  const doc = c.doc.toUpperCase().replace(/[.\-/\s]/g, "")
  if (validarDoc(c.doc).ok) falta(/^\d+$/.test(doc), "Template: a célula do CNPJ só aceita números; CNPJ alfanumérico exige ajuste autorizado")
  falta(!c.ie.trim() || /^ISENTO$/i.test(c.ie.trim()) || dig(c.ie).length <= 20, "Cliente: IE deve ser ISENTO ou só números (até 20)")
  falta(c.email.trim().length <= 34, "Cliente: e-mail com mais de 34 caracteres")
  falta(dig(c.telefone).length <= 12 && dig(c.celular).length <= 12, "Cliente: telefone/celular com mais de 12 dígitos")
  blocoCadastro("Cliente", c)
  if (!p.entregaMesma) {
    falta(tx(p.entrega.destinatario).length <= 68, "Entrega: destinatário com mais de 68 caracteres")
    blocoCadastro("Entrega", p.entrega)
  }
  return out
}

/** Caixas "Contribuinte?" (sem célula): pedido no CPF mostra "Pessoa Física" no faturamento e, se for o mesmo, na entrega. */
export function caixasDoPedido(p: Pedido): Record<string, string> {
  const pf = "Pessoa Física"
  const out: Record<string, string> = {}
  if (validarDoc(p.cliente.doc).tipo === "CPF") out.ComboBox15 = pf
  if (p.entregaMesma ? out.ComboBox15 : validarDoc(p.entrega.doc).tipo === "CPF") out.ComboBox17 = pf
  return out
}

// outra condição: as parcelas (com "100% DLL" e tudo em branco, o valor todo é o financiado) e o banco da forma
function pagamentoOutro(p: Pedido) {
  const pc = parcelas(p) ?? { antecipado: 0, sinal: 0, financiamento: 0, outros: 0, banco: "" }
  return { E98: p.forma, E99: pc.antecipado / 100, L98: pc.financiamento / 100, L99: pc.sinal / 100, E100: pc.outros / 100, L100: pc.banco || "-" }
}

/** Valor de cada célula do "Pedido de Vendas". Células vazias não são escritas (ficam como no template). */
export function celulas(p: Pedido): Record<string, string | number> {
  const c = p.cliente
  const reais = (s: string) => (s.trim() ? (centavos(s) ?? 0) / 100 : 0)
  const total = reais(p.valorGlobal)
  const docD = (d: string) => d.toUpperCase().replace(/[.\-/\s]/g, "")
  const [nome1, nome2] = dividirNome(c.nome)
  // número e IE vão como texto só com algarismos, sem apóstrofo (ele aparecia na planilha): o script do Excel
  // marca a célula como texto antes de escrever, para não perder o zero à esquerda
  const num = (n: string) => (/^SN$/i.test(n.trim()) ? "SN" : dig(n))
  const ie = (s: string) => (/^ISENTO$/i.test(s.trim()) ? "ISENTO" : dig(s))
  // CPF, CNPJ e CEP vão como número: as células do template já têm o formato 000.000.000-00, 00.000.000/0000-00 e
  // 00000-000, que mostra os pontos, o traço e o zero à esquerda (e as validações A16/P16 pedem número)
  const numero = (d: string) => (/^\d+$/.test(d) ? Number(d) : d)
  const cpfCnpj = (d: string, celCNPJ: string, celCPF: string) =>
    validarDoc(d).tipo === "CPF" ? { [celCPF]: numero(docD(d)) } : { [celCNPJ]: numero(docD(d)) }

  const out: Record<string, string | number> = {
    // cabeçalho (C358, a garantia, fica como no template: GARANTIA 2 ANOS)
    J4: normalizarBO(p.bo) ?? "",
    // M3 (data) não é escrita: a célula é protegida no template e já tem =HOJE()
    I7: PADRAO.rep,
    I8: p.meio,
    I9: tx(p.evento), // só nome de escola/evento; vazio não é escrito
    M8: p.especialidade,
    M9: p.vendedor,
    M10: p.local,
    I10: PADRAO.intencao,
    I11: PADRAO.demo,
    M11: PADRAO.uso,

    // 1. faturamento
    D15: nome1, H15: nome2,
    ...cpfCnpj(c.doc, "D16", "K16"),
    D17: ie(c.ie),
    D18: tx(c.endereco), J18: c.email.trim().toUpperCase(),
    D19: tx(c.complemento), J19: num(c.numero),
    D20: tx(c.bairro), J20: numero(dig(c.cep)),
    D21: tx(c.cidade), J21: c.uf,
    D22: tx(c.contato), J22: "BRASIL",
    D23: fone(c.telefone), J23: fone(c.celular),

    // equipamento: os componentes saem do catálogo do template pelo modelo e pelos kits
    C47: p.modelo,
    // SIM/NÃO de cada parte: pelos kits marcados ou, com a lista personalizada, pelo que tem item em cada parte
    ...flagsDeConfig(p),

    // 3. pagamento: o total (L94) é fórmula = financiado + antecipado + sinal + outros
    ...(p.pagamento === "avista"
      ? { E98: "ANTECIPADO", E99: total, L98: 0, L99: 0, E100: 0, L100: "-" }
      : pagamentoOutro(p)),
    C109: p.observacoes.trim(),
    C358: p.garantia,
  }

  // 2. entrega
  if (p.entregaMesma) out.D27 = PADRAO.entregaMesma // no campo da razão social da entrega
  else {
    const e = p.entrega
    const [d1, d2] = dividirNome(e.destinatario)
    Object.assign(out, {
      D27: d1, H27: d2, ...(e.doc && cpfCnpj(e.doc, "D28", "K28")),
      D30: tx(e.endereco), J30: e.email.trim().toUpperCase(),
      D31: tx(e.complemento), J31: num(e.numero),
      D32: tx(e.bairro), J32: numero(dig(e.cep)),
      D33: tx(e.cidade), J33: e.uf,
      D34: tx(e.contato), J34: "BRASIL",
      D35: fone(e.telefone),
    })
  }

  // texto livre vai sempre em CAIXA ALTA; o das listas fica como a opção do template
  for (const k of Object.keys(out)) {
    const v = out[k]
    if (v === "") delete out[k]
    else if (typeof v === "string" && !DE_LISTA.has(k)) out[k] = v.toLocaleUpperCase("pt-BR")
  }

  return out
}

function flagsDeConfig(p: Pedido): Record<string, string | number> {
  const s = secoesDoPedido(p)
  const tem = s ? { ex: s.EX.length > 0, lv: s.LV.length > 0, cv: s.CV.length > 0, op: s.OPCIONAL.length > 0 } : { ex: p.config.ex, lv: p.config.d4, cv: p.config.cardio, op: false }
  return {
    E47: tem.ex ? "SIM" : "NÃO", H47: tem.lv ? "SIM" : "NÃO", K47: tem.cv ? "SIM" : "NÃO", N47: tem.op ? "SIM" : "NÃO",
    ...(tem.ex && { F47: p.qtdMaquinas }), ...(tem.lv && { I47: p.qtdMaquinas }), ...(tem.cv && { L47: p.qtdMaquinas }),
  }
}
