import { useMemo, useState } from "react"
import { usePlanilha } from "../lib/usePlanilha"
import { MESES, fase, filtrar, linhasDaAba, painelDe, pegaAba, somarDupla, type Dupla, type Entrega, type Fatia, type Filtro, type Linha } from "../lib/dashboard"
import { hojeSP } from "../lib/rules"
import { Esqueleto, Filtros, Metricas, Painel, Vazio } from "../components/ui/base"

const real = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })
const curto = (v: number) =>
  v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : v >= 1e3 ? `R$ ${Math.round(v / 1e3).toLocaleString("pt-BR")} mil` : real.format(v)
// linhas da planilha, não BOs: um BO pode ter mais de uma linha (a contagem por BO fica em Faturamento → BOs)
const linhas = (n: number) => `${n} linha${n === 1 ? "" : "s"}`
const dataBR = (iso: string) => iso.split("-").reverse().join("/")
const quando = (d: number) => (d === 0 ? "hoje" : d === 1 ? "amanhã" : d > 0 ? `em ${d} dias` : d === -1 ? "ontem" : `há ${-d} dias`)
const titulo = (s: string) => s.charAt(0) + s.slice(1).toLowerCase()
const soma = (ls: Linha[]) => ls.reduce((s, l) => s + l.valor, 0)

/** Abre a tela BOs já filtrada (ou com um BO aberto). */
export function irParaBOs(p: Record<string, string | undefined>) {
  const q = new URLSearchParams(Object.entries(p).filter((e): e is [string, string] => !!e[1]))
  location.hash = `#/bos?${q}`
}

