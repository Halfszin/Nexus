export type DadosCNPJ = { razao?: string; fantasia?: string; cidade?: string; uf?: string; situacao?: string; endereco?: string; erro?: string }
import * as pdfjs from "pdfjs-dist"
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url"
import { montarLinhas } from "./leitura"
import type { Emprestimo, Pedido } from "./rules"

type CEP = ({ ok: true; fonte: string; endereco: string; bairro: string; cidade: string; uf: string } | { ok: false; erro: string }) & { semDados?: boolean }
export type ConfProposta = { pastaModelos: string; vendedores: string; lp: string; saida: string }
type Gerado = { ok: boolean; erro?: string; avisos?: string; pasta?: string; xlsm?: string; pdf?: string; log?: string }

/** Vendedor que vende por uma escola parceira (o pedido pode ser da escola ou fora dela). */
/** Comissão paga de um BO, marcada à mão no Faturamento (fica na pasta da equipe). */
export type Comissao = { paga: boolean; data: string; atualizadoEm?: string }
export type Escola = { vendedor: string; nome: string }
export type Ajustes = { pastaCompartilhada?: string; template?: string; criarPedidos?: boolean; tema?: "claro" | "escuro"; lp?: string; vendedores?: string[]; listaVendedores?: string[]; escola?: Escola; aprovador?: string; preencherTexto?: boolean }

type Api = {
  cep(cep: string): Promise<CEP>
  lerEmprestimos(): Promise<Emprestimo[]>
  gravarEmprestimos(l: Emprestimo[]): Promise<void>
  excluirEmprestimo(id: string): Promise<void>
  escolherPasta(): Promise<string | null>
  usarPasta(caminho: string | null, levarDados: boolean): Promise<{ ok: boolean; erro?: string; copiados?: number }>
  guardarNF(id: string, nome: string, bytes: Uint8Array): Promise<string>
  abrirNF(caminho: string): Promise<string>
  apagarNF(caminho: string): Promise<void>
  ajustes(): Promise<Ajustes>
  salvarAjustes(patch: Partial<Ajustes>): Promise<Ajustes>
  ocr(imagem: Uint8Array): Promise<string>
  escolherPlanilha(tipo: "template" | "lp"): Promise<{ nome: string; bytes: Uint8Array } | null>
  guardarPlanilha(tipo: "template" | "lp", nome: string, bytes: Uint8Array): Promise<string>
  lerDados<T>(nome: "catalogo" | "lp"): Promise<T | null>
  planilhaConfigurada(tipo: "template" | "lp"): Promise<{ nome: string; bytes: Uint8Array } | null>
  gravarDados(nome: "catalogo" | "lp", valor: unknown): Promise<void>
  salvarRascunho(nome: string, p: Pedido): Promise<string>
  abrirRascunho(): Promise<Pedido | null>
  gerar(job: { base: string; celulas: Record<string, string | number>; total: number; controles: Record<string, string>; caixas?: Record<string, string>; versao: string; secoes?: Record<string, { qtd: number; descricao: string }[]> | null }): Promise<Gerado>
  abrir(caminho: string): Promise<string>
  copiar(c: { html: string; texto: string }): Promise<void>
  confirmar(mensagem: string, botao?: string): Promise<boolean>
  avisar(mensagem: string): Promise<void>
  propostaConfig(): Promise<ConfProposta>
  propostaEscolher(tipo: "modelos" | "saida" | "vendedores" | "lp"): Promise<ConfProposta | null>
  propostaArquivos(): Promise<string[]>
  propostaVendedores(): Promise<{ nome: string; email: string; fone: string }[]>
  propostaLP(): Promise<{ nome: string; bytes: Uint8Array } | null>
  propostaCNPJ(cnpj: string): Promise<DadosCNPJ>
  propostaGerar(job: { modelo: string; cfg: Record<string, unknown>; nome: string }): Promise<{ ok: boolean; erro?: string; docx?: string; pdf?: string | null; avisos?: string[]; pasta?: string }>
  faturamento(desde?: number): Promise<{ mtime?: number; nome?: string; bytes?: Uint8Array; erro?: string; teste?: boolean; copia?: boolean; copiaEm?: string }>
  comissoes(): Promise<Record<string, Comissao>>
  gravarComissao(bo: string, c: { paga: boolean; data: string }): Promise<Comissao>
  gravarFaturamento(job: { acao: "novo" | "editar" | "faturar"; bo: string; aba?: string; linha?: number; valores: Record<string, string> }): Promise<{ alterou?: boolean; msg: string; naoSalvou?: boolean; teste?: boolean; erro?: boolean }>
  faturamentoConfig(): Promise<ConfigFaturamento>
  configurarFaturamento(o: { escolher?: boolean; teste?: boolean }): Promise<ConfigFaturamento>
  exportarExcel(d: { nome: string; aba: string; colunas: string[]; linhas: (string | number | undefined)[][] }): Promise<{ caminho?: string; cancelado?: boolean; erro?: string }>
}

