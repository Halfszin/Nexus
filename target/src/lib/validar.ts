// Validação de um pedido já preenchido (Excel, PDF ou imagem) pelas regras do manual, do template de pedido e da LP.
import { nomeCampo, secaoCampo, type Campos, type ItemLido, type Lido, type Secao } from "./leitura.ts"
import { modeloBase } from "./planilhas.ts"
import { brl, centavos, mascaraDoc, vendedores, pedeNomeEvento, hojeSP, garantiaPadrao, nomeArquivo, nomeArquivoManual, normalizarBO, sugerirLocal, validarDoc, ehDaEscola, escola } from "./rules.ts"
import { CATALOGO, LISTAS, LP, MODELOS, blocoDe, precisaAprovacao, referenciaPromo, tx } from "./tango.ts"

export type Status = "erro" | "aviso" | "ok"
export type Achado = { status: Status; k: string; campo: string; secao: Secao | "Arquivos"; msg: string }
export type Tipo = "excel" | "pdf" | "imagem"
export type Arquivo = { nome: string; tipo: Tipo; lido: Lido }
export type CEPInfo = { ok: true; fonte: string; endereco: string; bairro: string; cidade: string; uf: string } | { ok: false; erro: string }

const PRIORIDADE: Record<Tipo, number> = { excel: 0, pdf: 1, imagem: 2 }
// o telefone e o e-mail do cartão CNPJ quase nunca são os do pedido: não comparar com documentos que não são o pedido
const SO_PEDIDO = ["tel", "cel", "email", "contato"]
const DINHEIRO = ["total", "financiado", "antecipado", "sinal", "outros"]
const DIGITOS = ["cnpj", "cpf", "cep", "tel", "cel", "qtd", "qtdLV", "qtdCV"]
const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ")

const dig = (s = "") => s.replace(/\D/g, "")
/** Excel guarda número cru ("300000.5"); PDF e imagem mostram "R$ 300.000,50" (ou "300,000.50"). Em centavos. */
export function valorNum(s = ""): number | null {
  const t = s.replace(/R\$|\s/g, "")
  if (t === "-") return 0 // formato contábil mostra zero como "-"
  if (/^-?\d+(\.\d+)?$/.test(t)) return Math.round(Number(t) * 100)
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(t)) return Math.round(Number(t.replace(/,/g, "")) * 100) // Excel em inglês
  return centavos(t)
}
const igual = (a = "", b = "") => tx(a) === tx(b)

/** Valor como se lê no Brasil, só para mostrar: CEP 05874-030, CPF/CNPJ com pontos, dinheiro em R$. */
export function exibir(k: string, v: string): string {
  const base = k.replace(/^e_/, "")
  const d = v.replace(/\D/g, "")
  if (base === "cep" && d.length === 8) return `${d.slice(0, 5)}-${d.slice(5)}`
  if ((base === "cnpj" && d.length === 14) || (base === "cpf" && d.length === 11)) return mascaraDoc(d)
  if (["total", "financiado", "antecipado", "sinal", "outros"].includes(base)) {
    const c = valorNum(v)
    if (c !== null) return brl(c)
  }
  return v
}

/** Forma comparável de um valor, para achar divergência entre arquivos. */
function chave(k: string, v: string) {
  const base = k.replace(/^e_/, "")
  if (DINHEIRO.includes(base)) return String(valorNum(v))
  if (DIGITOS.includes(base)) return dig(v)
  return tx(v)
}

/** Junta o que cada arquivo leu: vale o Excel, depois o PDF, depois a imagem; diferenças viram achados. */
export function juntar(arquivos: Arquivo[]) {
  const ordem = [...arquivos].sort((a, b) => Number(a.lido.doc === "outro") - Number(b.lido.doc === "outro") || PRIORIDADE[a.tipo] - PRIORIDADE[b.tipo])
  const campos: Campos = {}
  const fontes: Record<string, { arquivo: string; tipo: Tipo; valor: string }[]> = {}
  for (const a of ordem)
    for (const [k, v] of Object.entries(a.lido.campos)) {
      if (a.lido.doc === "outro" && SO_PEDIDO.includes(k.replace(/^e_/, ""))) continue
      ;(fontes[k] ??= []).push({ arquivo: a.nome, tipo: a.tipo, valor: v })
      campos[k] ??= v
    }
  const achados: Achado[] = []
  for (const [k, fs] of Object.entries(fontes)) {
    if (k === "intencao") continue // nunca muda: não faz sentido apontar
    const diferentes = fs.filter(f => chave(k, f.valor) !== chave(k, fs[0].valor))
    if (!diferentes.length) continue
    const soImagem = diferentes.every(f => f.tipo === "imagem") && fs[0].tipo !== "imagem"
    achados.push({
      status: soImagem ? "aviso" : "erro",
      k,
      campo: nomeCampo(k),
      secao: secaoCampo(k),
      msg: `divergência entre arquivos: ${fs.map(f => `"${f.valor}" (${f.arquivo})`).join(" × ")}${soImagem ? " — a leitura da imagem pode ter errado; confira" : ""}`,
    })
  }
  const itens = ordem.find(a => a.lido.itens.length)?.lido.itens ?? []
  return { campos, fontes, itens, achados }
}