export default function Dashboard() {
  const { dados, erro, lido, teste } = usePlanilha(abas => {
    const fat = pegaAba(abas, "30,06"), ped = pegaAba(abas, "PEDIDOS")
    return { faturado: fat ? linhasDaAba(fat, "faturado") : [], aberto: ped ? linhasDaAba(ped, "aberto") : [] }
  })
  const [f, setF] = useState<Filtro>({})
  const muda = (p: Partial<Filtro>) => setF(atual => ({ ...atual, ...p }))
  const alterna = <K extends keyof Filtro>(k: K, v: Filtro[K]) => setF(atual => ({ ...atual, [k]: atual[k] === v ? undefined : v }))

  // opções dos filtros: de todas as linhas (não somem quando outro filtro está ligado)
  const opcoes = useMemo(() => {
    const todas = dados ? [...dados.faturado, ...dados.aberto] : []
    const lista = (c: (l: Linha) => string) => [...new Set(todas.map(c).filter(Boolean))].sort()
    return { vendedores: lista(l => l.vendedor), equipamentos: lista(l => l.equipamento) }
  }, [dados])
  const p = useMemo(() => (dados ? painelDe(filtrar(dados.faturado, f), filtrar(dados.aberto, f), hojeSP()) : null), [dados, f])
  // meses e quarters mostram o ano inteiro (só com vendedor/equipamento), para dar para clicar em outro período
  const ano = useMemo(() => (dados ? painelDe(filtrar(dados.faturado, { vendedor: f.vendedor, equipamento: f.equipamento }), [], hojeSP()) : null), [dados, f.vendedor, f.equipamento])
  if (!dados || !p || !ano) return erro ? <p className="aviso erro" role="alert">{erro}</p> : <Painel><div style={{ padding: 16 }}><Esqueleto /></div></Painel>

  const fat = soma(p.faturado)
  const semana = p.proximas.filter(e => e.dias <= 7).length
  const ativo = !!(f.quarter || f.mes != null || f.vendedor || f.equipamento)
  const comFiltro = { vendedor: f.vendedor, equipamento: f.equipamento }
  const periodo = f.mes != null ? titulo(MESES[f.mes]) : f.quarter ?? "Ano todo"
  return (
    <div className="dash">
      {erro && <p className="aviso alerta" role="status">{erro}</p>}
      {teste && <p className="aviso alerta" role="status">Modo teste: mostrando a cópia <b>FATURAMENTO - TESTE NEXUS</b> (troque em Faturamento → Configurações).</p>}

      <div className="dash-filtros" role="group" aria-label="Filtros do dashboard">
        <Filtros rotulo="Período" valor={f.mes != null ? "mes" : f.quarter ?? "ano"} onChange={v => (v === "mes" ? null : muda({ quarter: v === "ano" ? undefined : v, mes: undefined }))} opcoes={[
          { id: "ano", nome: "Ano todo", n: dados.faturado.length },
          ...["Q1", "Q2", "Q3", "Q4"].map(q => ({ id: q, nome: q, n: dados.faturado.filter(l => l.quarter === q).length })),
          ...(f.mes != null ? [{ id: "mes", nome: titulo(MESES[f.mes]), n: dados.faturado.filter(l => l.mes === f.mes).length }] : []),
        ]} />
        <label className="dash-select"><span>Vendedor</span>
          <select value={f.vendedor ?? ""} onChange={e => muda({ vendedor: e.target.value || undefined })}>
            <option value="">Todos</option>{opcoes.vendedores.map(v => <option key={v}>{v}</option>)}
          </select>
        </label>
        <label className="dash-select"><span>Equipamento</span>
          <select value={f.equipamento ?? ""} onChange={e => muda({ equipamento: e.target.value || undefined })}>
            <option value="">Todos</option>{opcoes.equipamentos.map(v => <option key={v}>{v}</option>)}
          </select>
        </label>
        {ativo && <button type="button" className="fantasma" onClick={() => setF({})}>Limpar filtros</button>}
        <button type="button" className="link empurra" onClick={() => irParaBOs({ filtro: "todos", ...comFiltro })}>Ver estes BOs →</button>
      </div>

      <Metricas itens={[
        { rotulo: `Faturado · ${periodo}`, valor: curto(fat), detalhe: `${linhas(p.faturado.length)} na 30,06 · ver BOs →`, cor: "serie-fat", onClick: () => irParaBOs({ filtro: "faturados", ...comFiltro }) },
        { rotulo: "Em andamento", valor: curto(soma(p.aberto)), detalhe: `${linhas(p.aberto.length)} na PEDIDOS · ver BOs →`, cor: "serie-and", onClick: () => irParaBOs({ filtro: "andamento", ...comFiltro }) },
        { rotulo: "Ticket médio", valor: curto(p.faturado.length ? fat / p.faturado.length : 0), detalhe: "por linha faturada" },
        { rotulo: "Entregas em 7 dias", valor: semana, detalhe: p.passaram.length ? `${p.passaram.length} com a previsão já passada` : "pela PREVISÃO DE ENTREGA", onClick: () => document.getElementById("dash-entregas")?.scrollIntoView({ behavior: "smooth" }) },
      ]} />

      <div className="dash-grade">
        <Painel titulo="Faturamento por mês" extra={<small className="mudo">clique num mês ou quarter para filtrar</small>} className="dash-largo">
          <div className="dash-corpo">
            <div className="dash-quarters">
              {ano.porQuarter.map(q => (
                <button key={q.nome} type="button" aria-pressed={f.quarter === q.nome && f.mes == null} onClick={() => setF(a => ({ ...a, mes: undefined, quarter: a.quarter === q.nome && a.mes == null ? undefined : q.nome }))}>
                  <small>{q.nome}</small><b>{curto(q.valor)}</b><span>{linhas(q.n)}</span>
                </button>
              ))}
            </div>
            <Colunas itens={ano.porMes.map(m => ({ ...m, nome: titulo(m.nome) }))} selecionado={f.mes} escolher={i => setF(a => ({ ...a, quarter: undefined, mes: a.mes === i ? undefined : i }))} />
            <Tabela itens={ano.porMes.map(m => ({ ...m, nome: titulo(m.nome) }))} coluna="Mês" />
          </div>
        </Painel>

        <Painel titulo="Por vendedor" extra={<Legenda />}>
          <div className="dash-corpo"><Ranking itens={somarDupla(p.faturado, p.aberto, l => l.vendedor)} coluna="Vendedor" selecionado={f.vendedor} escolher={v => alterna("vendedor", v)} /></div>
        </Painel>
        <Painel titulo="Por equipamento" extra={<Legenda />}>
          <div className="dash-corpo"><Ranking itens={somarDupla(p.faturado, p.aberto, l => l.equipamento)} coluna="Equipamento" selecionado={f.equipamento} escolher={v => alterna("equipamento", v)} /></div>
        </Painel>

        <Painel titulo="Funil de status" extra={<small className="mudo">clique para ver os BOs da etapa</small>}>
          <div className="dash-corpo"><Funil itens={p.funil} abrir={etapa => irParaBOs({ filtro: "todos", etapa, ...comFiltro })} /></div>
        </Painel>
        <Painel titulo="Entregas previstas" extra={<small className="mudo">clique para abrir o BO</small>} className="dash-entregas">
          <div className="dash-corpo" id="dash-entregas">
            {!p.proximas.length && !p.passaram.length
              ? <Vazio titulo="Nenhuma previsão de entrega">{ativo ? "Nada com estes filtros." : "O motor preenche a PREVISÃO DE ENTREGA a partir dos e-mails do seda.run e das respostas ao agendamento."}</Vazio>
              : <>
                <Entregas titulo="Próximas" itens={p.proximas.slice(0, 8)} resto={p.proximas.length - 8} />
                {p.passaram.length > 0 && <Entregas titulo="A previsão já passou (últimos 30 dias)" itens={p.passaram.slice(0, 8)} resto={p.passaram.length - 8} passou />}
              </>}
          </div>
        </Painel>
      </div>
      {lido && <p className="dash-rodape mudo">Lido de {lido.nome} às {lido.hora} · atualiza sozinho quando a planilha é salva</p>}
    </div>
  )
}

