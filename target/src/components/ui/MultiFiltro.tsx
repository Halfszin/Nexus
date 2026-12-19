import { useEffect, useRef, useState } from "react"

export type Opcao = { valor: string; nome: string; n?: number; grupo?: string }

/**
 * Filtro como o do Excel: lista com caixinhas, busca, "(Selecionar tudo)" e grupos (ex.: meses dentro do quarter).
 * Muda só ao clicar OK; fechar ou Cancelar descarta. `marcados` vazio = todos.
 */
export function MultiFiltro({ rotulo, opcoes, marcados, onChange, disabled, title }: {
  rotulo: string; opcoes: Opcao[]; marcados: string[]; onChange: (v: string[]) => void; disabled?: boolean; title?: string
}) {
  const [aberto, setAberto] = useState(false)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [busca, setBusca] = useState("")
  const caixa = useRef<HTMLDivElement>(null)
  const todos = opcoes.map(o => o.valor)

  const abrir = () => { setSel(new Set(marcados.length ? marcados : todos)); setBusca(""); setAberto(true) }
  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false) }
    document.addEventListener("mousedown", fora)
    document.addEventListener("keydown", esc)
    return () => (document.removeEventListener("mousedown", fora), document.removeEventListener("keydown", esc))
  }, [aberto])

  const termo = busca.trim().toUpperCase()
  const visiveis = opcoes.filter(o => !termo || o.nome.toUpperCase().includes(termo))
  const marca = (vs: string[], ligar: boolean) => setSel(s => { const n = new Set(s); for (const v of vs) ligar ? n.add(v) : n.delete(v); return n })
  const estado = (vs: string[]) => (vs.every(v => sel.has(v)) ? true : vs.some(v => sel.has(v)) ? "meio" : false)
  const ok = () => {
    // com busca, como no Excel: fica só o que foi achado e marcado
    const final = termo ? [...sel].filter(v => visiveis.some(o => o.valor === v)) : [...sel]
    onChange(final.length === todos.length ? [] : todos.filter(v => final.includes(v)))
    setAberto(false)
  }
  const resumo = !marcados.length ? "Todos" : marcados.length <= 2 ? marcados.map(v => opcoes.find(o => o.valor === v)?.nome ?? v).join(", ") : `${marcados.length} de ${todos.length}`
  const grupos = [...new Set(visiveis.map(o => o.grupo ?? ""))]

  return (
    <div className="multi" ref={caixa}>
      <button type="button" className={`multi-botao${marcados.length ? " ativo" : ""}`} disabled={disabled} title={title} aria-haspopup="dialog" aria-expanded={aberto} onClick={() => (aberto ? setAberto(false) : abrir())}>
        <span className="multi-rotulo">{rotulo}</span><span className="multi-resumo">{resumo}</span><span aria-hidden="true">▾</span>
      </button>
      {aberto && (
        <div className="multi-caixa" role="dialog" aria-label={`Filtrar ${rotulo}`}>
          {opcoes.length > 8 && <input type="search" autoFocus placeholder="Pesquisar" value={busca} onChange={e => setBusca(e.target.value)} />}
          <div className="multi-lista">
            <Caixinha nome={termo ? "(Selecionar todos os resultados)" : "(Selecionar tudo)"} estado={estado(visiveis.map(o => o.valor))} onChange={v => marca(visiveis.map(o => o.valor), v)} forte />
            {grupos.map(g => {
              const itens = visiveis.filter(o => (o.grupo ?? "") === g)
              return (
                <div key={g} className={g ? "multi-grupo" : undefined}>
                  {g && <Caixinha nome={g} estado={estado(itens.map(o => o.valor))} onChange={v => marca(itens.map(o => o.valor), v)} forte />}
                  {itens.map(o => <Caixinha key={o.valor} nome={o.nome} n={o.n} estado={sel.has(o.valor)} onChange={v => marca([o.valor], v)} />)}
                </div>
              )
            })}
            {!visiveis.length && <p className="mudo pequeno">Nada encontrado.</p>}
          </div>
          <div className="multi-rodape">
            <button type="button" className="fantasma" onClick={() => setSel(new Set())}>Desmarcar tudo</button>
            <span className="empurra" />
            <button type="button" onClick={() => setAberto(false)}>Cancelar</button>
            <button type="button" className="primario" disabled={![...sel].some(v => !termo || visiveis.some(o => o.valor === v))} onClick={ok}>OK</button>
          </div>
        </div>
      )}
    </div>
  )
}

function Caixinha({ nome, n, estado, onChange, forte }: { nome: string; n?: number; estado: boolean | "meio"; onChange: (v: boolean) => void; forte?: boolean }) {
  return (
    <label className={`multi-item${forte ? " forte" : ""}`}>
      <input type="checkbox" checked={estado === true} ref={el => { if (el) el.indeterminate = estado === "meio" }} onChange={e => onChange(e.target.checked)} />
      <span>{nome}</span>{n != null && <small>{n}</small>}
    </label>
  )
}
