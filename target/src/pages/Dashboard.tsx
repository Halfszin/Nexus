import { useMemo, useState, type ReactNode } from "react"
import { api } from "../lib/api"
import { usePlanilha } from "../lib/usePlanilha"
import { FASES, MESES, cabecalho, colunasLidas, etapa, fase, filtrar, linhasDaAba, painelDe, pegaAba, somarDupla, type Dupla, type Entrega, type Fatia, type Filtro, type Linha } from "../lib/dashboard"
import { hojeSP } from "../lib/rules"
import { Esqueleto, Metricas, Painel, Vazio } from "../components/ui/base"
import { IconAlvo, IconAmpulheta, IconBaixar, IconBarras, IconCaminhao, IconCarrinho, IconGrafico, IconMonitor, IconPessoas, IconSetaBaixo, IconSetaCima, IconTrofeu } from "../components/ui/icons"

const real = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })
const curto = (v: number) =>
  v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : v >= 1e3 ? `R$ ${Math.round(v / 1e3).toLocaleString("pt-BR")} mil` : real.format(v)
// linhas da planilha, não BOs: um BO pode ter mais de uma linha (a contagem por BO fica em Faturamento → BOs)
const linhas = (n: number) => `${n} linha${n === 1 ? "" : "s"}`
const dataBR = (iso: string) => iso.split("-").reverse().join("/")
const quando = (d: number) => (d === 0 ? "hoje" : d === 1 ? "amanhã" : d > 0 ? `em ${d} dias` : d === -1 ? "ontem" : `há ${-d} dias`)
const titulo = (s: string) => s.charAt(0) + s.slice(1).toLowerCase()
const soma = (ls: Linha[]) => ls.reduce((s, l) => s + l.valor, 0)
const pct = (v: number, total: number) => (total ? Math.round((v / total) * 100) : 0)
const NOME_FASE: Record<(typeof FASES)[number] | "neutro", string> = { pedido: "Pedido", cadastro: "Cadastro", faturado: "Faturado", pago: "Pago", neutro: "Sem status / outros" }

/** Abre a tela BOs já filtrada (ou com um BO aberto). */
export function irParaBOs(p: Record<string, string | undefined>) {
  const q = new URLSearchParams(Object.entries(p).filter((e): e is [string, string] => !!e[1]))
  location.hash = `#/bos?${q}`
}

/** O período antes do escolhido (mês anterior, quarter anterior); o ano todo não tem com o que comparar (a 30,06 é de um ano só). */
function anterior(f: Filtro): Filtro | null {
  if (f.mes != null) return f.mes > 0 ? { ...f, mes: f.mes - 1 } : null
  if (f.quarter) { const q = Number(f.quarter.slice(1)); return q > 1 ? { ...f, quarter: `Q${q - 1}` } : null }
  return null
}

