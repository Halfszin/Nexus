import { useEffect, useState } from "react"
import { api, type ConfigFaturamento } from "../lib/api"
import { cabecalho, pegaAba } from "../lib/dashboard"
import { usePlanilha } from "../lib/usePlanilha"

const quando = (ms?: number) => (ms ? new Date(ms).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "")

/** Faturamento → Configurações: a planilha FATURAMENTO (a mesma do motor) e se a tela BOs grava nela ou na cópia de teste. */
export default function FaturamentoConfig() {
  const [c, setC] = useState<ConfigFaturamento | null>(null)
  const [msg, setMsg] = useState("")
  const { dados, erro, recarregar } = usePlanilha(abas => ({
    PEDIDOS: (a => (a ? cabecalho(a).length : -1))(pegaAba(abas, "PEDIDOS")),
    "30,06": (a => (a ? cabecalho(a).length : -1))(pegaAba(abas, "30,06")),
  }))
  useEffect(() => { api.faturamentoConfig().then(setC) }, [])
  const mudar = async (o: { escolher?: boolean; teste?: boolean }) => {
    const antes = c?.caminho
    const n = await api.configurarFaturamento(o)
    setC(n)
    if (o.escolher && n.caminho !== antes) (setMsg("Planilha trocada. O motor do Outlook passa a usar esta também."), recarregar())
    if (o.teste !== undefined) (setMsg(o.teste ? "A tela BOs agora grava na cópia de teste." : "A tela BOs agora grava na planilha real."), recarregar())
  }
  if (!c) return null

  const abas = (["PEDIDOS", "30,06"] as const).map(n => ({ n, cols: dados?.[n] ?? -1 }))
  const faltam = dados ? abas.filter(a => a.cols < 0).map(a => a.n) : []
  return (
    <div className="pilha">
      {msg && <p className="aviso ok" role="status">{msg}</p>}
      <section className="painel config-propostas">
        <h2>Planilha FATURAMENTO</h2>
        <p className="mudo pequeno">É a mesma planilha que o motor do Outlook atualiza: trocar aqui troca para os dois.</p>
        <ul className="linhas contorno">
          <li className="linha">
            <div className="linha-texto">
              <b>{c.caminho ? c.caminho.split(/[\\/]/).pop() : "Nenhuma planilha escolhida"}</b>
              {c.caminho && <span>{c.caminho}</span>}
              <span>{!c.caminho ? "Escolha a FATURAMENTO para o Dashboard, a tela BOs e o motor do Outlook." : !c.existe ? "Não encontrada neste caminho." : `Última gravação: ${quando(c.mtime)}`}</span>
            </div>
            {c.existe && <button type="button" onClick={() => api.abrir(c.caminho)}>Abrir</button>}
            <button type="button" className={c.existe ? "" : "primario"} onClick={() => mudar({ escolher: true })}>{c.existe ? "Trocar…" : "Escolher…"}</button>
          </li>
        </ul>
        {c.existe && (erro
          ? <p className="aviso alerta" role="status">{erro}</p>
          : dados && (faltam.length
            ? <p className="aviso alerta" role="status">Não achei a aba {faltam.join(" e ")} nesta planilha. O Dashboard e a tela BOs usam as abas PEDIDOS (em andamento) e 30,06 (faturados).</p>
            : <p className="aviso ok" role="status">Abas PEDIDOS ({abas[0].cols} colunas) e 30,06 ({abas[1].cols} colunas) encontradas.</p>))}
      </section>

      <section className="painel config-propostas">
        <h2>Onde a tela BOs grava</h2>
        <ul className="linhas contorno escolhas">
          <li className="linha">
            <label className="linha-texto opcao">
              <span><input type="radio" name="fat-teste" checked={!c.teste} onChange={() => mudar({ teste: false })} /> <b>Na planilha real</b></span>
              <span>Novo BO, Editar e Mover para 30,06 gravam na FATURAMENTO de verdade (com backup antes de cada gravação).</span>
            </label>
          </li>
          <li className="linha">
            <label className="linha-texto opcao">
              <span><input type="radio" name="fat-teste" checked={c.teste} onChange={() => mudar({ teste: true })} /> <b>Na cópia de teste</b></span>
              <span>Grava em "{c.copia.split(/[\\/]/).pop()}" ({c.copiaExiste ? "já existe" : "criada na primeira gravação"}); o Dashboard e a tela BOs passam a mostrar a cópia.</span>
            </label>
          </li>
        </ul>
        <p className="mudo pequeno">Vale só para o Faturamento. O modo teste dos e-mails continua em Outlook → Configurações{c.motorTeste ? " (hoje ligado)" : ""}.</p>
      </section>
    </div>
  )
}