/**
 * O modelo do pedido na lista do template, só pelo nome do equipamento: entre versões o mesmo aparelho vem como
 * "Z20" ou "HERA Z20", "HS40 P" ou "HS40 PREMIUM". Igual primeiro; senão, o único que contém (ou está contido no) nome.
 */
export function acharModelo(nome: string) {
  const alvo = modeloBase(nome)
  if (!alvo) return undefined
  const exato = MODELOS.find(m => modeloBase(m) === alvo)
  if (exato) return exato
  const palavras = (s: string) => new Set(modeloBase(s).split(" "))
  const a = palavras(nome)
  const parecidos = MODELOS.filter(m => {
    const b = palavras(m)
    return [...a].every(w => b.has(w)) || [...b].every(w => a.has(w))
  })
  return parecidos.length === 1 ? parecidos[0] : undefined
}

const lpDo = (modelo: string) => Object.entries(LP.modelos).find(([m]) => modeloBase(m) === modeloBase(modelo))?.[1]
/** O item na LP do modelo; null se a LP tem o modelo mas não o item; undefined se a LP não tem o modelo. */
function itemLP(modelo: string, descricao: string) {
  const lista = lpDo(modelo)
  return lista && (lista.find(i => tx(i.descricao) === tx(descricao)) ?? null)
}

