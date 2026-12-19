// Leitura da nota fiscal (DANFE da NF-e) para preencher o empréstimo: número, data de emissão, destinatário, produto.
// A chave de acesso (44 dígitos) é a fonte mais segura do número e do mês/ano; os rótulos dão o resto.

import { modeloBase } from "./planilhas.ts"

export type NFLida = {
  nf: string; serie: string; dataNF: string; cliente: string; cnpj: string; equipamento: string
  modelo: string; numeroSerie: string; natureza: string; chave: string; avisos: string[]
  valorTotal: string; cidade: string; uf: string; prazo: number | null // "PERIODO: 90 DIAS" das informações complementares // valor total da nota; município e UF do destinatário (onde o equipamento fica)
}

const norm = (s: string) => [...s].map(ch => (ch.normalize("NFD")[0] ?? ch).toUpperCase()).join("")
const seg = (linha = "") => linha.split(/\s{2,}|\t/).map(s => s.trim()).filter(Boolean)
const dataISO = (d: string) => d.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1")

/** Dígito verificador da chave de acesso (módulo 11, pesos 2 a 9 da direita para a esquerda). */
export function chaveValida(ch: string) {
  if (!/^\d{44}$/.test(ch)) return false
  let soma = 0
  for (let i = 42, p = 2; i >= 0; i--, p = p === 9 ? 2 : p + 1) soma += Number(ch[i]) * p
  const r = soma % 11
  return (r < 2 ? 0 : 11 - r) === Number(ch[43])
}

