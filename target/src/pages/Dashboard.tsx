import { useEffect, useMemo, useRef, useState } from "react"
import { api } from "../lib/api"
import { montarPainel, somarPor, type Entrega, type Fatia, type Linha, type Painel as Dados } from "../lib/dashboard"
import { lerAbas } from "../lib/xlsx"
import { hojeSP } from "../lib/rules"
import { Esqueleto, Filtros, Metricas, Painel, Vazio } from "../components/ui/base"

const real = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })
const curto = (v: number) =>
  v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : v >= 1e3 ? `R$ ${Math.round(v / 1e3).toLocaleString("pt-BR")} mil` : real.format(v)
// linhas da planilha, não BOs: um BO pode ter mais de uma linha (a contagem por BO fica em Faturamento → BOs)
const bos = (n: number) => `${n} linha${n === 1 ? "" : "s"}`
const dataBR = (iso: string) => iso.split("-").reverse().join("/")
const quando = (d: number) => (d === 0 ? "hoje" : d === 1 ? "amanhã" : d > 0 ? `em ${d} dias` : d === -1 ? "ontem" : `há ${-d} dias`)
const titulo = (s: string) => s.charAt(0) + s.slice(1).toLowerCase()

type Base = "faturado" | "aberto" | "tudo"

export default function Dashboard() {
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState("")
  const [lido, setLido] = useState<{ nome: string; hora: string } | null>(null)
  const [base, setBase] = useState<Base>("faturado")
  const mtime = useRef<number | undefined>(undefined)

  // relê a cada 30 s, mas só baixa e refaz as contas quando a planilha foi gravada de novo (motor ou Excel)
  useEffect(() => {
    let vivo = true
    const ler = async (forcar = false) => {
      try {
        const r = await api.faturamento(forcar ? undefined : mtime.current)
        if (!vivo) return
        if (r.erro) return setErro(r.erro)
        setErro("")
        if (!r.bytes) return
        setDados(montarPainel(lerAbas(r.bytes), hojeSP()))
        mtime.current = r.mtime
        setLido({ nome: r.nome ?? "", hora: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) })
      } catch (e) {
        // planilha no meio de uma gravação (OneDrive/Excel): fica com o que já estava na tela e tenta de novo
        if (vivo) setErro(`Não consegui ler a planilha agora (${(e as Error).message}). Tento de novo em 30 segundos.`)
      }
    }
    ler()
    const t = setInterval(ler, 30000)
    const foco = () => ler()
    addEventListener("focus", foco)
    return () => ((vivo = false), clearInterval(t), removeEventListener("focus", foco))
  }, [])

  const linhas = useMemo<Linha[]>(() => (!dados ? [] : base === "faturado" ? dados.faturado : base === "aberto" ? dados.aberto : [...dados.aberto, ...dados.faturado]), [dados, base])
  if (!dados) return erro ? <p className="aviso erro" role="alert">{erro}</p> : <Painel><div style={{ padding: 16 }}><Esqueleto /></div></Painel>

  const soma = (ls: Linha[]) => ls.reduce((s, l) => s + l.valor, 0)
  const fat = soma(dados.faturado)
  const semana = dados.proximas.filter(e => e.dias <= 7).length
  return (
    <div className="dash">
      {erro && <p className="aviso alerta" role="status">{erro}</p>}
      <Metricas itens={[
        { rotulo: "Faturado", valor: curto(fat), detalhe: `${bos(dados.faturado.length)} na aba 30,06` },
        { rotulo: "Em andamento", valor: curto(soma(dados.aberto)), detalhe: `${bos(dados.aberto.length)} na aba PEDIDOS` },
        { rotulo: "Ticket médio", valor: curto(dados.faturado.length ? fat / dados.faturado.length : 0), detalhe: "por linha faturada" },
        { rotulo: "Entregas em 7 dias", valor: semana, detalhe: dados.passaram.length ? `${dados.passaram.length} com a previsão já passada` : "pela PREVISÃO DE ENTREGA" },
      ]} />

      <div className="dash-grade">
        <Painel titulo="Faturamento por mês" extra={<small className="mudo">aba 30,06, pela coluna MÊS</small>} className="dash-largo">
          <div className="dash-corpo">
            <div className="dash-quarters">
              {dados.porQuarter.map(q => <div key={q.nome}><small>{q.nome}</small><b>{curto(q.valor)}</b><span>{bos(q.n)}</span></div>)}
            </div>
            <Colunas itens={dados.porMes.map(m => ({ ...m, nome: titulo(m.nome) }))} />
            <Tabela itens={dados.porMes.map(m => ({ ...m, nome: titulo(m.nome) }))} coluna="Mês" />
          </div>
        </Painel>

        <div className="dash-filtro dash-largo">
          <span className="mudo">Vendedor, equipamento:</span>
          <Filtros rotulo="Quais linhas somar" valor={base} onChange={setBase} opcoes={[
            { id: "faturado", nome: "Faturados", n: dados.faturado.length },
            { id: "aberto", nome: "Em andamento", n: dados.aberto.length },
            { id: "tudo", nome: "Todos", n: dados.faturado.length + dados.aberto.length },
          ]} />
        </div>
        <Painel titulo="Por vendedor"><div className="dash-corpo"><Ranking itens={somarPor(linhas, l => l.vendedor)} coluna="Vendedor" /></div></Painel>
        <Painel titulo="Por equipamento"><div className="dash-corpo"><Ranking itens={somarPor(linhas, l => l.equipamento)} coluna="Equipamento" /></div></Painel>

        <Painel titulo="Funil de status" extra={<small className="mudo">as duas abas, pela coluna STATUS</small>}>
          <div className="dash-corpo"><Ranking itens={dados.funil} coluna="Etapa" manterOrdem /></div>
        </Painel>
        <Painel titulo="Entregas previstas" extra={<small className="mudo">coluna PREVISÃO DE ENTREGA</small>}>
          <div className="dash-corpo">
            {!dados.proximas.length && !dados.passaram.length
              ? <Vazio titulo="Nenhuma previsão de entrega na planilha">O motor preenche a PREVISÃO DE ENTREGA a partir dos e-mails do seda.run e das respostas ao agendamento.</Vazio>
              : <>
                <Entregas titulo="Próximas" itens={dados.proximas.slice(0, 8)} resto={dados.proximas.length - 8} />
                {dados.passaram.length > 0 && <Entregas titulo="A previsão já passou (últimos 30 dias)" itens={dados.passaram.slice(0, 8)} resto={dados.passaram.length - 8} passou />}
              </>}
          </div>
        </Painel>
      </div>
      {lido && <p className="dash-rodape mudo">Lido de {lido.nome} às {lido.hora} · atualiza sozinho quando a planilha é salva</p>}
    </div>
  )
}

