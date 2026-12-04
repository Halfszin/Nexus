// Propostas comerciais em Word + PDF (PROPOSTAS.md): cola o pedido do vendedor, confere e gera a partir do modelo .docx.
import { useEffect, useMemo, useState } from "react"
import { api, type ConfProposta } from "../lib/api"
import { lerAbas } from "../lib/xlsx"
import { mascaraDoc, validarDoc } from "../lib/rules"
import {
  acharItem, dataProposta, escolherModelo, itensPadrao, lerLPProposta, lerPedidoProposta, lerValor, linhasCliente, moeda, nomeArquivoProposta,
  nomeEquipamento, qtdExtenso, telefone, temKitLP, textoVariante, tratamentoESaudacao, valorComExtenso, type AbaLP, type ItemLP, type Vendedor,
} from "../lib/proposta"
import { IconAlerta, IconExcel, IconOk, IconPlus, IconX } from "../components/ui/icons"

type Item = { sku: string; descricao: string }
type Form = {
  nome: string; doc: string; ac: string; telefone: string; email: string; extras: string
  tratamento: string; saudacao: string; aba: string; lv: boolean; cv: boolean; modelo: string; titulo: string
  itens: Item[]; valor: string; quantidade: number; garantia: string; vendedor: string; opcionais: (Item & { avulso?: number })[]
}
const vazio = (): Form => ({ nome: "", doc: "", ac: "", telefone: "", email: "", extras: "", tratamento: "À", saudacao: "Prezados,", aba: "", lv: false, cv: false, modelo: "", titulo: "", itens: [], valor: "", quantidade: 1, garantia: "", vendedor: "", opcionais: [] })

