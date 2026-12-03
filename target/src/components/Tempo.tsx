import { corSituacao, type situacao } from "../lib/rules"

/** Barra do tempo de empréstimo: verde no começo, amarela da metade em diante, vermelha nos últimos 5 dias. */
export function Tempo({ s, devolvido = false }: { s: ReturnType<typeof situacao>; devolvido?: boolean }) {
  const pct = Math.min(100, Math.max(0, (s.dia / s.prazo) * 100))
  const cor = devolvido ? "neutro" : corSituacao[s.status]
  return (
    <div className="tempo" title={`Dia ${s.dia} de ${s.prazo}`}>
      <div className="tempo-barra" role="progressbar" aria-valuemin={0} aria-valuemax={s.prazo} aria-valuenow={Math.min(s.dia, s.prazo)} aria-label={`Dia ${s.dia} de ${s.prazo}`}>
        <span className={`tempo-cheio ${cor}`} style={{ width: `${pct}%` }} />
      </div>
      <small>dia {s.dia} de {s.prazo}</small>
    </div>
  )
}

