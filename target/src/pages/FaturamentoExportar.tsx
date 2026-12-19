import { useEffect, useMemo, useState } from "react"
import { api, type Comissao } from "../lib/api"
import { paraExportar } from "../lib/bos"
import { cabecalho, linhasDaPlanilha, pegaAba } from "../lib/dashboard"
import { usePlanilha } from "../lib/usePlanilha"
import { AvisoCopia } from "../components/AvisoCopia"
import { Esqueleto, Painel } from "../components/ui/base"
import { IconBaixar } from "../components/ui/icons"

type Abas = "tudo" | "faturado" | "aberto"
type Com = "todas" | "paga" | "pendente"
const dataBR = (iso: string) => iso.split("-").reverse().join("/")
// "EQUIPAMENTO " numa aba e "EQUIPAMENTO" na outra são a mesma coluna
const chave = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, "")
const celula = (bruto: Record<string, string>, col: string) => bruto[Object.keys(bruto).find(k => chave(k) === chave(col)) ?? col]

/** Faturamento → Exportar: todas as linhas das abas escolhidas, com todas as colunas da planilha e a comissão paga. */
export default function FaturamentoExportar() {
  const { dados, erro, lido, copia } = usePlanilha(abas => {
    const ped = pegaAba(abas, "PEDIDOS"), fat = pegaAba(abas, "30,06")
    return { linhas: linhasDaPlanilha(abas) ?? [], cab: { aberto: ped ? cabecalho(ped) : [], faturado: fat ? cabecalho(fat) : [] } }
  })
  const [comissoes, setComissoes] = useState<Record<string, Comissao>>({})
  useEffect(() => void api.comissoes().then(setComissoes, () => {}), [])
  const [abas, setAbas] = useState<Abas>("tudo")
  const [com, setCom] = useState<Com>("todas")
  const [aviso, setAviso] = useState("")

  const sel = useMemo(() => (dados?.linhas ?? [])
    .filter(l => abas === "tudo" || l.aba === abas)
    .filter(l => com === "todas" || (com === "paga") === !!comissoes[l.bo]?.paga), [dados, abas, com, comissoes])
  if (!dados) return erro ? <p className="aviso erro" role="alert">{erro}</p> : <Painel><div style={{ padding: 16 }}><Esqueleto /></div></Painel>

  // as colunas da PEDIDOS e depois as que só a 30,06 tem (o BO fica primeiro)
  const todas = [...(abas !== "faturado" ? dados.cab.aberto : []), ...(abas !== "aberto" ? dados.cab.faturado : [])].map(c => c.trim()).filter(Boolean)
  const cols = todas.filter((c, i) => todas.findIndex(x => chave(x) === chave(c)) === i)
  const bos = new Set(sel.map(l => l.bo)).size
  const exportar = async () => {
    const r = await api.exportarExcel({
      nome: `Faturamento${abas === "faturado" ? " - 30,06" : abas === "aberto" ? " - PEDIDOS" : ""}${com === "paga" ? " - comissão paga" : com === "pendente" ? " - comissão pendente" : ""}`,
      aba: "Faturamento",
      colunas: ["Aba", ...cols, "Comissão paga", "Data da comissão"],
      linhas: sel.map(l => {
        const c = comissoes[l.bo]
        return [l.aba === "faturado" ? "30,06" : "PEDIDOS", ...cols.map(k => paraExportar(k, celula(l.bruto, k))), c?.paga ? "Sim" : "Não", c?.paga && c.data ? dataBR(c.data) : undefined]
      }),
    }).catch((e: Error) => ({ erro: e.message, caminho: undefined }))
    setAviso(r.erro ? `Não foi possível exportar: ${r.erro}` : r.caminho ? `${sel.length} linha(s) exportada(s) para ${r.caminho}` : "")
  }

  return (
    <div className="pilha">
      {erro && <p className="aviso alerta" role="status">{erro}</p>}
      <AvisoCopia em={copia} />
      {aviso && <p className="aviso ok" role="status">{aviso} <button type="button" className="link" onClick={() => setAviso("")}>Fechar</button></p>}
      <Painel>
        <div className="exportar" style={{ padding: 20 }}>
          <fieldset>
            <legend>Abas</legend>
            <div className="segmentos" role="group" aria-label="Abas">
              {([["tudo", "As duas"], ["faturado", "30,06 (faturados)"], ["aberto", "PEDIDOS (em andamento)"]] as const).map(([id, nome]) => (
                <button key={id} type="button" aria-pressed={abas === id} onClick={() => setAbas(id)}>{nome}</button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Comissão</legend>
            <div className="segmentos" role="group" aria-label="Comissão">
              {([["todas", "Todas"], ["paga", "Pagas"], ["pendente", "Pendentes"]] as const).map(([id, nome]) => (
                <button key={id} type="button" aria-pressed={com === id} onClick={() => setCom(id)}>{nome}</button>
              ))}
            </div>
          </fieldset>
          <p className="mudo">
            {sel.length} linha(s) de {bos} BO(s), com as {cols.length} colunas da planilha e mais "Comissão paga" e "Data da comissão".
          </p>
          <div><button type="button" className="primario" disabled={!sel.length} onClick={exportar}><IconBaixar /> Exportar para Excel</button></div>
        </div>
      </Painel>
      {lido && <p className="dash-rodape mudo">Lido de {lido.nome} às {lido.hora}</p>}
    </div>
  )
}
