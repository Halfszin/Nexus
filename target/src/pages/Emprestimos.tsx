import { useMemo, useState } from "react"
import { api, textoDoArquivo } from "../lib/api"
import { lerNF } from "../lib/nf"
import { LP, MODELOS } from "../lib/tango"
import {
  AVISO_DIAS, PRAZO_DIAS, PRAZO_MAX, alternarDevolucao, formatarValor, corSituacao, hojeSP, isoParaBR, mascaraDoc, prazoValido, validarDoc, somaDias, situacaoDe, textoSituacao, type Emprestimo,
} from "../lib/rules"
import { Tempo } from "../components/Tempo"
import { Esqueleto, Filtros, Gaveta, Metricas, Painel, Vazio } from "../components/ui/base"
import { IconAlerta, IconBusca, IconCaixa, IconExcel, IconCalendarTime, IconDevolver, IconFileUpload, IconMaleta, IconPlus, IconRelogio, IconSetaBaixo, IconSetaCima } from "../components/ui/icons"

type Form = { nf: string; dataNF: string; cliente: string; cnpj: string; equipamento: string; modelo: string; numeroSerie: string; obs: string; dataDevolucao: string; prazo: string; valorNF: string; cidade: string; uf: string }
const vazio = (): Form => ({ nf: "", dataNF: "", cliente: "", cnpj: "", equipamento: "", modelo: "", numeroSerie: "", obs: "", dataDevolucao: "", prazo: String(PRAZO_DIAS), valorNF: "", cidade: "", uf: "" })
type Msg = { texto: string; tipo?: "erro" | "alerta" }

type Filtro = "todos" | "abertos" | "expirando" | "vencidos" | "devolvidos"
type Coluna = "equipamento" | "cliente" | "nf" | "emissao" | "vencimento"
const POR_PAGINA = 20
type Visao = "cartoes" | "lista"
const lerVisao = (): Visao => { try { return localStorage.getItem("visaoEmprestimos") === "lista" ? "lista" : "cartoes" } catch { return "cartoes" } }

type Props = { lista: Emprestimo[]; carregando: boolean; salvar: (l: Emprestimo[]) => Promise<void> | void }