// Dentro do Nexus estas telas rodam num quadro (iframe) e o Electron nem sempre roda o preload nele: a ponte
// (window.target) é procurada no próprio quadro e, se não houver, na janela do Nexus. Procurada a cada chamada, para
// não depender de quem carregou primeiro. Fora do Nexus (vite dev no navegador) a chamada falha com uma mensagem clara.
const ponte = (): Api | undefined => {
  const proprio = (window as unknown as { target?: Api }).target
  if (proprio) return proprio
  try { return (parent as unknown as { target?: Api }).target } catch { return undefined }
}
const fora = () => Promise.reject(new Error("Esta função só funciona dentro do Nexus."))
export const api: Api = new Proxy({} as Api, {
  get: (_alvo, nome) => {
    const f = ponte()?.[nome as keyof Api]
    return typeof f === "function" ? f : fora
  },
})

pdfjs.GlobalWorkerOptions.workerSrc = worker

/** Texto de um PDF digital, linha a linha como na página. PDF escaneado (só imagem) volta vazio. */
export async function textoDoPDF(f: File): Promise<string> {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise
  let t = ""
  for (let i = 1; i <= doc.numPages; i++) {
    const c = await (await doc.getPage(i)).getTextContent()
    t += montarLinhas(c.items.flatMap(it => ("str" in it && it.str.trim() ? [{ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width }] : []))) + "\n"
  }
  return t
}

// PDF escaneado não tem texto: as primeiras páginas viram imagem e passam pelo OCR
// shortcut: só as 2 primeiras páginas (cabeçalho, cadastro, itens e pagamento; a NF cabe numa); ampliar se precisar
async function ocrDoPDF(f: File) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise
  let t = ""
  for (let i = 1; i <= Math.min(2, doc.numPages); i++) {
    const pg = await doc.getPage(i)
    const vp = pg.getViewport({ scale: 2.5 })
    const canvas = Object.assign(document.createElement("canvas"), { width: vp.width, height: vp.height })
    await pg.render({ canvasContext: canvas.getContext("2d")!, viewport: vp }).promise
    const png = await new Promise<Blob>((ok, falha) => canvas.toBlob(b => (b ? ok(b) : falha(new Error("falha ao renderizar"))), "image/png"))
    t += (await api.ocr(new Uint8Array(await png.arrayBuffer()))) + "\n"
  }
  return t
}

/** Texto de um PDF ou imagem; `ocr` diz se veio do OCR (pode ter erro de leitura). */
export async function textoDoArquivo(f: File): Promise<{ texto: string; ocr: boolean }> {
  if (/\.pdf$/i.test(f.name)) {
    const t = await textoDoPDF(f)
    if (t.replace(/\s/g, "").length > 50) return { texto: t, ocr: false }
    return { texto: await ocrDoPDF(f), ocr: true }
  }
  return { texto: await api.ocr(new Uint8Array(await f.arrayBuffer())), ocr: true }
}

export type ConfigFaturamento = { caminho: string; existe: boolean; mtime?: number; teste: boolean; copia: string; copiaExiste: boolean; motorTeste: boolean }