export default function Propostas({ config: modoConfig }: { config: boolean }) {
  const [conf, setConf] = useState<ConfProposta | null>(null)
  const [lp, setLP] = useState<AbaLP[]>([])
  const [lpNome, setLpNome] = useState("")
  const [arquivos, setArquivos] = useState<string[]>([])
  const [vendedores, setVendedores] = useState<Vendedor[]>([])
  const [texto, setTexto] = useState("")
  const [f, setF] = useState<Form>(vazio)
  const [avisosLeitura, setAvisosLeitura] = useState<string[]>([])
  const [gerando, setGerando] = useState(false)
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string; pasta?: string; avisos?: string[] } | null>(null)
  const [erro, setErro] = useState("")

  const carregar = async () => {
    try {
      const c = await api.propostaConfig()
      setConf(c)
      const [arqs, vend, lpArq] = await Promise.all([api.propostaArquivos(), api.propostaVendedores(), api.propostaLP()])
      setArquivos(arqs)
      setVendedores(vend)
      setLpNome(lpArq?.nome ?? "")
      setLP(lpArq ? lerLPProposta(lerAbas(lpArq.bytes)) : [])
    } catch (e) {
      setErro(`Não foi possível ler os arquivos das propostas: ${(e as Error).message}`)
    }
  }
  useEffect(() => { carregar() }, [])

  const aba = lp.find(a => a.aba === f.aba)
  const set = (patch: Partial<Form>) => setF(x => ({ ...x, ...patch }))
  const tituloPadrao = (a: AbaLP | undefined, lv: boolean, cv: boolean) => (a ? `${nomeEquipamento(a.nome)} ${textoVariante({ lv, cv })}` : "")
  // trocar equipamento ou kit refaz a tabela, o modelo e o título a partir da LP
  const mudarEquip = (abaNome: string, lv: boolean, cv: boolean) => {
    const a = lp.find(x => x.aba === abaNome)
    set({ aba: abaNome, lv, cv, itens: a ? itensPadrao(a, { lv, cv }).map(i => ({ sku: i.sku, descricao: i.descricao })) : [], modelo: a ? escolherModelo(arquivos, a.nome, { lv, cv }) ?? "" : "", titulo: tituloPadrao(a, lv, cv) })
  }

  // ---------- ler o pedido colado
  const lerPedido = async () => {
    const r = lerPedidoProposta(texto, lp, vendedores)
    const a = lp.find(x => x.aba === r.equipamento)
    const avisos: string[] = []
    let itens: Item[] = a ? itensPadrao(a, r.variante).map(i => ({ sku: i.sku, descricao: i.descricao })) : []
    let tamBase = a ? itensPadrao(a, { lv: false, cv: false }).length : 0
    // itens a mais: transdutor logo depois do último transdutor da base; software no fim (5.3)
    for (const pedido of r.itens) {
      const it = a && acharItem(a, pedido)
      if (!it) { avisos.push(`Não achei na LP: "${pedido}". Acrescente à mão, se for o caso.`); continue }
      if (itens.some(i => i.sku === it.sku)) continue
      // só entre os itens da configuração base (EX): os transdutores dos kits vêm depois
      const ultimoTransdutor = itens.slice(0, tamBase).reduce((k, i, n) => (/TRANSDUTOR/i.test(i.descricao) ? n : k), -1)
      if (/TRANSDUTOR/i.test(it.descricao) && ultimoTransdutor >= 0) { itens.splice(ultimoTransdutor + 1, 0, { sku: it.sku, descricao: it.descricao }); tamBase++ }
      else itens.push({ sku: it.sku, descricao: it.descricao })
    }
    for (const rem of r.remover) {
      const alvo = a && acharItem(a, rem)
      const antes = itens.length
      itens = itens.filter(i => !(i.sku && (rem.toUpperCase().includes(i.sku.toUpperCase()) || i.sku === alvo?.sku)))
      if (itens.length === antes) avisos.push(`Não achei para remover: "${rem}".`)
    }
    const opcionais = r.opcionais.flatMap(o => {
      const it = a && acharItem(a, o)
      if (!it) { avisos.push(`Opcional não achado na LP: "${o}".`); return [] }
      if (!it.avulso) avisos.push(`O opcional "${it.descricao}" não tem preço AVULSO na LP.`)
      return [{ sku: it.sku, descricao: it.descricao, avulso: it.avulso }]
    })
    let nome = r.nome
    // só o CNPJ: busca a razão social na Receita (4.8)
    if (!nome && validarDoc(r.doc).tipo === "CNPJ") {
      const c = await api.propostaCNPJ(r.doc)
      if (c.razao) { nome = c.razao; avisos.push(`Razão social pela Receita: ${c.razao}.`) }
      else avisos.push(`Não achei a razão social do CNPJ (${c.erro}).`)
    }
    if (!r.vendedor) avisos.push("Vendedor não identificado: escolha quem assina.")
    if (!r.equipamento) avisos.push("Equipamento não identificado: escolha na lista.")
    if (!r.garantia) avisos.push("Garantia: fica a do modelo (confira se é a combinada).")
    const ts = tratamentoESaudacao(r.ac, validarDoc(r.doc).tipo === "CPF")
    setAvisosLeitura(avisos)
    setResultado(null)
    setF({
      ...vazio(), nome, doc: r.doc, ac: r.ac, telefone: r.telefone, email: r.email, extras: r.extras.join("\n"), ...ts,
      aba: r.equipamento, lv: r.variante.lv, cv: r.variante.cv, itens, titulo: tituloPadrao(a, r.variante.lv, r.variante.cv),
      modelo: a ? escolherModelo(arquivos, a.nome, r.variante) ?? "" : "", valor: r.valor ? moeda(r.valor).replace("R$ ", "") : "",
      quantidade: r.quantidade, garantia: r.garantia, vendedor: r.vendedor, opcionais,
    })
  }

  // ---------- o que vai para o Word
  const valorNum = lerValor(f.valor)
  const vend = vendedores.find(v => v.nome === f.vendedor)
  const cliente = linhasCliente({ nome: f.nome, doc: f.doc, ac: f.ac, telefone: f.telefone, email: f.email, extras: f.extras.split("\n").map(l => l.trim()).filter(Boolean) })
  const q = Math.max(1, f.quantidade || 1)
  const linhaValor = !valorNum ? "R$ [VALOR] ([valor por extenso])" : q > 1 ? `Valor unitário: ${valorComExtenso(valorNum)} por equipamento` : valorComExtenso(valorNum)
  const linhasValor = valorNum && q > 1 ? [`Quantidade: ${qtdExtenso(q)} unidades ${f.titulo}`, `Valor total (${String(q).padStart(2, "0")} unidades ${f.titulo}): ${valorComExtenso(valorNum * q)}`] : []
  const nomeArq = nomeArquivoProposta(f.nome, f.doc, f.titulo || "EQUIPAMENTO")
  const pendencias = [
    !conf?.pastaModelos && "Escolha a pasta MODELO DE PROPOSTAS em Configurações.",
    !lp.length && "Escolha a lista de preços (LP) em Configurações.",
    !f.modelo && "Escolha o modelo .docx.",
    !f.itens.length && "A tabela de configuração está vazia.",
    !vend && "Escolha o vendedor que assina.",
  ].filter(Boolean) as string[]
  const amarelos = [!f.nome.trim() && "nome do cliente", !f.doc && "CNPJ/CPF", !valorNum && "valor"].filter(Boolean)

  const gerar = async () => {
    if (pendencias.length) return setResultado({ ok: false, texto: pendencias.join(" ") })
    setGerando(true)
    setResultado({ ok: true, texto: "Gerando no Word…" })
    try {
      const r = await api.propostaGerar({
        modelo: f.modelo, nome: nomeArq,
        cfg: {
          data: dataProposta(), tratamento: f.tratamento, cliente, saudacao: f.saudacao, vendedor: [vend!.nome, vend!.email, vend!.fone],
          equipamento_carta: f.titulo, titulo_tabela: f.titulo, itens: f.itens.map(i => [i.sku, i.descricao]), valor: linhaValor, linhas_valor: linhasValor,
          ...(f.garantia.trim() && { garantia: f.garantia.trim() }), opcionais: f.opcionais.map(o => [o.sku, o.descricao, o.avulso ?? "[valor]"]),
        },
      })
      setResultado(r.ok
        ? { ok: true, pasta: r.pasta, texto: `Gerada: ${r.docx?.split(/[\\/]/).pop()}${r.pdf ? " e o PDF" : ""}. Confira a capa e a carta (data, cliente e assinatura na 1ª página), a tabela e o valor.`, avisos: r.avisos }
        : { ok: false, texto: r.erro ?? "Não foi possível gerar." })
    } catch (e) {
      setResultado({ ok: false, texto: (e as Error).message })
    } finally {
      setGerando(false)
    }
  }

  const todosLP = useMemo(() => (aba ? aba.blocos.flatMap(b => b.itens.filter(i => i.sku).map(i => ({ ...i, bloco: b.nome }))) : []), [aba])
  const escolher = async (tipo: "modelos" | "saida" | "vendedores" | "lp") => { const c = await api.propostaEscolher(tipo); if (c) { setConf(c); carregar() } }

  if (modoConfig) return (
    <section className="painel config-propostas">
      <h2>Arquivos das propostas</h2>
      <p className="mudo pequeno">Os modelos e a LP só são lidos: o Nexus trabalha numa cópia e nunca altera os originais.</p>
      <ul className="linhas contorno">
        {([["modelos", "Pasta dos modelos (MODELO DE PROPOSTAS)", conf?.pastaModelos, `${arquivos.length} modelo(s) .docx`],
          ["vendedores", "Assinaturas dos vendedores (MODELOS.docx)", conf?.vendedores, `${vendedores.length} vendedor(es)`],
          ["lp", "Lista de preços (LP)", conf?.lp, lp.length ? `${lp.length} equipamento(s)` : "não lida"],
          ["saida", "Onde salvar as propostas", conf?.saida, ""]] as const).map(([tipo, rotulo, valor, info]) => (
          <li key={tipo} className="linha">
            <div className="linha-texto"><b>{rotulo}</b><span>{valor || "não escolhido"}{valor && info ? ` · ${info}` : ""}</span></div>
            <button type="button" onClick={() => escolher(tipo)}>{valor ? "Trocar…" : "Escolher…"}</button>
          </li>
        ))}
      </ul>
      <p className="mudo pequeno">Sem LP escolhida aqui, vale a lista de preços que está em Pedidos → Configurações (a mesma da equipe).</p>
    </section>
  )

  return (
    <div className="pilha propostas">
      {erro && <p className="erro-txt">{erro}</p>}
      {(!conf?.pastaModelos || !lp.length) && (
        <p className="aviso alerta com-icone"><IconAlerta /> Antes da primeira proposta, escolha {[!conf?.pastaModelos && "a pasta dos modelos", !lp.length && "a lista de preços (LP)"].filter(Boolean).join(" e ")} em Propostas → Configurações.</p>
      )}
      <section className="painel etapa">
        <h2>1. Pedido do vendedor</h2>
        <textarea rows={8} value={texto} onChange={e => setTexto(e.target.value)} placeholder="Cole aqui a mensagem do vendedor (WhatsApp ou e-mail): cliente, CNPJ/CPF, contato, equipamento, transdutores, valor, garantia e vendedor." />
        <div className="acoes">
          <button type="button" className="primario" disabled={!texto.trim() || !lp.length} onClick={lerPedido}>Ler pedido</button>
          <button type="button" className="fantasma" onClick={() => (setF(vazio()), setAvisosLeitura([]), setResultado(null))}>Limpar</button>
          <span className="mudo pequeno empurra">{lpNome ? `LP: ${lpNome}` : "LP não escolhida"} · {arquivos.length} modelo(s) · {vendedores.length} vendedor(es)</span>
        </div>
        {avisosLeitura.length > 0 && <ul className="avisos-leitura">{avisosLeitura.map(a => <li key={a}>{a}</li>)}</ul>}
      </section>

      <section className="painel grade etapa">
        <h2 className="larga">2. Cliente</h2>
        <label className="larga">Nome / razão social<input value={f.nome} onChange={e => set({ nome: e.target.value })} placeholder="vazio = [NOME DO CLIENTE] em amarelo" /></label>
        <label>CNPJ / CPF
          <span className="com-botao">
            <input value={f.doc} onChange={e => set({ doc: mascaraDoc(e.target.value) })} />
            {validarDoc(f.doc).tipo === "CNPJ" && <button type="button" onClick={async () => { const c = await api.propostaCNPJ(f.doc); if (c.razao) set({ nome: c.razao }); else setAvisosLeitura(a => [...a, `CNPJ: ${c.erro}`]) }}>Buscar razão social</button>}
          </span>
        </label>
        <label>A/c (contato)<input value={f.ac} onChange={e => { const ts = tratamentoESaudacao(e.target.value, validarDoc(f.doc).tipo === "CPF"); set({ ac: e.target.value, ...ts }) }} placeholder="Sra. Maria" /></label>
        <label>Telefone<input value={f.telefone} onBlur={() => set({ telefone: telefone(f.telefone) })} onChange={e => set({ telefone: e.target.value })} /></label>
        <label>E-mail<input value={f.email} onChange={e => set({ email: e.target.value.trim() })} /></label>
        <label className="larga">Linhas extras (endereço, referência da RFP, local de entrega; uma por linha)<textarea rows={2} value={f.extras} onChange={e => set({ extras: e.target.value })} /></label>
        <label>Tratamento<select value={f.tratamento} onChange={e => set({ tratamento: e.target.value })}><option>À</option><option>Ao</option><option>A</option></select></label>
        <label>Saudação<select value={f.saudacao} onChange={e => set({ saudacao: e.target.value })}>{["Prezados,", "Prezada,", "Prezado,", "Prezado(a),"].map(s => <option key={s}>{s}</option>)}</select></label>
        <div className="larga previa-cliente"><small className="mudo">Como sai no Word:</small>{cliente.map(l => <span key={l} className={/\[/.test(l) ? "amarelo" : ""}>{l}</span>)}</div>
      </section>

      <section className="painel grade etapa">
        <h2 className="larga">3. Equipamento e configuração</h2>
        <label>Equipamento (aba da LP)
          <select value={f.aba} onChange={e => mudarEquip(e.target.value, f.lv, f.cv)}>
            <option value="">Escolher…</option>
            {lp.map(a => <option key={a.aba} value={a.aba}>{nomeEquipamento(a.nome)} ({a.aba})</option>)}
          </select>
        </label>
        <div className="acoes kits">
          <span>Kits:</span>
          <label className="check"><input type="checkbox" checked={f.lv} disabled={!aba || !temKitLP(aba, "LV")} onChange={e => mudarEquip(f.aba, e.target.checked, f.cv)} /> KIT LV</label>
          <label className="check"><input type="checkbox" checked={f.cv} disabled={!aba || !temKitLP(aba, "CV")} onChange={e => mudarEquip(f.aba, f.lv, e.target.checked)} /> KIT CV</label>
        </div>
        <label>Modelo .docx
          <select value={f.modelo} onChange={e => set({ modelo: e.target.value })}>
            <option value="">Escolher…</option>
            {arquivos.map(a => <option key={a}>{a}</option>)}
          </select>
        </label>
        <label>Título da tabela e equipamento na carta<input value={f.titulo} onChange={e => set({ titulo: e.target.value })} /></label>
        <div className="larga tabela-rolagem">
          <table>
            <thead><tr><th>SKU</th><th>Descrição</th><th></th></tr></thead>
            <tbody>
              {f.itens.length === 0 && <tr><td colSpan={3} className="mudo">Escolha o equipamento ou leia o pedido.</td></tr>}
              {f.itens.map((it, i) => (
                <tr key={`${it.sku}-${i}`} className={it.sku ? "" : "sub-item"}>
                  <td className="mono">{it.sku}</td>
                  <td>{it.descricao}</td>
                  <td><button type="button" className="fantasma icone-so perigo" aria-label={`Tirar ${it.descricao}`} onClick={() => set({ itens: f.itens.filter((_, k) => k !== i) })}><IconX /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {aba && (
            <label className="adicionar-item"><span><IconPlus /> Acrescentar item da LP</span>
              <select value="" onChange={e => { const it = todosLP.find(i => i.sku === e.target.value); if (it) set({ itens: [...f.itens, { sku: it.sku, descricao: it.descricao }] }) }}>
                <option value="">Escolher transdutor, software ou acessório…</option>
                {aba.blocos.map(b => <optgroup key={b.nome} label={b.nome}>{b.itens.filter(i => i.sku && !f.itens.some(x => x.sku === i.sku)).map(i => <option key={i.sku} value={i.sku}>{i.descricao}</option>)}</optgroup>)}
              </select>
            </label>
          )}
          <p className="mudo pequeno">Linhas sem SKU são os itens do kit: no Word, o SKU do kit fica mesclado ao lado delas.</p>
        </div>
      </section>

      <section className="painel grade etapa">
        <h2 className="larga">4. Valor, garantia e assinatura</h2>
        <label>Valor do equipamento (R$)<input value={f.valor} inputMode="decimal" onBlur={() => valorNum && set({ valor: moeda(valorNum).replace("R$ ", "") })} onChange={e => set({ valor: e.target.value })} placeholder="258.000,00" /></label>
        <label>Quantidade<input type="number" min={1} value={f.quantidade} onChange={e => set({ quantidade: Number(e.target.value) })} /></label>
        <div className="larga previa-cliente"><small className="mudo">Como sai no Word:</small><span className={valorNum ? "" : "amarelo"}><b>{linhaValor}</b></span>{linhasValor.map(l => <span key={l}>{l}</span>)}</div>
        <label className="larga">Garantia (vazio = fica a do modelo)<textarea rows={2} value={f.garantia} onChange={e => set({ garantia: e.target.value })} placeholder="Ex.: Garantia de 36 (trinta e seis) meses para a unidade base após a data de instalação; …" /></label>
        <label>Vendedor (assinatura)
          <select value={f.vendedor} onChange={e => set({ vendedor: e.target.value })}>
            <option value="">Escolher…</option>
            {vendedores.map(v => <option key={v.email}>{v.nome}</option>)}
          </select>
        </label>
        {vend && <div className="previa-cliente"><span>{vend.nome}</span><span>{vend.email}</span><span>{vend.fone}</span></div>}
        <div className="larga">
          <b className="pequeno">Opcionais não inclusos (tabela no fim, com o preço AVULSO da LP)</b>
          {f.opcionais.map((o, i) => (
            <div key={o.sku} className="opcional-linha"><span className="mono">{o.sku}</span><span>{o.descricao}</span><span>{o.avulso ? moeda(o.avulso) : "sem preço"}</span>
              <button type="button" className="fantasma icone-so perigo" aria-label="Tirar" onClick={() => set({ opcionais: f.opcionais.filter((_, k) => k !== i) })}><IconX /></button></div>
          ))}
          {aba && (
            <select value="" onChange={e => { const it = todosLP.find(i => i.sku === e.target.value) as ItemLP | undefined; if (it) set({ opcionais: [...f.opcionais, { sku: it.sku, descricao: it.descricao, avulso: it.avulso }] }) }}>
              <option value="">Acrescentar opcional não incluso…</option>
              {todosLP.filter(i => !f.opcionais.some(o => o.sku === i.sku)).map(i => <option key={i.sku} value={i.sku}>{i.descricao}{i.avulso ? ` — ${moeda(i.avulso)}` : ""}</option>)}
            </select>
          )}
        </div>
      </section>

      <section className="painel etapa revisao">
        <h2>5. Conferência e geração</h2>
        <dl className="dados">
          <dt>Arquivo</dt><dd>{nomeArq}.docx e .pdf</dd>
          <dt>Modelo</dt><dd>{f.modelo || "—"}</dd>
          <dt>Data</dt><dd>São Paulo, {dataProposta()}</dd>
          <dt>Em amarelo</dt><dd>{amarelos.length ? amarelos.join(", ") : "nada"}</dd>
        </dl>
        {pendencias.length > 0 && <ul className="pend erro">{pendencias.map(p => <li key={p}>{p}</li>)}</ul>}
        <div className="acoes">
          <button type="button" className="primario" disabled={gerando} onClick={gerar}><IconExcel /> Gerar Word + PDF</button>
          {resultado?.pasta && <button type="button" onClick={() => api.abrir(resultado.pasta!)}>Abrir a pasta</button>}
        </div>
        {resultado && (
          <div className={resultado.ok ? "ok-txt" : "erro-txt"} role="status">
            <p className="com-icone">{resultado.ok && !gerando && <IconOk />}{resultado.texto}</p>
            {resultado.avisos?.map(a => <p key={a} className="alerta-txt pequeno">{a}</p>)}
          </div>
        )}
      </section>
    </div>
  )
}
