import { createContext, useContext, useEffect, useRef, useState } from "react"
import { api, textoDoPDF } from "../lib/api"
import {
  PADRAO, bancoDaForma, formatarValor, parcelas, garantiaPadrao, mascaraDoc, vendedores, brl, centavos, ehDaEscola, citaEscola, escola, eventoPara, lerTexto, nomeArquivo, novoPedido, obrigatorios, pedeNomeEvento, pendencias,
  sufixoConfig, sugerirLocal, validarDoc, type Endereco, type Pedido,
} from "../lib/rules"
import { NavSecoes } from "../components/ui/base"
import { fichaHtml, fichaTexto, linhasFicha } from "../lib/ficha"
import { IconAlerta, IconCheck, IconOk, IconPlus, IconSetaDireita, IconSetaEsquerda, IconX } from "../components/ui/icons"
import { CATALOGO, CONTROLES, LISTAS, caixasDoPedido, secaoDoItem, secoesDoPedido, MODELOS, blocoDe, celulas, itensDisponiveis, itensDoPedido, itensPadrao, pendenciasTango, precisaAprovacao, referenciaPromo, temKit } from "../lib/tango"

// campos obrigatórios que faltam (chave → motivo), depois de uma tentativa de gerar o pedido
const Faltam = createContext<Map<string, string>>(new Map())

/** Rótulo de campo: asterisco se obrigatório; contorno vermelho e motivo se estiver faltando. */
function Rotulo({ campo, label, className, children }: { campo?: string; label: string; className?: string; children: React.ReactNode }) {
  const faltam = useContext(Faltam)
  const falta = campo ? faltam.get(campo) : undefined
  return (
    <label className={[className, falta && "falta"].filter(Boolean).join(" ") || undefined} data-campo={campo}>
      <span>{label}{campo && <span className="obrig" aria-hidden="true"> *</span>}</span>
      {children}
      {falta && <small className="erro-txt">Obrigatório: {falta}</small>}
    </label>
  )
}

type Txt = { label: string; value: string; onChange: (v: string) => void; className?: string; placeholder?: string; type?: string; campo?: string; aoSair?: () => void; inputMode?: "numeric" | "decimal"; max?: number }
/** `max`: limite de caracteres da célula no template (validações das colunas A/P); mostra o contador perto do limite. */
function F({ label, value, onChange, className, placeholder, type, campo, aoSair, inputMode, max }: Txt) {
  const falta = useContext(Faltam).has(campo ?? "")
  const n = value.trim().length
  const passou = !!max && n > max
  return (
    <Rotulo campo={campo} label={label} className={className}>
      <input type={type} value={value} placeholder={placeholder} inputMode={inputMode} maxLength={max} onBlur={aoSair} onChange={e => onChange(e.target.value)} aria-required={!!campo || undefined} aria-invalid={falta || passou || undefined} />
      {max && n >= max * 0.7 && <small className={passou ? "erro-txt" : "mudo"}>{passou ? `${n} de no máximo ${max} caracteres: abrevie (o template não aceita mais)` : `${n}/${max} caracteres`}</small>}
    </Rotulo>
  )
}

function Check({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} /> {children}
    </label>
  )
}

function Lista({ label, value, opcoes, onChange, vazio, campo }: { label: string; value: string; opcoes: string[]; onChange: (v: string) => void; vazio?: string; campo?: string }) {
  const falta = useContext(Faltam).has(campo ?? "")
  return (
    <Rotulo campo={campo} label={label}>
      <select value={value} onChange={e => onChange(e.target.value)} aria-required={!!campo || undefined} aria-invalid={falta || undefined}>
        {vazio && <option value="">{vazio}</option>}
        {opcoes.map(o => <option key={o}>{o}</option>)}
      </select>
    </Rotulo>
  )
}

