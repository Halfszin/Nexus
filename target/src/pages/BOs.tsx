import { useEffect, useMemo, useState } from "react"
import { api, type Comissao } from "../lib/api"
import { AvisoCopia } from "../components/AvisoCopia"
import { agrupar, mesQuarter, mudancas, paraCampo, paraPlanilha, pendencias, resumo, tipoColuna, type BO, type Item } from "../lib/bos"
import { ETAPAS, MESES, cabecalho, etapa, fase, linhasDaPlanilha, pegaAba, type Linha } from "../lib/dashboard"
import { hojeSP } from "../lib/rules"
import { usePlanilha } from "../lib/usePlanilha"
import { Esqueleto, Filtros, Gaveta, Metricas, Painel, Vazio } from "../components/ui/base"
import { IconAlerta, IconBusca, IconPlus } from "../components/ui/icons"

const real = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const dataBR = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/")
const chave = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, "")
const POR_PAGINA = 50

type Filtro = "andamento" | "faturados" | "pendencia" | "todos"
type Extra = { etapa?: string; fase?: string; vendedor?: string[]; equipamento?: string[] }
const NOME_FASE: Record<string, string> = { pedido: "Pedido", cadastro: "Cadastro", faturado: "Faturado", pago: "Pago", neutro: "Sem status / outros" }
const FILTROS: Filtro[] = ["andamento", "faturados", "pendencia", "todos"]
// "#/bos?filtro=todos&etapa=Cadastro&vendedor=…&bo=…": vindo de um clique no Dashboard
const daHash = () => {
  const q = new URLSearchParams(location.hash.split("?")[1] ?? "")
  // vendedor e equipamento podem vir repetidos (vários marcados no Dashboard)
  return { ...Object.fromEntries(q), vendedores: q.getAll("vendedor"), equipamentos: q.getAll("equipamento") } as Record<string, string | undefined> & { vendedores: string[]; equipamentos: string[] }
}
const Selo = ({ e }: { e: string }) => <span className={`selo ${tomEtapa(e)}`}><i className={`sw fase-${fase(e)}`} aria-hidden="true" />{e}</span>
type Aviso = { texto: string; tipo: "ok" | "alerta" | "erro" } | null
type Form =
  | { tipo: "novo" }
  | { tipo: "editar"; bo: string; item: Item }
  | { tipo: "faturar"; bo: string; item: Item }

/** Etapa mais adiantada entre as linhas do BO. */
const etapaDo = (b: BO) => b.itens.map(i => etapa(i.status)).sort((x, y) => ETAPAS.indexOf(y) - ETAPAS.indexOf(x)).find(e => e !== "Outros") ?? "Outros"
const tomEtapa = (e: string) => (/Pago|Comissão|Faturado/.test(e) ? "ok" : e === "Sem status" ? "neutro" : "aviso")

/** Sugestões de cada coluna de texto (vendedor, status, equipamento…): os valores que já existem, se não forem muitos. */
function sugestoes(linhas: Linha[]) {
  const m = new Map<string, Set<string>>()
  for (const l of linhas) for (const [c, v] of Object.entries(l.bruto)) if (v.trim() && tipoColuna(c) === "texto") (m.get(chave(c)) ?? m.set(chave(c), new Set()).get(chave(c))!).add(v.trim())
  return new Map([...m].filter(([c, s]) => c !== "BO" && s.size <= 80).map(([c, s]) => [c, [...s].sort()]))
}