const Legenda = () => (
  <span className="legenda" aria-hidden="true"><span><i className="sw fat" />Faturado</span><span><i className="sw and" />Em andamento</span></span>
)

/** Colunas verticais (só faturado, uma cor): clique filtra o mês; valor no balão ao passar o mouse ou focar. */
function Colunas({ itens, selecionado, escolher }: { itens: Fatia[]; selecionado?: number; escolher: (i: number) => void }) {
  const max = Math.max(...itens.map(i => i.valor), 1)
  return (
    <div className={selecionado != null ? "colunas com-escolha" : "colunas"} role="group" aria-label="Faturamento por mês">
      <div className="colunas-eixo" aria-hidden="true"><span>{curto(max)}</span><span>{curto(max / 2)}</span><span>0</span></div>
      <div className="colunas-area">
        {itens.map((i, k) => (
          <button key={i.nome} type="button" className="coluna" aria-pressed={selecionado === k} aria-label={`${i.nome}: ${real.format(i.valor)}, ${linhas(i.n)}`} onClick={() => escolher(k)}>
            <span className="coluna-barra" style={{ height: `${(i.valor / max) * 100}%` }} />
            <span className="dica"><b>{i.nome}</b>{real.format(i.valor)}<br />{linhas(i.n)}</span>
            <small>{i.nome.slice(0, 3)}</small>
          </button>
        ))}
      </div>
    </div>
  )
}

