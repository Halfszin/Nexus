// Dados que a equipe compartilha (empréstimos, notas fiscais, planilhas de referência, vendedores), numa pasta
// que pode ser a Documentos\TARGET do computador ou uma pasta sincronizada (OneDrive, SharePoint, Google Drive).
// Cada empréstimo é um arquivo próprio: duas pessoas mexendo em empréstimos diferentes não geram conflito na nuvem,
// e cada uma só grava o que ela mudou (nunca a lista inteira por cima da do colega).
const path = require("node:path")
const fs = require("node:fs/promises")

async function lerJSON(arquivo, padrao) {
  try {
    return JSON.parse(await fs.readFile(arquivo, "utf8"))
  } catch {
    return padrao
  }
}
async function gravarJSON(arquivo, dados) {
  await fs.mkdir(path.dirname(arquivo), { recursive: true })
  const tmp = `${arquivo}.${process.pid}.tmp`
  await fs.writeFile(tmp, JSON.stringify(dados, null, 2), "utf8")
  await fs.rename(tmp, arquivo) // troca atômica: o colega nunca lê um arquivo pela metade
}
const nomeSeguro = id => String(id).replace(/[^\w-]/g, "")

/** `pasta`: Emprestimos (pasta da equipe) ou a base de BOs (ao lado da FATURAMENTO). */
function armazem(raiz, pasta = "Emprestimos") {
  const dir = path.join(raiz, pasta)
  const arqDe = id => path.join(dir, `${nomeSeguro(id)}.json`)
  let lidos = new Map() // id → JSON como estava na última leitura: só o que mudar daqui em diante é gravado

  // a lista antiga (um arquivo só) vira um arquivo por empréstimo, uma vez
  async function migrar() {
    if (pasta !== "Emprestimos") return
    const antigo = path.join(raiz, "emprestimos.json")
    const lista = await lerJSON(antigo, null)
    if (!Array.isArray(lista)) return
    for (const e of lista) if (e?.id) await fs.access(arqDe(e.id)).catch(() => gravarJSON(arqDe(e.id), e))
    await fs.rename(antigo, `${antigo}.migrado`).catch(() => {})
  }

  async function ler() {
    await migrar()
    const nomes = await fs.readdir(dir).catch(() => [])
    const porId = new Map()
    for (const n of nomes.filter(n => n.endsWith(".json"))) {
      const e = await lerJSON(path.join(dir, n), null)
      if (!e?.id) continue
      // cópia de conflito da nuvem ("id-PC.json"): fica a versão mais recente
      const atual = porId.get(e.id)
      if (!atual || (e.atualizadoEm ?? "") > (atual.atualizadoEm ?? "")) porId.set(e.id, e)
    }
    const lista = [...porId.values()].sort((a, b) => (a.dataNF ?? a.id).localeCompare(b.dataNF ?? b.id))
    lidos = new Map(lista.map(e => [e.id, JSON.stringify(e)]))
    return lista
  }

  /** Grava só os empréstimos novos ou alterados por este usuário desde a última leitura. */
  async function gravar(lista) {
    for (const e of lista) {
      if (!e?.id || lidos.get(e.id) === JSON.stringify(e)) continue
      const reg = { ...e, atualizadoEm: new Date().toISOString() }
      await gravarJSON(arqDe(e.id), reg)
      lidos.set(e.id, JSON.stringify(e))
    }
  }

  async function excluir(id) {
    await fs.rm(arqDe(id), { force: true })
    lidos.delete(id)
  }

  return { ler, gravar, excluir }
}

/** Nota fiscal guardada: o caminho é relativo à pasta de dados ("NFs/arquivo.pdf"), porque cada computador tem o seu. */
function caminhoNF(raiz, arq) {
  const nfs = path.join(raiz, "NFs")
  const alvo = path.isAbsolute(arq) ? path.join(nfs, path.basename(arq)) : path.resolve(raiz, arq)
  return alvo.startsWith(nfs + path.sep) ? alvo : null // nada fora da pasta de NFs
}

module.exports = { armazem, caminhoNF, lerJSON, gravarJSON }
