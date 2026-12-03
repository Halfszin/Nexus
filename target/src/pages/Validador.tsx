import { useEffect, useMemo, useState } from "react"
import { api, textoDoArquivo } from "../lib/api"
import { SECOES, lerDocumento, lerPlanilha, nomeCampo, type Lido } from "../lib/leitura"
import { exibir, juntar, validar, type Achado, type Arquivo, type CEPInfo, type Status, type Tipo } from "../lib/validar"
import { lerAbas } from "../lib/xlsx"
import { Esqueleto, NavSecoes, Painel, Vazio } from "../components/ui/base"
import { IconFileUpload, IconOk, IconPlus, IconStatus, IconX } from "../components/ui/icons"

type Entrada = Arquivo & { id: string; estado: "lendo" | "ok" | "erro"; detalhe: string }

const tipoDe = (nome: string): Tipo | null =>
  /\.(xlsx|xlsm)$/i.test(nome) ? "excel" : /\.pdf$/i.test(nome) ? "pdf" : /\.(png|jpe?g)$/i.test(nome) ? "imagem" : null

async function lerArquivo(f: File, tipo: Tipo): Promise<{ lido: Lido; detalhe: string }> {
  if (tipo === "excel") {
    const aba = lerAbas(new Uint8Array(await f.arrayBuffer())).get("Pedido de Vendas")
    if (!aba) throw new Error('não é o pedido (não tem a aba "Pedido de Vendas")')
    return { lido: lerPlanilha(r => aba.valores.get(r) ?? "", r => aba.numeros.has(r)), detalhe: "planilha" }
  }
  const { texto, ocr } = await textoDoArquivo(f)
  const lido = lerDocumento(texto)
  const tipoDoc = lido.doc === "outro" ? "documento de apoio (não é o pedido)" : "pedido"
  return { lido, detalhe: `${tipoDoc} · ${ocr ? "lido por OCR: confira" : "texto do PDF"}` }
}

const ROTULO: Record<Status, string> = { erro: "Errado", aviso: "Conferir", ok: "Correto" }
const ORDEM: Record<Status, number> = { erro: 0, aviso: 1, ok: 2 }
const ACEITOS = ".pdf,.xlsx,.xlsm,.png,.jpg,.jpeg"
type Aba = "acao" | (typeof SECOES)[number] | "Arquivos"