/** Ficha do pedido para o e-mail: editável aqui, copiada como tabela (cola assim no Outlook e no Excel). */
function FichaPedido({ p, setP }: { p: Pedido; setP: React.Dispatch<React.SetStateAction<Pedido>> }) {
  const [copiado, setCopiado] = useState("")
  const linhas = linhasFicha(p)
  // editar a ficha não desfaz a confirmação do resumo (é só o texto do e-mail)
  const mudar = (chave: string, v: string) => setP(d => ({ ...d, ficha: { ...(d.ficha ?? {}), [chave]: v } }))
  const copiar = async () => {
    try {
      await api.copiar({ html: fichaHtml(linhas), texto: fichaTexto(linhas) })
      setCopiado("Tabela copiada: cole no e-mail (Ctrl+V).")
    } catch (e) {
      setCopiado(`Não foi possível copiar: ${(e as Error).message}`)
    }
  }
  const tipo = p.ficha?.tipo ?? PADRAO.intencao
  return (
    <div className="ficha">
      <div className="ficha-topo">
        <div><b>Ficha do pedido para o e-mail</b><span className="mudo pequeno">Editável. "Copiar tabela" leva a tabela pronta para colar no e-mail do pedido formalizado.</span></div>
        {p.ficha && <button type="button" className="fantasma" onClick={() => setP(d => ({ ...d, ficha: undefined }))}>Refazer pelo pedido</button>}
        <button type="button" className="primario" onClick={copiar}>Copiar tabela</button>
      </div>
      <table className="ficha-tabela">
        <tbody>
          {linhas.map(l => (
            <tr key={l.chave}>
              <th>{l.rotulo}</th>
              <td>
                {l.chave === "tipo" ? (
                  <span className="ficha-tipo">
                    {["Revenda", "Consumo"].map(t => (
                      <label key={t} className="check"><input type="radio" checked={(t === "Revenda") === /revenda/i.test(tipo)} onChange={() => mudar("tipo", t)} /> {t}</label>
                    ))}
                  </span>
                ) : l.fixo ? (
                  <span className="ficha-fixo" title="Fixo: não é editado">{l.valor}</span>
                ) : (
                  <input value={l.valor} className={l.negrito ? "negrito" : undefined} aria-label={l.rotulo} onChange={e => mudar(l.chave, e.target.value)}
                    onBlur={() => { if (l.chave === "valor") { const c = centavos(l.valor.replace(/^R\$\s*/, "")); if (c) mudar("valor", brl(c)) } }} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {copiado && <p className="pequeno ok-txt" role="status">{copiado}</p>}
    </div>
  )
}

/** Endereço: digitou os 8 dígitos do CEP, o app busca nos Correios e preenche endereço, bairro, cidade e UF. */
function BlocoEndereco({ e, set, obrig = false, prefixo = "" }: { e: Endereco; set: (patch: Partial<Endereco>) => void; obrig?: boolean; prefixo?: string }) {
  const [msg, setMsg] = useState("")
  const [busy, setBusy] = useState(false)
  const buscado = useRef("")
  const campo = (k: string) => (obrig ? prefixo + k : undefined)
  const buscar = async () => {
    const cep = e.cep.replace(/\D/g, "")
    buscado.current = cep
    setBusy(true)
    try {
      const r = await api.cep(cep)
      // os Correios responderam que não têm dados do CEP: o pedido não segue (sem conexão, o endereço é digitado)
      if (r.semDados) {
        set({ cepSemDados: true, cepValidado: false })
        return setMsg("Os Correios não têm dados deste CEP. Não é possível seguir com o pedido: confira o CEP com o cliente.")
      }
      if (!r.ok) return setMsg(`${r.erro}. Preencha o endereço manualmente.`)
      // o que os Correios devolvem substitui; CEP geral da cidade vem sem logradouro e bairro: mantém o digitado
      set({ endereco: r.endereco || e.endereco, bairro: r.bairro || e.bairro, cidade: r.cidade, uf: r.uf, cepValidado: true, cepSemDados: false })
      setMsg(`${r.fonte}: ${[r.endereco, r.bairro, `${r.cidade}/${r.uf}`].filter(Boolean).join(", ")}. Complete o número.`)
    } catch (err) {
      setMsg((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const digitos = e.cep.replace(/\D/g, "")
  useEffect(() => {
    if (digitos.length === 8 && !e.cepValidado && buscado.current !== digitos) buscar()
  })
  return (
    <>
      <div className="cep">
        <F label="CEP" campo={campo("cep")} value={e.cep} onChange={v => (set({ cep: v, cepValidado: false, cepSemDados: false }), setMsg(""))} placeholder="00000-000" />
        <button type="button" onClick={buscar} disabled={busy || digitos.length !== 8}>{busy ? "Buscando…" : "Buscar CEP"}</button>
      </div>
      {msg && <p className={`larga pequeno com-icone ${e.cepValidado ? "ok-txt" : e.cepSemDados ? "erro-txt" : "alerta-txt"}`} role="status">{e.cepValidado && <IconOk />}{e.cepSemDados && <IconAlerta />}{msg}</p>}
      <F className="larga" label="Endereço" max={34} campo={campo("endereco")} value={e.endereco} onChange={v => set({ endereco: v })} />
      <F label="Número (ou SN)" campo={campo("numero")} value={e.numero} onChange={v => set({ numero: v })} />
      <F label="Complemento" max={10} placeholder="ex.: SALA 12" value={e.complemento} onChange={v => set({ complemento: v })} />
      <F label="Bairro" max={34} campo={campo("bairro")} value={e.bairro} onChange={v => set({ bairro: v })} />
      <F label="Cidade" max={34} campo={campo("cidade")} value={e.cidade} onChange={v => set({ cidade: v, cepValidado: false })} />
      <F label="UF" campo={campo("uf")} value={e.uf} onChange={v => set({ uf: v.toUpperCase().slice(0, 2), cepValidado: false })} />
    </>
  )
}
// mudanças que reabrem uma confirmação (manual: "se o vendedor mudar, reavaliar a regra")
function escolherVendedor(d: Pedido, v: string) {
  d.vendedor = v
  d.evento = eventoPara(v).evento
  d.eventoConfirmado = false
  meioDaEscola(d)
}
// vendedor da escola parceira citando a escola (no nome escola/evento ou nas observações): o meio de conhecimento passa a ser Escola
function meioDaEscola(d: Pedido) {
  const meioEscola = LISTAS.meio.find(m => /^escola$/i.test(m))
  if (ehDaEscola(d.vendedor) && citaEscola(`${d.evento} ${d.observacoes}`) && meioEscola) d.meio = meioEscola
}
function nomeCliente(d: Pedido, v: string) {
  d.cliente.nome = v
  d.local = sugerirLocal(v).local
  d.localConfirmado = false
}
const BLOCO_DO_KIT = { ex: "EX", d4: "LV", cardio: "CV" } as const
function mudarConfig(d: Pedido, k: keyof Pedido["config"], v: boolean) {
  d.config[k] = v
  d.configConfirmada = false
  // lista personalizada: marcar o kit acrescenta os itens dele; desmarcar tira os que vieram dele
  if (d.itens) {
    const b = BLOCO_DO_KIT[k]
    if (v) d.itens.push(...blocoDe(d.modelo, b).filter(i => !d.itens!.some(x => x.codigo === i.codigo)).map(i => ({ ...i, bloco: b, qtd: d.qtdMaquinas })))
    else d.itens = d.itens.filter(i => i.bloco !== b)
  }
}
/** Mexer na lista de componentes: na primeira vez, ela começa pelos itens dos kits marcados. */
function editarItens(d: Pedido, f: (itens: NonNullable<Pedido["itens"]>) => void) {
  d.itens ??= itensPadrao(d)
  f(d.itens)
  d.configConfirmada = false
  d.compatibilidadeConfirmada = false
}

const ETAPAS = [
  { id: "pedido", nome: "Pedido", campos: ["bo", "vendedor", "especialidade", "meio", "evento", "local", "garantia"] },
  { id: "cliente", nome: "Cliente", campos: ["nome", "doc", "cep", "endereco", "numero", "bairro", "cidade", "uf", "contato", "telefone", "email"] },
  { id: "entrega", nome: "Entrega", campos: ["e_destinatario", "e_doc", "e_cep", "e_endereco", "e_numero", "e_bairro", "e_cidade", "e_uf", "e_contato", "e_telefone", "e_email"] },
  { id: "equipamento", nome: "Equipamento", campos: ["modelo", "config"] },
  { id: "pagamento", nome: "Pagamento", campos: ["valor"] },
  { id: "revisao", nome: "Revisão", campos: [] },
] as const
type Etapa = (typeof ETAPAS)[number]["id"]
const etapaDo = (campo: string) => ETAPAS.find(e => (e.campos as readonly string[]).includes(campo))?.id ?? "pedido"

/** Etapa onde se corrige cada pendência do resumo (pelo começo do texto). */
const etapaDaPendencia = (m: string): Etapa =>
  /^Cliente/i.test(m) ? "cliente"
    : /^Entrega/i.test(m) ? "entrega"
      : /equipamento|configura|compatibilidade|modelo|EX do|KIT|B52/i.test(m) ? "equipamento"
        : /pagamento|valor|banco|somam|antecipado|financ/i.test(m) ? "pagamento"
          : /cliente|CNPJ|CPF|IE|razão social|e-mail|telefone|endereço|complemento|bairro|cidade|contato|número/i.test(m) ? "cliente"
            : "pedido"

export default function PedidoPage({ preencher = false }: { preencher?: boolean }) {
  const [p, setP] = useState<Pedido>(novoPedido)
  const [texto, setTexto] = useState("")
  const [msg, setMsg] = useState("")
  const [gerado, setGerado] = useState<{ pasta?: string; ok: boolean; texto: string } | null>(null)
  const [tentou, setTentou] = useState(false)
  const [etapa, setEtapa] = useState<Etapa>("pedido")
  const [vistas, setVistas] = useState<Set<Etapa>>(new Set(["pedido"])) // etapas já abertas: só elas mostram o que falta

  // qualquer mudança desfaz a confirmação do resumo: ela vale só para o que foi visto
  const set = (f: (d: Pedido) => void) =>
    setP(old => {
      const d = structuredClone(old)
      f(d)
      d.resumoConfirmado = false
      return d
    })

  const lerPrefill = async (arq?: File) => {
    try {
      const t = arq ? await textoDoPDF(arq) : texto
      if (!t.trim()) return setMsg(arq ? "O PDF não tem texto (escaneado?)." : "Cole um texto primeiro.")
      const r = lerTexto(t)
      // só completa campos vazios; o que já foi digitado não é trocado
      const novos = (["bo", "vendedor", "nome", "doc", "cep", "email", "telefone"] as const).filter(k => {
        const atual = k === "bo" || k === "vendedor" ? p[k] : p.cliente[k]
        return r[k] && !atual
      })
      set(d => {
        for (const k of novos) {
          if (k === "bo") d.bo = r.bo
          else if (k === "vendedor") escolherVendedor(d, r.vendedor)
          else if (k === "nome") nomeCliente(d, r.nome)
          else d.cliente[k] = r[k]
        }
      })
      setMsg(novos.length ? `Preenchido: ${novos.join(", ")}. Confira cada campo.` : "Nada novo encontrado (campos já preenchidos não são trocados).")
    } catch (e) {
      setMsg(`Não foi possível ler: ${(e as Error).message}`)
    }
  }

  const pend = [...pendencias(p), ...pendenciasTango(p)]
  const itens = itensDoPedido(p)
  const total = centavos(p.valorGlobal)
  const local = sugerirLocal(p.cliente.nome)
  const doc = validarDoc(p.cliente.doc)
  const ref = p.modelo ? referenciaPromo(p.modelo, { ex: p.config.ex, lv: p.config.d4, cv: p.config.cardio }, p.qtdMaquinas) : null
  const aprovacao = precisaAprovacao(total, ref) && ref ? `Necessário possível aprovação de preço: igual ou abaixo da promoção da LP (${ref.descricao}: ${brl(ref.centavos)})` : ""
  const base = nomeArquivo({ bo: p.bo, cliente: p.cliente.nome || "CLIENTE", cidade: p.cliente.cidade, uf: p.cliente.uf, maquina: p.modelo || "MÁQUINA", config: p.config })

  const salvarRascunho = async () => {
    try {
      const arq = await api.salvarRascunho(p.cliente.nome || "SEM CLIENTE", p)
      setGerado({ ok: true, texto: `Rascunho salvo (não é pedido final): ${arq}` })
    } catch (e) {
      setGerado({ ok: false, texto: (e as Error).message })
    }
  }
  const abrirRascunho = async () => {
    try {
      const r = await api.abrirRascunho()
      if (r) setP({ ...novoPedido(), ...r, resumoConfirmado: false })
    } catch (e) {
      setGerado({ ok: false, texto: (e as Error).message })
    }
  }
  // tentar gerar sem os obrigatórios: marca o que falta e leva até o primeiro campo; depois, pendências e confirmação
  const faltam = obrigatorios(p)
  const irPara = (seletor: string) =>
    setTimeout(() => {
      const el = document.querySelector<HTMLElement>(seletor)
      el?.scrollIntoView({ behavior: "smooth", block: "center" })
      el?.querySelector<HTMLElement>("input, select, button")?.focus({ preventScroll: true })
    })
  const ir = (e: Etapa, seletor?: string) => {
    setEtapa(e)
    setVistas(v => new Set(v).add(e))
    // etapa nova começa sem vermelho; as já abertas e deixadas mostram o que falta
    setTentou(!!seletor)
    if (seletor) irPara(seletor)
    else scrollTo({ top: 0 })
  }
  const faltaNa = (e: Etapa) => faltam.filter(f => etapaDo(f.campo) === e && ETAPAS.find(x => x.id === e)!.campos.length)
  const idx = ETAPAS.findIndex(e => e.id === etapa)
  // continuar: confere só a etapa atual e leva ao primeiro campo que falta nela
  const continuar = () => {
    const f = faltaNa(etapa)
    if (f.length) return (setTentou(true), irPara(`[data-campo="${f[0].campo}"]`))
    ir(ETAPAS[idx + 1].id)
  }
  const tentarGerar = () => {
    if (faltam.length) {
      setTentou(true)
      setVistas(new Set(ETAPAS.map(e => e.id)))
      setGerado({ ok: false, texto: `Faltam ${faltam.length} campo(s) obrigatório(s): ${faltam.map(f => f.msg).join(", ")}.` })
      return ir(etapaDo(faltam[0].campo), `[data-campo="${faltam[0].campo}"]`)
    }
    if (pend.length) {
      setGerado({ ok: false, texto: `Resolva as ${pend.length} pendência(s) do resumo antes de gerar.` })
      return irPara(".revisao .pend")
    }
    if (!p.resumoConfirmado) {
      setGerado({ ok: false, texto: "Confira o resumo e marque a confirmação antes de gerar." })
      return irPara(".revisao .confirmar")
    }
    gerar()
  }
  const gerar = async () => {
    setGerado({ ok: true, texto: "Gerando no Excel…" })
    try {
      const r = await api.gerar({ base, celulas: celulas(p), total: (total ?? 0) / 100, controles: CONTROLES, caixas: caixasDoPedido(p), versao: CATALOGO.versao, secoes: secoesDoPedido(p) })
      setGerado(r.ok
        ? { ok: true, pasta: r.pasta, texto: `Gerados na pasta Downloads: ${r.xlsm?.split(/[\\/]/).pop() ?? `${base}.xlsm`} e o PDF. Confira todas as páginas, BO, cadastro, itens, total, pagamento, garantia e campos de assinatura.${r.avisos ? ` Atenção: ${r.avisos}` : ""}${r.log ? ` Registro das caixas de seleção: ${r.log}` : ""}` }
        : { ok: false, pasta: r.pasta, texto: `Pedido NÃO concluído: ${r.erro}${r.log ? ` (registro: ${r.log})` : ""}` })
    } catch (e) {
      setGerado({ ok: false, texto: (e as Error).message })
    }
  }

  const stepper = ETAPAS.map(e => {
    const n = faltaNa(e.id).length
    const feita = vistas.has(e.id) && !n && e.id !== etapa && ETAPAS.findIndex(x => x.id === e.id) < idx
    return { id: e.id, nome: e.nome, icone: <span className={`bola${feita ? " feita" : ""}${vistas.has(e.id) && n && (tentou || e.id !== etapa) ? " falta" : ""}`}>{feita ? <IconCheck /> : ETAPAS.indexOf(e) + 1}</span>, n: vistas.has(e.id) && n && (tentou || e.id !== etapa) ? <span className="selo erro">{n}</span> : undefined }
  })

  return (
    <Faltam.Provider value={new Map(faltam.filter(f => vistas.has(etapaDo(f.campo)) && (tentou || etapaDo(f.campo) !== etapa)).map(f => [f.campo, f.msg]))}>
    <div className="acoes barra-pedido">
      <span className="mudo pequeno">Campos com <span className="obrig">*</span> são obrigatórios.</span>
      <button type="button" onClick={abrirRascunho}>Abrir rascunho</button>
      <button type="button" onClick={salvarRascunho}>Salvar rascunho</button>
      <button type="button" className="perigo fantasma" onClick={async () => (await api.confirmar("Limpar todo o pedido?", "Limpar")) && (setP(novoPedido()), setTentou(false), setVistas(new Set(["pedido"])), setEtapa("pedido"))}>Limpar</button>
    </div>
    <div className="pedido">
      <NavSecoes rotulo="Etapas do pedido" itens={stepper} valor={etapa} onChange={e => ir(e)} />
      <div className="form">
        {etapa === "pedido" && preencher && (
              <section className="painel etapa">
                <h2>Pré-preencher a partir de texto ou PDF <span className="selo aviso">em teste</span></h2>
                <textarea rows={3} value={texto} onChange={e => setTexto(e.target.value)} placeholder="Cole aqui o e-mail ou a mensagem com os dados do pedido" />
                <div className="acoes">
                  <button type="button" onClick={() => lerPrefill()}>Ler texto</button>
                  <label className="botao">Ler PDF<input hidden type="file" accept="application/pdf" onChange={e => lerPrefill(e.target.files?.[0])} /></label>
                </div>
                {msg && <p className="mudo pequeno" role="status">{msg}</p>}
              </section>
        )}
        {etapa === "pedido" && (
            <section className="painel grade etapa">
              <h2 className="larga">Pedido</h2>
              <F label="BO" campo="bo" value={p.bo} onChange={v => set(d => (d.bo = v))} placeholder="BO_20260000000001" />
              <Lista label="Vendedor" campo="vendedor" value={p.vendedor} opcoes={vendedores()} vazio="Selecione…" onChange={v => set(d => escolherVendedor(d, v))} />
              {ehDaEscola(p.vendedor) ? (
                <div className="larga destaque">
                  <p>Este pedido é da {escola().nome} ou fora da {escola().nome}?</p>
                  <div className="acoes" role="radiogroup" aria-label={escola().nome}>
                    <label className="check"><input type="radio" checked={citaEscola(p.evento)} onChange={() => set(d => (Object.assign(d, { evento: escola().nome, eventoConfirmado: false }), meioDaEscola(d)))} /> Da {escola().nome} (meio de conhecimento: Escola)</label>
                    <label className="check"><input type="radio" checked={!citaEscola(p.evento)} onChange={() => set(d => Object.assign(d, { evento: "", meio: PADRAO.meio, eventoConfirmado: false }))} /> Fora da {escola().nome} (meio de conhecimento: Visita)</label>
                  </div>
                  <Check checked={p.eventoConfirmado} onChange={v => set(d => (d.eventoConfirmado = v))}>Confirmado com a vendedora</Check>
                </div>
              ) : null}
              <Lista label="Especialidade" campo="especialidade" value={p.especialidade} opcoes={LISTAS.especialidade} onChange={v => set(d => (d.especialidade = v))} />
              <Lista label="Meio de conhecimento" campo="meio" value={p.meio} opcoes={LISTAS.meio} onChange={v => set(d => (d.meio = v))} />
              {/* o nome escola/evento só existe quando o meio é Escola ou Evento; o meio continua com a lista própria */}
              {pedeNomeEvento(p.meio) && (!ehDaEscola(p.vendedor) || !citaEscola(p.evento)) && (
                <F label={/escola/i.test(p.meio) ? "Nome da escola" : "Nome do evento"} campo="evento" value={p.evento} onChange={v => set(d => (d.evento = v))} />
              )}
              <Lista label="LOCAL" campo="local" value={p.local} opcoes={LISTAS.local} vazio="Escolher…" onChange={v => set(d => Object.assign(d, { local: v, localConfirmado: false }))} />
              <Lista label="Garantia" campo="garantia" value={p.garantia} opcoes={LISTAS.garantia} vazio="Escolher…" onChange={v => set(d => (d.garantia = v))} />
              {local.tipo !== "clinica" && (
                <div className="larga destaque">
                  <p>
                    {local.tipo === "hospital"
                      ? "A razão social indica hospital. O manual pede HOSPITAL genérico, mas o template só oferece Hospital Particular ou Hospital Público, e não se presume qual. Escolha com o responsável."
                      : "A razão social tem indício de hospital, mas pode ser fornecedor. Confirme o LOCAL."}
                  </p>
                  <Check checked={p.localConfirmado} disabled={!p.local} onChange={v => set(d => (d.localConfirmado = v))}>
                    Confirmado pelo responsável: {p.local || "—"}
                  </Check>
                </div>
              )}
              <p className="larga mudo pequeno">Fixos: REP {PADRAO.rep} · Intenção {PADRAO.intencao} · Demo {PADRAO.demo} · Uso {PADRAO.uso}{p.garantia && p.garantia !== garantiaPadrao(p.modelo) ? ` · atenção: o padrão ${p.modelo ? `do ${p.modelo} ` : ""}é ${garantiaPadrao(p.modelo)} (outra só com acordo comercial)` : ""}</p>
            </section>
        )}
        {etapa === "cliente" && (
            <section className="painel grade etapa">
              <h2 className="larga">Cliente</h2>
              <F className="larga" label="Nome / razão social" max={68} campo="nome" value={p.cliente.nome} onChange={v => set(d => nomeCliente(d, v))} />
              <Rotulo campo="doc" label="CPF / CNPJ">
                <input value={p.cliente.doc} inputMode="numeric" maxLength={18} placeholder="000.000.000-00 ou 00.000.000/0000-00" onChange={e => set(d => (d.cliente.doc = mascaraDoc(e.target.value)))} aria-required aria-invalid={!!p.cliente.doc && !doc.ok} />
                {p.cliente.doc && <small className={doc.ok ? "ok-txt" : "erro-txt"}>{doc.ok ? `${doc.tipo} válido` : "inválido"}</small>}
              </Rotulo>
              <F label="Inscrição estadual ou ISENTO" value={p.cliente.ie} onChange={v => set(d => (d.cliente.ie = v.toUpperCase()))} />
              <BlocoEndereco obrig e={p.cliente} set={patch => set(d => Object.assign(d.cliente, patch))} />
              <F label="Contato" max={34} campo="contato" value={p.cliente.contato} onChange={v => set(d => (d.cliente.contato = v))} />
              <F label="DDD + telefone" campo="telefone" value={p.cliente.telefone} onChange={v => set(d => (d.cliente.telefone = v))} />
              <F label="DDD + celular" value={p.cliente.celular} onChange={v => set(d => (d.cliente.celular = v))} />
              <F label="E-mail" max={34} campo="email" type="email" value={p.cliente.email} onChange={v => set(d => (d.cliente.email = v))} />
            </section>
        )}
        {etapa === "entrega" && (
            <section className="painel grade etapa">
              <h2 className="larga">Entrega</h2>
              <Check checked={p.entregaMesma} onChange={v => set(d => (d.entregaMesma = v))}>{PADRAO.entregaMesma}</Check>
              {!p.entregaMesma && (
                <>
                  <p className="larga mudo pequeno">Destinatário diferente do comprador pode exigir adaptação do preenchimento: confira o template.</p>
                  <F className="larga" label="Destinatário (razão social)" max={68} campo="e_destinatario" value={p.entrega.destinatario} onChange={v => set(d => (d.entrega.destinatario = v))} />
                  <F label="CPF / CNPJ do destinatário" campo="e_doc" inputMode="numeric" value={p.entrega.doc} onChange={v => set(d => (d.entrega.doc = mascaraDoc(v)))} />
                  <BlocoEndereco obrig prefixo="e_" e={p.entrega} set={patch => set(d => Object.assign(d.entrega, patch))} />
                  <F label="Contato" max={34} campo="e_contato" value={p.entrega.contato} onChange={v => set(d => (d.entrega.contato = v))} />
                  <F label="DDD + telefone" campo="e_telefone" value={p.entrega.telefone} onChange={v => set(d => (d.entrega.telefone = v))} />
                  <F label="E-mail" max={34} campo="e_email" type="email" value={p.entrega.email} onChange={v => set(d => (d.entrega.email = v))} />
                </>
              )}
            </section>
        )}
        {etapa === "equipamento" && (
            <section className="painel grade etapa">
              <h2 className="larga">Equipamento</h2>
              <Lista label="Modelo" campo="modelo" value={p.modelo} opcoes={MODELOS} vazio="Escolher…" onChange={v => set(d => Object.assign(d, { modelo: v, itens: null, configConfirmada: false, garantia: d.garantia === garantiaPadrao(d.modelo) ? garantiaPadrao(v) : d.garantia }))} />
              <label>
                Quantidade de máquinas
                <input type="number" min={1} step={1} value={p.qtdMaquinas} onChange={e => set(d => {
                  const antes = d.qtdMaquinas
                  d.qtdMaquinas = Number(e.target.value)
                  // itens que acompanhavam o número de máquinas continuam acompanhando
                  for (const i of d.itens ?? []) if (i.qtd === antes) i.qtd = d.qtdMaquinas
                })} />
              </label>
              <div className={`larga acoes${tentou && faltam.some(f => f.campo === "config") ? " falta" : ""}`} data-campo="config">
                <span>Configuração<span className="obrig" aria-hidden="true"> *</span>:</span>
                <Check checked={p.config.ex} onChange={v => set(d => mudarConfig(d, "ex", v))}>EX</Check>
                <Check checked={p.config.d4} disabled={!!p.modelo && !temKit(p.modelo, "LV") && !p.config.d4} onChange={v => set(d => mudarConfig(d, "d4", v))}>KIT LV (4D)</Check>
                <Check checked={p.config.cardio} disabled={!!p.modelo && !temKit(p.modelo, "CV") && !p.config.cardio} onChange={v => set(d => mudarConfig(d, "cardio", v))}>KIT CV (Cardio)</Check>
              </div>
              <Check checked={p.configConfirmada} onChange={v => set(d => (d.configConfirmada = v))}>Configuração confirmada ({sufixoConfig(p.config) || "nenhuma"}{p.itens ? ", personalizada" : ""})</Check>

              <div className="larga tabela-rolagem config-itens">
                <div className="config-topo">
                  <p className="mudo pequeno">
                    {p.itens
                      ? <><b className="alerta-txt">Configuração personalizada:</b> o pedido sai exatamente com esta lista. Cada item vai para a sua parte do template (EX, KIT LV, KIT CV); os acrescentados entram em CONFIGURAÇÃO DE OPCIONAL.</>
                      : <>Componentes que o template lista para essa escolha ({CATALOGO.versao}). Tire o que não vai ou acrescente transdutores e software da lista. Sem preços individuais.</>}
                  </p>
                  {p.itens && <button type="button" className="fantasma" onClick={async () => (await api.confirmar("Voltar aos itens padrão dos kits marcados? As mudanças da lista se perdem.", "Restaurar")) && set(d => Object.assign(d, { itens: null, configConfirmada: false }))}>Restaurar padrão dos kits</button>}
                </div>
                <table>
                  <thead><tr><th>Origem</th><th>Código</th><th>Descrição</th><th>Observação</th><th>Qtde</th><th></th></tr></thead>
                  <tbody>
                    {itens.length === 0 && <tr><td colSpan={6} className="mudo">Escolha o modelo e a configuração, ou acrescente itens abaixo.</td></tr>}
                    {itens.map((it, i) => (
                      <tr key={`${it.codigo}-${i}`}>
                        <td><span className={`selo ${secaoDoItem(it.bloco) === "OPCIONAL" ? "aviso" : "neutro"}`}>{{ EX: "EX", LV: "KIT LV", CV: "KIT CV", OPCIONAL: "Opcional" }[secaoDoItem(it.bloco)]}</span></td>
                        <td>{it.codigo}</td><td>{it.descricao}</td><td className="mudo pequeno">{it.nota}</td>
                        <td><input className="qtd-item" type="number" min={1} step={1} value={it.qtd} aria-label={`Quantidade de ${it.descricao}`} onChange={e => set(d => editarItens(d, l => (l[i].qtd = Number(e.target.value))))} /></td>
                        <td><button type="button" className="fantasma icone-so perigo" title="Tirar da configuração" aria-label={`Tirar ${it.descricao}`} onClick={() => set(d => editarItens(d, l => l.splice(i, 1)))}><IconX /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {p.modelo && (() => {
                  const ja = new Set(itens.map(i => i.codigo))
                  const livres = itensDisponiveis(p.modelo).filter(i => !ja.has(i.codigo))
                  const secoes = [...new Set(livres.map(i => i.secao))]
                  return (
                    <label className="adicionar-item">
                      <span><IconPlus /> Acrescentar item ({livres.length} disponíveis para {p.modelo})</span>
                      <select value="" disabled={!livres.length} onChange={e => {
                        const it = livres.find(i => i.codigo === e.target.value)
                        if (it) set(d => editarItens(d, l => l.push({ codigo: it.codigo, descricao: it.descricao, nota: it.nota, bloco: it.bloco === "ADICIONAL" ? "OPCIONAL" : it.bloco, qtd: d.qtdMaquinas })))
                      }}>
                        <option value="">Escolher transdutor, software ou acessório…</option>
                        {secoes.map(s => (
                          <optgroup key={s} label={s}>
                            {livres.filter(i => i.secao === s).map(i => <option key={i.codigo} value={i.codigo} title={[i.nota, i.codigo].filter(Boolean).join(" · ")}>{i.descricao}</option>)}
                          </optgroup>
                        ))}
                      </select>
                    </label>
                  )
                })()}
              </div>
              <Check checked={p.compatibilidadeConfirmada} onChange={v => set(d => (d.compatibilidadeConfirmada = v))}>
                Compatibilidade técnica confirmada com o responsável ou fonte oficial (estar no catálogo não basta)
              </Check>
            </section>
        )}
        {etapa === "pagamento" && (
            <section className="painel grade etapa">
              <h2 className="larga">Valor e pagamento</h2>
              <Rotulo campo="valor" label="Valor do pedido (único, sem rateio)">
                <input value={p.valorGlobal} inputMode="decimal" onBlur={() => set(d => (d.valorGlobal = formatarValor(d.valorGlobal)))} onChange={e => set(d => (d.valorGlobal = e.target.value))} placeholder="350.000,00" aria-required />
                {p.valorGlobal && <small className={total ? "ok-txt" : "erro-txt"}>{total ? brl(total) : "valor inválido"}</small>}
                {aprovacao && <small className="alerta-txt">{aprovacao}</small>}
              </Rotulo>
              <div className="acoes">
                <label className="check"><input type="radio" checked={p.pagamento === "avista"} onChange={() => set(d => Object.assign(d, { pagamento: "avista", forma: "ANTECIPADO", pagamentoConfirmado: false }))} /> À vista (ANTECIPADO)</label>
                <label className="check"><input type="radio" checked={p.pagamento === "outro"} onChange={() => set(d => Object.assign(d, { pagamento: "outro", pagamentoConfirmado: false }))} /> Outra condição</label>
              </div>
              {p.pagamento === "outro" && (
                <>
                  <F label="Antecipado (R$)" inputMode="decimal" value={p.antecipado} aoSair={() => set(d => (d.antecipado = formatarValor(d.antecipado)))} onChange={v => set(d => (d.antecipado = v))} />
                  <F label="Sinal (R$)" inputMode="decimal" value={p.sinal} aoSair={() => set(d => (d.sinal = formatarValor(d.sinal)))} onChange={v => set(d => (d.sinal = v))} />
                  <F label="Financiamento (R$)" inputMode="decimal" value={p.financiamento} aoSair={() => set(d => (d.financiamento = formatarValor(d.financiamento)))} onChange={v => set(d => (d.financiamento = v))} />
                  <F label="Outros (R$)" inputMode="decimal" value={p.outros} aoSair={() => set(d => (d.outros = formatarValor(d.outros)))} onChange={v => set(d => (d.outros = v))} />
                  <Lista label="Forma de pagamento" value={p.forma === "ANTECIPADO" ? "" : p.forma} vazio="Escolher…" opcoes={LISTAS.formaPagamento.filter(f => f !== "ANTECIPADO")} onChange={v => set(d => (d.forma = v))} />
                  <F label="Banco (se financiamento)" value={p.banco} placeholder={bancoDaForma(p.forma)} onChange={v => set(d => (d.banco = v))} />
                  {(() => {
                    const pc = parcelas(p)
                    const automatico = pc && [p.antecipado, p.sinal, p.financiamento, p.outros].every(v => !v.trim()) && pc.financiamento > 0
                    return (
                      <p className="pequeno mudo larga">
                        {automatico
                          ? <>{p.forma}: o valor todo vai como financiamento ({brl(pc.financiamento)}{pc.banco ? `, ${pc.banco}` : ""}). Preencha as parcelas só se for diferente.</>
                          : <>Soma: {brl(pc ? pc.antecipado + pc.sinal + pc.financiamento + pc.outros : 0)}{total ? ` de ${brl(total)}` : ""}{/^ANTECIPADO \+/.test(p.forma) ? ` · ${p.forma}: informe quanto é antecipado e quanto é financiado` : ""}</>}
                      </p>
                    )
                  })()}
                </>
              )}
              <Check checked={p.pagamentoConfirmado} onChange={v => set(d => (d.pagamentoConfirmado = v))}>Condição de pagamento confirmada</Check>
              <F className="larga" label="Observações" value={p.observacoes} onChange={v => set(d => ((d.observacoes = v), meioDaEscola(d)))} />
            </section>
        )}
        {etapa === "revisao" && (
          <section className="painel etapa revisao">
            <h2>Revisão</h2>
            {faltam.length > 0 && (
              <div className="pend erro">
                <b>Faltam {faltam.length} campo(s) obrigatório(s)</b>
                <ul>{ETAPAS.filter(e => faltaNa(e.id).length).map(e => (
                  <li key={e.id}>{e.nome}: {faltaNa(e.id).map(f => f.msg).join(", ")} <button type="button" className="link" onClick={() => ir(e.id, `[data-campo="${faltaNa(e.id)[0].campo}"]`)}>corrigir</button></li>
                ))}</ul>
              </div>
            )}
            <dl className="dados">
              <dt>BO</dt><dd>{p.bo || "—"}</dd>
              <dt>Vendedor</dt><dd>{p.vendedor || "—"}</dd>
              <dt>Evento</dt><dd>{p.evento || "—"}</dd>
              <dt>Cliente</dt><dd>{p.cliente.nome || "—"}</dd>
              <dt>LOCAL</dt><dd>{p.local}</dd>
              <dt>Máquina</dt><dd>{p.qtdMaquinas}× {p.modelo || "—"} {sufixoConfig(p.config)}{p.itens ? " (configuração personalizada)" : ""}</dd>
              <dt>Componentes</dt><dd>{itens.length ? <ul className="lista-simples">{itens.map((i, n) => <li key={n}>{i.qtd} × {i.descricao}</li>)}</ul> : "—"}</dd>
              <dt>Valor do pedido</dt><dd>{total ? brl(total) : "—"}</dd>
              <dt>Pagamento</dt><dd>{p.pagamento === "avista" ? "À vista (ANTECIPADO)" : p.forma}</dd>
              <dt>Entrega</dt><dd>{p.entregaMesma ? PADRAO.entregaMesma : p.entrega.destinatario || "—"}</dd>
              <dt>Garantia</dt><dd>{p.garantia || "—"}</dd>
              <dt>Arquivo</dt><dd className="pequeno">{base}</dd>
            </dl>
            {aprovacao && <p className="aviso-aprovacao">{aprovacao}</p>}
            <FichaPedido p={p} setP={setP} />
            {faltam.length > 0 ? null : pend.length > 0 ? (
              <div className="pend">
                <b>{pend.length} pendência(s)</b>
                <ul>{pend.map(m => <li key={m}>{m} <button type="button" className="link" onClick={() => ir(etapaDaPendencia(m))}>corrigir</button></li>)}</ul>
              </div>
            ) : (
              <div className="confirmar"><Check checked={p.resumoConfirmado} onChange={v => setP(d => ({ ...d, resumoConfirmado: v }))}>Conferi e confirmei todos os detalhes do resumo</Check></div>
            )}
            <div className="acoes">
              <button type="button" className="primario" onClick={tentarGerar}>Gerar Excel + PDF</button>
            </div>
            {gerado && (
              <p className={`pequeno ${gerado.ok ? "" : "erro-txt"}`} role="status">
                {gerado.texto} {gerado.pasta && <button type="button" onClick={() => api.abrir(gerado.pasta!)}>Abrir Downloads</button>}
              </p>
            )}
          </section>
        )}
        {etapa !== "revisao" && (
          <div className="acoes navegar-etapas">
            {idx > 0 && <button type="button" onClick={() => ir(ETAPAS[idx - 1].id)}><IconSetaEsquerda /> Voltar</button>}
            <button type="button" className="primario empurra" onClick={continuar}>Continuar para {ETAPAS[idx + 1].nome} <IconSetaDireita /></button>
          </div>
        )}
      </div>

      {etapa !== "revisao" && <aside className="resumo">
        <h2>Resumo</h2>
        <dl className="dados compacto">
          <dt>BO</dt><dd>{p.bo || "—"}</dd>
          <dt>Cliente</dt><dd>{p.cliente.nome || "—"}</dd>
          <dt>Máquina</dt><dd>{p.modelo ? `${p.qtdMaquinas} × ${p.modelo} ${sufixoConfig(p.config)}` : "—"}</dd>
          <dt>Valor</dt><dd>{total ? brl(total) : "—"}</dd>
        </dl>
        {aprovacao && <span className="selo aviso quebra">Possível aprovação de preço</span>}
      </aside>}
    </div>
    </Faltam.Provider>
  )
}