/** Colunas verticais (uma série, sem legenda): valor no balão ao passar o mouse ou focar. */
function Colunas({ itens }: { itens: Fatia[] }) {
  const max = Math.max(...itens.map(i => i.valor), 1)
  return (
    <div className="colunas" role="list" aria-label="Faturamento por mês">
      <div className="colunas-eixo" aria-hidden="true"><span>{curto(max)}</span><span>{curto(max / 2)}</span><span>0</span></div>
      <div className="colunas-area">
        {itens.map(i => (
          <div key={i.nome} className="coluna" role="listitem" tabIndex={0} aria-label={`${i.nome}: ${real.format(i.valor)}, ${bos(i.n)}`}>
            <span className="coluna-barra" style={{ height: `${(i.valor / max) * 100}%` }} />
            <span className="dica"><b>{i.nome}</b>{real.format(i.valor)}<br />{bos(i.n)}</span>
            <small>{i.nome.slice(0, 3)}</small>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Barras deitadas com nome e valor; os 8 maiores em barra e o resto só em texto (somado, uma barra dele distorce a escala). */
function Ranking({ itens, coluna, manterOrdem }: { itens: Fatia[]; coluna: string; manterOrdem?: boolean }) {
  if (!itens.length) return <Vazio titulo="Nada para somar aqui" />
  const lista = manterOrdem || itens.length <= 9 ? itens : itens.slice(0, 8)
  const resto = itens.slice(lista.length)
  const max = Math.max(...lista.map(i => i.valor), 1)
  return (
    <>
      <ul className="ranking">
        {lista.map(i => (
          <li key={i.nome} title={`${i.nome}: ${real.format(i.valor)} · ${bos(i.n)}`}>
            <span className="ranking-nome">{i.nome}</span>
            <span className="ranking-trilho"><span style={{ width: `${(i.valor / max) * 100}%` }} /></span>
            <span className="ranking-valor">{curto(i.valor)} <small>· {i.n}</small></span>
          </li>
        ))}
      </ul>
      {resto.length > 0 && <p className="mudo ranking-resto">+ {resto.length} outros: {curto(resto.reduce((t, f) => t + f.valor, 0))} · {bos(resto.reduce((t, f) => t + f.n, 0))} (todos na tabela)</p>}
      <Tabela itens={itens} coluna={coluna} />
    </>
  )
}

function Tabela({ itens, coluna }: { itens: Fatia[]; coluna: string }) {
  return (
    <details className="dash-tabela">
      <summary>Ver em tabela</summary>
      <div className="tabela-rolagem">
        <table>
          <thead><tr><th>{coluna}</th><th className="num">Valor</th><th className="num">BOs</th></tr></thead>
          <tbody>{itens.map(i => <tr key={i.nome}><td>{i.nome}</td><td className="num">{real.format(i.valor)}</td><td className="num">{i.n}</td></tr>)}</tbody>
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
              <span className={passou ? "entrega-data passou" : e.dias <= 2 ? "entrega-data perto" : "entrega-data"}><b>{dataBR(e.data).slice(0, 5)}</b><small>{quando(e.dias)}</small></span>
              <span className="entrega-txt"><b>{e.cliente || e.bo}</b><small>{[e.equipamento, e.vendedor, e.bo].filter(Boolean).join(" · ")}</small></span>
            </li>
          ))}
        </ul>
      )}
      {resto > 0 && <p className="mudo">e mais {resto}</p>}
    </div>
  )
}
