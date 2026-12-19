import { useEffect, useState } from "react"
import { api, type Ajustes } from "../lib/api"
import { catalogoDoTemplate, diferencas, lpDaPlanilha, type Catalogo, type ListaLP } from "../lib/planilhas"
import { vendedores } from "../lib/rules"
import { CATALOGO, LP, tx, usarPlanilhas } from "../lib/tango"
import { lerAbas } from "../lib/xlsx"
import { NavSecoes } from "../components/ui/base"

type Tipo = "template" | "lp"
type Previa = { tipo: Tipo; nome: string; bytes: Uint8Array; resumo: string; problemas: string[]; mudancas: string[]; dados?: Catalogo | ListaLP }

const itensDoCatalogo = (c: Catalogo) => Object.fromEntries(Object.entries(c.modelos).map(([m, b]) => [m, [...b.EX, ...b.LV, ...b.CV, ...b.OPCIONAL].map(i => i.codigo)]))
const itensDaLP = (l: ListaLP) => Object.fromEntries(Object.entries(l.modelos).map(([m, l]) => [m, l.map(i => i.codigo)]))

export default function Configuracoes({ ajustes, salvar, secoes }: { ajustes: Ajustes; salvar: (p: Partial<Ajustes>) => Promise<void>; secoes?: string[] }) {
  const [erro, setErro] = useState("")
  const [previa, setPrevia] = useState<Previa | null>(null)
  const [, atualizar] = useState(0)
  const [novoVendedor, setNovoVendedor] = useState("")
  const [escolaVend, setEscolaVend] = useState(ajustes.escola?.vendedor ?? "")
  const [escolaNome, setEscolaNome] = useState(ajustes.escola?.nome ?? "")
  const [aprovador, setAprovador] = useState(ajustes.aprovador ?? "")
  useEffect(() => { setEscolaVend(ajustes.escola?.vendedor ?? ""); setEscolaNome(ajustes.escola?.nome ?? ""); setAprovador(ajustes.aprovador ?? "") }, [ajustes.escola?.vendedor, ajustes.escola?.nome, ajustes.aprovador]) // ajustes chegam depois
  type Aba = "pasta" | "planilhas" | "vendedores" | "aparencia" | "modulos"
  const [aba, setAba] = useState<Aba>((secoes?.[0] as Aba) ?? "planilhas")
  const lista = vendedores() // todos editáveis, inclusive os que vieram do manual
  const incluirVendedor = (ev: React.FormEvent) => {
    ev.preventDefault()
    const nome = novoVendedor.trim().replace(/\s+/g, " ")
    if (!nome) return
    if (lista.some(v => tx(v) === tx(nome))) return setErro(`"${nome}" já está na lista de vendedores.`)
    tenta(() => salvar({ listaVendedores: [...lista, nome] })).then(() => setNovoVendedor(""))
  }
  const removerVendedor = async (nome: string) =>
    (await api.confirmar(`Remover "${nome}" da lista de vendedores autorizados? Pedidos com esse vendedor passam a ser apontados como erro na validação.`, "Remover")) &&
    tenta(() => salvar({ listaVendedores: lista.filter(v => v !== nome) }))
  const tenta = (f: () => Promise<unknown>) => f().then(() => setErro(""), e => setErro(String(e?.message ?? e)))

  // escolheu a planilha nova: lê, confere e mostra o que muda antes de usar
  const escolher = (tipo: Tipo) =>
    tenta(async () => {
      const arq = await api.escolherPlanilha(tipo)
      if (!arq) return
      const abas = lerAbas(arq.bytes)
      if (tipo === "template") {
        const r = catalogoDoTemplate(abas)
        setPrevia({
          tipo, nome: arq.nome, bytes: arq.bytes, dados: r.catalogo, problemas: r.problemas,
          resumo: r.catalogo ? `${r.catalogo.versao} · ${Object.keys(r.catalogo.modelos).length} modelos` : "",
          mudancas: r.catalogo ? [...(r.catalogo.versao !== CATALOGO.versao ? [`versão: ${CATALOGO.versao} → ${r.catalogo.versao}`] : []), ...diferencas(itensDoCatalogo(CATALOGO), itensDoCatalogo(r.catalogo), x => x)] : [],
        })
      } else {
        const r = lpDaPlanilha(abas)
        const n = r.lp ? Object.values(r.lp.modelos).reduce((s, l) => s + l.length, 0) : 0
        setPrevia({
          tipo, nome: arq.nome, bytes: arq.bytes, dados: r.lp, problemas: r.problemas,
          resumo: r.lp ? `versão ${r.lp.versao || "?"} · ${Object.keys(r.lp.modelos).length} modelos · ${n} itens · promoção de ${Object.keys(r.lp.promocao ?? {}).length} modelos` : "",
          mudancas: r.lp ? [...(r.lp.versao !== LP.versao ? [`versão: ${LP.versao} → ${r.lp.versao}`] : []), ...diferencas(itensDaLP(LP), itensDaLP(r.lp), x => x)] : [],
        })
      }
    })

  const usar = (p: Previa) =>
    tenta(async () => {
      const caminho = await api.guardarPlanilha(p.tipo, p.nome, p.bytes)
      if (p.tipo === "template") {
        await api.gravarDados("catalogo", p.dados)
        usarPlanilhas({ catalogo: p.dados as Catalogo })
        await salvar({ template: caminho })
      } else {
        await api.gravarDados("lp", p.dados)
        usarPlanilhas({ lp: p.dados as ListaLP })
        await salvar({ lp: caminho })
      }
      setPrevia(null)
      atualizar(n => n + 1)
    })

  const vazio = (previa?.problemas.length ?? 0) > 0 && !previa?.dados
  // pasta compartilhada: escolher, levar os dados deste computador (sem sobrescrever) e recarregar o app com ela
  const usarPasta = (compartilhar: boolean) =>
    tenta(async () => {
      let caminho: string | null = null
      let levar = false
      if (compartilhar) {
        caminho = await api.escolherPasta()
        if (!caminho) return
        levar = await api.confirmar(
          `Usar "${caminho}" como pasta da equipe.\n\nLevar para ela os empréstimos, notas fiscais, planilhas e vendedores que estão neste computador? Nada que já esteja na pasta é sobrescrito.`,
          "Levar meus dados",
        )
      } else if (!(await api.confirmar("Voltar a usar só os dados deste computador (Documentos\\TARGET)? A pasta compartilhada não é apagada.", "Voltar"))) return
      const r = await api.usarPasta(caminho, levar)
      if (!r.ok) throw new Error(r.erro)
      if (r.copiados) await api.avisar(`${r.copiados} arquivo(s) levados para a pasta da equipe.`)
      location.reload() // relê tudo da pasta nova
    })

  const abas = [
    { id: "planilhas" as const, nome: "Planilhas de referência" },
    { id: "vendedores" as const, nome: "Vendedores" },
    { id: "pasta" as const, nome: "Pasta compartilhada" },
    { id: "aparencia" as const, nome: "Aparência" },
    { id: "modulos" as const, nome: "Módulos" },
  ].filter(a => !secoes || secoes.includes(a.id))
  return (
    <div className="com-nav">
      <NavSecoes rotulo="Configurações" itens={abas} valor={aba} onChange={setAba} />
      <section className="config">
        {aba === "pasta" && (<>
            <h2>Pasta compartilhada</h2>
            <p className="mudo pequeno">Empréstimos, notas fiscais, senhas das máquinas, planilhas de referência e vendedores ficam numa pasta que toda a equipe sincroniza (cada um na sua subpasta: Emprestimos, NFs, Senhas, Planilhas) (OneDrive, SharePoint/Teams ou Google Drive para computador). Cada pessoa escolhe aqui a mesma pasta no próprio computador. Tema, módulos e rascunhos continuam em cada computador.</p>
            <ul className="linhas contorno">
              <li className="linha">
                <div className="linha-texto">
                  <b>{ajustes.pastaCompartilhada ? "Pasta da equipe" : "Só este computador"}</b>
                  <span>{ajustes.pastaCompartilhada ?? "Documentos\\TARGET"}</span>
                </div>
                <div className="acoes sem-quebra">
                  {ajustes.pastaCompartilhada && <button type="button" className="fantasma" onClick={() => usarPasta(false)}>Usar só este computador</button>}
                  <button type="button" className={ajustes.pastaCompartilhada ? undefined : "primario"} onClick={() => usarPasta(true)}>{ajustes.pastaCompartilhada ? "Trocar pasta…" : "Escolher pasta compartilhada…"}</button>
                </div>
              </li>
            </ul>
            <p className="mudo pequeno">O que um colega grava aparece aqui em até 30 segundos, depois que o OneDrive ou o Drive sincroniza.</p>
        </>)}
        {aba === "planilhas" && (<>
            <h2>Planilhas de referência</h2>
            <p className="mudo pequeno">Outros times atualizam estas planilhas. Ao trocar, o app lê e confere a nova versão e mostra o que mudou antes de usar.</p>
            <ul className="linhas contorno">
              <li className="linha">
                <div className="linha-texto">
                  <b>Template de pedido</b>
                  <span>{CATALOGO.versao} · {Object.keys(CATALOGO.modelos).length} modelos · {ajustes.template ? `arquivo ${ajustes.template.split(/[\\/]/).pop()}` : "padrão que veio no app"}</span>
                </div>
                <button type="button" onClick={() => escolher("template")}>Trocar arquivo…</button>
              </li>
              <li className="linha">
                <div className="linha-texto">
                  <b>Lista de preços (LP)</b>
                  <span>versão {LP.versao} · {Object.keys(LP.modelos).length} modelos · {ajustes.lp ? `arquivo ${ajustes.lp.split(/[\\/]/).pop()}` : "padrão que veio no app"} · só o preço de promoção é guardado</span>
                </div>
                <button type="button" onClick={() => escolher("lp")}>Trocar arquivo…</button>
              </li>
            </ul>

            {previa && (
              <div className={`previa ${vazio ? "vencido" : previa.problemas.length ? "alerta" : "ok"}`}>
                <b>{previa.nome}</b>
                {previa.resumo && <span>{previa.resumo}</span>}
                {previa.problemas.length > 0 && (
                  <>
                    <span>{vazio ? "Não dá para usar este arquivo:" : "Pontos de atenção:"}</span>
                    <ul>{previa.problemas.map(p => <li key={p}>{p}</li>)}</ul>
                  </>
                )}
                {previa.dados && (
                  <>
                    <span>{previa.mudancas.length ? "O que muda em relação à versão atual:" : "Nenhuma diferença de itens em relação à versão atual."}</span>
                    {previa.mudancas.length > 0 && <ul>{previa.mudancas.slice(0, 30).map(m => <li key={m}>{m}</li>)}{previa.mudancas.length > 30 && <li>… e mais {previa.mudancas.length - 30}</li>}</ul>}
                  </>
                )}
                <div className="acoes">
                  {previa.dados && <button type="button" className="primario" onClick={() => usar(previa)}>Usar esta versão</button>}
                  <button type="button" onClick={() => setPrevia(null)}>Cancelar</button>
                </div>
              </div>
            )}
      
        </>)}
        {aba === "vendedores" && (<>
            <h2>Vendedores autorizados</h2>
            <p className="mudo pequeno">Quem está nesta lista vale na validação e na criação de pedidos. Inclua quem for autorizado e remova quem sair da empresa.</p>
            <ul className="vendedores">
              {lista.map(v => (
                <li key={v}>
                  <span>{v}</span>
                  <button type="button" className="perigo fantasma" onClick={() => removerVendedor(v)}>Remover</button>
                </li>
              ))}
            </ul>
            <form className="acoes" onSubmit={incluirVendedor}>
              <input aria-label="Nome do vendedor" placeholder="Nome e sobrenome" value={novoVendedor} onChange={e => setNovoVendedor(e.target.value)} style={{ maxWidth: 320 }} />
              <button type="submit" className="primario" disabled={!novoVendedor.trim()}>Adicionar vendedor</button>
            </form>
            <h2>Preço aprovado por</h2>
            <p className="mudo pequeno">Nome que vai fixo no campo "Preço Aprovado por" da ficha do pedido.</p>
            <form className="acoes" onSubmit={ev => (ev.preventDefault(), tenta(() => salvar({ aprovador: aprovador.trim() })))}>
              <input aria-label="Preço aprovado por" placeholder="Nome" value={aprovador} onChange={e => setAprovador(e.target.value)} style={{ maxWidth: 240 }} />
              <button type="submit" disabled={aprovador.trim() === (ajustes.aprovador ?? "")}>Salvar</button>
            </form>
            <h2>Escola parceira</h2>
            <p className="mudo pequeno">Se um vendedor vende por uma escola parceira, o pedido dele pergunta se é da escola (meio de conhecimento Escola, com o nome dela) ou fora dela (Visita). Deixe em branco se não houver.</p>
            <form className="acoes" onSubmit={ev => (ev.preventDefault(), tenta(() => salvar({ escola: { vendedor: escolaVend, nome: escolaNome.trim() } })))}>
              <select aria-label="Vendedor da escola" style={{ maxWidth: 240 }} value={escolaVend} onChange={e => setEscolaVend(e.target.value)}>
                <option value="">Nenhum</option>
                {lista.map(v => <option key={v}>{v}</option>)}
              </select>
              <input aria-label="Nome da escola" placeholder="Nome da escola" value={escolaNome} onChange={e => setEscolaNome(e.target.value)} style={{ maxWidth: 240 }} />
              <button type="submit" disabled={escolaVend === (ajustes.escola?.vendedor ?? "") && escolaNome.trim() === (ajustes.escola?.nome ?? "")}>Salvar escola</button>
            </form>
      
        </>)}
        {aba === "aparencia" && (<>
            <h2>Aparência</h2>
            <div className="acoes" role="radiogroup" aria-label="Tema">
              {(["claro", "escuro"] as const).map(t => (
                <label key={t} className={`opcao-tema ${t} ${(ajustes.tema ?? "claro") === t ? "ativa" : ""}`}>
                  <input type="radio" name="tema" checked={(ajustes.tema ?? "claro") === t} onChange={() => tenta(() => salvar({ tema: t }))} />
                  <span className="amostra" aria-hidden="true" />
                  {t === "claro" ? "Claro (off-white e azul)" : "Escuro"}
                </label>
              ))}
            </div>
      
        </>)}
        {aba === "modulos" && (<>
            <h2>Módulos</h2>
            <label className="check">
              <input type="checkbox" checked={!!ajustes.criarPedidos} onChange={e => tenta(() => salvar({ criarPedidos: e.target.checked }))} />
              Criação de pedidos no template de pedido <span className="selo aviso">em desenvolvimento</span>
            </label>
            <p className="mudo pequeno">Desativado, o app só valida pedidos. Ativado, aparece "Novo pedido" no menu (usa o template de pedido acima).</p>
            <label className="check">
              <input type="checkbox" checked={!!ajustes.preencherTexto} disabled={!ajustes.criarPedidos} onChange={e => tenta(() => salvar({ preencherTexto: e.target.checked }))} />
              Pré-preencher o novo pedido a partir de texto ou PDF <span className="selo aviso">em teste</span>
            </label>
            <p className="mudo pequeno">Desativado durante a fase de testes. Ativado, aparece no topo do "Novo pedido".</p>
      
        </>)}
        {erro && <p className="erro-txt" role="alert">{erro}</p>}
      </section>
    </div>
  )
}