/** Todas as conferências. `cep`: resposta dos Correios para o CEP de faturamento (quando houver). */
export function validar(c: Campos, itens: ItemLido[], cep?: CEPInfo, nomesArquivos: string[] = []): Achado[] {
  const out: Achado[] = []
  const add = (status: Status, k: string, msg: string) =>
    out.push({ status, k, campo: k === "itens" ? "Itens do pedido" : k === "arquivo" ? "Nome do arquivo" : nomeCampo(k), secao: k === "arquivo" ? "Arquivos" : secaoCampo(k), msg })
  /** ok com `msgOk` se `cond`, senão `status` com `msgErro`. */
  const checa = (cond: unknown, k: string, msgOk: string, msgErro: string, status: Status = "erro") => (cond ? add("ok", k, msgOk) : add(status, k, msgErro))
  const tem = (k: string) => !!c[k]?.trim()
  const naLista = (k: string, lista: string[], obrig = true) => {
    if (!tem(k)) return obrig && add("erro", k, "não preenchido")
    checa(lista.some(o => igual(o, c[k])), k, c[k], `"${c[k]}" não é uma opção do template (${lista.join(", ")})`)
  }
  const fixo = (k: string, valor: string) => checa(igual(c[k], valor), k, c[k], `deveria ser "${valor}" (está "${c[k] ?? ""}")`)
  const texto = (k: string, max: number, obrig = true) => {
    const v = (c[k] ?? "").trim()
    if (!v) return obrig ? add("erro", k, "não preenchido") : undefined
    if (v.replace(/\s+/g, " ") !== tx(v)) add("erro", k, `"${v}" deve ser maiúsculo, sem acento, cedilha ou símbolos (ex.: "${tx(v)}")`)
    else if (v.length > max) add("erro", k, `${v.length} caracteres; o template aceita até ${max}`)
    else add("ok", k, v)
  }

  // --- cabeçalho
  if (c.versao && c.versao !== CATALOGO.versao) add("aviso", "versao", `pedido feito na "${c.versao}"; o template configurado é "${CATALOGO.versao}"`)
  const bo = normalizarBO(c.bo ?? "")
  if (!bo) add("erro", "bo", c.bo ? `"${c.bo}" não é uma BO válida` : "não preenchida (o quadro ainda mostra o texto padrão?)")
  else checa(c.bo.trim() === bo, "bo", bo, `deveria estar como ${bo}`, "aviso")
  if (!tem("data")) add("aviso", "data", "não encontrada")
  else checa(c.data <= hojeSP(), "data", c.data, `${c.data} está no futuro`)
  fixo("rep", "TARGET")
  naLista("meio", LISTAS.meio)
  naLista("especialidade", LISTAS.especialidade)
  // Intenção não é conferida: o campo é sempre "Consumo" e não muda
  fixo("demo", "Não")
  fixo("uso", "Humano")

  const vend = vendedores().find(v => igual(v, c.vendedor))
  checa(vend, "vendedor", vend ?? "", c.vendedor ? `"${c.vendedor}" não está na lista de vendedores autorizados` : "não preenchido")
  // o vendedor da escola parceira vende por ela (com o nome do evento) ou fora dela, como Visita (sem escola/evento): os dois valem
  if (ehDaEscola(vend) && tem("evento")) add("aviso", "evento", `"${c.evento}": confirmar com o vendedor (pedido da ${escola().nome})`)
  // nome escola/evento só é preenchido quando o meio de conhecimento é Escola ou Evento
  else if (pedeNomeEvento(c.meio ?? "")) checa(tem("evento"), "evento", c.evento, `o meio de conhecimento é ${c.meio}: informe o nome ${/escola/i.test(c.meio) ? "da escola" : "do evento"}`)

  naLista("local", LISTAS.local)
  const loc = sugerirLocal(c.razao ?? "").tipo
  const ehHosp = /^HOSPITAL/i.test(tx(c.local ?? ""))
  if (loc === "hospital" && !ehHosp) add("erro", "local", `a razão social indica hospital, mas o LOCAL é "${c.local ?? ""}"`)
  if (loc === "hospital" && ehHosp) add("aviso", "local", "o manual pede HOSPITAL genérico; confirme com o responsável se é Particular ou Público")
  if (loc === "clinica" && ehHosp) add("aviso", "local", "LOCAL é hospital, mas a razão social não indica: confirmar")
  if (loc === "ambiguo") add("aviso", "local", "razão social com indício de hospital (pode ser fornecedor): confirmar o LOCAL")

  // --- faturamento e entrega
  const cadastro = (p: string) => {
    texto(p + "razao", 68)
    const cnpj = dig(c[p + "cnpj"]), cpf = dig(c[p + "cpf"])
    if (!cnpj && !cpf) add("erro", p + "cnpj", "CNPJ ou CPF não preenchido")
    if (cnpj && cpf) add("aviso", p + "cnpj", "CNPJ e CPF preenchidos ao mesmo tempo")
    for (const [k, n] of [[p + "cnpj", 14], [p + "cpf", 11]] as const) {
      const d = dig(c[k])
      if (!d) continue
      if (d.length !== n) add("erro", k, `${c[k]} tem ${d.length} dígitos; o ${n === 14 ? "CNPJ" : "CPF"} tem ${n}`)
      else checa(validarDoc(d).ok && d.length === n, k, d, `${c[k]} é inválido (dígitos verificadores)`)
    }
    const ie = (c[p + "ie"] ?? "").trim()
    // pedido no CPF não tem IE: só confere se veio preenchida
    if (p === "" && (ie || !cpf || cnpj)) checa(/^ISENTO$|^\d{1,20}$/.test(ie), "ie", ie, ie ? `"${ie}" deve ser ISENTO ou só números (até 20)` : "não preenchida")
    texto(p + "endereco", 34)
    texto(p + "complemento", 10, false)
    const num = (c[p + "numero"] ?? "").trim()
    checa(/^SN$|^\d{1,9}$/.test(num), p + "numero", num, num ? `"${num}" deve ser só números (até 9) ou SN` : "não preenchido")
    texto(p + "bairro", 34)
    const ce = dig(c[p + "cep"])
    checa(ce.length === 8, p + "cep", ce, ce ? `${c[p + "cep"]} tem ${ce.length} dígitos; o CEP tem 8 (com o zero à esquerda, quando houver)` : "não preenchido")
    texto(p + "cidade", 34)
    checa(UFS.includes(c[p + "uf"] ?? ""), p + "uf", c[p + "uf"], `"${c[p + "uf"] ?? ""}" não é uma UF`)
    texto(p + "contato", 34)
    checa(/^(BRASIL|BR)$/.test(tx(c[p + "pais"] ?? "")), p + "pais", c[p + "pais"], `deveria ser BRASIL ou BR (está "${c[p + "pais"] ?? ""}")`)
    const tel = dig(c[p + "tel"]), cel = dig(c[p + "cel"])
    if (Math.max(tel.length, cel.length) < 10) add("erro", p + "tel", "informe telefone ou celular com DDD")
    for (const [k, d] of [[p + "tel", tel], [p + "cel", cel]] as const) if (d) checa(d.length >= 10 && d.length <= 12, k, d, `${c[k]}: use DDD + número, só algarismos`)
    const em = (c[p + "email"] ?? "").trim()
    if (!em) {
      if (p === "") add("aviso", "email", "não preenchido")
    } else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) add("erro", p + "email", `"${em}" não é um e-mail válido`)
    else checa(em.length <= 34, p + "email", em, `${em.length} caracteres (o template valida até 34)`, "aviso")
  }
  cadastro("")
  // a frase pode estar no endereço (D30) ou na razão social (D27) da entrega; as duas valem, mas pede confirmação
  const mesmo = ["e_endereco", "e_razao"].find(k => igual(c[k], "O MESMO DE FATURAMENTO"))
  if (mesmo) add("aviso", mesmo, "entrega no mesmo endereço do faturamento: confirme se está correto")
  else if (tem("e_endereco")) {
    add("aviso", "e_endereco", "entrega em endereço diferente: conferir destinatário e endereço completos")
    cadastro("e_")
  } else add("erro", "e_endereco", 'vazio: escreva "O MESMO DE FATURAMENTO" ou preencha a entrega')

  // --- CEP nos Correios
  if (cep && !cep.ok) add("aviso", "cep", `não foi possível conferir nos Correios: ${cep.erro}`)
  if (cep?.ok) {
    const fonte = cep.fonte
    checa(igual(c.cidade, cep.cidade) && igual(c.uf, cep.uf), "cidade", `confere com ${fonte}: ${cep.cidade}/${cep.uf}`, `CEP é de ${cep.cidade}/${cep.uf} (${fonte}), o pedido diz ${c.cidade ?? "?"}/${c.uf ?? "?"}`)
    if (cep.bairro && tem("bairro") && !igual(c.bairro, cep.bairro)) add("aviso", "bairro", `${fonte}: "${cep.bairro}"; o pedido diz "${c.bairro}"`)
    if (cep.endereco && tem("endereco") && !tx(c.endereco).includes(tx(cep.endereco).split(" ").slice(-1)[0])) add("aviso", "endereco", `${fonte}: "${cep.endereco}"; o pedido diz "${c.endereco}"`)
  }

  // --- equipamento: o que o catálogo do template diz para esse modelo e esses kits
  const modelo = acharModelo(c.modelo ?? "")
  checa(modelo, "modelo", modelo ?? "", c.modelo ? `"${c.modelo}" não está na lista de modelos do template` : "não preenchido")
  const flag = (k: string) => (igual(c[k], "SIM") ? true : igual(c[k], "NÃO") || igual(c[k], "NAO") ? false : null)
  const ex = flag("ex"), lv = flag("lv"), cv = flag("cv")
  for (const [k, f] of [["ex", ex], ["lv", lv], ["cv", cv]] as const) checa(f !== null, k, f ? "SIM" : "NÃO", `"${c[k] ?? ""}" deve ser SIM ou NÃO`)
  if (modelo) {
    // o EX como está na LP/catálogo é o padrão do modelo (HERA Z20 tem 5 sondas): não é erro ter mais de 3
    if (lv && !blocoDe(modelo, "LV").length) add("erro", "lv", `o catálogo não tem KIT LV para ${modelo}`)
    if (cv && !blocoDe(modelo, "CV").length) add("erro", "cv", `o catálogo não tem KIT CV para ${modelo}`)
    const esperado = ([["EX", ex, "qtd"], ["LV", lv, "qtdLV"], ["CV", cv, "qtdCV"]] as const).flatMap(([b, on, q]) => (on ? blocoDe(modelo, b).map(i => ({ ...i, qtd: dig(c[q]) || "1" })) : []))
    if (!itens.length) add("aviso", "itens", "não foi possível ler a lista de itens para comparar com o catálogo")
    else {
      const sobra = [...itens]
      for (const e of esperado) {
        const i = sobra.findIndex(l => igual(l.descricao, e.descricao))
        if (i < 0) add("erro", "itens", `falta o item do catálogo "${e.descricao}" (${e.codigo})`)
        else {
          if (dig(sobra[i].qtd) !== e.qtd) add("erro", "itens", `"${e.descricao}": quantidade ${sobra[i].qtd || "vazia"}, esperado ${e.qtd}`)
          sobra.splice(i, 1)
        }
      }
      // fora do EX/kits: só vale se a LP do modelo permite (transdutores, funções, acessórios avulsos)
      for (const s of sobra) {
        const lp = itemLP(modelo, s.descricao)
        if (lp === undefined) add("erro", "itens", `item fora do catálogo para essa configuração: "${s.descricao}"`)
        else if (lp && /TRANSDUTOR|SONDA/i.test(s.descricao)) add("aviso", "itens", `transdutor adicional "${s.descricao}", além do EX padrão: confirmar se o pedido tem opcional`)
        else if (lp) add("aviso", "itens", `item avulso "${s.descricao}" (${lp.secao} na LP)`)
        else add("erro", "itens", `"${s.descricao}" não consta na LP do ${modelo}: não pode entrar no pedido`)
      }
      if (esperado.length && esperado.length === itens.length - sobra.length && !out.some(a => a.k === "itens" && a.status === "erro"))
        add("ok", "itens", `${esperado.length} itens conferem com o catálogo`)
    }
  }
  if (modelo && itens.length) {
    if (!lpDo(modelo)) add("aviso", "itens", `a lista de preços (LP ${LP.versao}) não tem o ${modelo}: itens não conferidos na LP`)
    for (const it of itens) {
      const lp = itemLP(modelo, it.descricao)
      if (lp && /requer|exclusivo|incompat/i.test(lp.nota)) add("aviso", "itens", `"${it.descricao}": ${lp.nota} (LP)`)
    }
  }
  if (tem("precos")) add("erro", "total", `há preços individuais nos itens (${c.precos}); use só o valor do pedido`)

  // --- pagamento
  const total = valorNum(c.total), fin = valorNum(c.financiado) ?? 0, ant = valorNum(c.antecipado) ?? 0, sin = valorNum(c.sinal) ?? 0, outr = valorNum(c.outros) ?? 0
  const reais = (n: number) => (n / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
  if (!total) add("erro", "total", "valor do pedido não encontrado ou zero")
  else checa(fin + ant + sin + outr === total, "total", `${reais(total)} (financiado + antecipado + sinal + outros)`, `${reais(total)}, mas financiado + antecipado + sinal + outros dá ${reais(fin + ant + sin + outr)}`)
  // abaixo (ou igual) da promoção da LP para essa configuração: precisa de aprovação de preço
  const ref = modelo ? referenciaPromo(modelo, { ex: !!ex, lv: !!lv, cv: !!cv }, Number(dig(c.qtd)) || 1) : null
  if (total && precisaAprovacao(total, ref))
    add("aviso", "total", `Necessário possível aprovação de preço: ${reais(total)} é igual ou abaixo da promoção da LP para ${modelo} ${ref!.descricao} (${reais(ref!.centavos)})`)
  naLista("forma", LISTAS.formaPagamento)
  if (igual(c.forma, "ANTECIPADO") && total && (ant !== total || fin || sin || outr)) add("erro", "forma", "à vista (ANTECIPADO): o total vai em antecipado e os demais ficam zerados")
  if (!tem("garantia")) add("erro", "garantia", "não encontrada")
  else {
    const padrao = garantiaPadrao(modelo ?? c.modelo ?? "") // HERA Z20: 3 anos; demais: 2 anos
    checa(igual(c.garantia, padrao), "garantia", c.garantia, `${c.garantia}: o padrão para ${modelo ?? "este modelo"} é ${padrao}; diferente só com acordo comercial — confirme`, "aviso")
  }

  // --- nome dos arquivos
  // PEDIDO_BO_NOME DO CLIENTE_CIDADE UF_EQUIPAMENTO (o formato antigo do manual também vale; mesmo nome no .xlsm e no .pdf).
  // Acentos, espaços e maiúsculas não contam; o modelo vale como está no pedido ou no template (Z20 / HERA Z20).
  if (modelo && tem("razao")) {
    const config = { ex: !!ex, cardio: !!cv, d4: !!lv }
    const aceitos = [modelo, c.modelo].flatMap(m => [
      nomeArquivo({ bo: c.bo ?? "", cliente: c.razao, cidade: c.cidade ?? "", uf: c.uf ?? "", maquina: m, config }),
      nomeArquivoManual(c.razao, m, config),
    ])
    for (const n of nomesArquivos.filter(n => /^PEDIDO[\s_-]/i.test(n))) {
      const nome = n.replace(/\.[^.]+$/, "")
      if (aceitos.some(b => tx(b) === tx(nome))) add("ok", "arquivo", n)
      else add("aviso", "arquivo", `"${nome}" difere do nome esperado "${aceitos[0]}" — confira BO, cliente, cidade/UF, modelo e configuração no nome`)
    }
  }
  return out
}
