import { useEffect, useRef, useState } from "react"
import { api } from "./api"
import { lerAbas, type Aba } from "./xlsx"

/**
 * A FATURAMENTO lida pelo Dashboard e pela tela BOs (o Nexus não guarda cópia; gravar é com o motor). Confere a cada
 * 30 s e ao focar a janela, mas só baixa e refaz as contas quando a planilha foi salva de novo (pelo motor ou no Excel).
 * `teste`: está lendo a cópia "- TESTE NEXUS" (modo teste). `copia`: sem a planilha neste computador, lendo a cópia da
 * pasta da equipe (só ver, exportar e marcar comissão; `copia` traz a hora da cópia). `recarregar`: lê já, depois de gravar.
 */
export function usePlanilha<T>(montar: (abas: Map<string, Aba>) => T) {
  const [dados, setDados] = useState<T | null>(null)
  const [erro, setErro] = useState("")
  const [lido, setLido] = useState<{ nome: string; hora: string } | null>(null)
  const [teste, setTeste] = useState(false)
  const [copia, setCopia] = useState("")
  const reler = useRef<() => Promise<void>>(async () => {})
  useEffect(() => {
    let vivo = true, mtime: number | undefined
    const ler = async () => {
      try {
        const r = await api.faturamento(mtime)
        if (!vivo) return
        if (r.erro) return setErro(r.erro)
        setErro("")
        setTeste(!!r.teste)
        setCopia(r.copia ? r.copiaEm ?? "?" : "")
        if (!r.bytes) return
        setDados(montar(lerAbas(r.bytes)))
        mtime = r.mtime
        setLido({ nome: r.nome ?? "", hora: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) })
      } catch (e) {
        // planilha no meio de uma gravação (OneDrive/Excel): fica com o que já estava na tela e tenta de novo
        if (vivo) setErro(`Não consegui ler a planilha agora (${(e as Error).message}). Tento de novo em 30 segundos.`)
      }
    }
    reler.current = () => ((mtime = undefined), ler())
    ler()
    const t = setInterval(ler, 30000)
    addEventListener("focus", ler)
    return () => ((vivo = false), clearInterval(t), removeEventListener("focus", ler))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return { dados, erro, lido, teste, copia, recarregar: () => reler.current() }
}