export default function Validador() {
  const [arquivos, setArquivos] = useState<Entrada[]>([])
  const [cep, setCep] = useState<CEPInfo>()
  const [arrastando, setArrastando] = useState(false)
  const [mostrarCorretos, setMostrarCorretos] = useState(false)
  const [aba, setAba] = useState<Aba>("acao")
  // pontos "Conferir" que o usuário marcou como corretos (valem enquanto o mesmo ponto aparecer)
  const [confirmados, setConfirmados] = useState<Set<string>>(new Set())
  const alternar = (id: string) => setConfirmados(c => {
    const n = new Set(c)
    if (!n.delete(id)) n.add(id)
    return n
  })

  const adicionar = (lista: FileList | File[]) => {
    for (const f of Array.from(lista)) {
      const id = crypto.randomUUID()
      const tipo = tipoDe(f.name)
      const base = { id, nome: f.name, tipo: tipo ?? "pdf", lido: { campos: {}, itens: [], doc: "pedido" as const } }
      if (!tipo) {
        setArquivos(a => [...a, { ...base, estado: "erro", detalhe: "formato não aceito: use PDF, XLSX, XLSM, PNG ou JPEG (um .xls antigo precisa ser salvo como .xlsx no Excel)" }])
        continue
      }
      setArquivos(a => [...a, { ...base, estado: "lendo", detalhe: tipo === "excel" ? "lendo…" : "lendo… (imagem pode levar ~30 s)" }])
      lerArquivo(f, tipo).then(
        r => setArquivos(a => a.map(x => (x.id === id ? { ...x, ...r, estado: "ok" } : x))),
        e => setArquivos(a => a.map(x => (x.id === id ? { ...x, estado: "erro", detalhe: String(e?.message ?? e) } : x))),
      )
    }
  }

  const prontos = arquivos.filter(a => a.estado === "ok")
  const junto = useMemo(() => juntar(prontos), [arquivos]) // eslint-disable-line react-hooks/exhaustive-deps
  const cepDig = (junto.campos.cep ?? "").replace(/\D/g, "")

  useEffect(() => {
    setCep(undefined)
    if (cepDig.length !== 8) return
    let vivo = true
    api.cep(cepDig).then(r => vivo && setCep(r), e => vivo && setCep({ ok: false, erro: e.message }))
    return () => {
      vivo = false
    }
  }, [cepDig])

  const brutos: Achado[] = prontos.length ? [...junto.achados, ...validar(junto.campos, junto.itens, cep, prontos.map(a => a.nome))] : []
  const achados = brutos.map(a => {
    const id = `${a.k}|${a.msg}`
    return a.status === "aviso" && confirmados.has(id) ? { ...a, id, status: "ok" as const, confirmado: true } : { ...a, id, confirmado: false }
  })
  const conta = (s: Status, l = achados) => l.filter(a => a.status === s).length
  const lendo = arquivos.some(a => a.estado === "lendo")
  const consultandoCEP = cepDig.length === 8 && !cep
  const nErro = conta("erro"), nAviso = conta("aviso"), nOk = conta("ok")

  const escolher = (
    <input hidden type="file" multiple accept={ACEITOS} onChange={e => (e.target.files && adicionar(e.target.files), (e.target.value = ""))} />
  )
  const soltar = {
    onDragOver: (e: React.DragEvent) => (e.preventDefault(), setArrastando(true)),
    onDragLeave: () => setArrastando(false),
    onDrop: (e: React.DragEvent) => (e.preventDefault(), setArrastando(false), adicionar(e.dataTransfer.files)),
  }

  // sem arquivos: só a área de soltar, grande
  if (!arquivos.length) return (
    <label className={`soltar grande ${arrastando ? "ativo" : ""}`} {...soltar}>
      <span className="vazio-icone"><IconFileUpload /></span>
      <b>Arraste os arquivos do pedido aqui</b>
      <span className="mudo">ou clique para escolher · Excel do pedido, PDF, PNG ou JPEG · vários arquivos do mesmo pedido são comparados entre si</span>
      <span className="botao primario">Escolher arquivos</span>
      {escolher}
    </label>
  )

  const secoes = [...SECOES, "Arquivos"] as const
  const daSecao = (s: Aba) => achados.filter(a => (s === "acao" ? a.status !== "ok" || a.confirmado : a.secao === s)).sort((a, b) => ORDEM[a.status] - ORDEM[b.status])
  const statusDe = (l: typeof achados): Status => (conta("erro", l) ? "erro" : conta("aviso", l) ? "aviso" : "ok")
  const lista = daSecao(aba)
  const visiveis = aba === "acao" || mostrarCorretos ? lista : lista.filter(a => a.status !== "ok" || a.confirmado)
  const ocultos = lista.length - visiveis.length

  return (
    <div className="pilha" {...soltar}>
      <ul className={`arquivos ${arrastando ? "ativo" : ""}`} aria-label="Arquivos do pedido">
        {arquivos.map(a => (
          <li key={a.id} className={a.estado}>
            <span className="selo neutro">{a.tipo.toUpperCase()}</span>
            <span className="nome" title={a.nome}>{a.nome}</span>
            <span className="mudo pequeno">{a.estado === "ok" ? `${Object.keys(a.lido.campos).length} campos · ${a.detalhe}` : a.detalhe}</span>
            <button type="button" className="fantasma icone-so" aria-label={`Remover ${a.nome}`} onClick={() => setArquivos(l => l.filter(x => x.id !== a.id))}><IconX /></button>
          </li>
        ))}
        <li className="acoes-arquivos">
          <label className="botao"><IconPlus /> Adicionar arquivo{escolher}</label>
          <button type="button" className="perigo fantasma" onClick={async () => (await api.confirmar("Limpar os arquivos e o resultado desta validação?", "Limpar")) && (setArquivos([]), setConfirmados(new Set()), setAba("acao"))}>Limpar dados</button>
        </li>
      </ul>

      {!prontos.length ? (
        lendo ? <Painel titulo="Lendo os arquivos…"><Esqueleto /></Painel>
          : <Painel><Vazio titulo="Nenhum arquivo pôde ser lido">Veja o motivo ao lado de cada arquivo e envie outro.</Vazio></Painel>
      ) : (
        <>
          <div className={`veredito ${nErro ? "erro" : nAviso ? "aviso" : "ok"}`} role="status">
            <IconStatus s={nErro ? "erro" : nAviso ? "aviso" : "ok"} />
            <b>{nErro ? `Pedido com ${nErro} erro(s)` : nAviso ? "Sem erros: confira os pontos marcados" : "Pedido correto"}</b>
            <span className="empurra">
              {nErro} errado(s) · {nAviso} para conferir · {nOk} correto(s)
              {lendo ? " · ainda lendo arquivos…" : ""}{consultandoCEP ? " · consultando o CEP nos Correios…" : ""}
            </span>
          </div>

          <div className="com-nav">
            <NavSecoes rotulo="Seções do pedido" valor={aba} onChange={setAba} itens={[
              { id: "acao" as Aba, nome: "Precisa de ação", icone: <IconStatus s={statusDe(daSecao("acao"))} className={`${statusDe(daSecao("acao"))}-ic`} />, n: daSecao("acao").filter(a => a.status !== "ok").length || undefined },
              ...secoes.filter(s => achados.some(a => a.secao === s)).map(s => {
                const l = daSecao(s)
                const n = conta("erro", l) + conta("aviso", l)
                return { id: s as Aba, nome: s, icone: <IconStatus s={statusDe(l)} className={`${statusDe(l)}-ic`} />, n: n || undefined }
              }),
            ]} />

            <Painel
              titulo={aba === "acao" ? "Precisa de ação" : aba}
              extra={aba !== "acao" && (ocultos > 0 || mostrarCorretos) && (
                <button type="button" className="fantasma" onClick={() => setMostrarCorretos(m => !m)}>{mostrarCorretos ? "Ocultar corretos" : `Mostrar corretos (${ocultos})`}</button>
              )}
            >
              {visiveis.length === 0 ? (
                <p className="nada"><IconOk className="ok-txt" /> {aba === "acao" ? "Nada a corrigir ou conferir." : `Tudo certo nesta parte (${lista.length} conferência(s)).`}</p>
              ) : (
                <ul className="achados">
                  {visiveis.map((a, i) => {
                    const bruto = junto.campos[a.k] ?? ""
                    const valor = exibir(a.k, bruto)
                    return (
                      <li key={`${a.id}|${i}`} className={a.status}>
                        <span title={a.confirmado ? "Confirmado por você" : ROTULO[a.status]}><IconStatus s={a.status} className={`${a.status}-ic`} /></span>
                        <div className="achado-campo"><b>{a.campo}</b>{aba === "acao" && <span className="mudo pequeno">{a.secao}</span>}</div>
                        <div className="achado-texto">
                          {valor && <span className="valor">{valor}</span>}
                          <p>{a.status === "ok" && a.msg === bruto ? "confere" : a.msg}{a.confirmado && <span className="mudo"> · marcado como correto por você</span>}</p>
                        </div>
                        {(a.status === "aviso" || a.confirmado) && (
                          <button type="button" onClick={() => alternar(a.id)}>{a.confirmado ? "Desfazer" : "Marcar como correto"}</button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </Painel>
          </div>

          <details className="painel recolhivel">
            <summary className="painel-topo"><h2>Dados lidos dos arquivos</h2><span className="mudo pequeno">{Object.keys(junto.fontes).length} campos · {junto.itens.length} itens</span></summary>
            <div className="tabela-rolagem sem-borda">
              <table>
                <thead><tr><th>Campo</th><th>Valor</th><th>Arquivo(s)</th></tr></thead>
                <tbody>
                  {Object.entries(junto.fontes).map(([k, fs]) => (
                    <tr key={k}><td>{nomeCampo(k)}</td><td>{exibir(k, junto.campos[k])}</td><td className="mudo pequeno">{fs.map(f => f.arquivo).join(", ")}</td></tr>
                  ))}
                  {junto.itens.map((it, i) => (
                    <tr key={`i${i}`}><td>Item {i + 1}</td><td>{it.qtd} × {it.descricao}</td><td></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  )
}
