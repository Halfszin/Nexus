import { useEffect, useRef, useState } from "react"
import { api, type Ajustes } from "./lib/api"
import type { Catalogo, ListaLP } from "./lib/planilhas"
import { AVISO_DIAS, PRAZO_MAX, avisoDoDia, hojeSP, situacaoDe, textoSituacao, usarVendedores, type Emprestimo } from "./lib/rules"
import { CATALOGO, LP, usarPlanilhas } from "./lib/tango"
import PedidoPage from "./pages/Pedido"
import Emprestimos from "./pages/Emprestimos"
import Validador from "./pages/Validador"
import Configuracoes from "./pages/Configuracoes"
import Propostas from "./pages/Propostas"
import Dashboard from "./pages/Dashboard"
import BOs from "./pages/BOs"
import { sincronizar, type Registro } from "./lib/bos"
import { linhasDaPlanilha } from "./lib/dashboard"
import { lerAbas } from "./lib/xlsx"

const PAGINAS = ["validar", "emprestimos", "pedido", "configuracoes", "propostas", "dashboard", "bos"] as const
type Pagina = (typeof PAGINAS)[number]
const TITULOS: Record<Pagina, { nome: string; descricao: string; grupo?: string }> = {
  validar: { nome: "Validar pedido", descricao: "Confira o pedido pelas regras do manual, do template de pedido e da lista de preços", grupo: "Pedidos" },
  emprestimos: { nome: "Empréstimos", grupo: "Controle de equipamentos", descricao: `Prazo de até ${PRAZO_MAX} dias contado da emissão da nota · aviso ${AVISO_DIAS} dias antes de vencer` },
  pedido: { nome: "Novo pedido de venda", descricao: "Preenchimento do template de pedido (em desenvolvimento)" },
  propostas: { nome: "Nova proposta", grupo: "Propostas", descricao: "Proposta comercial em Word e PDF a partir do pedido do vendedor e do modelo do equipamento" },
  dashboard: { nome: "Dashboard", grupo: "Faturamento · em teste", descricao: "Números da planilha FATURAMENTO: faturamento, vendedores, equipamentos, status e entregas" },
  bos: { nome: "BOs", grupo: "Faturamento · em teste", descricao: "Cada BO com as linhas da planilha, a linha do tempo dos status, pagamentos e observações" },
  configuracoes: { nome: "Configurações", descricao: "Planilhas de referência, vendedores, pasta compartilhada, aparência e módulos" },
}
// "#/configuracoes/emprestimos": a parte depois da barra escolhe as seções (no Nexus, as de cada módulo)
const SECOES: Record<string, string[]> = { emprestimos: ["pasta"], pedidos: ["planilhas", "vendedores", "modulos"] }
const secoesDaHash = () => SECOES[location.hash.replace(/^#\/?/, "").split("/")[1] ?? ""]
const daHash = (): Pagina => {
  const h = location.hash.replace(/^#\/?/, "").split("/")[0]
  return (PAGINAS as readonly string[]).includes(h) ? (h as Pagina) : "emprestimos"
}

// dentro do Nexus (target/index.html?embutido): o menu é o do Nexus, e a atualização também
const EMBUTIDO = new URLSearchParams(location.search).has("embutido")

export default function App() {
  const [pagina, setPagina] = useState(daHash)
  const [hash, setHash] = useState(location.hash)
  const [emprestimos, setEmprestimos] = useState<Emprestimo[] | null>(null)
  const [erro, setErro] = useState("")
  const [ajustes, setAjustes] = useState<Ajustes>({})

  useEffect(() => {
    const f = () => (setPagina(daHash()), setHash(location.hash)) // a hash inteira: troca as seções de Configurações
    addEventListener("hashchange", f)
    return () => removeEventListener("hashchange", f)
  }, [])

  const [, setPlanilhas] = useState(0)
  useEffect(() => {
    api.ajustes().then(setAjustes, e => setErro(String(e.message ?? e)))
    // template de pedido e LP trocados em Configurações (senão valem os padrões do app)
    Promise.all([api.lerDados<Catalogo>("catalogo"), api.lerDados<ListaLP>("lp")]).then(
      ([catalogo, lp]) => (usarPlanilhas({ catalogo: catalogo ?? undefined, lp: lp ?? undefined }), setPlanilhas(n => n + 1)),
      e => setErro(`Não foi possível ler as planilhas de referência: ${e.message}`),
    )
  }, [])
  usarVendedores(ajustes.listaVendedores, ajustes.vendedores)
  // no Nexus, o tema é o do Nexus (ele manda pelo postMessage ao carregar e quando muda)
  const [temaNexus, setTemaNexus] = useState<"claro" | "escuro">("escuro")
  useEffect(() => {
    if (!EMBUTIDO) return
    const f = (e: MessageEvent) => e.source === parent && e.data?.tipo === "tema" && setTemaNexus(e.data.tema === "claro" ? "claro" : "escuro")
    addEventListener("message", f)
    return () => removeEventListener("message", f)
  }, [])
  const tema = EMBUTIDO ? temaNexus : ajustes.tema ?? "claro"
  useEffect(() => {
    document.documentElement.dataset.tema = tema
  }, [tema])

  useEffect(() => {
    api.lerEmprestimos().then(setEmprestimos, e => (setEmprestimos([]), setErro(String(e.message ?? e))))
  }, [])

  // sem barra de rolagem: marca no <body> se há conteúdo acima/abaixo (a faixa e a seta "role para ver mais" vêm do CSS)
  useEffect(() => {
    const ver = () => {
      const el = document.documentElement
      document.body.classList.toggle("mais-abaixo", el.scrollTop + innerHeight < el.scrollHeight - 4)
      document.body.classList.toggle("mais-acima", el.scrollTop > 4)
    }
    const ro = new ResizeObserver(ver)
    ro.observe(document.body)
    addEventListener("scroll", ver, { passive: true })
    addEventListener("resize", ver)
    return () => (ro.disconnect(), removeEventListener("scroll", ver), removeEventListener("resize", ver))
  }, [])

  // pasta compartilhada: o que os colegas gravaram aparece sozinho (a cada 30 s e quando a janela volta ao foco)
  useEffect(() => {
    const reler = () =>
      api.lerEmprestimos().then(
        l => setEmprestimos(atual => (JSON.stringify(atual) === JSON.stringify(l) ? atual : l)),
        () => {}, // sem acesso agora (pasta sincronizando): tenta de novo depois
      )
    const t = setInterval(reler, 30000)
    addEventListener("focus", reler)
    return () => (clearInterval(t), removeEventListener("focus", reler))
  }, [])

  // base de BOs: a cada minuto confere se a FATURAMENTO foi salva e leva as mudanças para a base (com a data de cada
  // mudança de status). Sem a planilha neste computador, não faz nada.
  const [bos, setBOs] = useState<Registro[] | null>(null)
  const [erroBOs, setErroBOs] = useState("")
  // sincronização e gravação da tela passam por esta fila, uma de cada vez: um pagamento salvo no meio de uma
  // sincronização não é sobrescrito por ela
  const fila = useRef<Promise<unknown>>(Promise.resolve())
  const naFila = <T,>(f: () => Promise<T>) => (fila.current = fila.current.then(f, f)) as Promise<T>
  const recomecar = useRef<() => Promise<void>>(async () => {})
  useEffect(() => {
    let mtime: number | undefined, vivo = true
    const sinc = () => naFila(async () => {
      try {
        const r = await api.faturamento(mtime)
        if (r.erro) return vivo && setErroBOs(r.erro)
        let lista = await api.lerBOs() // também traz o que outro computador gravou (pagamentos, observações)
        if (r.bytes) {
          const linhas = linhasDaPlanilha(lerAbas(r.bytes))
          // planilha sem as abas agora (no meio de uma gravação): não marca todos os BOs como "fora da planilha"
          if (!linhas?.length) return vivo && setErroBOs("A planilha FATURAMENTO está sem as abas PEDIDOS e 30,06 agora. Tento de novo em 1 minuto.")
          lista = sincronizar(lista, linhas, new Date().toISOString())
          await api.gravarBOs(lista)
          mtime = r.mtime
        }
        if (vivo) (setBOs(atual => (JSON.stringify(atual) === JSON.stringify(lista) ? atual : lista)), setErroBOs(""))
      } catch (e) {
        if (vivo) setErroBOs(`Não consegui atualizar a base de BOs agora (${(e as Error).message}). Tento de novo em 1 minuto.`)
      }
    })
    // apaga a base e relê a planilha na hora (mtime esquecido), com a fila parada enquanto isso
    recomecar.current = () => naFila(async () => { await api.limparBOs(); mtime = undefined; setBOs(null) }).then(sinc).then(() => {})
    sinc()
    const t = setInterval(sinc, 60000)
    return () => ((vivo = false), clearInterval(t))
  }, [])
  /** Grava o que é só do Nexus (pagamentos, observações) sobre a versão mais nova do BO. */
  const salvarBO = (id: string, mudanca: Pick<Registro, "pagamentos" | "obs">) => naFila(async () => {
    const atual = (await api.lerBOs()).find(r => r.id === id)
    if (!atual) throw new Error("Este BO não está mais na base.")
    const reg = { ...atual, ...mudanca, atualizadoEm: new Date().toISOString() }
    await api.gravarBOs([reg])
    setBOs(l => (l ?? []).map(x => (x.id === id ? reg : x)))
  })

  // notificação do Windows: faltam 5, 4, 3, 2, 1 dia(s) e no dia seguinte ao vencimento; uma vez por dia (regra em avisoDoDia)
  useEffect(() => {
    if (!emprestimos) return
    const avisar = () => {
      const hoje = hojeSP()
      for (const e of emprestimos) {
        if (e.devolvido) continue
        const aviso = avisoDoDia(situacaoDe(e, hoje))
        const chave = `aviso:${e.id}:${hoje}`
        if (!aviso || jaAvisado(chave)) continue
        new Notification(aviso.titulo, { body: `NF ${e.nf} · ${e.cliente}${e.modelo ? ` · ${e.modelo}` : ""}: ${aviso.texto}` })
        marcar(chave)
      }
    }
    avisar()
    const t = setInterval(avisar, 60 * 60 * 1000)
    return () => clearInterval(t)
  }, [emprestimos])

  const salvarEmprestimos = async (l: Emprestimo[]) => {
    setEmprestimos(l)
    try {
      await api.gravarEmprestimos(l)
      setErro("")
    } catch (e) {
      setErro(`Não foi possível salvar os empréstimos: ${(e as Error).message}`)
      throw e // a tela de empréstimos mostra que não salvou
    }
  }

  const salvarAjustes = async (patch: Partial<Ajustes>) => setAjustes(await api.salvarAjustes(patch))

  // criação de pedidos fica desligada até ser ativada em Configurações
  const atual = pagina === "pedido" && !ajustes.criarPedidos ? "emprestimos" : pagina
  const emAberto = (emprestimos ?? []).filter(e => !e.devolvido).length // selo do menu do Nexus: empréstimos não devolvidos

  // quadro "Hoje" do Início do Nexus: empréstimos em aberto vencidos ou nos últimos dias do prazo
  const hoje = hojeSP()
  const atencao = JSON.stringify((emprestimos ?? []).filter(e => !e.devolvido).map(e => ({ e, s: situacaoDe(e, hoje) }))
    .filter(({ s }) => s.status === "alerta" || s.status === "vencido").sort((a, b) => a.s.restam - b.s.restam)
    .map(({ e, s }) => ({ texto: [e.modelo, e.cliente, e.nf && `NF ${e.nf}`].filter(Boolean).join(" · "), situacao: textoSituacao(s), nivel: s.status === "vencido" ? "erro" : "aviso" })))

  // conta ao Nexus a página aberta, se "Novo pedido" está ligado, quantos empréstimos estão fora e os que pedem ação
  useEffect(() => {
    if (EMBUTIDO) parent.postMessage({ tipo: "target", pagina: atual, criarPedidos: !!ajustes.criarPedidos, emAberto, atencao: JSON.parse(atencao) }, "*")
  }, [atual, ajustes.criarPedidos, emAberto, atencao])

  const secoes = secoesDaHash()
  const titulo = atual === "propostas" && hash.includes("/config")
    ? { nome: "Configurações", grupo: "Propostas", descricao: "Pasta dos modelos, assinaturas dos vendedores, lista de preços e onde salvar" }
    : atual === "configuracoes" && secoes
    ? { nome: "Configurações", grupo: secoes.includes("pasta") ? "Empréstimos" : "Pedidos", descricao: secoes.includes("pasta") ? "Pasta onde a equipe guarda os empréstimos e as notas fiscais" : "Template de pedido, lista de preços, vendedores autorizados e criação de pedidos" }
    : TITULOS[atual]
  const versao = (v: string) => v.match(/\d+\.\d+/)?.[0] ?? v
  return (
    <div className={EMBUTIDO ? "app embutido" : "app"}>
      <div className="principal">
      <header className="topo">
        <div className="topo-pagina">
          {EMBUTIDO && titulo.grupo && <small className="sobretitulo">{titulo.grupo}</small>}
          <h1>{titulo.nome}</h1>
          <p>{titulo.descricao}</p>
        </div>
        <div className="topo-info">
          <span className="etiqueta" title={CATALOGO.versao}><i className="ponto" aria-hidden="true" /> Template {versao(CATALOGO.versao)}</span>
          <span className="etiqueta" title={`Lista de preços ${LP.versao}`}><i className="ponto" aria-hidden="true" /> LP {versao(LP.versao)}</span>
          <span className="data">{new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" }).format(new Date())}</span>
        </div>
      </header>
      {erro && <p className="aviso erro" role="alert">{erro}</p>}
      <span className="dica-rolar" aria-hidden="true">Role para ver mais ↓</span>
      <main className="conteudo">
        {/* fica montado (só escondido) para não perder os arquivos anexados ao trocar de página */}
        <div hidden={atual !== "validar"}><Validador /></div>
        {atual === "emprestimos" && <Emprestimos lista={emprestimos ?? []} carregando={!emprestimos} salvar={salvarEmprestimos} />}
        {atual === "pedido" && <PedidoPage preencher={!!ajustes.preencherTexto} />}
        {atual === "propostas" && <Propostas config={hash.includes("/config")} />}
        {atual === "dashboard" && <Dashboard />}
        {atual === "bos" && <BOs lista={bos} erro={erroBOs} salvar={salvarBO} recomecar={() => recomecar.current()} />}
        {atual === "configuracoes" && <Configuracoes key={hash} ajustes={ajustes} salvar={salvarAjustes} secoes={secoes} />}
      </main>
      </div>
    </div>
  )
}

function jaAvisado(k: string) {
  try {
    return localStorage.getItem(k) === "1"
  } catch {
    return false
  }
}
function marcar(k: string) {
  try {
    localStorage.setItem(k, "1")
  } catch {
    /* sem storage: avisa de novo na próxima hora, sem perder nada */
  }
}