/** Barras deitadas com faturado (azul) e em andamento (laranja) emendados; os 8 maiores, o resto em texto. Clique filtra. */
function Ranking({ itens, coluna, selecionado, escolher }: { itens: Dupla[]; coluna: string; selecionado?: string; escolher: (nome: string) => void }) {
  if (!itens.length) return <Vazio titulo="Nada com estes filtros" />
  const lista = itens.length <= 9 ? itens : itens.slice(0, 8)
  const resto = itens.slice(lista.length)
  const max = Math.max(...lista.map(i => i.faturado + i.aberto), 1)
  return (
    <>
      <ul className="ranking">
        {lista.map(i => (
          <li key={i.nome}>
            <button type="button" aria-pressed={selecionado === i.nome} title={`${i.nome}: faturado ${real.format(i.faturado)} · em andamento ${real.format(i.aberto)} · ${linhas(i.n)}`} onClick={() => escolher(i.nome)}>
              <span className="ranking-nome">{i.nome}</span>
              <span className="ranking-trilho">
                {i.faturado > 0 && <span className="fat" style={{ width: `${(i.faturado / max) * 100}%` }} />}
                {i.aberto > 0 && <span className="and" style={{ width: `${(i.aberto / max) * 100}%` }} />}
              </span>
              <span className="ranking-valor">{curto(i.faturado + i.aberto)} <small>· {i.n}</small></span>
            </button>
          </li>
        ))}
      </ul>
      {resto.length > 0 && <p className="mudo ranking-resto">+ {resto.length} outros: {curto(resto.reduce((t, x) => t + x.faturado + x.aberto, 0))} (todos na tabela)</p>}
      <Tabela itens={itens.map(i => ({ nome: i.nome, valor: i.faturado + i.aberto, n: i.n, faturado: i.faturado, aberto: i.aberto }))} coluna={coluna} dupla />
    </>
  )
}

/** Funil: uma barra por etapa, na cor da fase (mais escura quanto mais adiantada). Clique abre os BOs da etapa. */
function Funil({ itens, abrir }: { itens: Fatia[]; abrir: (etapa: string) => void }) {
  if (!itens.length) return <Vazio titulo="Nada com estes filtros" />
  const max = Math.max(...itens.map(i => i.valor), 1)
  return (
    <>
      <ul className="ranking">
        {itens.map(i => (
          <li key={i.nome}>
            <button type="button" title={`${i.nome}: ${real.format(i.valor)} · ${linhas(i.n)} · ver os BOs`} onClick={() => abrir(i.nome)}>
              <span className="ranking-nome"><i className={`sw fase-${fase(i.nome)}`} aria-hidden="true" />{i.nome}</span>
              <span className="ranking-trilho"><span className={`fase-${fase(i.nome)}`} style={{ width: `${(i.valor / max) * 100}%` }} /></span>
              <span className="ranking-valor">{curto(i.valor)} <small>· {i.n}</small></span>
            </button>
          </li>
        ))}
      </ul>
      <Tabela itens={itens} coluna="Etapa" />
    </>
  )
}

function Tabela({ itens, coluna, dupla }: { itens: (Fatia & { faturado?: number; aberto?: number })[]; coluna: string; dupla?: boolean }) {
  return (
    <details className="dash-tabela">
      <summary>Ver em tabela</summary>
      <div className="tabela-rolagem">
        <table>
          <thead><tr><th>{coluna}</th>{dupla && <><th className="num">Faturado</th><th className="num">Em andamento</th></>}<th className="num">Total</th><th className="num">Linhas</th></tr></thead>
          <tbody>{itens.map(i => <tr key={i.nome}><td>{i.nome}</td>{dupla && <><td className="num">{real.format(i.faturado ?? 0)}</td><td className="num">{real.format(i.aberto ?? 0)}</td></>}<td className="num">{real.format(i.valor)}</td><td className="num">{i.n}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
  )
}

function Entregas({ titulo, itens, resto, passou }: { titulo: string; itens: Entrega[]; resto: number; passou?: boolean }) {
  return (
    <div className="entregas">
      <h3>{titulo}</h3>
      {!itens.length ? <p className="mudo">Nenhuma.</p> : (
        <ul>
          {itens.map(e => (
            <li key={e.bo + e.data}>
              <button type="button" onClick={() => irParaBOs({ filtro: "todos", bo: e.bo })} title="Abrir o BO">
                <span className={passou ? "entrega-data passou" : e.dias <= 2 ? "entrega-data perto" : "entrega-data"}><b>{dataBR(e.data).slice(0, 5)}</b><small>{quando(e.dias)}</small></span>
                <span className="entrega-txt"><b>{e.cliente || e.bo}</b><small>{[e.equipamento, e.vendedor, e.bo].filter(Boolean).join(" · ")}</small></span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {resto > 0 && <p className="mudo">e mais {resto}</p>}
    </div>
  )
}
