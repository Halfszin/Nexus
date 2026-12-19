// Componentes de apresentação reutilizados pelas telas (sem regra de negócio).
import { useEffect, useRef, type ReactNode } from "react"
import { IconX } from "./icons"

/** Faixa compacta de indicadores. */
export function Metricas({ itens }: { itens: { rotulo: string; valor: number | string; detalhe?: string; tom?: "ok" | "alerta" | "erro"; onClick?: () => void; icone?: ReactNode; cor?: string; extra?: ReactNode }[] }) {
  // com ícone e cor (azul, roxo, verde, laranja): cartões separados, como no painel de empréstimos
  const cartoes = itens.some(m => m.icone)
  return (
    <div className={cartoes ? "metricas cartoes" : "metricas"}>
      {itens.map(m => {
        const texto = (<><small>{m.rotulo}</small><b className={m.tom}>{m.valor}</b>{m.detalhe && <span>{m.detalhe}</span>}{m.extra}</>)
        const corpo = m.icone ? <><span className="metrica-icone">{m.icone}</span><span className="metrica-texto">{texto}</span></> : texto
        const classe = ["metrica", m.cor].filter(Boolean).join(" ")
        return m.onClick
          ? <button key={m.rotulo} type="button" className={classe} onClick={m.onClick}>{corpo}</button>
          : <div key={m.rotulo} className={classe}>{corpo}</div>
      })}
    </div>
  )
}

/** Superfície com cabeçalho opcional. */
export function Painel({ titulo, extra, children, className }: { titulo?: ReactNode; extra?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={["painel", className].filter(Boolean).join(" ")}>
      {(titulo || extra) && <header className="painel-topo"><h2>{titulo}</h2>{extra}</header>}
      {children}
    </section>
  )
}

/** Estado vazio: ícone, título, explicação curta e a ação principal. */
export function Vazio({ icone, titulo, children, acao }: { icone?: ReactNode; titulo: string; children?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="vazio">
      {icone && <span className="vazio-icone">{icone}</span>}
      <b>{titulo}</b>
      {children && <p>{children}</p>}
      {acao}
    </div>
  )
}

/** Linhas de carregamento. */
export const Esqueleto = ({ linhas = 4 }: { linhas?: number }) => (
  <div className="esqueleto" aria-hidden="true">{Array.from({ length: linhas }, (_, i) => <span key={i} style={{ width: `${[72, 100, 86, 58][i % 4]}%` }} />)}</div>
)

/** Chips de filtro com contagem (um selecionado). */
export function Filtros<T extends string>({ opcoes, valor, onChange, rotulo }: { opcoes: { id: T; nome: string; n: number }[]; valor: T; onChange: (v: T) => void; rotulo: string }) {
  return (
    <div className="filtros" role="radiogroup" aria-label={rotulo}>
      {opcoes.map(o => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === valor} className="chip" onClick={() => onChange(o.id)}>
          {o.nome} <span>{o.n}</span>
        </button>
      ))}
    </div>
  )
}

/** Painel lateral (modal): Esc fecha, foco vai para dentro e volta ao fechar. */
export function Gaveta({ titulo, sub, aberta, fechar, children, rodape }: { titulo: ReactNode; sub?: ReactNode; aberta: boolean; fechar: () => void; children: ReactNode; rodape?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!aberta) return
    const antes = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>("input, select, textarea, button:not(.gaveta-fechar)")?.focus()
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar()
    addEventListener("keydown", tecla)
    return () => (removeEventListener("keydown", tecla), antes?.focus())
  }, [aberta]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!aberta) return null
  return (
    <div className="gaveta-fundo" onMouseDown={e => e.target === e.currentTarget && fechar()}>
      <div ref={ref} className="gaveta" role="dialog" aria-modal="true" aria-label={typeof titulo === "string" ? titulo : undefined}>
        <header className="gaveta-topo">
          <div><h2>{titulo}</h2>{sub && <p>{sub}</p>}</div>
          <button type="button" className="fantasma icone-so gaveta-fechar" aria-label="Fechar" onClick={fechar}><IconX /></button>
        </header>
        <div className="gaveta-corpo">{children}</div>
        {rodape && <footer className="gaveta-rodape">{rodape}</footer>}
      </div>
    </div>
  )
}

/** Navegação interna de uma tela (seções, etapas de configuração). */
export function NavSecoes<T extends string>({ itens, valor, onChange, rotulo }: { itens: { id: T; nome: ReactNode; icone?: ReactNode; n?: ReactNode }[]; valor: T; onChange: (v: T) => void; rotulo: string }) {
  return (
    <nav className="nav-secoes" aria-label={rotulo}>
      {itens.map(i => (
        <button key={i.id} type="button" aria-current={i.id === valor || undefined} onClick={() => onChange(i.id)}>
          {i.icone}<span>{i.nome}</span>{i.n !== undefined && <small>{i.n}</small>}
        </button>
      ))}
    </nav>
  )
}
