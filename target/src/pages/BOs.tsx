import { useEffect, useMemo, useState } from "react"
import { api } from "../lib/api"
import { pendencias, resumo, FORA, type Pagamento, type Registro } from "../lib/bos"
import { ETAPAS, etapa, numero } from "../lib/dashboard"
import { hojeSP } from "../lib/rules"
import { Esqueleto, Filtros, Gaveta, Metricas, Painel, Vazio } from "../components/ui/base"
import { IconAlerta, IconBusca, IconPlus, IconX } from "../components/ui/icons"

const real = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const dataBR = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/")
const horaBR = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
const POR_PAGINA = 50

type Filtro = "andamento" | "faturados" | "pendencia" | "todos"
/** Etapa mais adiantada entre as linhas do BO (a da 30,06 costuma ser a mais nova). */
const etapaDo = (r: Registro) => r.naPlanilha ? r.itens.map(i => etapa(i.status)).sort((a, b) => ETAPAS.indexOf(b) - ETAPAS.indexOf(a)).find(e => e !== "Outros") ?? "Outros" : FORA
const tomEtapa = (e: string) => (e === FORA ? "erro" : /Pago|Comissão/.test(e) ? "ok" : e === "Faturado" ? "ok" : e === "Sem status" ? "neutro" : "aviso")