export default function Dashboard() {
  const { dados, erro, lido, teste } = usePlanilha(abas => {
    const fat = pegaAba(abas, "30,06"), ped = pegaAba(abas, "PEDIDOS")
    return {
      faturado: fat ? linhasDaAba(fat, "faturado") : [], aberto: ped ? linhasDaAba(ped, "aberto") : [],
      cab: { fat: fat ? cabecalho(fat) : null, ped: ped ? cabecalho(ped) : null },
    }
  })
  // quais abas entram nas contas: a 30,06 (faturados), a PEDIDOS (em andamento) ou as duas
  const [abas, setAbas] = useState<"tudo" | "faturado" | "aberto">("tudo")
  const usaFat = abas !== "aberto", usaPed = abas !== "faturado"
  const [f, setF] = useState<Filtro>({})
  const [escala, setEscala] = useState<"mes" | "quarter">("mes")
  const [aviso, setAviso] = useState("")
  const muda = (p: Partial<Filtro>) => setF(atual => ({ ...atual, ...p }))
  const alterna = <K extends keyof Filtro>(k: K, v: Filtro[K]) => setF(atual => ({ ...atual, [k]: atual[k] === v ? undefined : v }))

  // opções dos filtros: de todas as linhas (não somem quando outro filtro está ligado)
  const opcoes = useMemo(() => {
    const todas = dados ? [...dados.faturado, ...dados.aberto] : []
    const lista = (c: (l: Linha) => string) => [...new Set(todas.map(c).filter(Boolean))].sort()
    return { vendedores: lista(l => l.vendedor), equipamentos: lista(l => l.equipamento) }
  }, [dados])
  const p = useMemo(() => (dados ? painelDe(usaFat ? filtrar(dados.faturado, f) : [], usaPed ? filtrar(dados.aberto, f) : [], hojeSP()) : null), [dados, f, usaFat, usaPed])
  // meses e quarters mostram o ano inteiro (só com vendedor/equipamento), para dar para clicar em outro período
  const ano = useMemo(() => (dados ? painelDe(usaFat ? filtrar(dados.faturado, { vendedor: f.vendedor, equipamento: f.equipamento }) : [], [], hojeSP()) : null), [dados, f.vendedor, f.equipamento, usaFat])
  if (!dados || !p || !ano) return erro ? <p className="aviso erro" role="alert">{erro}</p> : <Painel><div style={{ padding: 16 }}><Esqueleto /></div></Painel>

  const comFiltro = { vendedor: f.vendedor, equipamento: f.equipamento }
  const periodo = f.mes != null ? titulo(MESES[f.mes]) : f.quarter ?? "Ano todo"
  const fat = soma(p.faturado), ticket = p.faturado.length ? fat / p.faturado.length : 0
  const fAnt = anterior(f), ant = fAnt ? filtrar(dados.faturado, fAnt) : null
  const mesHoje = Number(hojeSP().slice(5, 7)) - 1
  const doMes = (m: number) => filtrar(dados.faturado, { ...comFiltro, mes: m })
  const serie = MESES.map((_, i) => soma(doMes(i))).slice(0, Math.max(ano.porMes.length, mesHoje + 1))
  const tickets = MESES.map((_, i) => { const ls = doMes(i); return ls.length ? soma(ls) / ls.length : 0 }).slice(0, serie.length)
  const ativo = !!(f.quarter || f.mes != null || f.vendedor || f.equipamento)
  const total = fat + soma(p.aberto)

  const exportar = async () => {
    const ls = [...p.faturado, ...p.aberto]
    const r = await api.exportarExcel({
      nome: `Faturamento - ${periodo}`, aba: "Faturamento",
      colunas: ["BO", "Aba", "Cliente", "Equipamento", "Vendedor", "Status", "Etapa", "Valor (R$)", "Mês", "Quarter", "Previsão de entrega"],
      linhas: ls.map(l => [l.bo, l.aba === "faturado" ? "30,06" : "PEDIDOS", l.cliente, l.equipamento, l.vendedor, l.status, etapa(l.status), l.valor,
        l.mes != null ? titulo(MESES[l.mes]) : undefined, l.quarter || undefined, l.entrega ? dataBR(l.entrega) : undefined]),
    }).catch((e: Error) => ({ erro: e.message, caminho: undefined }))
    setAviso(r.erro ? `Não foi possível exportar: ${r.erro}` : r.caminho ? `${linhas(ls.length)} exportada(s) para ${r.caminho}` : "")
  }

  return (
    <div className="dash">
      {erro && <p className="aviso alerta" role="status">{erro}</p>}
      {teste && <p className="aviso alerta" role="status">Modo teste: mostrando a cópia <b>FATURAMENTO - TESTE NEXUS</b> (troque em Faturamento → Configurações).</p>}
      {aviso && <p className="aviso ok" role="status">{aviso} <button type="button" className="link" onClick={() => setAviso("")}>Fechar</button></p>}

      <div className="dash-filtros" role="group" aria-label="Filtros do dashboard">
        <span className="dash-rotulo">Abas</span>
        <div className="segmentos" role="group" aria-label="Quais abas somar">
          {([["tudo", "As duas", "30,06 (faturados) e PEDIDOS (em andamento)"], ["faturado", "30,06", "Só a aba 30,06: os faturados"], ["aberto", "PEDIDOS", "Só a aba PEDIDOS: os em andamento"]] as const).map(([id, nome, dica]) => (
            <button key={id} type="button" title={dica} aria-pressed={abas === id} onClick={() => setAbas(id)}>{nome}</button>
          ))}
        </div>
        <label className="dash-select" title={usaFat ? "" : "A aba PEDIDOS não tem MÊS nem QUARTER"}><span>Período</span>
          <select disabled={!usaFat} value={f.mes != null ? `m${f.mes}` : f.quarter ?? ""} onChange={e => { const v = e.target.value; muda(v.startsWith("m") ? { mes: Number(v.slice(1)), quarter: undefined } : { quarter: v || undefined, mes: undefined }) }}>
            <option value="">Ano todo</option>
            <optgroup label="Quarter">{["Q1", "Q2", "Q3", "Q4"].map(q => <option key={q} value={q}>{q}</option>)}</optgroup>
            <optgroup label="Mês">{MESES.map((m, i) => <option key={m} value={`m${i}`}>{titulo(m)}</option>)}</optgroup>
          </select>
        </label>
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
        <span className="empurra" />
        <button type="button" onClick={() => irParaBOs({ filtro: "todos", ...comFiltro })}>Ver BOs</button>
        <button type="button" className="primario" onClick={exportar}><IconBaixar /> Exportar</button>
      </div>

      <Fonte dados={dados} usaFat={usaFat} usaPed={usaPed} />

      <Metricas itens={[
        ...(usaFat ? [
          { rotulo: `Faturado · ${periodo}`, valor: curto(fat), icone: <IconCarrinho />, cor: "azul", onClick: () => irParaBOs({ filtro: "faturados", ...comFiltro }),
            extra: <Rodape delta={ant && <Variacao de={soma(ant)} para={fat} rotulo={f.mes != null ? "vs. mês anterior" : "vs. quarter anterior"} />} texto={!ant ? `${linhas(p.faturado.length)} na 30,06` : undefined} serie={serie} /> },
          { rotulo: `Mês atual · ${titulo(MESES[mesHoje])}`, valor: curto(serie[mesHoje] ?? 0), icone: <IconBarras />, cor: "roxo", onClick: () => setF(a => ({ ...a, quarter: undefined, mes: mesHoje })),
            extra: <Rodape delta={mesHoje > 0 && <Variacao de={serie[mesHoje - 1] ?? 0} para={serie[mesHoje] ?? 0} rotulo="vs. mês anterior" />} serie={serie} destaque={mesHoje} /> },
        ] : []),
        ...(usaPed ? [
          { rotulo: "Em andamento", valor: curto(soma(p.aberto)), icone: <IconAmpulheta />, cor: "laranja", onClick: () => irParaBOs({ filtro: "andamento", ...comFiltro }),
            extra: <Rodape texto={`${linhas(p.aberto.length)} na PEDIDOS${usaFat ? ` · ${pct(soma(p.aberto), total)}% do valor total` : ""}`} /> },
        ] : []),
        ...(usaFat ? [
          { rotulo: "Ticket médio", valor: curto(ticket), icone: <IconTrofeu />, cor: "verde",
            extra: <Rodape delta={ant && ant.length > 0 && <Variacao de={soma(ant) / ant.length} para={ticket} rotulo={f.mes != null ? "vs. mês anterior" : "vs. quarter anterior"} />} texto={!ant ? "por linha faturada" : undefined} serie={tickets} /> },
        ] : [
          { rotulo: "Ticket médio em andamento", valor: curto(p.aberto.length ? soma(p.aberto) / p.aberto.length : 0), icone: <IconTrofeu />, cor: "verde", extra: <Rodape texto="por linha da PEDIDOS" /> },
          { rotulo: "Sem status", valor: p.aberto.filter(l => !l.status.trim()).length, icone: <IconBarras />, cor: "roxo", onClick: () => irParaBOs({ filtro: "andamento", etapa: "Sem status", ...comFiltro }),
            extra: <Rodape texto="linhas da PEDIDOS sem STATUS" /> },
          { rotulo: "Entregas em 7 dias", valor: p.proximas.filter(e => e.dias <= 7).length, icone: <IconCaminhao />, cor: "azul",
            extra: <Rodape texto={p.passaram.length ? `${p.passaram.length} com a previsão já passada` : "pela PREVISÃO DE ENTREGA"} /> },
        ]),
      ]} />

      <div className="dash-linha dash-2-1">
        <Painel titulo={<Titulo icone={<IconGrafico />} sub="Aba 30,06 · clique numa barra para filtrar">Evolução do faturamento</Titulo>}
          extra={<div className="segmentos" role="group" aria-label="Agrupar por">
            <button type="button" aria-pressed={escala === "mes"} onClick={() => setEscala("mes")}>Mensal</button>
            <button type="button" aria-pressed={escala === "quarter"} onClick={() => setEscala("quarter")}>Trimestral</button>
          </div>}>
          <div className="dash-corpo">
            {!usaFat ? <Vazio titulo="Só a 30,06 tem mês">A aba PEDIDOS não tem as colunas MÊS e QUARTER, então a evolução só aparece com a 30,06 escolhida.</Vazio> : escala === "mes"
              ? <Colunas itens={ano.porMes.map(m => ({ ...m, nome: titulo(m.nome) }))} selecionado={f.mes} escolher={i => setF(a => ({ ...a, quarter: undefined, mes: a.mes === i ? undefined : i }))} rotuloAnt="mês anterior" />
              : <Colunas itens={ano.porQuarter} selecionado={f.quarter && f.mes == null ? Number(f.quarter.slice(1)) - 1 : undefined} escolher={i => setF(a => ({ ...a, mes: undefined, quarter: a.quarter === `Q${i + 1}` && a.mes == null ? undefined : `Q${i + 1}` }))} rotuloAnt="quarter anterior" />}
            {usaFat && <Tabela itens={(escala === "mes" ? ano.porMes.map(m => ({ ...m, nome: titulo(m.nome) })) : ano.porQuarter)} coluna={escala === "mes" ? "Mês" : "Quarter"} />}
          </div>
        </Painel>
        <Painel titulo={<Titulo icone={<IconAlvo />} sub={`${usaFat && usaPed ? "As duas abas" : usaFat ? "Aba 30,06" : "Aba PEDIDOS"}, pelo STATUS`}>Situação</Titulo>}>
          <div className="dash-corpo"><Situacao funil={p.funil} total={total} soPedidos={!usaFat} abrir={fs => irParaBOs({ filtro: "todos", fase: fs, ...comFiltro })} /></div>
        </Painel>
      </div>

      <div className="dash-linha dash-3">
        <Painel titulo={<Titulo icone={<IconPessoas />}>Por vendedor</Titulo>}>
          <div className="dash-corpo"><Ranking itens={somarDupla(p.faturado, p.aberto, l => l.vendedor)} coluna="Vendedor" selecionado={f.vendedor} escolher={v => alterna("vendedor", v)} avatar series={[usaFat, usaPed]} /></div>
        </Painel>
        <Painel titulo={<Titulo icone={<IconMonitor />}>Por equipamento</Titulo>}>
          <div className="dash-corpo"><Ranking itens={somarDupla(p.faturado, p.aberto, l => l.equipamento)} coluna="Equipamento" selecionado={f.equipamento} escolher={v => alterna("equipamento", v)} series={[usaFat, usaPed]} /></div>
        </Painel>
        <Painel titulo={<Titulo icone={<IconCaminhao />} sub="PREVISÃO DE ENTREGA · clique para abrir o BO">Entregas</Titulo>}>
          <div className="dash-corpo">
            {!p.proximas.length && !p.passaram.length
              ? <Vazio titulo="Nenhuma previsão de entrega">{ativo ? "Nada com estes filtros." : "O motor preenche a PREVISÃO DE ENTREGA a partir dos e-mails do seda.run e das respostas ao agendamento."}</Vazio>
              : <Entregas itens={[...p.passaram.slice(0, 3), ...p.proximas].slice(0, 6)} resto={p.proximas.length + Math.min(p.passaram.length, 3) - 6} />}
          </div>
        </Painel>
      </div>
      {lido && <p className="dash-rodape mudo">Lido de {lido.nome} às {lido.hora} · atualiza sozinho quando a planilha é salva</p>}
    </div>
  )
}

