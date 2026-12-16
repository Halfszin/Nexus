import { useEffect, useState } from "react"
import { api } from "./api"
import { lerAbas, type Aba } from "./xlsx"

/**
 * A FATURAMENTO lida só para leitura (Dashboard e BOs; nada é gravado). Confere a cada 30 s e ao focar a janela,
 * mas só baixa e refaz as contas quando a planilha foi salva de novo (pelo motor ou no Excel).
 */
export function usePlanilha<T>(montar: (abas: Map<string, Aba>) => T) {
  const [dados, setDados] = useState<T | null>(null)
  const [erro, setErro] = useState("")
  const [lido, setLido] = useState<{ nome: string; hora: string } | null>(null)
  useEffect(() => {
    let vivo = true, mtime: number | undefined
    const ler = async () => {
      try {
        const r = await api.faturamento(mtime)
        if (!vivo) return
        if (r.erro) return setErro(r.erro)
        setErro("")
        if (!r.bytes) return
        setDados(montar(lerAbas(r.bytes)))
        mtime = r.mtime
        setLido({ nome: r.nome ?? "", hora: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) })
      } catch (e) {
        // planilha no meio de uma gravação (OneDrive/Excel): fica com o que já estava na tela e tenta de novo
        if (vivo) setErro(`Não consegui ler a planilha agora (${(e as Error).message}). Tento de novo em 30 segundos.`)
      }
    }
    ler()
    const t = setInterval(ler, 30000)
    addEventListener("focus", ler)
    return () => ((vivo = false), clearInterval(t), removeEventListener("focus", ler))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return { dados, erro, lido }
}
