// Gera os padrões que vêm no app a partir das planilhas oficiais (o usuário também pode trocá-las em Configurações).
// Uso: node scripts/padroes.ts "Pedido_TANGO.xlsm" "LP_out26.xlsx"
import { readFileSync, writeFileSync } from "node:fs"
import { lerAbas } from "../src/lib/xlsx.ts"
import { catalogoDoTemplate, lpDaPlanilha } from "../src/lib/planilhas.ts"

const [template, lp] = process.argv.slice(2)
const t = catalogoDoTemplate(lerAbas(new Uint8Array(readFileSync(template))))
const l = lpDaPlanilha(lerAbas(new Uint8Array(readFileSync(lp))))
for (const p of [...t.problemas, ...l.problemas]) console.warn("aviso:", p)
writeFileSync(new URL("../src/lib/catalogo.json", import.meta.url), JSON.stringify(t.catalogo, null, 1))
writeFileSync(new URL("../src/lib/lp.json", import.meta.url), JSON.stringify(l.lp, null, 1))
console.log(t.catalogo?.versao, Object.keys(t.catalogo?.modelos ?? {}).length, "modelos; LP", l.lp?.versao, Object.keys(l.lp?.modelos ?? {}).length, "modelos")