const Titulo = ({ icone, sub, children }: { icone: ReactNode; sub?: string; children: ReactNode }) => (
  <span className="dash-titulo"><span className="dash-titulo-icone">{icone}</span><span>{children}{sub && <small>{sub}</small>}</span></span>
)

/** Variação contra o período anterior: seta e cor de bom/ruim, sempre com o texto (nunca só a cor). */
function Variacao({ de, para, rotulo }: { de: number; para: number; rotulo: string }) {
  if (!de) return <span className="variacao">sem base {rotulo.replace("vs.", "no")}</span>
  const v = ((para - de) / de) * 100, sobe = v >= 0
  return <span className={`variacao ${sobe ? "sobe" : "desce"}`}>{sobe ? <IconSetaCima /> : <IconSetaBaixo />}{sobe ? "+" : ""}{v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% <small>{rotulo}</small></span>
}

function Rodape({ delta, texto, serie, destaque }: { delta?: ReactNode; texto?: string; serie?: number[]; destaque?: number }) {
  return (
    <span className="metrica-rodape">
      <span>{delta || null}{texto && <span className="mudo-claro">{texto}</span>}</span>
      {serie && serie.length > 1 && <Faisca serie={serie} destaque={destaque} />}
    </span>
  )
}

/** Mini gráfico de linha do cartão (mês a mês); o valor exato está no gráfico de evolução e na tabela. */
function Faisca({ serie, destaque }: { serie: number[]; destaque?: number }) {
  const max = Math.max(...serie, 1), w = 110, h = 34
  const pts = serie.map((v, i) => [(i / (serie.length - 1)) * w, h - 3 - (v / max) * (h - 6)])
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
  const ponto = destaque != null ? pts[destaque] : pts[pts.length - 1]
  return (
    <svg className="faisca" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={`${d} L${w},${h} L0,${h} Z`} className="faisca-area" />
      <path d={d} className="faisca-linha" />
      {ponto && <line x1={ponto[0]} x2={ponto[0]} y1={ponto[1]} y2={h} className="faisca-linha marca" />}
    </svg>
  )
}

/** Colunas verticais (só faturado, uma cor): clique filtra; valor e variação no balão ao passar o mouse ou focar. */
function Colunas({ itens, selecionado, escolher, rotuloAnt }: { itens: Fatia[]; selecionado?: number; escolher: (i: number) => void; rotuloAnt: string }) {
  const max = Math.max(...itens.map(i => i.valor), 1)
  return (
    <div className={selecionado != null ? "colunas com-escolha" : "colunas"} role="group" aria-label="Faturamento por período">
      <div className="colunas-eixo" aria-hidden="true"><span>{curto(max)}</span><span>{curto(max / 2)}</span><span>0</span></div>
      <div className="colunas-area">
        {itens.map((i, k) => (
          <button key={i.nome} type="button" className="coluna" aria-pressed={selecionado === k} aria-label={`${i.nome}: ${real.format(i.valor)}, ${linhas(i.n)}`} onClick={() => escolher(k)}>
            <span className="coluna-barra" style={{ height: `${(i.valor / max) * 100}%` }} />
            <span className="dica"><b>{i.nome}</b>{real.format(i.valor)} · {linhas(i.n)}{k > 0 && <><br /><Variacao de={itens[k - 1].valor} para={i.valor} rotulo={`vs. ${rotuloAnt}`} /></>}</span>
            <small>{i.nome.slice(0, 3)}</small>
          </button>
        ))}
      </div>
    </div>
  )
}

/** Rosca por fase (pedido → pago, cinza = sem status), em valor; no meio, quanto do total já foi faturado ou pago. */
function Situacao({ funil, total, abrir, soPedidos }: { funil: Fatia[]; total: number; abrir: (fase: string) => void; soPedidos?: boolean }) {
  if (!funil.length) return <Vazio titulo="Nada com estes filtros" />
  const partes = ([...FASES, "neutro"] as const).map(fs => {
    const ls = funil.filter(e => fase(e.nome) === fs)
    return { fs, valor: ls.reduce((s, e) => s + e.valor, 0), n: ls.reduce((s, e) => s + e.n, 0), etapas: ls.map(e => e.nome) }
  }).filter(x => x.n)
  const soma = partes.reduce((s, x) => s + x.valor, 0) || 1
  const feito = partes.filter(x => x.fs === "faturado" || x.fs === "pago").reduce((s, x) => s + x.valor, 0)
  const r = 52, c = 2 * Math.PI * r, folga = partes.length > 1 ? 3 : 0
  let ini = 0
  return (
    <>
      <div className="rosca">
        <svg viewBox="0 0 140 140" role="img" aria-label={`${pct(feito, total || soma)}% do valor já faturado ou pago`}>
          <circle cx="70" cy="70" r={r} className="rosca-trilho" />
          {partes.map(x => {
            const len = (x.valor / soma) * c, el = (
              <circle key={x.fs} cx="70" cy="70" r={r} className={`rosca-parte traco-${x.fs}`} strokeDasharray={`${Math.max(len - folga, 0.01)} ${c}`} strokeDashoffset={-ini} transform="rotate(-90 70 70)">
                <title>{NOME_FASE[x.fs]}: {real.format(x.valor)} · {linhas(x.n)}</title>
              </circle>)
            ini += len
            return el
          })}
        </svg>
        <div className="rosca-centro">{soPedidos
          ? <><b>{partes.reduce((s, x) => s + x.n, 0)}</b><small>linhas em andamento</small></>
          : <><b>{pct(feito, soma)}%</b><small>faturado ou pago</small></>}</div>
      </div>
      <ul className="rosca-legenda">
        {partes.map(x => (
          <li key={x.fs}>
            <button type="button" title={`${x.etapas.join(", ")} · ver os BOs`} onClick={() => abrir(x.fs)}>
              <i className={`sw fase-${x.fs}`} aria-hidden="true" /><span>{NOME_FASE[x.fs]}</span>
              <span className="num">{curto(x.valor)}</span><small className="num">{pct(x.valor, soma)}%</small>
            </button>
          </li>
        ))}
      </ul>
      <Tabela itens={funil} coluna="Etapa" />
    </>
  )
}

const iniciais = (s: string) => s.replace(/[()]/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join("").toUpperCase() || "?"

/** Os 5 maiores (o resto em "Ver todos"), barra com faturado (azul) e em andamento (laranja) emendados. Clique filtra. */
function Ranking({ itens, coluna, selecionado, escolher, avatar, series }: { itens: Dupla[]; coluna: string; selecionado?: string; escolher: (nome: string) => void; avatar?: boolean; series: [boolean, boolean] }) {
  const [todos, setTodos] = useState(false)
  if (!itens.length) return <Vazio titulo="Nada com estes filtros" />
  const lista = todos ? itens : itens.slice(0, 5)
  const max = Math.max(...itens.map(i => i.faturado + i.aberto), 1)
  const total = itens.reduce((s, i) => s + i.faturado + i.aberto, 0)
  return (
    <>
      {series[0] && series[1] && <span className="legenda"><span><i className="sw fat" />Faturado</span><span><i className="sw and" />Em andamento</span></span>}
      <ol className="ranking numerado">
        {lista.map((i, k) => (
          <li key={i.nome}>
            <button type="button" aria-pressed={selecionado === i.nome} title={`${i.nome}: faturado ${real.format(i.faturado)} · em andamento ${real.format(i.aberto)} · ${linhas(i.n)}`} onClick={() => escolher(i.nome)}>
              <span className="ranking-pos">{k + 1}</span>
              <span className="ranking-nome">{avatar && <span className="avatar" aria-hidden="true">{iniciais(i.nome)}</span>}{i.nome}</span>
              <span className="ranking-valor">{curto(i.faturado + i.aberto)}</span>
              <span className="ranking-trilho">
                {i.faturado > 0 && <span className="fat" style={{ width: `${(i.faturado / max) * 100}%` }} />}
                {i.aberto > 0 && <span className="and" style={{ width: `${(i.aberto / max) * 100}%` }} />}
              </span>
              <small className="ranking-pct">{pct(i.faturado + i.aberto, total)}%</small>
            </button>
          </li>
        ))}
      </ol>
      {itens.length > 5 && <button type="button" className="link ver-todos" onClick={() => setTodos(!todos)}>{todos ? "Ver só os 5 maiores" : `Ver todos (${itens.length})`}</button>}
      <Tabela itens={itens.map(i => ({ nome: i.nome, valor: i.faturado + i.aberto, n: i.n, faturado: i.faturado, aberto: i.aberto }))} coluna={coluna} dupla />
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

/** Lista no estilo "vendas recentes": as que já passaram (até 3) e as próximas, com a situação em selo. */
function Entregas({ itens, resto }: { itens: Entrega[]; resto: number }) {
  return (
    <>
      <ul className="entregas-lista">
        {itens.map(e => (
          <li key={e.bo + e.data}>
            <button type="button" onClick={() => irParaBOs({ filtro: "todos", bo: e.bo })} title="Abrir o BO">
              <span className={`entrega-ponto ${e.dias < 0 ? "passou" : e.dias <= 2 ? "perto" : ""}`} aria-hidden="true" />
              <span className="entrega-txt"><b>{e.cliente || e.bo}</b><small>{[e.equipamento, e.vendedor, e.bo].filter(Boolean).join(" · ")}</small></span>
              <span className="entrega-quando"><small>{dataBR(e.data).slice(0, 5)}</small>
                <span className={`selo ${e.dias < 0 ? "aviso" : e.dias <= 2 ? "ok" : "neutro"}`}>{e.dias < 0 ? `previsão passou ${quando(e.dias)}` : quando(e.dias)}</span></span>
            </button>
          </li>
        ))}
      </ul>
      {resto > 0 && <p className="mudo pequeno">e mais {resto} nos próximos dias</p>}
    </>
  )
}

// sem elas o Dashboard funciona: o QUARTER sai do MÊS e a previsão de entrega só preenche a lista de entregas
const OPCIONAIS = ["QUARTER", "PREVISÃO DE ENTREGA"]
/** O que o Dashboard leu de cada aba: linhas com BO, valor somado, linhas sem VALOR e as colunas achadas no cabeçalho. */
function Fonte({ dados, usaFat, usaPed }: { dados: { faturado: Linha[]; aberto: Linha[]; cab: { fat: string[] | null; ped: string[] | null } }; usaFat: boolean; usaPed: boolean }) {
  const abas = [
    { nome: "30,06", papel: "faturados", usa: usaFat, ls: dados.faturado, cab: dados.cab.fat },
    { nome: "PEDIDOS", papel: "em andamento", usa: usaPed, ls: dados.aberto, cab: dados.cab.ped },
  ]
  return (
    <details className="painel dash-fonte">
      <summary>De onde vêm estes números · {abas.filter(a => a.usa).map(a => a.nome).join(" + ")}</summary>
      <div className="dash-corpo">
        <p className="mudo pequeno">Cada linha com BO na coluna BO conta uma vez (um BO em duas linhas conta duas). Linhas sem BO são ignoradas. Os filtros de vendedor e equipamento valem para as duas abas; o período só para a 30,06.</p>
        <div className="tabela-rolagem">
          <table>
            <thead><tr><th>Aba</th><th>Nas contas</th><th className="num">Linhas com BO</th><th className="num">Valor somado</th><th className="num">Sem VALOR</th><th>Colunas lidas</th></tr></thead>
            <tbody>{abas.map(a => (
              <tr key={a.nome}>
                <td><b>{a.nome}</b><div className="mudo pequeno">{a.papel}</div></td>
                <td>{a.usa ? <span className="selo ok">sim</span> : <span className="selo neutro">não</span>}</td>
                <td className="num">{a.cab ? a.ls.length : "—"}</td>
                <td className="num">{a.cab ? real.format(soma(a.ls)) : "—"}</td>
                <td className="num">{a.cab ? a.ls.filter(l => !l.valor).length : "—"}</td>
                <td>{!a.cab ? <span className="selo erro">aba não encontrada</span> : (
                  <span className="colunas-lidas">{colunasLidas(a.cab).filter(c => c.achou || !(a.nome === "PEDIDOS" && /M[ÊE]S|QUARTER/.test(c.nome))).map(c =>
                    <span key={c.nome} className={`selo ${c.achou ? "neutro" : OPCIONAIS.includes(c.nome) ? "neutro apagado" : "aviso"}`} title={c.achou ? "Coluna encontrada" : OPCIONAIS.includes(c.nome) ? "Não tem nesta aba (opcional)" : "Coluna não encontrada no cabeçalho (linha 1)"}>{c.achou ? "" : OPCIONAIS.includes(c.nome) ? "sem " : "falta "}{c.nome}</span>)}</span>
                )}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </details>
  )
}
