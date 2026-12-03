const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs/promises")
const os = require("node:os")
const path = require("node:path")
const { armazem, caminhoNF } = require("./dados.cjs")

const pastaTemp = () => fs.mkdtemp(path.join(os.tmpdir(), "target-"))
const emp = (id, extra = {}) => ({ id, nf: id, dataNF: "2026-11-01", cliente: "C", equipamento: "V4", devolvido: false, obs: "", ...extra })

test("dois colegas na mesma pasta: um não apaga nem desfaz o que o outro gravou", async () => {
  const raiz = await pastaTemp()
  const ana = armazem(raiz), beto = armazem(raiz)
  await ana.ler()
  await ana.gravar([emp("a1")])
  const visto = await beto.ler()
  assert.deepEqual(visto.map(e => e.id), ["a1"])

  // Beto registra um empréstimo novo; Ana, com a lista antiga, marca o a1 como devolvido
  await beto.gravar([...visto, emp("b1")])
  await ana.gravar([{ ...emp("a1"), devolvido: true }])
  const agora = await armazem(raiz).ler()
  assert.deepEqual(agora.map(e => e.id).sort(), ["a1", "b1"]) // o b1 do Beto continua lá
  assert.equal(agora.find(e => e.id === "a1").devolvido, true)

  // Beto, sem reler, grava a lista dele de novo: o a1 dele não mudou, então não desfaz a devolução da Ana
  await beto.gravar([...visto, emp("b1")])
  assert.equal((await armazem(raiz).ler()).find(e => e.id === "a1").devolvido, true)

  await ana.excluir("b1")
  assert.deepEqual((await armazem(raiz).ler()).map(e => e.id), ["a1"])
})

test("lista antiga (emprestimos.json) vira um arquivo por empréstimo", async () => {
  const raiz = await pastaTemp()
  await fs.writeFile(path.join(raiz, "emprestimos.json"), JSON.stringify([emp("x1"), emp("x2")]))
  assert.deepEqual((await armazem(raiz).ler()).map(e => e.id), ["x1", "x2"])
  await fs.access(path.join(raiz, "emprestimos.json.migrado"))
})

test("cópia de conflito da nuvem: fica a versão mais recente", async () => {
  const raiz = await pastaTemp()
  await fs.mkdir(path.join(raiz, "Emprestimos"))
  await fs.writeFile(path.join(raiz, "Emprestimos", "z1.json"), JSON.stringify(emp("z1", { atualizadoEm: "2026-11-01T10:00:00Z", obs: "velho" })))
  await fs.writeFile(path.join(raiz, "Emprestimos", "z1-PC-ANA.json"), JSON.stringify(emp("z1", { atualizadoEm: "2026-11-02T10:00:00Z", obs: "novo" })))
  const l = await armazem(raiz).ler()
  assert.equal(l.length, 1)
  assert.equal(l[0].obs, "novo")
})

test("nota fiscal: caminho relativo à pasta, e nada fora de NFs", () => {
  const raiz = path.resolve("/dados/TARGET")
  assert.equal(caminhoNF(raiz, "NFs/abc.pdf"), path.join(raiz, "NFs", "abc.pdf"))
  assert.equal(caminhoNF(raiz, path.resolve("/outro/pc/Documentos/TARGET/NFs/abc.pdf")), path.join(raiz, "NFs", "abc.pdf")) // caminho antigo, de outro computador
  assert.equal(caminhoNF(raiz, "../segredo.txt"), null)
})