/** `modelos`: nomes conhecidos (template/LP) para reconhecer o aparelho na descrição do produto. */
export function lerNF(texto: string, modelos: string[] = []): NFLida {
  const linhas = texto.split("\n")
  const N = linhas.map(norm)
  const avisos: string[] = []
  /** Linha do rótulo e as seguintes (o DANFE põe o rótulo na caixa de cima e o valor embaixo). */
  const depois = (re: RegExp, de = 0) => {
    const i = N.findIndex((l, j) => j >= de && re.test(l))
    return i < 0 ? null : { i, rotulo: linhas[i], abaixo: linhas.slice(i + 1, i + 4).find(l => l.trim()) ?? "", colRot: N[i].search(re) }
  }

  // chave: 44 dígitos, às vezes em grupos de 4
  const chave = [...texto.matchAll(/(?:\d{4}[\s.]?){10}\d{4}/g)].map(m => m[0].replace(/\D/g, "")).find(chaveValida) ?? ""
  let nf = "", serie = ""
  if (chave) {
    nf = String(Number(chave.slice(25, 34)))
    serie = String(Number(chave.slice(22, 25)))
  } else {
    const m = norm(texto).match(/N[º°O.]\s*:?\s*(\d{3}\.\d{3}\.\d{3}|\d{1,9})\b/)
    if (m) nf = String(Number(m[1].replace(/\D/g, "")))
    const s = norm(texto).match(/SERIE\s*:?\s*(\d{1,3})\b/)
    if (s) serie = String(Number(s[1]))
    avisos.push("chave de acesso não encontrada: confira o número da NF")
  }

  // data de emissão: a primeira data depois do rótulo
  let dataNF = ""
  const rot = N.findIndex(l => /DATA\s+D[AE]\s+EMISS[AÃ]O|EMISS[AÃ]O\s*:/.test(l))
  if (rot >= 0) dataNF = dataISO(linhas.slice(rot, rot + 4).join(" ").replace(/.*?EMISS[AÃ]O/i, "").match(/\d{2}\/\d{2}\/\d{4}/)?.[0] ?? "")
  // sem o rótulo: a primeira data do mês/ano da chave (ou, sem chave, a primeira data da nota)
  if (!dataNF) {
    const datas = [...texto.matchAll(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g)].map(m => `${m[3]}-${m[2]}-${m[1]}`)
    dataNF = (chave ? datas.find(d => d.slice(2, 4) + d.slice(5, 7) === chave.slice(2, 6)) : datas[0]) ?? ""
  }
  if (!dataNF) avisos.push("data de emissão não encontrada: preencha à mão")
  else if (chave && dataNF.slice(2, 4) + dataNF.slice(5, 7) !== chave.slice(2, 6))
    avisos.push(`a data lida (${dataNF.split("-").reverse().join("/")}) não bate com o mês/ano da chave de acesso (${chave.slice(4, 6)}/20${chave.slice(2, 4)}): confira`)

  // destinatário: valor embaixo de "NOME / RAZÃO SOCIAL", no bloco DESTINATÁRIO
  const iDest = N.findIndex(l => /DESTINATARIO/.test(l))
  const nome = depois(/(NOME\s*\/\s*)?RAZAO SOCIAL/, Math.max(iDest, 0))
  const linhaNome = nome ? seg(nome.abaixo) : []
  const cliente = linhaNome.find(s => /[A-Z]{3}/i.test(s) && !/\d{2}\/\d{2}\/\d{4}/.test(s)) ?? ""
  const docRe = /\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2}/g
  // embaixo do rótulo do destinatário; senão, o primeiro CNPJ/CPF da nota que não é o do emitente (está na chave)
  const cnpj = (nome?.abaixo ?? "").match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}|\d{3}\.?\d{3}\.?\d{3}-?\d{2}/)?.[0]
    ?? [...texto.matchAll(docRe)].map(m => m[0]).find(d => d.replace(/\D/g, "") !== chave.slice(6, 20)) ?? ""
  if (!cliente) avisos.push("destinatário não encontrado: preencha à mão")

  // produto: primeira linha depois do cabeçalho da tabela de produtos
  let equipamento = ""
  const iProd = N.findIndex(l => /DADOS DOS? PRODUTOS?/.test(l))
  const cab = depois(/DESCRI[CÇ][AÃ]O/, Math.max(iProd, 0))
  if (cab) {
    const s = seg(cab.abaixo)
    equipamento = (s.length > 1 && !/\s/.test(s[0]) ? s[1] : s[0]) ?? ""
  }
  // nota de empréstimo lista o ultrassom e os transdutores, cada um com a série no começo da descrição:
  // o equipamento é a linha do ultrassom (ou do modelo conhecido), sem a série
  const SERIE = /(?:^|[^A-Z0-9])(S(?=(?:[A-Z]*\d){3})[A-Z0-9]{9,17})(?![A-Z0-9])/
  const porModelo = (l: string) => modelos.some(m => new RegExp(`(^|[^A-Z0-9])${modeloBase(m).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")}([^A-Z0-9]|$)`).test(norm(l)))
  const prod = iProd >= 0 ? linhas.slice(iProd + 1).find(l => /ULTRAS+OM|APARELHO/i.test(l)) ?? linhas.slice(iProd + 1).find(porModelo) : undefined
  let serieLinha = ""
  if (prod) {
    const desc = seg(prod).find(x => /ULTRAS+OM|APARELHO/i.test(x) || porModelo(x)) ?? ""
    serieLinha = norm(desc).match(SERIE)?.[1] ?? ""
    const limpo = desc.replace(/^\s*[A-Z0-9]{12,18}\s+/i, "").trim() // tira a série do começo
    if (limpo) equipamento = limpo
  }
  if (!equipamento) avisos.push("produto não encontrado: preencha o equipamento")

  // modelo e número de série: na descrição do produto ou nas informações complementares (depois da tabela)
  const area = iProd >= 0 ? norm(linhas.slice(iProd).join("\n")) : norm(texto)
  const desc = norm(equipamento)
  const palavra = (alvo: string, em: string) => new RegExp(`(^|[^A-Z0-9])${alvo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")}([^A-Z0-9]|$)`).test(em)
  const porTamanho = [...modelos].sort((a, b) => modeloBase(b).length - modeloBase(a).length) // "V8 ECHO" antes de "V8"
  const modelo = porTamanho.find(m => palavra(modeloBase(m), desc)) ?? porTamanho.find(m => palavra(modeloBase(m), area)) ?? ""
  // série dos equipamentos: começa com S e tem ~15 caracteres com vários algarismos (ex.: S0V7A21345XY123); senão, pelo rótulo
  const numeroSerie = serieLinha || (area.match(SERIE)?.[1] ?? area.match(/(?:^|[^A-Z])(?:S\/?N|N\/?S|SERIAL|N[º°O.]?\s*(?:DE\s+)?SERIE|NUM(?:ERO)?\s*(?:DE\s+)?SERIE)\s*[:.-]?\s*([A-Z0-9][A-Z0-9/-]{3,})/)?.[1] ?? "")
  if (!numeroSerie) avisos.push("número de série não encontrado na nota: preencha à mão")

  // município e UF: linha abaixo de "MUNICÍPIO … UF" no bloco do destinatário
  const mun = depois(/MUNICIPIO/, Math.max(iDest, 0))
  const linhaMun = mun ? seg(mun.abaixo) : []
  const cidade = linhaMun[0] && !/^\d/.test(linhaMun[0]) ? linhaMun[0] : ""
  const uf = linhaMun.slice(1).find(s => /^[A-Z]{2}$/.test(s)) ?? ""
  // valor total da nota: o valor embaixo do rótulo, na mesma coluna
  // valor total da nota: na linha de baixo, na mesma posição do rótulo entre os rótulos da linha
  let valorTotal = ""
  const vt = depois(/VALOR TOTAL DA NOTA/)
  if (vt) {
    const pos = seg(norm(vt.rotulo)).findIndex(x => /VALOR TOTAL DA NOTA/.test(x))
    const valores = seg(vt.abaixo).filter(x => /^\d{1,3}(\.\d{3})*,\d{2}$/.test(x))
    valorTotal = valores[pos] ?? valores.at(-1) ?? ""
  }
  const periodo = norm(texto).match(/PERIODO\s*(?:DE\s+EMPRESTIMO)?\s*:?\s*(\d{1,3})\s*DIAS/)
  const prazo = periodo ? Number(periodo[1]) : null

  const nat = depois(/NATUREZA DA OPERA/)
  return { nf, serie, dataNF, cliente, cnpj, equipamento, modelo, numeroSerie, natureza: nat ? seg(nat.abaixo)[0] ?? "" : "", chave, avisos, valorTotal, cidade, uf, prazo }
}
