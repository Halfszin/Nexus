import { useEffect, useState } from "react"
import { FloatingDock } from "./components/ui/floating-dock"
import FloatingDockDemo from "./components/floating-dock-demo"
import logo from "./assets/logo.svg"
import { IconCalendarTime, IconFileCheck, IconFileInvoice, IconHome, IconSettings } from "./components/ui/icons"
import { api, type Ajustes } from "./lib/api"
import type { Catalogo, ListaLP } from "./lib/planilhas"
import { AVISO_DIAS, PRAZO_MAX, avisoDoDia, hojeSP, situacaoDe, usarVendedores, type Emprestimo } from "./lib/rules"
import { CATALOGO, LP, usarPlanilhas } from "./lib/tango"
import Painel from "./pages/Painel"
import PedidoPage from "./pages/Pedido"
import Emprestimos from "./pages/Emprestimos"
import Validador from "./pages/Validador"
import Configuracoes from "./pages/Configuracoes"
import Propostas from "./pages/Propostas"

const PAGINAS = ["painel", "validar", "emprestimos", "pedido", "configuracoes", "propostas"] as const
type Pagina = (typeof PAGINAS)[number]
const TITULOS: Record<Pagina, { nome: string; descricao: string; grupo?: string }> = {
  validar: { nome: "Validar pedido", descricao: "Confira o pedido pelas regras do manual, do template de pedido e da lista de preços", grupo: "Pedidos" },
  painel: { nome: "Empréstimos", descricao: "Empréstimos que precisam de ação e a situação dos equipamentos emprestados", grupo: "Painel" },
  emprestimos: { nome: "Empréstimos", grupo: "Controle de equipamentos", descricao: `Prazo de até ${PRAZO_MAX} dias contado da emissão da nota · aviso ${AVISO_DIAS} dias antes de vencer` },
  pedido: { nome: "Novo pedido de venda", descricao: "Preenchimento do template de pedido (em desenvolvimento)" },
  propostas: { nome: "Nova proposta", grupo: "Propostas", descricao: "Proposta comercial em Word e PDF a partir do pedido do vendedor e do modelo do equipamento" },
  configuracoes: { nome: "Configurações", descricao: "Planilhas de referência, vendedores, pasta compartilhada, aparência e módulos" },
}
// "#/configuracoes/emprestimos": a parte depois da barra escolhe as seções (no Nexus, as de cada módulo)
const SECOES: Record<string, string[]> = { emprestimos: ["pasta"], pedidos: ["planilhas", "vendedores", "modulos"] }
const secoesDaHash = () => SECOES[location.hash.replace(/^#\/?/, "").split("/")[1] ?? ""]
const daHash = (): Pagina | "floating-dock" => {
  const h = location.hash.replace(/^#\/?/, "").split("/")[0]
  return h === "floating-dock" ? h : (PAGINAS as readonly string[]).includes(h) ? (h as Pagina) : "painel"
}

// dentro do Nexus (target/index.html?embutido): o menu é o do Nexus, e a atualização também
const EMBUTIDO = new URLSearchParams(location.search).has("embutido")

export default function App() {
  const [pagina, setPagina] = useState(daHash)
  const [hash, setHash] = useState(location.hash)
  const [emprestimos, setEmprestimos] = useState<Emprestimo[] | null>(null)
  const [erro, setErro] = useState("")
  const [ajustes, setAjustes] = useState<Ajustes>({})
  const [foco, setFoco] = useState<string | null>(null) // empréstimo aberto a partir do Painel
  const [novaVersao, setNovaVersao] = useState("") // atualização já baixada, instala ao fechar ou em "Reiniciar agora"
  useEffect(() => {
    try {
      Promise.resolve(api.aoAtualizar(i => setNovaVersao(i.versao))).catch(() => {})
    } catch {
      /* fora do app instalado: sem atualização automática */
    }
  }, [])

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
  // no Nexus o Painel foi juntado aos Empréstimos (indicadores no topo da mesma tela)
  const atual = EMBUTIDO && pagina === "painel" ? "emprestimos" : (pagina === "pedido" && !ajustes.criarPedidos) || pagina === "floating-dock" ? "painel" : pagina

  const ir = (p: Pagina) => () => (location.hash = `/${p}`)
  const emAberto = (emprestimos ?? []).filter(e => !e.devolvido).length // badge do menu: empréstimos não devolvidos
  const itens = [
    { title: "Painel", icon: <IconHome />, onClick: ir("painel"), active: atual === "painel" },
    { title: "Empréstimos", icon: <IconCalendarTime />, onClick: ir("emprestimos"), active: atual === "emprestimos", badge: emAberto || undefined },
    { title: "Validar pedido", icon: <IconFileCheck />, onClick: ir("validar"), active: atual === "validar" },
    ...(ajustes.criarPedidos ? [{ title: "Novo pedido", icon: <IconFileInvoice />, onClick: ir("pedido"), active: atual === "pedido" }] : []),
    { title: "Configurações", icon: <IconSettings />, onClick: ir("configuracoes"), active: atual === "configuracoes" },
  ]

  // conta ao menu do Nexus a página aberta, se "Novo pedido" está ligado e quantos empréstimos estão fora
  useEffect(() => {
    if (EMBUTIDO) parent.postMessage({ tipo: "target", pagina: atual, criarPedidos: !!ajustes.criarPedidos, emAberto }, "*")
  }, [atual, ajustes.criarPedidos, emAberto])
  if (pagina === "floating-dock") return <FloatingDockDemo />

  const secoes = secoesDaHash()
  const titulo = atual === "propostas" && hash.includes("/config")
    ? { nome: "Configurações", grupo: "Propostas", descricao: "Pasta dos modelos, assinaturas dos vendedores, lista de preços e onde salvar" }
    : atual === "configuracoes" && secoes
    ? { nome: "Configurações", grupo: secoes.includes("pasta") ? "Empréstimos" : "Pedidos", descricao: secoes.includes("pasta") ? "Pasta onde a equipe guarda os empréstimos e as notas fiscais" : "Template de pedido, lista de preços, vendedores autorizados e criação de pedidos" }
    : TITULOS[atual]
  const versao = (v: string) => v.match(/\d+\.\d+/)?.[0] ?? v
  return (
    <div className={EMBUTIDO ? "app embutido" : "app"}>
      {/* barra lateral: marca no topo e o menu (Floating Dock) no meio, de ponta a ponta da altura */}
      {!EMBUTIDO && <aside className="lateral">
        <div className="lateral-marca" title="TARGET · Pedidos e empréstimos">
          <img src={logo} alt="" />
          <strong>TARGET</strong>
        </div>
        <FloatingDock items={itens} theme={tema === "escuro" ? "dark" : "light"} vertical label="Menu do TARGET" desktopClassName="dock-lateral" mobileClassName="dock-fixa-mobile" />
        <span className="lateral-rodape" title={`${CATALOGO.versao} · LP ${LP.versao}`}>v{versao(CATALOGO.versao)}</span>
      </aside>}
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
      {novaVersao && !EMBUTIDO && (
        <div className="atualizacao" role="status">
          <span>Versão {novaVersao} do TARGET pronta. Ela é instalada ao fechar o app.</span>
          <button type="button" className="primario" onClick={() => api.atualizarAgora()}>Reiniciar agora</button>
          <button type="button" className="fantasma" onClick={() => setNovaVersao("")}>Depois</button>
        </div>
      )}
      <span className="dica-rolar" aria-hidden="true">Role para ver mais ↓</span>
      <main className="conteudo">
        {/* fica montado (só escondido) para não perder os arquivos anexados ao trocar de página */}
        <div hidden={atual !== "validar"}><Validador /></div>
        {atual === "painel" && <Painel emprestimos={emprestimos ?? []} carregando={!emprestimos} salvar={salvarEmprestimos} abrir={id => (setFoco(id), (location.hash = "/emprestimos"))} />}
        {atual === "emprestimos" && <Emprestimos lista={emprestimos ?? []} carregando={!emprestimos} salvar={salvarEmprestimos} foco={foco} limparFoco={() => setFoco(null)} />}
        {atual === "pedido" && <PedidoPage preencher={!!ajustes.preencherTexto} />}
        {atual === "propostas" && <Propostas config={hash.includes("/config")} />}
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
