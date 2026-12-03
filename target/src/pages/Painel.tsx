import { api } from "../lib/api"
import { AVISO_DIAS, alternarDevolucao, corSituacao, hojeSP, isoParaBR, situacaoDe, textoSituacao, type Emprestimo } from "../lib/rules"
import { Tempo } from "../components/Tempo"
import { Esqueleto, Metricas, Painel as Superficie, Vazio } from "../components/ui/base"
import { IconAlerta, IconCaixa, IconCalendarTime, IconDevolver, IconMaleta, IconOk, IconPulso, IconRaio, IconRelogio, IconSetaDireita } from "../components/ui/icons"

type Props = { emprestimos: Emprestimo[]; carregando: boolean; salvar: (l: Emprestimo[]) => Promise<void>; abrir: (id: string) => void }

export default function Painel({ emprestimos, carregando, salvar, abrir }: Props) {
  const hoje = hojeSP()
  const mes = hoje.slice(0, 7)
  const todos = emprestimos.map(e => ({ e, s: situacaoDe(e, hoje) }))
  const abertos = todos.filter(x => !x.e.devolvido).sort((a, b) => a.s.restam - b.s.restam)
  const acao = abertos.filter(x => x.s.status === "alerta" || x.s.status === "vencido")
  const resto = abertos.filter(x => !acao.includes(x))
  const vencidos = acao.filter(x => x.s.status === "vencido")
  const devolvidos = todos.filter(x => x.e.devolvido)
  const devMes = devolvidos.filter(x => (x.e.dataDevolucao ?? "").startsWith(mes))
  const ir = () => (location.hash = "/emprestimos")

  // atividade: devoluções e saídas recentes, mais novas primeiro
  const atividade = [
    ...devolvidos.map(x => ({ id: `d${x.e.id}`, data: x.e.dataDevolucao ?? "", tom: x.s.noPrazo ? "ok" : "alerta", texto: <><b>{nomeDe(x.e)}</b> devolvido{x.s.noPrazo ? "" : " com atraso"} · {x.e.cliente}</> })),
    ...todos.map(x => ({ id: `s${x.e.id}`, data: x.e.dataNF, tom: "", texto: <>Saída de <b>{nomeDe(x.e)}</b> · NF {x.e.nf} · {x.e.cliente}</> })),
  ].filter(a => a.data).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 8)

  const verNF = (e: Emprestimo) => e.arquivoNF && api.abrirNF(e.arquivoNF).then(r => { if (r) api.avisar(`Não foi possível abrir a nota: ${r}`) })

  if (carregando) return <Superficie titulo="Carregando empréstimos…"><Esqueleto /></Superficie>
  if (!emprestimos.length) return (
    <Superficie>
      <Vazio icone={<IconCalendarTime />} titulo="Nenhum empréstimo registrado" acao={<button type="button" className="primario" onClick={ir}>Ir para Empréstimos</button>}>
        Registre um empréstimo anexando a nota fiscal; o painel passa a mostrar os prazos e o que precisa de ação.
      </Vazio>
    </Superficie>
  )

  return (
    <div className="pilha">
      <Metricas itens={[
        { rotulo: "Em aberto", valor: abertos.length, detalhe: `${abertos.filter(x => x.s.status === "meio").length} na metade do prazo`, onClick: ir, icone: <IconMaleta />, cor: "azul" },
        { rotulo: `Expiram em até ${AVISO_DIAS} dias`, valor: acao.length - vencidos.length, tom: acao.length - vencidos.length ? "alerta" : undefined, detalhe: acao.length - vencidos.length ? "precisam de atenção" : "nenhum perto de vencer", onClick: ir, icone: <IconRelogio />, cor: "roxo" },
        { rotulo: "Vencidos", valor: vencidos.length, tom: vencidos.length ? "erro" : undefined, detalhe: vencidos.length ? "registre a devolução ou cobre o cliente" : "nenhum vencido", onClick: ir, icone: <IconAlerta />, cor: "verde" },
        { rotulo: "Devolvidos no mês", valor: devMes.length, detalhe: `${devolvidos.filter(x => !x.s.noPrazo).length} com atraso no total`, icone: <IconDevolver />, cor: "laranja" },
      ]} />

      <div className="duas-colunas">
        <Superficie titulo={<><IconRaio className="titulo-icone" /> Precisa de ação {acao.length > 0 && <span className="selo erro">{acao.length}</span>}</>} extra={<button type="button" className="fantasma" onClick={ir}>Ver todos <IconSetaDireita /></button>}>
          {acao.length === 0 ? (
            <p className="nada"><IconOk className="ok-txt" /> Nenhum empréstimo vencido ou nos últimos {AVISO_DIAS} dias do prazo.</p>
          ) : (
            <ul className="linhas">
              {acao.map(({ e, s }) => (
                <li key={e.id} className={`linha ${s.status === "vencido" ? "erro" : "alerta"}`}>
                  <span className="linha-icone"><IconCaixa /></span>
                  <button type="button" className="linha-texto" onClick={() => abrir(e.id)}>
                    <b>{nomeDe(e)} · {e.cliente}</b>
                    <span>NF {e.nf} · <strong>{textoSituacao(s).toLowerCase()}</strong> ({isoParaBR(s.vence)}){e.numeroSerie ? ` · S/N ${e.numeroSerie}` : ""}</span>
                  </button>
                  <div className="acoes sem-quebra">
                    {e.arquivoNF && <button type="button" className="contorno" onClick={() => verNF(e)}>Ver NF</button>}
                    <button type="button" className="primario" onClick={() => salvar(alternarDevolucao(emprestimos, e.id))}>Registrar devolução</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {resto.length > 0 && (
            <>
              <h3 className="subtitulo">Em empréstimo <span className="mudo">por vencimento</span></h3>
              <ul className="linhas">
                {resto.map(({ e, s }) => (
                  <li key={e.id} className={`linha ${corSituacao[s.status]}`}>
                    <span className="linha-icone"><IconCaixa /></span>
                    <button type="button" className="linha-texto" onClick={() => abrir(e.id)}>
                      <b>{nomeDe(e)} · {e.cliente}</b>
                      <span>NF {e.nf} · saída {isoParaBR(e.dataNF)} · vence {isoParaBR(s.vence)}</span>
                    </button>
                    <Tempo s={s} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Superficie>

        <Superficie titulo={<><IconPulso className="titulo-icone" /> Atividade recente</>} extra={<button type="button" className="fantasma" onClick={ir}>Ver todas <IconSetaDireita /></button>}>
          {atividade.length === 0 ? <p className="nada">Sem movimentações.</p> : (
            <ol className="linha-tempo">
              {atividade.map(a => <li key={a.id} className={a.tom}><span>{a.texto}</span><time>{isoParaBR(a.data)}</time></li>)}
            </ol>
          )}
        </Superficie>
      </div>
    </div>
  )
}

const nomeDe = (e: Emprestimo) => e.modelo || e.equipamento
