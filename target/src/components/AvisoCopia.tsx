/** Sem a planilha neste computador: avisa que a tela mostra a cópia da pasta da equipe e de quando ela é. */
export function AvisoCopia({ em }: { em: string }) {
  if (!em) return null
  const quando = new Date(em)
  const hora = isNaN(+quando) ? "" : quando.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
  return (
    <p className="aviso" role="status">
      Este computador não tem a planilha FATURAMENTO: mostrando a <b>cópia da pasta da equipe</b>{hora && <>, atualizada em {hora}</>}. Dá para ver, exportar e marcar a comissão; os BOs são editados no computador que tem a planilha.
    </p>
  )
}
