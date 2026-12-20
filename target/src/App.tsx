import { useEffect, useState } from "react"
import { api, type Ajustes } from "./lib/api"
import { catalogoDoTemplate, lpDaPlanilha, type Catalogo, type ListaLP } from "./lib/planilhas"
import { lerAbas } from "./lib/xlsx"
import { AVISO_DIAS, PRAZO_MAX, avisoDoDia, hojeSP, situacaoDe, textoSituacao, usarEscola, usarVendedores, vendedores, type Emprestimo } from "./lib/rules"
import { CATALOGO, LP, MODELOS, usarPlanilhas } from "./lib/tango"
import { usarAprovador } from "./lib/ficha"
import PedidoPage from "./pages/Pedido"
import Emprestimos from "./pages/Emprestimos"
import Validador from "./pages/Validador"
import Configuracoes from "./pages/Configuracoes"
import FaturamentoConfig from "./pages/FaturamentoConfig"
import FaturamentoExportar from "./pages/FaturamentoExportar"
import Propostas from "./pages/Propostas"
import Dashboard from "./pages/Dashboard"
import BOs from "./pages/BOs"

const PAGINAS = ["validar", "emprestimos", "pedido", "configuracoes", "propostas", "dashboard", "bos"] as const
type Pagina = (typeof PAGINAS)[number]
const TITULOS: Record<Pagina, { nome: string; descricao: string; grupo?: string }> = {
  validar: { nome: "Validar pedido", descricao: "Confira o pedido pelas regras do manual, do template de pedido e da lista de preços", grupo: "Pedidos" },
  emprestimos: { nome: "Empréstimos", grupo: "Controle de equipamentos", descricao: `Prazo de até ${PRAZO_MAX} dias contado da emissão da nota · aviso ${AVISO_DIAS} dias antes de vencer` },
  pedido: { nome: "Novo pedido de venda", descricao: "Preenchimento do template de pedido (em desenvolvimento)" },
  propostas: { nome: "Nova proposta", grupo: "Propostas", descricao: "Proposta comercial em Word e PDF a partir do pedido do vendedor e do modelo do equipamento" },
  dashboard: { nome: "Dashboard", grupo: "Faturamento · em teste", descricao: "Números da planilha FATURAMENTO: faturamento, vendedores, equipamentos, status e entregas" },
  bos: { nome: "BOs", grupo: "Faturamento · em teste", descricao: "Os BOs da FATURAMENTO: inserir, corrigir e mover para a 30,06 direto na planilha, e o que vale conferir" },
  configuracoes: { nome: "Configurações", descricao: "Planilhas de referência, vendedores, pasta compartilhada, aparência e módulos" },
}
// "#/configuracoes/emprestimos": a parte depois da barra escolhe as seções (no Nexus, as de cada módulo)
const SECOES: Record<string, string[]> = { emprestimos: ["pasta"], pedidos: ["planilhas", "vendedores", "modulos"] }
const secoesDaHash = () => SECOES[location.hash.replace(/^#\/?/, "").split("/")[1] ?? ""]
const daHash = (): Pagina => {
  const h = location.hash.replace(/^#\/?/, "").split(/[/?]/)[0] // "#/bos?etapa=…": filtros vindos do Dashboard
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
    // template de pedido e LP carregados em Configurações (o app não vem com nenhum)
    // sem a leitura salva: lê da planilha que já foi escolhida (template e LP na pasta da equipe), se houver
    const daPlanilha = async <T,>(tipo: "template" | "lp", ler: (abas: ReturnType<typeof lerAbas>) => T | undefined) => {
      const p = await api.planilhaConfigurada(tipo).catch(() => null)
      const r = p ? ler(lerAbas(p.bytes)) : undefined
      if (r) await api.gravarDados(tipo === "lp" ? "lp" : "catalogo", r).catch(() => {})
      return r
    }
    Promise.all([api.lerDados<Catalogo>("catalogo"), api.lerDados<ListaLP>("lp")]).then(async ([catalogo, lp]) => {
      const c = catalogo ?? (await daPlanilha("template", a => catalogoDoTemplate(a).catalogo ?? undefined))
      const l = lp ?? (await daPlanilha("lp", a => lpDaPlanilha(a).lp ?? undefined))
      usarPlanilhas({ catalogo: c ?? undefined, lp: l ?? undefined }), setPlanilhas(n => n + 1)
    },
      e => setErro(`Não foi possível ler as planilhas de referência: ${e.message}`),
    )
  }, [])
  usarVendedores(ajustes.listaVendedores, ajustes.vendedores)
  usarEscola(ajustes.escola)
  usarAprovador(ajustes.aprovador)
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
    if (EMBUTIDO) parent.postMessage({ tipo: "target", pagina: atual === "dashboard" && hash.includes("/config") ? "dashboard/config" : atual === "dashboard" && hash.includes("/exportar") ? "dashboard/exportar" : atual, criarPedidos: !!ajustes.criarPedidos, emAberto, atencao: JSON.parse(atencao) }, "*")
  }, [atual, ajustes.criarPedidos, emAberto, atencao, atual === "dashboard" && hash.includes("/config"), atual === "dashboard" && hash.includes("/exportar")])

  const secoes = secoesDaHash()
  const titulo = atual === "dashboard" && hash.includes("/exportar")
    ? { nome: "Exportar", grupo: "Faturamento · em teste", descricao: "Todas as linhas da FATURAMENTO para o Excel, com a comissão paga de cada BO" }
    : atual === "dashboard" && hash.includes("/config")
    ? { nome: "Configurações", grupo: "Faturamento · em teste", descricao: "Qual é a planilha FATURAMENTO e se a tela BOs grava nela ou numa cópia de teste" }
    : atual === "propostas" && hash.includes("/config")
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
          <span className="etiqueta" title={CATALOGO.versao}><i className="ponto" aria-hidden="true" /> Template {CATALOGO.versao ? versao(CATALOGO.versao) : "não carregado"}</span>
          <span className="etiqueta" title={`Lista de preços ${LP.versao}`}><i className="ponto" aria-hidden="true" /> LP {LP.versao ? versao(LP.versao) : "não carregada"}</span>
          <span className="data">{new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" }).format(new Date())}</span>
        </div>
      </header>
      {erro && <p className="aviso erro" role="alert">{erro}</p>}
      {/* o Nexus não vem com template, LP nem vendedores: cada equipe carrega os seus */}
      {(atual === "pedido" || atual === "validar") && (!MODELOS.length || !LP.versao || !vendedores().length) && (
        <p className="aviso">
          Falta carregar {[!MODELOS.length && "o template de pedido", !LP.versao && "a lista de preços (LP)", !vendedores().length && "os vendedores autorizados"].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " e $1")}. Faça isso em <a href="#configuracoes/pedidos">Configurações</a>.
        </p>
      )}
      <span className="dica-rolar" aria-hidden="true">Role para ver mais ↓</span>
      <main className="conteudo">
        {/* fica montado (só escondido) para não perder os arquivos anexados ao trocar de página */}
        <div hidden={atual !== "validar"}><Validador /></div>
        {atual === "emprestimos" && <Emprestimos lista={emprestimos ?? []} carregando={!emprestimos} salvar={salvarEmprestimos} />}
        {atual === "pedido" && <PedidoPage preencher={!!ajustes.preencherTexto} />}
        {atual === "propostas" && <Propostas config={hash.includes("/config")} />}
        {atual === "dashboard" && (hash.includes("/config") ? <FaturamentoConfig /> : hash.includes("/exportar") ? <FaturamentoExportar /> : <Dashboard />)}
        {atual === "bos" && <BOs key={hash} />}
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
