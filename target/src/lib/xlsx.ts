// Leitor mínimo de .xlsx/.xlsm: os valores (já calculados) de cada célula, aba por aba. Macros não rodam.
import { strFromU8, unzipSync } from "fflate"

const ent = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&")
const attr = (tag: string, nome: string) => tag.match(new RegExp(`(?:^|\\s)${nome}="([^"]*)"`))?.[1] ?? ""
const textos = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => ent(m[1])).join("")

/**
 * Uma aba: valor por endereço ("D15"), quais células guardam número (o zero à esquerda some no número) e o texto
 * guardado em cada controle ActiveX (caixa de seleção), pelo nome ("ComboBox13").
 */
export type Aba = { valores: Map<string, string>; numeros: Set<string>; controles: Map<string, string> }

export function lerAbas(bytes: Uint8Array): Map<string, Aba> {
  const z = unzipSync(bytes, { filter: f => f.name.startsWith("xl/") && (/\.(xml|rels)$/.test(f.name) || f.name.startsWith("xl/activeX/")) })
  const ler = (nome: string) => (z[nome] ? strFromU8(z[nome]) : "")
  const rels = [...ler("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\s[^>]*>/g)].map(m => m[0])
  const compart = [...ler("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => textos(m[1]))
  const abas = new Map<string, Aba>()
  for (const folha of [...ler("xl/workbook.xml").matchAll(/<sheet\s[^>]*>/g)].map(m => m[0])) {
    const rel = rels.find(t => attr(t, "Id") === attr(folha, "r:id"))
    if (!rel) continue
    const aba: Aba = { valores: new Map(), numeros: new Set(), controles: new Map() }
    const caminho = attr(rel, "Target").replace(/^\/?(xl\/)?/, "xl/")
    const xml = ler(caminho)
    // controle ActiveX: aba → activeXN.xml → activeXN.bin; o valor mostrado fica no .bin, em texto simples
    const relsAba = [...ler(caminho.replace(/([^/]+)$/, "_rels/$1.rels")).matchAll(/<Relationship\s[^>]*>/g)].map(m => m[0])
    for (const c of xml.matchAll(/<control\s[^>]*>/g)) {
      const nome = attr(c[0], "name"), alvo = relsAba.find(t => attr(t, "Id") === attr(c[0], "r:id"))
      if (!nome || !alvo || aba.controles.has(nome)) continue
      const axXml = "xl/activeX/" + attr(alvo, "Target").split("/").pop()
      const binRel = ler(axXml.replace(/([^/]+)$/, "_rels/$1.rels")).match(/Target="([^"]+)"/)?.[1]
      const bin = binRel && z["xl/activeX/" + binRel.split("/").pop()]
      if (bin) aba.controles.set(nome, new TextDecoder("latin1").decode(bin))
    }
    for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const t = attr(m[1], "t")
      const corpo = m[2] ?? ""
      const v = corpo.match(/<v>([\s\S]*?)<\/v>/)?.[1]
      const ref = attr(m[1], "r")
      const valor = t === "s" ? compart[Number(v)] ?? "" : t === "inlineStr" ? textos(corpo) : t === "b" ? (v === "1" ? "TRUE" : "FALSE") : v != null ? ent(v) : ""
      aba.valores.set(ref, valor)
      if ((t === "" || t === "n") && v != null) aba.numeros.add(ref)
    }
    abas.set(ent(attr(folha, "name")), aba)
  }
  return abas
}

/** Getter de uma aba pelo nome, ou null se a aba não existe. */
export function lerXlsx(bytes: Uint8Array, aba: string): ((ref: string) => string) | null {
  const a = lerAbas(bytes).get(aba)
  return a ? ref => a.valores.get(ref) ?? "" : null
}