export default function Emprestimos({ lista, carregando, salvar }: Props) {
  const [busca, setBusca] = useState("")
  const [filtro, setFiltro] = useState<Filtro>("abertos")
  const [ordem, setOrdem] = useState<{ col: Coluna; desc: boolean }>({ col: "vencimento", desc: false })
  const [pagina, setPagina] = useState(0)
  const [detalhe, setDetalhe] = useState<string | null>(null)
  const [form, setForm] = useState<{ editando: Emprestimo | null } | null>(null)
  const [aviso, setAviso] = useState<Msg>({ texto: "" })
  const [visao, setVisao] = useState<Visao>(lerVisao) // cartões é o padrão; a escolha fica lembrada
  const trocarVisao = (v: Visao) => { setVisao(v); try { localStorage.setItem("visaoEmprestimos", v) } catch { /* só não lembra */ } }

  const hoje = hojeSP()
  const todos = useMemo(() => lista.map(e => ({ e, s: situacaoDe(e, hoje) })), [lista, hoje])
  const de: Record<Filtro, (x: (typeof todos)[number]) => boolean> = {
    todos: () => true,
    abertos: x => !x.e.devolvido,
    expirando: x => !x.e.devolvido && x.s.status === "alerta",
    vencidos: x => !x.e.devolvido && x.s.status === "vencido",
    devolvidos: x => x.e.devolvido,
  }
  const termo = busca.trim().toLowerCase()
  const chave: Record<Coluna, (x: (typeof todos)[number]) => string> = {
    equipamento: x => (x.e.modelo || x.e.equipamento).toLowerCase(),
    cliente: x => x.e.cliente.toLowerCase(),
    nf: x => x.e.nf.padStart(12, "0"),
    emissao: x => x.e.dataNF,
    vencimento: x => (x.e.devolvido ? "9" : "0") + x.s.vence, // devolvidos por último
  }
  const filtrados = todos
    .filter(de[filtro])
    .filter(x => !termo || [x.e.cliente, x.e.nf, x.e.modelo, x.e.numeroSerie, x.e.equipamento, x.e.cnpj, x.e.cidade].some(v => v?.toLowerCase().includes(termo)))
    .sort((a, b) => chave[ordem.col](a).localeCompare(chave[ordem.col](b)) * (ordem.desc ? -1 : 1))
  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA))
  const pag = Math.min(pagina, paginas - 1)
  const visiveis = filtrados.slice(pag * POR_PAGINA, (pag + 1) * POR_PAGINA)

  const ordenar = (col: Coluna) => (setOrdem(o => ({ col, desc: o.col === col ? !o.desc : false })), setPagina(0))
  const Th = ({ col, children }: { col: Coluna; children: string }) => (
    <th aria-sort={ordem.col === col ? (ordem.desc ? "descending" : "ascending") : undefined}>
      <button type="button" className="ordenar" onClick={() => ordenar(col)}>
        {children}{ordem.col === col && (ordem.desc ? <IconSetaBaixo /> : <IconSetaCima />)}
      </button>
    </th>
  )

  const sel = todos.find(x => x.e.id === detalhe)
  const verNF = (e: Emprestimo) => e.arquivoNF && api.abrirNF(e.arquivoNF).then(r => r && setAviso({ texto: `Não foi possível abrir a nota: ${r}`, tipo: "erro" }))
  const excluir = async (e: Emprestimo) => {
    if (!(await api.confirmar(`Excluir o empréstimo da NF ${e.nf}? A cópia da nota anexada também será apagada.`, "Excluir"))) return
    await api.excluirEmprestimo(e.id) // explícito: na pasta compartilhada, só o que foi excluído some
    await salvar(lista.filter(x => x.id !== e.id))
    if (e.arquivoNF) await api.apagarNF(e.arquivoNF).catch(() => {})
    setDetalhe(null)
  }

  if (carregando) return <Painel titulo="Carregando empréstimos…"><Esqueleto /></Painel>

  // indicadores do antigo Painel: clicar filtra a lista
  const mes = hoje.slice(0, 7)
  const nAbertos = todos.filter(de.abertos).length, nExpirando = todos.filter(de.expirando).length, nVencidos = todos.filter(de.vencidos).length
  const devolvidos = todos.filter(de.devolvidos)
  const filtrar = (f: Filtro) => () => (setFiltro(f), setPagina(0))
  const devolver = (ev: React.MouseEvent, e: Emprestimo) => (ev.stopPropagation(), salvar(alternarDevolucao(lista, e.id)))

  // todas as notas (não só o filtro da tela), por vencimento; a coluna Situação tem filtro no Excel
  const exportar = async () => {
    const numero = (v?: string) => { const n = Number(String(v ?? "").replace(/\./g, "").replace(",", ".")); return v && isFinite(n) ? n : v }
    const linhas = [...todos].sort((a, b) => chave.vencimento(a).localeCompare(chave.vencimento(b))).map(({ e, s }) => [
      e.modelo, e.equipamento, e.numeroSerie, e.nf, e.dataNF, s.prazo, s.vence,
      e.devolvido ? `Devolvido${s.noPrazo ? "" : " com atraso"}` : textoSituacao(s), e.devolvido ? undefined : s.restam, e.devolvido ? e.dataDevolucao : undefined,
      e.cliente, e.cnpj, e.cidade, e.uf, numero(e.valorNF), e.obs,
    ])
    const r = await api.exportarExcel({
      nome: "Empréstimos", aba: "Empréstimos", linhas,
      colunas: ["Modelo", "Equipamento", "Nº de série", "Nº da NF", "Data de emissão", "Prazo (dias)", "Vencimento", "Situação", "Dias para vencer", "Devolvido em", "Cliente", "CNPJ / CPF", "Cidade", "UF", "Valor da NF (R$)", "Observação"],
    })
    if (r.erro) setAviso({ texto: `Não foi possível exportar: ${r.erro}`, tipo: "erro" })
    else if (r.caminho) setAviso({ texto: `${linhas.length} empréstimo(s) exportado(s) para ${r.caminho}` })
  }

  return (
    <div className="pilha">
      {lista.length > 0 && <Metricas itens={[
        { rotulo: "Em aberto", valor: nAbertos, detalhe: `${todos.filter(x => !x.e.devolvido && x.s.status === "meio").length} na metade do prazo`, onClick: filtrar("abertos"), icone: <IconMaleta />, cor: "azul" },
        { rotulo: `Expiram em até ${AVISO_DIAS} dias`, valor: nExpirando, tom: nExpirando ? "alerta" : undefined, detalhe: nExpirando ? "Precisam de atenção" : "Nenhum perto de vencer", onClick: filtrar("expirando"), icone: <IconRelogio />, cor: "roxo" },
        { rotulo: "Vencidos", valor: nVencidos, tom: nVencidos ? "erro" : undefined, detalhe: nVencidos ? "Registre a devolução ou cobre o cliente" : "Nenhum vencido", onClick: filtrar("vencidos"), icone: <IconAlerta />, cor: "verde" },
        { rotulo: "Devolvidos no mês", valor: devolvidos.filter(x => (x.e.dataDevolucao ?? "").startsWith(mes)).length, detalhe: `${devolvidos.filter(x => !x.s.noPrazo).length} com atraso no total`, onClick: filtrar("devolvidos"), icone: <IconDevolver />, cor: "laranja" },
      ]} />}
      <div className="barra-ferramentas">
        <label className="busca">
          <IconBusca />
          <input type="search" aria-label="Buscar empréstimos" placeholder="Buscar cliente, NF, modelo ou nº de série" value={busca} onChange={e => (setBusca(e.target.value), setPagina(0))} />
        </label>
        <Filtros rotulo="Situação" valor={filtro} onChange={f => (setFiltro(f), setPagina(0))} opcoes={[
          { id: "abertos", nome: "Em aberto", n: todos.filter(de.abertos).length },
          { id: "expirando", nome: `Expiram em ${AVISO_DIAS} dias`, n: todos.filter(de.expirando).length },
          { id: "vencidos", nome: "Vencidos", n: todos.filter(de.vencidos).length },
          { id: "devolvidos", nome: "Devolvidos", n: todos.filter(de.devolvidos).length },
          { id: "todos", nome: "Todos", n: todos.length },
        ]} />
        <div className="acoes-barra empurra">
        <div className="alternar-visao" role="radiogroup" aria-label="Forma de ver">
          <button type="button" role="radio" aria-checked={visao === "cartoes"} onClick={() => trocarVisao("cartoes")}>Cartões</button>
          <button type="button" role="radio" aria-checked={visao === "lista"} onClick={() => trocarVisao("lista")}>Lista</button>
        </div>
        <button type="button" className="contorno" disabled={!lista.length} onClick={exportar} title="Todas as notas, com modelo, nº de série, datas, NF, cliente e situação"><IconExcel /> Exportar para Excel</button>
        <button type="button" className="primario" onClick={() => setForm({ editando: null })}><IconPlus /> Novo empréstimo</button>
        </div>
      </div>
      {aviso.texto && <p className={aviso.tipo === "erro" ? "erro-txt" : "mudo"} role="status">{aviso.texto}</p>}

      {lista.length === 0 ? (
        <Painel>
          <Vazio icone={<IconCalendarTime />} titulo="Nenhum empréstimo registrado" acao={<button type="button" className="primario" onClick={() => setForm({ editando: null })}><IconPlus /> Novo empréstimo</button>}>
            Anexe a nota fiscal e o app preenche número, data, cliente, modelo e nº de série.
          </Vazio>
        </Painel>
      ) : filtrados.length === 0 ? (
        <Painel>
          <Vazio titulo={termo ? `Nada encontrado para "${busca.trim()}"` : "Nenhum empréstimo nesta situação"} acao={<button type="button" onClick={() => (setBusca(""), setFiltro("todos"))}>Limpar busca e filtro</button>} />
        </Painel>
      ) : visao === "cartoes" ? (
        <>
          <div className="cartoes-emprestimo">
            {visiveis.map(({ e, s }) => (
              <article key={e.id} role="button" tabIndex={0} className={`cartao-emp ${e.devolvido ? "devolvido" : corSituacao[s.status]}`}
                onClick={() => setDetalhe(e.id)} onKeyDown={ev => ev.key === "Enter" && setDetalhe(e.id)}>
                <header><span className="linha-icone"><IconCaixa /></span><Situacao e={e} s={s} /></header>
                <b className="cartao-emp-titulo">{e.modelo || e.equipamento}</b>
                <span className="cartao-emp-cliente">{e.cliente}</span>
                <span className="mudo pequeno">NF {e.nf} · emissão {isoParaBR(e.dataNF)}{e.numeroSerie ? ` · S/N ${e.numeroSerie}` : ""}</span>
                <Tempo s={s} devolvido={e.devolvido} />
                <footer>
                  {e.arquivoNF && <button type="button" className="contorno" onClick={ev => (ev.stopPropagation(), verNF(e))}>Ver NF</button>}
                  {!e.devolvido && <button type="button" className="primario" onClick={ev => devolver(ev, e)}>Registrar devolução</button>}
                </footer>
              </article>
            ))}
          </div>
          {paginas > 1 && (
            <div className="paginacao">
              <span>{pag * POR_PAGINA + 1}–{pag * POR_PAGINA + visiveis.length} de {filtrados.length}</span>
              <button type="button" disabled={pag === 0} onClick={() => setPagina(pag - 1)}>Anterior</button>
              <button type="button" disabled={pag >= paginas - 1} onClick={() => setPagina(pag + 1)}>Próxima</button>
            </div>
          )}
        </>
      ) : (
        <div className="tabela-rolagem">
          <table className="clicavel">
            <thead>
              <tr><Th col="equipamento">Equipamento</Th><Th col="cliente">Cliente</Th><Th col="nf">NF</Th><Th col="emissao">Emissão</Th><Th col="vencimento">Vencimento</Th><th>Tempo</th><th>Situação</th></tr>
            </thead>
            <tbody>
              {visiveis.map(({ e, s }) => (
                <tr key={e.id} className={e.devolvido ? "devolvido" : undefined} onClick={() => setDetalhe(e.id)}>
                  <td>
                    {/* o botão dá acesso pelo teclado; a linha inteira também abre */}
                    <button type="button" className="link" onClick={ev => (ev.stopPropagation(), setDetalhe(e.id))}>{e.modelo || e.equipamento}</button>
                    {e.numeroSerie && <div className="mudo pequeno">S/N {e.numeroSerie}</div>}
                  </td>
                  <td>{e.cliente}{(e.cidade || e.uf) && <div className="mudo pequeno">{[e.cidade, e.uf].filter(Boolean).join(" / ")}</div>}</td>
                  <td>{e.nf}</td>
                  <td>{isoParaBR(e.dataNF)}</td>
                  <td>{isoParaBR(s.vence)}</td>
                  <td><Tempo s={s} devolvido={e.devolvido} /></td>
                  <td><Situacao e={e} s={s} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="paginacao">
            <span>{pag * POR_PAGINA + 1}–{pag * POR_PAGINA + visiveis.length} de {filtrados.length}</span>
            <button type="button" disabled={pag === 0} onClick={() => setPagina(pag - 1)}>Anterior</button>
            <button type="button" disabled={pag >= paginas - 1} onClick={() => setPagina(pag + 1)}>Próxima</button>
          </div>
        </div>
      )}

      {sel && (
        <Gaveta
          aberta titulo={`${sel.e.modelo || sel.e.equipamento} · NF ${sel.e.nf}`} sub={[sel.e.cliente, sel.e.cnpj].filter(Boolean).join(" · ")} fechar={() => setDetalhe(null)}
          rodape={
            <>
              <button type="button" className="perigo fantasma" onClick={() => excluir(sel.e)}>Excluir</button>
              <span className="empurra" />
              <button type="button" onClick={() => (setForm({ editando: sel.e }), setDetalhe(null))}>Editar</button>
              <button type="button" className={sel.e.devolvido ? undefined : "primario"} onClick={() => salvar(alternarDevolucao(lista, sel.e.id))}>{sel.e.devolvido ? "Reabrir empréstimo" : "Registrar devolução"}</button>
            </>
          }
        >
          <Situacao e={sel.e} s={sel.s} />
          <Tempo s={sel.s} devolvido={sel.e.devolvido} />
          <ol className="linha-tempo">
            <li className="ok"><span>Nota emitida</span><time>{isoParaBR(sel.e.dataNF)}</time></li>
            <li className={sel.s.dia >= sel.s.prazo / 2 ? "alerta" : ""}><span>Metade do prazo</span><time>{isoParaBR(somaDias(sel.e.dataNF, Math.ceil(sel.s.prazo / 2)))}</time></li>
            <li className={sel.s.restam <= AVISO_DIAS ? "erro" : ""}><span>Aviso de {AVISO_DIAS} dias</span><time>{isoParaBR(somaDias(sel.e.dataNF, sel.s.prazo - AVISO_DIAS))}</time></li>
            <li className={sel.s.status === "vencido" && !sel.e.devolvido ? "erro" : ""}><span>Vencimento ({sel.s.prazo} dias)</span><time>{isoParaBR(sel.s.vence)}</time></li>
            {sel.e.devolvido && <li className={sel.s.noPrazo ? "ok" : "alerta"}><span>Devolvido{sel.s.noPrazo ? "" : " com atraso"}</span><time>{isoParaBR(sel.e.dataDevolucao ?? "")}</time></li>}
          </ol>
          <dl className="dados">
            <dt>Equipamento</dt><dd>{sel.e.equipamento}</dd>
            {sel.e.numeroSerie && <><dt>Nº de série</dt><dd>{sel.e.numeroSerie}</dd></>}
            {sel.e.valorNF && <><dt>Valor da nota</dt><dd>R$ {sel.e.valorNF}</dd></>}
            {(sel.e.cidade || sel.e.uf) && <><dt>Local</dt><dd>{[sel.e.cidade, sel.e.uf].filter(Boolean).join(" / ")}</dd></>}
            {sel.e.obs && <><dt>Observação</dt><dd>{sel.e.obs}</dd></>}
            <dt>Nota fiscal</dt><dd>{sel.e.arquivoNF ? <button type="button" className="link" onClick={() => verNF(sel.e)}>Abrir a nota anexada</button> : <span className="mudo">nenhuma nota anexada</span>}</dd>
          </dl>
        </Gaveta>
      )}

      {form && <FormEmprestimo lista={lista} salvar={salvar} editando={form.editando} fechar={() => setForm(null)} pronto={t => setAviso({ texto: t })} />}
    </div>
  )
}

function Situacao({ e, s }: { e: Emprestimo; s: ReturnType<typeof situacaoDe> }) {
  return (
    <span className={`selo ${e.devolvido ? (s.noPrazo ? "neutro" : "aviso") : { ok: "ok", alerta: "aviso", vencido: "erro" }[corSituacao[s.status]]}`}>
      {e.devolvido ? `Devolvido ${isoParaBR(e.dataDevolucao ?? "")}${s.noPrazo ? "" : " (atrasado)"}` : textoSituacao(s)}
    </span>
  )
}

/** Cadastro e edição, no painel lateral. Anexar a NF preenche os campos. */
function FormEmprestimo({ lista, salvar, editando, fechar, pronto }: { lista: Emprestimo[]; salvar: Props["salvar"]; editando: Emprestimo | null; fechar: () => void; pronto: (t: string) => void }) {
  const [f, setF] = useState<Form>(() => editando
    ? { nf: editando.nf, dataNF: editando.dataNF, cliente: editando.cliente, cnpj: editando.cnpj ?? "", equipamento: editando.equipamento, modelo: editando.modelo ?? "", numeroSerie: editando.numeroSerie ?? "", obs: editando.obs, dataDevolucao: editando.dataDevolucao ?? "", prazo: String(editando.prazo ?? PRAZO_DIAS), valorNF: editando.valorNF ?? "", cidade: editando.cidade ?? "", uf: editando.uf ?? "" }
    : vazio())
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [lidos, setLidos] = useState<Set<keyof Form>>(new Set()) // campos preenchidos pela nota (destacados)
  const [msg, setMsg] = useState<Msg>({ texto: "" })
  const [lendo, setLendo] = useState(false)
  const [salvando, setSalvando] = useState(false)
  // CNPJ válido: cliente, cidade e UF vazios vêm da Receita (o que já está preenchido não muda)
  const buscarCNPJ = async () => {
    if (validarDoc(f.cnpj).tipo !== "CNPJ" || (f.cliente && f.cidade && f.uf)) return
    const c = await api.propostaCNPJ(f.cnpj)
    if (!c.razao) { setMsg({ tipo: "alerta", texto: `CNPJ: ${c.erro}` }); return }
    setF(x => ({ ...x, cliente: x.cliente || c.razao!, cidade: x.cidade || c.cidade || "", uf: x.uf || c.uf || "" }))
    setMsg({ tipo: c.situacao && c.situacao !== "ATIVA" ? "alerta" : undefined, texto: `Dados da Receita: ${c.razao}${c.cidade ? ` · ${c.cidade}/${c.uf}` : ""}${c.situacao && c.situacao !== "ATIVA" ? ` · ATENÇÃO: CNPJ ${c.situacao}` : ""}` })
  }
  const muda = (k: keyof Form, v: string) => (setF(x => ({ ...x, [k]: v })), setLidos(l => (l.delete(k) ? new Set(l) : l)))
  const campo = (k: keyof Form) => ({ value: f[k], className: lidos.has(k) ? "lido" : undefined, onChange: (e: React.ChangeEvent<HTMLInputElement>) => muda(k, e.target.value) })

  // anexou a NF: lê e preenche; o que o usuário já digitou é trocado pelo que está na nota
  const anexar = async (arq?: File) => {
    if (!arq) return
    setArquivo(arq)
    setLendo(true)
    setMsg({ texto: /\.pdf$/i.test(arq.name) ? "Lendo a nota…" : "Lendo a imagem da nota (pode levar ~30 s)…" })
    try {
      const { texto, ocr } = await textoDoArquivo(arq)
      const r = lerNF(texto, [...MODELOS, ...Object.keys(LP.modelos)])
      const novos: Partial<Form> = { nf: r.nf, dataNF: r.dataNF, cliente: r.cliente, cnpj: r.cnpj && mascaraDoc(r.cnpj), equipamento: r.equipamento, modelo: r.modelo, numeroSerie: r.numeroSerie, valorNF: r.valorTotal, cidade: r.cidade, uf: r.uf, prazo: r.prazo && r.prazo <= PRAZO_MAX ? String(r.prazo) : "" }
      const achados = (Object.keys(novos) as (keyof Form)[]).filter(k => novos[k])
      setF(x => ({ ...x, ...Object.fromEntries(achados.map(k => [k, novos[k]])), obs: x.obs || r.natureza }))
      setLidos(new Set(achados))
      const avisos = [...r.avisos, ...(r.prazo && r.prazo > PRAZO_MAX ? [`a nota indica período de ${r.prazo} dias, acima do máximo de ${PRAZO_MAX} do app: ajuste o prazo`] : []), ...(ocr ? ["lido por OCR: confira cada campo"] : [])]
      setMsg(avisos.length ? { texto: `Campos em azul vieram da nota. Atenção: ${avisos.join("; ")}.`, tipo: "alerta" } : { texto: "Campos em azul vieram da nota. Confira antes de salvar." })
    } catch (e) {
      setMsg({ texto: `Não foi possível ler a nota: ${(e as Error).message}. Preencha à mão.`, tipo: "erro" })
    } finally {
      setLendo(false)
    }
  }

  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (f.dataNF > hojeSP()) return setMsg({ texto: "A data da nota está no futuro.", tipo: "erro" })
    if (f.dataDevolucao && f.dataDevolucao < f.dataNF) return setMsg({ texto: "A devolução não pode ser antes da nota.", tipo: "erro" })
    const prazo = Number(f.prazo)
    if (!prazoValido(prazo)) return setMsg({ texto: `O prazo do empréstimo vai de 1 a ${PRAZO_MAX} dias.`, tipo: "erro" })
    setSalvando(true)
    try {
      const id = editando?.id ?? crypto.randomUUID()
      let arquivoNF = editando?.arquivoNF
      if (arquivo) {
        const novo = await api.guardarNF(id, arquivo.name, new Uint8Array(await arquivo.arrayBuffer()))
        if (arquivoNF && arquivoNF !== novo) await api.apagarNF(arquivoNF)
        arquivoNF = novo
      }
      const { dataDevolucao, ...dados } = f
      const registro: Emprestimo = { ...dados, prazo, id, arquivoNF, devolvido: editando?.devolvido ?? false, dataDevolucao: editando?.devolvido ? dataDevolucao || editando.dataDevolucao : undefined }
      await salvar(editando ? lista.map(e => (e.id === id ? registro : e)) : [...lista, registro])
      pronto(editando ? `Alterações da NF ${f.nf} salvas.` : `Empréstimo da NF ${f.nf} adicionado.`)
      fechar()
    } catch (e) {
      setMsg({ texto: `Não foi possível salvar: ${(e as Error).message}`, tipo: "erro" })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Gaveta
      aberta titulo={editando ? `Editar NF ${editando.nf}` : "Novo empréstimo"} fechar={fechar}
      rodape={
        <>
          <button type="button" onClick={fechar}>Cancelar</button>
          <button type="submit" form="form-emprestimo" className="primario" disabled={lendo || salvando}>{salvando ? "Salvando…" : editando ? "Salvar alterações" : "Adicionar empréstimo"}</button>
        </>
      }
    >
      <form id="form-emprestimo" className="grade estreita" onSubmit={enviar}>
        <label className="larga soltar compacto">
          <IconFileUpload />
          <b>{arquivo ? `Nota anexada: ${arquivo.name}` : editando?.arquivoNF ? "Trocar a nota anexada" : "Anexe a nota fiscal (PDF ou imagem)"}</b>
          <span className="mudo">os campos são preenchidos automaticamente</span>
          <input hidden type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={e => (anexar(e.target.files?.[0]), (e.target.value = ""))} />
        </label>
        {msg.texto && <p className={`larga pequeno ${msg.tipo === "erro" ? "erro-txt" : msg.tipo === "alerta" ? "alerta-txt" : "mudo"}`} role="status">{msg.texto}</p>}
        <label>Nº da NF<input required {...campo("nf")} /></label>
        <label>Data de emissão<input required type="date" {...campo("dataNF")} /></label>
        <label className="larga">Cliente (destinatário)<input required {...campo("cliente")} /></label>
        <label>CNPJ / CPF<input {...campo("cnpj")} inputMode="numeric" maxLength={18} placeholder="CPF ou CNPJ" onChange={e => muda("cnpj", mascaraDoc(e.target.value))} onBlur={buscarCNPJ} /></label>
        <label>Prazo (dias)<input required type="number" min={1} max={PRAZO_MAX} step={1} {...campo("prazo")} /><small className="mudo">até {PRAZO_MAX} dias</small></label>
        <label className="larga">Equipamento (descrição da nota)<input required {...campo("equipamento")} /></label>
        <label>Modelo<input list="modelos-conhecidos" placeholder="V4, V6, HERA Z20…" {...campo("modelo")} /></label>
        <datalist id="modelos-conhecidos">{MODELOS.map(m => <option key={m} value={m} />)}</datalist>
        <label>Nº de série<input {...campo("numeroSerie")} placeholder="S…" onChange={e => muda("numeroSerie", e.target.value.toUpperCase().trim())} /></label>
        <label className="larga">Valor total da nota (R$)<input {...campo("valorNF")} inputMode="decimal" placeholder="350.000,00" onBlur={() => muda("valorNF", formatarValor(f.valorNF))} /></label>
        <label>Cidade do equipamento<input {...campo("cidade")} /></label>
        <label>UF<input {...campo("uf")} maxLength={2} onChange={e => muda("uf", e.target.value.toUpperCase())} /></label>
        {editando?.devolvido && <label>Data da devolução<input type="date" {...campo("dataDevolucao")} /></label>}
        <label className="larga">Observação<input {...campo("obs")} /></label>
      </form>
    </Gaveta>
  )
}