export default function BOs() {
  const { dados, erro, lido, teste, copia, recarregar } = usePlanilha(abas => ({
    linhas: linhasDaPlanilha(abas) ?? [],
    cab: { PEDIDOS: (a => (a ? cabecalho(a) : []))(pegaAba(abas, "PEDIDOS")), "30,06": (a => (a ? cabecalho(a) : []))(pegaAba(abas, "30,06")) },
  }))
  const [h] = useState(daHash)
  const [busca, setBusca] = useState(h.busca ?? "")
  const [filtro, setFiltro] = useState<Filtro>(FILTROS.includes(h.filtro as Filtro) ? (h.filtro as Filtro) : "andamento")
  const [extra, setExtra] = useState<Extra>({ etapa: h.etapa, fase: h.fase, vendedor: h.vendedores.length ? h.vendedores : undefined, equipamento: h.equipamentos.length ? h.equipamentos : undefined })
  const [pagina, setPagina] = useState(0)
  const [aberto, setAberto] = useState<string | null>(h.bo ?? null)
  const [form, setForm] = useState<Form | null>(null)
  const [aviso, setAviso] = useState<Aviso>(null)
  const [comissoes, setComissoes] = useState<Record<string, Comissao>>({})
  const [filtroCom, setFiltroCom] = useState<"" | "paga" | "pendente">((["paga", "pendente"] as const).find(x => x === h.comissao) ?? "")
  // comissão paga: marcada à mão (pasta da equipe); relê ao voltar para a janela, para ver o que o colega marcou
  useEffect(() => {
    const ler = () => api.comissoes().then(setComissoes, () => {})
    ler()
    addEventListener("focus", ler)
    return () => removeEventListener("focus", ler)
  }, [])

  const todos = useMemo(() => agrupar(dados?.linhas ?? []).map(b => ({ b, s: resumo(b), p: pendencias(b), e: etapaDo(b) })).sort((x, y) => y.b.id.localeCompare(x.b.id)), [dados])
  const dicas = useMemo(() => sugestoes(dados?.linhas ?? []), [dados])
  if (!dados) return erro ? <p className="aviso erro" role="alert">{erro}</p> : <Painel><div style={{ padding: 16 }}><Esqueleto /></div></Painel>

  const de: Record<Filtro, (x: (typeof todos)[number]) => boolean> = {
    andamento: x => !x.s.faturado, faturados: x => x.s.faturado, pendencia: x => x.p.length > 0, todos: () => true,
  }
  const termo = busca.trim().toUpperCase()
  const casa = (a: string, b?: string[]) => !b?.length || b.some(x => chave(a) === chave(x))
  const filtrados = todos.filter(de[filtro])
    .filter(x => x.b.itens.some(i => (!extra.etapa || etapa(i.status) === extra.etapa) && (!extra.fase || fase(etapa(i.status)) === extra.fase) && casa(i.vendedor, extra.vendedor) && casa(i.equipamento, extra.equipamento)))
    .filter(x => !termo || [x.b.id, x.s.cliente, x.s.equipamentos, x.s.vendedor].some(t => t.toUpperCase().includes(termo)))
    .filter(x => !filtroCom || (filtroCom === "paga") === !!comissoes[x.b.id]?.paga)
  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA)), pag = Math.min(pagina, paginas - 1)
  const visiveis = filtrados.slice(pag * POR_PAGINA, (pag + 1) * POR_PAGINA)
  const sel = todos.find(x => x.b.id === aberto)
  const filtrar = (f: Filtro) => () => (setFiltro(f), setPagina(0))

  /** Manda para o motor gravar na planilha; devolve a mensagem de erro (o formulário continua aberto) ou null. */
  const gravar = async (job: Parameters<typeof api.gravarFaturamento>[0]): Promise<string | null> => {
    const r = await api.gravarFaturamento(job).catch((e: Error) => ({ erro: true, msg: e.message, alterou: false, naoSalvou: false, teste: false }))
    if (r.erro) return r.msg
    if (!r.alterou) return r.msg
    const extra = r.naoSalvou ? " A planilha está aberta no Excel: salve (Ctrl+S) para aparecer aqui." : r.teste ? " (Modo teste: gravado na cópia FATURAMENTO - TESTE NEXUS.)" : ""
    setAviso({ texto: r.msg + extra, tipo: r.naoSalvou ? "alerta" : "ok" })
    await recarregar()
    return null
  }

  return (
    <div className="pilha">
      {erro && <p className="aviso alerta" role="status">{erro}</p>}
      {teste && <p className="aviso alerta" role="status">Modo teste: esta tela mostra e grava a cópia <b>FATURAMENTO - TESTE NEXUS</b>. A planilha real não é alterada (troque em Faturamento → Configurações).</p>}
      <AvisoCopia em={copia} />
      {aviso && <p className={`aviso ${aviso.tipo === "ok" ? "ok" : aviso.tipo}`} role="status">{aviso.texto} <button type="button" className="link" onClick={() => setAviso(null)}>Fechar</button></p>}
      <Metricas itens={[
        { rotulo: "Em andamento", valor: todos.filter(de.andamento).length, detalhe: "só na aba PEDIDOS", onClick: filtrar("andamento") },
        { rotulo: "Faturados", valor: todos.filter(de.faturados).length, detalhe: "com linha na aba 30,06", onClick: filtrar("faturados") },
        { rotulo: "Para conferir", valor: todos.filter(de.pendencia).length, tom: todos.some(de.pendencia) ? "alerta" : undefined, detalhe: "repetidos, sem vendedor, sem status…", onClick: filtrar("pendencia") },
        { rotulo: "Total", valor: todos.length, detalhe: `BOs em ${dados.linhas.length} linhas`, onClick: filtrar("todos") },
      ]} />
      <div className="barra-ferramentas">
        <label className="busca">
          <IconBusca />
          <input type="search" aria-label="Buscar BOs" placeholder="Buscar BO, cliente, equipamento ou vendedor" value={busca} onChange={e => (setBusca(e.target.value), setPagina(0))} />
        </label>
        <Filtros rotulo="Quais BOs" valor={filtro} onChange={f => (setFiltro(f), setPagina(0))} opcoes={[
          { id: "andamento", nome: "Em andamento", n: todos.filter(de.andamento).length },
          { id: "faturados", nome: "Faturados", n: todos.filter(de.faturados).length },
          { id: "pendencia", nome: "Para conferir", n: todos.filter(de.pendencia).length },
          { id: "todos", nome: "Todos", n: todos.length },
        ]} />
        {(["etapa", "fase", "vendedor", "equipamento"] as const).filter(k => extra[k]).map(k => (
          <button key={k} type="button" className="chip-filtro" title="Tirar este filtro" onClick={() => (setExtra(x => ({ ...x, [k]: undefined })), setPagina(0))}>
            {{ etapa: "Etapa", fase: "Situação", vendedor: "Vendedor", equipamento: "Equipamento" }[k]}: <b>{k === "fase" ? NOME_FASE[extra.fase!] ?? extra.fase : [extra[k]].flat().join(", ")}</b> <span aria-hidden="true">×</span>
          </button>
        ))}
        <label className="seletor-pequeno">Comissão
          <select value={filtroCom} onChange={e => (setFiltroCom(e.target.value as typeof filtroCom), setPagina(0))}>
            <option value="">Todas</option><option value="paga">Pagas</option><option value="pendente">Pendentes</option>
          </select>
        </label>
        {!copia && <button type="button" className="primario empurra" disabled={!dados.cab.PEDIDOS.length} onClick={() => setForm({ tipo: "novo" })}><IconPlus /> Novo BO</button>}
      </div>

      {!todos.length ? (
        <Painel><Vazio titulo="Nenhum BO na planilha">As abas PEDIDOS e 30,06 da FATURAMENTO estão sem linhas com BO.</Vazio></Painel>
      ) : !filtrados.length ? (
        <Painel><Vazio titulo={termo ? `Nada encontrado para "${busca.trim()}"` : "Nenhum BO aqui"} acao={<button type="button" onClick={() => (setBusca(""), setFiltro("todos"), setExtra({}), setFiltroCom(""))}>Limpar busca e filtro</button>} /></Painel>
      ) : (
        <div className="tabela-rolagem">
          <table className="clicavel">
            <thead><tr><th>BO</th><th>Cliente</th><th>Equipamento</th><th>Vendedor</th><th className="num">Valor</th><th>Etapa</th><th>Comissão</th></tr></thead>
            <tbody>
              {visiveis.map(({ b, s, p, e }) => (
                <tr key={b.id} onClick={() => setAberto(b.id)}>
                  <td>
                    <button type="button" className="link" onClick={ev => (ev.stopPropagation(), setAberto(b.id))}>{b.id}</button>
                    {p.length > 0 && <div className="pequeno alerta-txt" title={p.join("\n")}><IconAlerta /> {p.length === 1 ? p[0] : `${p.length} pontos para conferir`}</div>}
                  </td>
                  <td>{s.cliente}{(s.cidade || s.estado) && <div className="mudo pequeno">{[s.cidade, s.estado].filter(Boolean).join(" / ")}</div>}</td>
                  <td>{s.equipamentos}</td>
                  <td>{s.vendedor}</td>
                  <td className="num">{real.format(s.valor)}</td>
                  <td><Selo e={e} /></td>
                  <td>{comissoes[b.id]?.paga ? <span className="selo ok">Paga{comissoes[b.id].data && ` em ${dataBR(comissoes[b.id].data)}`}</span> : <span className="mudo pequeno">Pendente</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="paginacao">
            <span>{pag * POR_PAGINA + 1}–{pag * POR_PAGINA + visiveis.length} de {filtrados.length}</span>
            <button type="button" disabled={pag === 0} onClick={() => setPagina(pag - 1)}>Anterior</button>
            <button type="button" disabled={pag >= paginas - 1} onClick={() => setPagina(pag + 1)}>Próxima</button>
          </div>
        </div>
      )}
      {lido && <p className="dash-rodape mudo">Lido de {lido.nome} às {lido.hora}{copia ? "" : " · o que você insere aqui vai direto para a planilha"}</p>}

      {sel && (
        <Gaveta aberta titulo={sel.b.id} sub={[sel.s.cliente, sel.s.equipamentos, sel.s.vendedor].filter(Boolean).join(" · ")} fechar={() => setAberto(null)}>
          <Selo e={sel.e} />
          {sel.p.length > 0 && <ul className="bo-pendencias">{sel.p.map(t => <li key={t}><IconAlerta /> {t}</li>)}</ul>}
          <ComissaoBO key={sel.b.id} bo={sel.b.id} atual={comissoes[sel.b.id]} salvo={c => setComissoes(x => ({ ...x, [sel.b.id]: c }))} />
          {sel.b.itens.map(i => (
            <section key={i.aba + i.linha} className="bo-secao bo-item">
              <h3>{i.aba}, linha {i.linha} <small className="mudo">{[i.equipamento, i.status || "sem status"].join(" · ")}</small></h3>
              <dl className="dados">
                <dt>Valor</dt><dd>{real.format(i.valor)}{i.quantidade ? ` · ${i.quantidade} un.` : ""}</dd>
                {i.entrega && <><dt>Entrega prevista</dt><dd>{dataBR(i.entrega)}</dd></>}
                {i.forma && <><dt>Pagamento</dt><dd>{i.forma}</dd></>}
              </dl>
              {!copia && <div className="bo-acoes">
                <button type="button" className="contorno" onClick={() => (setForm({ tipo: "editar", bo: sel.b.id, item: i }), setAberto(null))}>Editar</button>
                {i.aba === "PEDIDOS" && <button type="button" className="contorno" onClick={() => (setForm({ tipo: "faturar", bo: sel.b.id, item: i }), setAberto(null))}>Mover para 30,06</button>}
              </div>}
            </section>
          ))}
        </Gaveta>
      )}

      {form?.tipo === "novo" && (
        <Formulario titulo="Novo BO" sub="Cria a linha na aba PEDIDOS" botao="Criar na planilha" campos={dados.cab.PEDIDOS} inicial={{}} dicas={dicas} fechar={() => setForm(null)}
          enviar={async v => {
            const bo = (v[dados.cab.PEDIDOS.find(c => chave(c) === "BO") ?? "BO"] ?? "").trim().toUpperCase()
            if (!/^BO_\d+$/.test(bo)) return "Informe o BO no formato BO_ seguido de números."
            const valores = Object.fromEntries(dados.cab.PEDIDOS.map(c => [c, chave(c) === "BO" ? bo : paraPlanilha(c, v[c] ?? "")]).filter(([, x]) => x))
            return gravar({ acao: "novo", bo, valores })
          }} />
      )}
      {form?.tipo === "editar" && (() => {
        const campos = dados.cab[form.item.aba].filter(c => chave(c) !== "BO")
        return (
          <Formulario titulo={`Editar ${form.bo}`} sub={`Aba ${form.item.aba}, linha ${form.item.linha}`} botao="Gravar na planilha" campos={campos} dicas={dicas} fechar={() => setForm(null)}
            inicial={Object.fromEntries(campos.map(c => [c, paraCampo(c, form.item.bruto[c] ?? "")]))}
            enviar={async v => {
              const valores = mudancas(campos, form.item.bruto, v)
              if (!Object.keys(valores).length) return "Nada mudou."
              return gravar({ acao: "editar", bo: form.bo, aba: form.item.aba, linha: form.item.linha, valores })
            }} />
        )
      })()}
      {form?.tipo === "faturar" && (() => {
        // as colunas que a regra Pagamento preenche, se existirem na 30,06
        const acha = (n: string) => dados.cab["30,06"].find(c => chave(c) === chave(n))
        const { mes, quarter } = mesQuarter(hojeSP())
        const padrao: [string, string][] = [["STATUS", "PAGO"], ["MÊS", mes], ["QUARTER", quarter], ["PEDIDO", "SAMSUNG"]]
        const campos = padrao.map(([n]) => acha(n)).filter((c): c is string => !!c)
        const nPedidos = todos.find(x => x.b.id === form.bo)?.b.itens.filter(i => i.aba === "PEDIDOS").length ?? 0
        const cMes = acha("MÊS"), cQuarter = acha("QUARTER")
        return (
          <Formulario titulo={`Mover ${form.bo} para a 30,06`} sub="Tira a linha da PEDIDOS e cria na 30,06 (como o e-mail de PAGAMENTO)" botao="Mover na planilha" campos={campos} dicas={dicas} fechar={() => setForm(null)}
            aviso={nPedidos > 1 ? `Este BO tem ${nPedidos} linhas na PEDIDOS: o motor não move para não errar. Apague a repetida na planilha antes.` : undefined}
            inicial={Object.fromEntries(padrao.filter(([n]) => acha(n)).map(([n, v]) => [acha(n)!, v]))}
            aoMudar={(c, v, valores) => {
              // trocou o MÊS: o QUARTER acompanha
              const m = MESES.findIndex(x => chave(x) === chave(v))
              return c === cMes && cQuarter && m >= 0 ? { ...valores, [cQuarter]: `Q${Math.floor(m / 3) + 1}` } : valores
            }}
            enviar={async v => gravar({ acao: "faturar", bo: form.bo, valores: Object.fromEntries(campos.map(c => [c, paraPlanilha(c, v[c] ?? "")])) })} />
        )
      })()}
    </div>
  )
}

/** Comissão paga do BO: marcada à mão (só quem paga sabe), com a data. Fica na pasta da equipe, não na planilha. */
function ComissaoBO({ bo, atual, salvo }: { bo: string; atual?: Comissao; salvo: (c: Comissao) => void }) {
  const [paga, setPaga] = useState(!!atual?.paga)
  const [data, setData] = useState(atual?.data || hojeSP())
  const [msg, setMsg] = useState("")
  const mudou = paga !== !!atual?.paga || (paga && data !== (atual?.data ?? ""))
  const salvar = () =>
    api.gravarComissao(bo, { paga, data: paga ? data : "" }).then(c => (salvo(c), setMsg("Salvo.")), (e: Error) => setMsg(`Não salvou: ${e.message}`))
  return (
    <section className="bo-secao">
      <h3>Comissão</h3>
      <form className="acoes" onSubmit={e => (e.preventDefault(), salvar())}>
        <label className="check"><input type="checkbox" checked={paga} onChange={e => (setPaga(e.target.checked), setMsg(""))} /> Comissão paga</label>
        {paga && <label className="seletor-pequeno">em <input type="date" value={data} onChange={e => (setData(e.target.value), setMsg(""))} required /></label>}
        <button type="submit" className="contorno" disabled={!mudou}>Salvar</button>
        {msg && <span className="mudo pequeno" role="status">{msg}</span>}
      </form>
    </section>
  )
}

/** Formulário com um campo por coluna da planilha (data vira calendário, número aceita "150.000,00"). */
function Formulario({ titulo, sub, botao, campos, inicial, dicas, aviso, aoMudar, enviar, fechar }: {
  titulo: string; sub: string; botao: string; campos: string[]; inicial: Record<string, string>; dicas: Map<string, string[]>; aviso?: string
  aoMudar?: (campo: string, valor: string, valores: Record<string, string>) => Record<string, string>
  enviar: (valores: Record<string, string>) => Promise<string | null>; fechar: () => void
}) {
  const [v, setV] = useState(inicial)
  const [msg, setMsg] = useState("")
  const [gravando, setGravando] = useState(false)
  const muda = (c: string, x: string) => setV(atual => (aoMudar ? aoMudar(c, x, { ...atual, [c]: x }) : { ...atual, [c]: x }))
  const submeter = async () => {
    setGravando(true)
    setMsg("")
    try {
      const erro = await enviar(v)
      if (erro) setMsg(erro)
      else fechar()
    } finally {
      setGravando(false)
    }
  }
  return (
    <Gaveta aberta titulo={titulo} sub={sub} fechar={() => !gravando && fechar()}
      rodape={<><span className={msg ? "erro-txt pequeno" : "mudo pequeno"} role="status">{gravando ? "Gravando na planilha… (pode levar alguns segundos)" : msg}</span><span className="empurra" /><button type="button" disabled={gravando} onClick={fechar}>Cancelar</button><button type="button" className="primario" disabled={gravando} onClick={() => submeter()}>{gravando ? "Gravando…" : botao}</button></>}>
      {aviso && <ul className="bo-pendencias"><li><IconAlerta /> {aviso}</li></ul>}
      {/* Enter num campo não grava (só o botão): o formulário não tem botão de envio e o envio implícito é barrado */}
      <form id="form-bo" className="grade estreita" onSubmit={e => e.preventDefault()}>
        {campos.map(c => {
          const tipo = tipoColuna(c), lista = dicas.get(chave(c))
          return (
            <label key={c} className={/CLIENTE|OBS|CADASTRO|FORMA/.test(chave(c)) ? "larga" : undefined}>{c.trim()}
              <input type={tipo === "data" ? "date" : "text"} inputMode={tipo === "numero" ? "decimal" : undefined} list={lista ? `dica-${chave(c)}` : undefined}
                value={v[c] ?? ""} onChange={e => muda(c, e.target.value)} autoComplete="off" />
              {lista && <datalist id={`dica-${chave(c)}`}>{lista.map(o => <option key={o} value={o} />)}</datalist>}
            </label>
          )
        })}
      </form>
      <p className="mudo pequeno">Grava direto na FATURAMENTO (com backup antes). Se ela estiver aberta no Excel, a mudança aparece lá na hora.</p>
    </Gaveta>
  )
}
