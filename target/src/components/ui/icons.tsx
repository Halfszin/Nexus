// Ícones do Tabler (licença MIT), desenhados aqui: traço de 2 px, herdam a cor do texto.
import type { ReactNode } from "react"
import type { Status } from "../../lib/validar"

function Icon({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg className={["icone", className].filter(Boolean).join(" ")} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  )
}
type P = { className?: string }

export const IconFileUpload = (p: P) => <Icon {...p}><path d="M14 3v4a1 1 0 0 0 1 1h4" /><path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2z" /><path d="M12 11v6" /><path d="M9.5 13.5l2.5 -2.5l2.5 2.5" /></Icon>
export const IconCalendarTime = (p: P) => <Icon {...p}><path d="M11.795 21h-6.795a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v4" /><path d="M18 18m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0" /><path d="M15 3v4" /><path d="M7 3v4" /><path d="M3 11h16" /><path d="M18 16.496v1.504l1 1" /></Icon>
export const IconErro = (p: P) => <Icon {...p}><path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0" /><path d="M10 10l4 4m0 -4l-4 4" /></Icon>
export const IconAlerta = (p: P) => <Icon {...p}><path d="M12 9v4" /><path d="M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0z" /><path d="M12 16h.01" /></Icon>
export const IconOk = (p: P) => <Icon {...p}><path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0" /><path d="M9 12l2 2l4 -4" /></Icon>
export const IconCheck = (p: P) => <Icon {...p}><path d="M5 12l5 5l10 -10" /></Icon>
export const IconX = (p: P) => <Icon {...p}><path d="M18 6l-12 12" /><path d="M6 6l12 12" /></Icon>
export const IconPlus = (p: P) => <Icon {...p}><path d="M12 5l0 14" /><path d="M5 12l14 0" /></Icon>
export const IconBusca = (p: P) => <Icon {...p}><path d="M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0" /><path d="M21 21l-6 -6" /></Icon>
export const IconSetaCima = (p: P) => <Icon {...p}><path d="M12 5l0 14" /><path d="M18 11l-6 -6" /><path d="M6 11l6 -6" /></Icon>
export const IconSetaBaixo = (p: P) => <Icon {...p}><path d="M12 5l0 14" /><path d="M18 13l-6 6" /><path d="M6 13l6 6" /></Icon>
export const IconSetaDireita = (p: P) => <Icon {...p}><path d="M9 6l6 6l-6 6" /></Icon>
export const IconSetaEsquerda = (p: P) => <Icon {...p}><path d="M15 6l-6 6l6 6" /></Icon>

/** Ícone de situação de uma conferência: erro, conferir, correto. */
export const IconStatus = ({ s, className }: { s: Status; className?: string }) =>
  s === "erro" ? <IconErro className={className} /> : s === "aviso" ? <IconAlerta className={className} /> : <IconOk className={className} />
export const IconMaleta = (p: P) => <Icon {...p}><path d="M3 9a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-9z" /><path d="M8 7v-2a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v2" /><path d="M12 12l0 .01" /><path d="M3 13a20 20 0 0 0 18 0" /></Icon>
export const IconRelogio = (p: P) => <Icon {...p}><path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0" /><path d="M12 7v5l3 3" /></Icon>
export const IconDevolver = (p: P) => <Icon {...p}><path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4" /><path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4" /></Icon>
export const IconCaixa = (p: P) => <Icon {...p}><path d="M12 3l8 4.5l0 9l-8 4.5l-8 -4.5l0 -9l8 -4.5" /><path d="M12 12l8 -4.5" /><path d="M12 12l0 9" /><path d="M12 12l-8 -4.5" /></Icon>
export const IconExcel = (p: P) => <Icon {...p}><path d="M14 3v4a1 1 0 0 0 1 1h4" /><path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2z" /><path d="M10 12l4 5" /><path d="M14 12l-4 5" /></Icon>
export const IconCarrinho = (p: P) => <Icon {...p}><path d="M6 19m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /><path d="M17 19m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /><path d="M17 17h-11v-14h-2" /><path d="M6 5l14 1l-1 7h-13" /></Icon>
export const IconBarras = (p: P) => <Icon {...p}><path d="M3 13a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z" /><path d="M15 9a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z" /><path d="M9 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z" /><path d="M4 20h14" /></Icon>
export const IconTrofeu = (p: P) => <Icon {...p}><path d="M8 21l8 0" /><path d="M12 17l0 4" /><path d="M7 4l10 0" /><path d="M17 4v8a5 5 0 0 1 -10 0v-8" /><path d="M5 9m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /><path d="M19 9m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /></Icon>
export const IconAmpulheta = (p: P) => <Icon {...p}><path d="M6.5 7h11" /><path d="M6.5 17h11" /><path d="M6 20v-2a6 6 0 1 1 12 0v2a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1z" /><path d="M6 4v2a6 6 0 1 0 12 0v-2a1 1 0 0 0 -1 -1h-10a1 1 0 0 0 -1 1z" /></Icon>
export const IconPessoas = (p: P) => <Icon {...p}><path d="M9 7m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0" /><path d="M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /><path d="M21 21v-2a4 4 0 0 0 -3 -3.85" /></Icon>
export const IconMonitor = (p: P) => <Icon {...p}><path d="M3 5a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-10z" /><path d="M7 20h10" /><path d="M9 16v4" /><path d="M15 16v4" /></Icon>
export const IconCaminhao = (p: P) => <Icon {...p}><path d="M7 17m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /><path d="M17 17m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /><path d="M5 17h-2v-11a1 1 0 0 1 1 -1h9v12m-4 0h6m4 0h2v-6h-8m0 -5h5l3 5" /></Icon>
export const IconAlvo = (p: P) => <Icon {...p}><path d="M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" /><path d="M12 12m-5 0a5 5 0 1 0 10 0a5 5 0 1 0 -10 0" /><path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" /></Icon>
export const IconBaixar = (p: P) => <Icon {...p}><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2" /><path d="M7 11l5 5l5 -5" /><path d="M12 4l0 12" /></Icon>
export const IconGrafico = (p: P) => <Icon {...p}><path d="M3 17l6 -6l4 4l8 -8" /><path d="M14 7l7 0l0 7" /></Icon>