export default function BOs({ lista, erro, salvar, recomecar }: { lista: Registro[] | null; erro: string; salvar: (id: string, m: Pick<Registro, "pagamentos" | "obs">) => Promise<void>; recomecar: () => Promise<void> }) {
  const [busca, setBusca] = useState("")
  const [filtro, setFiltro] = useState<Filtro>("andamento")
  const [pagina, setPagina] = useState(0)
  const [aberto, setAberto] = useState<string | null>(null)

  const todos = useMemo(() => (lista ?? []).map(r => ({ r, s: resumo(r), p: pendencias(r), e: etapaDo(r) })).sort((a, b) => b.r.id.localeCompare(a.r.id)), [lista])
  if (!lista) return erro ? <p className="aviso erro" role="alert">{erro}</p> : <Painel><div style={{ padding: 16 }}><Esqueleto /></div></Painel>

  const de: Record<Filtro, (x: (typeof todos)[number]) => boolean> = {
    andamento: x => x.r.naPlanilha && !x.s.faturado, faturados: x => x.s.faturado, pendencia: x => x.p.length > 0, todos: () => true,
  }
  const termo = busca.trim().toUpperCase()
  const filtrados = todos.filter(de[filtro]).filter(x => !termo || [x.r.id, x.s.cliente, x.s.equipamentos, x.s.vendedor].some(t => t.toUpperCase().includes(termo)))
  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA)), pag = Math.min(pagina, paginas - 1)
  const visiveis = filtrados.slice(pag * POR_PAGINA, (pag + 1) * POR_PAGINA)
  const sel = todos.find(x => x.r.id === aberto)
  const filtrar = (f: Filtro) => () => (setFiltro(f), setPagina(0))

  return (
    <div className="pilha">
      {erro && <p className="aviso alerta" role="status">{erro}</p>}
      <Metricas itens={[
        { rotulo: "Em andamento", valor: todos.filter(de.andamento).length, detalhe: "na aba PEDIDOS", onClick: filtrar("andamento") },
        { rotulo: "Faturados", valor: todos.filter(de.faturados).length, detalhe: "na aba 30,06", onClick: filtrar("faturados") },
        { rotulo: "Para conferir", valor: todos.filter(de.pendencia).length, tom: todos.some(de.pendencia) ? "alerta" : undefined, detalhe: "repetidos, sem vendedor, sem status…", onClick: filtrar("pendencia") },
        { rotulo: "Com pagamento anotado", valor: todos.filter(x => x.r.pagamentos.length).length, detalhe: real.format(todos.reduce((t, x) => t + x.s.pago, 0)) },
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
        <button type="button" className="contorno empurra" title="Fase de teste: apaga pagamentos, observações e linha do tempo e cria a base de novo a partir da planilha" onClick={async () => {
          if (await api.confirmar("Apagar toda a base de BOs (pagamentos, observações e linha do tempo) e começar de novo a partir da planilha? A planilha FATURAMENTO não é alterada.", "Apagar e recomeçar")) await recomecar()
        }}>Recomeçar do zero</button>
      </div>

      {!todos.length ? (
        <Painel><Vazio titulo="A base ainda está vazia">Assim que o Nexus ler a planilha FATURAMENTO, cada BO aparece aqui.</Vazio></Painel>
      ) : !filtrados.length ? (
        <Painel><Vazio titulo={termo ? `Nada encontrado para "${busca.trim()}"` : "Nenhum BO aqui"} acao={<button type="button" onClick={() => (setBusca(""), setFiltro("todos"))}>Limpar busca e filtro</button>} /></Painel>
      ) : (
        <div className="tabela-rolagem">
          <table className="clicavel">
            <thead><tr><th>BO</th><th>Cliente</th><th>Equipamento</th><th>Vendedor</th><th className="num">Valor</th><th>Etapa</th></tr></thead>
            <tbody>
              {visiveis.map(({ r, s, p, e }) => (
                <tr key={r.id} onClick={() => setAberto(r.id)}>
                  <td>
                    <button type="button" className="link" onClick={ev => (ev.stopPropagation(), setAberto(r.id))}>{r.id}</button>
                    {p.length > 0 && <div className="pequeno alerta-txt" title={p.join("\n")}><IconAlerta /> {p.length === 1 ? p[0] : `${p.length} pontos para conferir`}</div>}
                  </td>
                  <td>{s.cliente}{(s.cidade || s.estado) && <div className="mudo pequeno">{[s.cidade, s.estado].filter(Boolean).join(" / ")}</div>}</td>
                  <td>{s.equipamentos}</td>
                  <td>{s.vendedor}</td>
                  <td className="num">{real.format(s.valor)}{s.pago > 0 && <div className="mudo pequeno">pago {real.format(s.pago)}</div>}</td>
                  <td><span className={`selo ${tomEtapa(e)}`}>{e}</span></td>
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
      {sel && <Detalhe key={sel.r.id} x={sel} fechar={() => setAberto(null)} salvar={salvar} />}
    </div>
  )
}

function Detalhe({ x, fechar, salvar }: { x: { r: Registro; s: ReturnType<typeof resumo>; p: string[]; e: string }; fechar: () => void; salvar: (id: string, m: Pick<Registro, "pagamentos" | "obs">) => Promise<void> }) {
  const { r, s, p, e } = x
  const [pagamentos, setPagamentos] = useState<Pagamento[]>(r.pagamentos)
  const [obs, setObs] = useState(r.obs)
  const [novo, setNovo] = useState({ data: hojeSP(), valor: "", forma: s.forma, obs: "" })
  const [msg, setMsg] = useState("")
  const [gravando, setGravando] = useState(false)
  useEffect(() => setMsg(""), [pagamentos, obs])
  const mudou = JSON.stringify(pagamentos) !== JSON.stringify(r.pagamentos) || obs !== r.obs
  const pago = pagamentos.reduce((t, pg) => t + pg.valor, 0)
  const adicionar = () => {
    const valor = numero(novo.valor)
    if (!valor || !novo.data) return setMsg("Informe a data e o valor do pagamento.")
    setPagamentos([...pagamentos, { id: Date.now().toString(36), data: novo.data, valor, forma: novo.forma.trim(), obs: novo.obs.trim() }].sort((a, b) => a.data.localeCompare(b.data)))
    setNovo({ ...novo, valor: "", obs: "" })
  }
  const gravar = async () => {
    setGravando(true)
    try {
      await salvar(r.id, { pagamentos, obs: obs.trim() })
      fechar()
    } catch (err) {
      setMsg(`Não foi possível salvar: ${(err as Error).message}`)
    } finally {
      setGravando(false)
    }
  }
  return (
    <Gaveta aberta titulo={r.id} sub={[s.cliente, s.equipamentos, s.vendedor].filter(Boolean).join(" · ")} fechar={fechar}
      rodape={<><span className="mudo pequeno">{msg || (mudou ? "Alterações não salvas" : "")}</span><span className="empurra" /><button type="button" onClick={fechar}>Fechar</button><button type="button" className="primario" disabled={!mudou || gravando} onClick={gravar}>{gravando ? "Salvando…" : "Salvar"}</button></>}>
      <span className={`selo ${tomEtapa(e)}`}>{e}</span>
      {p.length > 0 && <ul className="bo-pendencias">{p.map(t => <li key={t}><IconAlerta /> {t}</li>)}</ul>}

      <section className="bo-secao">
        <h3>Na planilha <small className="mudo">(edite na FATURAMENTO; aqui atualiza sozinho)</small></h3>
        {!r.itens.length ? <p className="mudo">Nenhuma linha.</p> : (
          <div className="tabela-rolagem">
            <table>
              <thead><tr><th>Onde</th><th>Equipamento</th><th className="num">Qtd</th><th className="num">Valor</th><th>Status</th><th>Entrega</th></tr></thead>
              <tbody>{r.itens.map(i => (
                <tr key={i.aba + i.linha}><td>{i.aba}, linha {i.linha}</td><td>{i.equipamento}</td><td className="num">{i.quantidade}</td><td className="num">{real.format(i.valor)}</td><td>{i.status || <span className="mudo">sem status</span>}</td><td>{i.entrega ? dataBR(i.entrega) : ""}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {!r.naPlanilha && <p className="alerta-txt pequeno">Este BO não está mais na planilha. Os dados acima são os da última vez que estava.</p>}
      </section>

      <section className="bo-secao">
        <h3>Linha do tempo</h3>
        <ol className="linha-tempo">
          {r.historico.map((h, i) => <li key={i} className={i === r.historico.length - 1 ? "ok" : ""}><span>{h.situacao}</span><time>{horaBR(h.em)}</time></li>)}
        </ol>
        <p className="mudo pequeno">Datas de quando o Nexus viu a mudança na planilha. A primeira é de quando a base foi criada.</p>
      </section>

      <section className="bo-secao">
        <h3>Pagamentos <small className="mudo">{real.format(pago)} de {real.format(s.valor)}{s.valor > pago && pago > 0 ? ` · falta ${real.format(s.valor - pago)}` : ""}</small></h3>
        {pagamentos.length > 0 && (
          <ul className="bo-pagamentos">
            {pagamentos.map(pg => (
              <li key={pg.id}>
                <b>{dataBR(pg.data)}</b><span>{real.format(pg.valor)}</span><span className="mudo">{[pg.forma, pg.obs].filter(Boolean).join(" · ")}</span>
                <button type="button" className="fantasma icone-so" aria-label={`Remover pagamento de ${dataBR(pg.data)}`} onClick={() => setPagamentos(pagamentos.filter(y => y.id !== pg.id))}><IconX /></button>
              </li>
            ))}
          </ul>
        )}
        <div className="grade bo-novo-pag">
          <label>Data<input type="date" value={novo.data} onChange={ev => setNovo({ ...novo, data: ev.target.value })} /></label>
          <label>Valor (R$)<input inputMode="decimal" placeholder="21.000,00" value={novo.valor} onChange={ev => setNovo({ ...novo, valor: ev.target.value })} onKeyDown={ev => ev.key === "Enter" && adicionar()} /></label>
          <label>Forma<input placeholder="Antecipado, DLL, crédito Samsung…" value={novo.forma} onChange={ev => setNovo({ ...novo, forma: ev.target.value })} /></label>
          <label>Observação<input value={novo.obs} onChange={ev => setNovo({ ...novo, obs: ev.target.value })} /></label>
        </div>
        <button type="button" className="contorno" onClick={adicionar}><IconPlus /> Adicionar pagamento</button>
      </section>

      <section className="bo-secao">
        <h3>Observações</h3>
        <textarea rows={3} value={obs} onChange={ev => setObs(ev.target.value)} placeholder="Anotações só do Nexus (não vão para a planilha)" />
      </section>
    </Gaveta>
  )
}
