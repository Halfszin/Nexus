import { useMemo, useState } from "react"
import { agrupar, pendencias, resumo, type BO } from "../lib/bos"
import { ETAPAS, etapa, linhasDaPlanilha } from "../lib/dashboard"
import { usePlanilha } from "../lib/usePlanilha"
import { Esqueleto, Filtros, Gaveta, Metricas, Painel, Vazio } from "../components/ui/base"
import { IconAlerta, IconBusca } from "../components/ui/icons"

const real = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const dataBR = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/")
const POR_PAGINA = 50

type Filtro = "andamento" | "faturados" | "pendencia" | "todos"
/** Etapa mais adiantada entre as linhas do BO. */
const etapaDo = (b: BO) => b.itens.map(i => etapa(i.status)).sort((x, y) => ETAPAS.indexOf(y) - ETAPAS.indexOf(x)).find(e => e !== "Outros") ?? "Outros"
const tomEtapa = (e: string) => (/Pago|Comissão|Faturado/.test(e) ? "ok" : e === "Sem status" ? "neutro" : "aviso")

/** BOs da FATURAMENTO, só leitura (nada é gravado pelo Nexus). */
export default function BOs() {
  const { dados, erro, lido } = usePlanilha(abas => linhasDaPlanilha(abas))
  const [busca, setBusca] = useState("")
  const [filtro, setFiltro] = useState<Filtro>("andamento")
  const [pagina, setPagina] = useState(0)
  const [aberto, setAberto] = useState<string | null>(null)

  const todos = useMemo(() => agrupar(dados ?? []).map(b => ({ b, s: resumo(b), p: pendencias(b), e: etapaDo(b) })).sort((x, y) => y.b.id.localeCompare(x.b.id)), [dados])
  if (!dados) return erro ? <p className="aviso erro" role="alert">{erro}</p> : <Painel><div style={{ padding: 16 }}><Esqueleto /></div></Painel>

  const de: Record<Filtro, (x: (typeof todos)[number]) => boolean> = {
    andamento: x => !x.s.faturado, faturados: x => x.s.faturado, pendencia: x => x.p.length > 0, todos: () => true,
  }
  const termo = busca.trim().toUpperCase()
  const filtrados = todos.filter(de[filtro]).filter(x => !termo || [x.b.id, x.s.cliente, x.s.equipamentos, x.s.vendedor].some(t => t.toUpperCase().includes(termo)))
  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA)), pag = Math.min(pagina, paginas - 1)
  const visiveis = filtrados.slice(pag * POR_PAGINA, (pag + 1) * POR_PAGINA)
  const sel = todos.find(x => x.b.id === aberto)
  const filtrar = (f: Filtro) => () => (setFiltro(f), setPagina(0))

  return (
    <div className="pilha">
      {erro && <p className="aviso alerta" role="status">{erro}</p>}
      <Metricas itens={[
        { rotulo: "Em andamento", valor: todos.filter(de.andamento).length, detalhe: "só na aba PEDIDOS", onClick: filtrar("andamento") },
        { rotulo: "Faturados", valor: todos.filter(de.faturados).length, detalhe: "com linha na aba 30,06", onClick: filtrar("faturados") },
        { rotulo: "Para conferir", valor: todos.filter(de.pendencia).length, tom: todos.some(de.pendencia) ? "alerta" : undefined, detalhe: "repetidos, sem vendedor, sem status…", onClick: filtrar("pendencia") },
        { rotulo: "Total", valor: todos.length, detalhe: `BOs em ${dados.length} linhas`, onClick: filtrar("todos") },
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
      </div>

      {!todos.length ? (
        <Painel><Vazio titulo="Nenhum BO na planilha">As abas PEDIDOS e 30,06 da FATURAMENTO estão sem linhas com BO.</Vazio></Painel>
      ) : !filtrados.length ? (
        <Painel><Vazio titulo={termo ? `Nada encontrado para "${busca.trim()}"` : "Nenhum BO aqui"} acao={<button type="button" onClick={() => (setBusca(""), setFiltro("todos"))}>Limpar busca e filtro</button>} /></Painel>
      ) : (
        <div className="tabela-rolagem">
          <table className="clicavel">
            <thead><tr><th>BO</th><th>Cliente</th><th>Equipamento</th><th>Vendedor</th><th className="num">Valor</th><th>Etapa</th></tr></thead>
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
      {lido && <p className="dash-rodape mudo">Lido de {lido.nome} às {lido.hora} · só leitura: corrija na planilha e aqui atualiza sozinho</p>}

      {sel && (
        <Gaveta aberta titulo={sel.b.id} sub={[sel.s.cliente, sel.s.equipamentos, sel.s.vendedor].filter(Boolean).join(" · ")} fechar={() => setAberto(null)}>
          <span className={`selo ${tomEtapa(sel.e)}`}>{sel.e}</span>
          {sel.p.length > 0 && <ul className="bo-pendencias">{sel.p.map(t => <li key={t}><IconAlerta /> {t}</li>)}</ul>}
          <section className="bo-secao">
            <h3>Na planilha</h3>
            <div className="tabela-rolagem">
              <table>
                <thead><tr><th>Onde</th><th>Equipamento</th><th className="num">Qtd</th><th className="num">Valor</th><th>Status</th><th>Entrega</th></tr></thead>
                <tbody>{sel.b.itens.map(i => (
                  <tr key={i.aba + i.linha}><td>{i.aba}, linha {i.linha}</td><td>{i.equipamento}</td><td className="num">{i.quantidade}</td><td className="num">{real.format(i.valor)}</td><td>{i.status || <span className="mudo">sem status</span>}</td><td>{i.entrega ? dataBR(i.entrega) : ""}</td></tr>
                ))}</tbody>
              </table>
            </div>
            <p className="mudo pequeno">Para corrigir, abra a FATURAMENTO na aba e linha indicadas.</p>
          </section>
        </Gaveta>
      )}
    </div>
  )
}
