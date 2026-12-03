"use client"

import * as React from "react"
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react"

/**
 * Floating Dock — uma barra de ícones flutuante, como a dock do macOS: o ícone sob o mouse cresce, os vizinhos crescem
 * menos conforme a distância, e o nome dele aparece num balão por cima.
 *
 * Na tela larga (768 px ou mais) é a dock. Na estreita, um botão redondo que abre os ícones numa coluna, para cima.
 *
 * - Cada item é um link (com href) ou um botão (com onClick). Com active, ganha um ponto embaixo, como o app aberto
 * na dock do macOS, e o leitor de tela o lê como a página atual.
 * - O crescer segue o mouse e a caneta; no toque, nada fica preso grande. Pelo teclado, o foco mostra o balão.
 * - As cores vêm de variáveis CSS (--fd-bg, --fd-item, --fd-icon…), com um tema claro e um escuro (theme).
 * - Funciona dentro de um elemento com transform: scale (um zoom, uma prévia encolhida): a distância desconta a escala.
 * - Com vertical, vira uma coluna compacta na lateral: segue o mouse para cima e para baixo, cresce para a direita e o
 * balão sai ao lado.
 *
 * Posição, margem e largura aceitam as classes do projeto (Tailwind, CSS Modules, CSS comum). Os ícones do botão são
 * os do Tabler (licença MIT), desenhados aqui.
 *
 * O React e o Motion são os únicos imports. Sem Tailwind, sem arquivo CSS.
 */

export type FloatingDockItem = {
  /** O nome do item: vai no balão e é o que o leitor de tela lê. */
  title: string
  /** Um <svg> ou um <img>: ele ocupa o espaço do ícone inteiro. */
  icon: React.ReactNode
  /** Com href, o item é um link. */
  href?: string
  /** O clique no item, com ou sem href. */
  onClick?: React.MouseEventHandler<HTMLElement>
  /** O item da página atual: um ponto embaixo dele (na coluna lateral, um traço à esquerda e fundo azul). */
  active?: boolean
  /** Um número no canto do ícone (ex.: empréstimos em aberto); o leitor de tela o lê junto com o nome. */
  badge?: string | number
}

export type FloatingDockProps = {
  items: FloatingDockItem[]
  /** A classe da dock, na tela larga. */
  desktopClassName?: string
  /** A classe do botão e da coluna, na tela estreita. */
  mobileClassName?: string
  /** O tema das cores. */
  theme?: "light" | "dark"
  /** O nome da navegação para o leitor de tela. */
  label?: string
  /** Coluna compacta na lateral da tela, em vez da barra embaixo. */
  vertical?: boolean
}

// O React 19 sobe uma <style> com href e precedence para o <head>, uma vez só para todas as docks. O React 18 não conhece
// isso: lá ela vai dentro da dock, escondida e com o CSS cru, porque como filho de texto o SSR do 18 escaparia as aspas
// e quebraria os seletores.
const HOISTS_STYLES = Number(React.version.split(".")[0]) >= 19

function FloatingDockStyles() {
  if (HOISTS_STYLES) {
    const hoist = { href: "floating-dock", precedence: "default" } as React.StyleHTMLAttributes<HTMLStyleElement>
    return <style {...hoist}>{FD_CSS}</style>
  }
  return <style hidden dangerouslySetInnerHTML={{ __html: FD_CSS }} />
}

export function FloatingDock({ items, desktopClassName, mobileClassName, theme = "light", label = "Navegação", vertical = false }: FloatingDockProps) {
  return (
    <MotionConfig reducedMotion="user">
      <FloatingDockStyles />
      <FloatingDockDesktop items={items} className={desktopClassName} theme={theme} label={label} vertical={vertical} />
      <FloatingDockMobile items={items} className={mobileClassName} theme={theme} label={label} />
    </MotionConfig>
  )
}

type PartProps = { items: FloatingDockItem[]; className?: string; theme: "light" | "dark"; label: string; vertical?: boolean }

function cx(...names: (string | false | undefined)[]) {
  return names.filter(Boolean).join(" ")
}

/** O link ou o botão de um item. */
function ItemControl({
  item,
  className,
  children,
  onFocus,
  onBlur,
  onClick,
}: {
  item: FloatingDockItem
  className: string
  children: React.ReactNode
  onFocus?: React.FocusEventHandler<HTMLElement>
  onBlur?: React.FocusEventHandler<HTMLElement>
  onClick?: React.MouseEventHandler<HTMLElement>
}) {
  const common = {
    className,
    "aria-label": item.badge != null ? `${item.title} (${item.badge})` : item.title,
    "aria-current": item.active ? ("page" as const) : undefined,
    onFocus,
    onBlur,
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      item.onClick?.(e)
      onClick?.(e)
    },
  }
  return item.href != null ? (
    <a href={item.href} {...common}>
      {children}
    </a>
  ) : (
    <button type="button" {...common}>
      {children}
    </button>
  )
}

function FloatingDockMobile({ items, className, theme, label }: PartProps) {
  const [open, setOpen] = React.useState(false)
  const root = React.useRef<HTMLDivElement>(null)
  const toggle = React.useRef<HTMLButtonElement>(null)
  const listId = React.useId()

  // aberta, fecha com o Esc (o foco volta ao botão) e com um toque fora
  React.useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return
      e.preventDefault()
      setOpen(false)
      toggle.current?.focus()
    }
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("keydown", onKey)
    document.addEventListener("pointerdown", onDown)
    return () => {
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("pointerdown", onDown)
    }
  }, [open])

  return (
    <nav ref={root} className={cx("fd-mobile", className)} data-fd-theme={theme} aria-label={label}>
      <AnimatePresence>
        {open && (
          <motion.div id={listId} className="fd-mobile__list">
            {items.map((item, idx) => (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10, transition: { delay: idx * 0.05 } }}
                transition={{ delay: (items.length - 1 - idx) * 0.05 }}
              >
                <ItemControl item={item} className="fd-mobile__item" onClick={() => setOpen(false)}>
                  <span className="fd-icon fd-mobile__icon">{item.icon}</span>
                  {item.badge != null && <span className="fd-badge" aria-hidden="true">{item.badge}</span>}
                </ItemControl>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <button
        ref={toggle}
        type="button"
        className="fd-mobile__toggle"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={open ? "Fechar o menu" : "Abrir o menu"}
      >
        <IconLayoutNavbarCollapse />
      </button>
    </nav>
  )
}

function FloatingDockDesktop({ items, className, theme, label, vertical = false }: PartProps) {
  const mouseX = useMotionValue(Infinity)
  // só o mouse e a caneta: no toque o ponteiro some depois do toque, e o ícone ficaria preso grande
  const follow = (e: React.PointerEvent) => {
    if (e.pointerType !== "touch") mouseX.set(vertical ? e.clientY : e.clientX)
  }
  return (
    <nav
      className={cx("fd-dock", className)}
      data-fd-theme={theme}
      data-fd-vertical={vertical || undefined}
      aria-label={label}
      onPointerMove={follow}
      onPointerLeave={() => mouseX.set(Infinity)}
    >
      {items.map(item => (
        <IconContainer mouseX={mouseX} key={item.title} item={item} vertical={vertical} />
      ))}
    </nav>
  )
}

const SPRING = { mass: 0.1, stiffness: 150, damping: 12 }

// tamanhos: ícone em repouso e sob o mouse, e o desenho dentro (a coluna lateral é mais compacta)
const TAMANHOS = { normal: { tile: [40, 80], icon: [20, 40], alcance: 150 }, vertical: { tile: [34, 54], icon: [17, 27], alcance: 110 } }

function IconContainer({ mouseX, item, vertical = false }: { mouseX: MotionValue<number>; item: FloatingDockItem; vertical?: boolean }) {
  const ref = React.useRef<HTMLDivElement>(null)
  const t = TAMANHOS[vertical ? "vertical" : "normal"]

  // a distância do mouse ao centro do ícone, em px da dock: dentro de um transform: scale a tela mede encolhido, e a
  // escala sai da largura medida dividida pela de layout
  const distance = useTransform(mouseX, val => {
    const el = ref.current
    if (!el) return Infinity
    const bounds = el.getBoundingClientRect()
    if (vertical) {
      const scale = el.offsetHeight > 0 ? bounds.height / el.offsetHeight : 1
      return (val - bounds.top - bounds.height / 2) / scale
    }
    const scale = el.offsetWidth > 0 ? bounds.width / el.offsetWidth : 1
    return (val - bounds.left - bounds.width / 2) / scale
  })

  const faixa = [-t.alcance, 0, t.alcance]
  const width = useSpring(useTransform(distance, faixa, [t.tile[0], t.tile[1], t.tile[0]]), SPRING)
  const height = useSpring(useTransform(distance, faixa, [t.tile[0], t.tile[1], t.tile[0]]), SPRING)
  const widthIcon = useSpring(useTransform(distance, faixa, [t.icon[0], t.icon[1], t.icon[0]]), SPRING)
  const heightIcon = useSpring(useTransform(distance, faixa, [t.icon[0], t.icon[1], t.icon[0]]), SPRING)
  const balao = vertical
    ? { initial: { opacity: 0, x: -6, y: "-50%" }, animate: { opacity: 1, x: 0, y: "-50%" }, exit: { opacity: 0, x: -2, y: "-50%" } }
    : { initial: { opacity: 0, y: 10, x: "-50%" }, animate: { opacity: 1, y: 0, x: "-50%" }, exit: { opacity: 0, y: 2, x: "-50%" } }

  const [hovered, setHovered] = React.useState(false)
  const [focused, setFocused] = React.useState(false)

  return (
    <ItemControl
      item={item}
      className="fd-dock__item"
      onFocus={e => setFocused(e.currentTarget.matches(":focus-visible"))}
      onBlur={() => setFocused(false)}
    >
      <motion.div
        ref={ref}
        style={{ width, height }}
        onPointerEnter={e => e.pointerType !== "touch" && setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        className="fd-dock__tile"
      >
        <AnimatePresence>
          {(hovered || focused) && (
            <motion.div
              {...balao}
              className="fd-dock__tip"
              aria-hidden="true"
            >
              {item.title}
            </motion.div>
          )}
        </AnimatePresence>
        <motion.div style={{ width: widthIcon, height: heightIcon }} className="fd-icon">
          {item.icon}
        </motion.div>
        {item.badge != null && <span className="fd-badge" aria-hidden="true">{item.badge}</span>}
      </motion.div>
    </ItemControl>
  )
}

function IconLayoutNavbarCollapse() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 18v-12a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2" />
      <path d="M4 9h16" />
      <path d="M10 16l2 -2l2 2" />
    </svg>
  )
}

export default FloatingDock

const FD_CSS = `
/* o que o projeto pode trocar com uma classe (posição, margem, largura, deslocamento): na camada base, que vem antes
   das classes de componente e dos utilitários (Tailwind v4, Panda, Chakra) e perde para o CSS fora de camada (Tailwind
   v3, CSS Modules, CSS comum) */
@layer base {
  .fd-dock { position: relative; margin: 0 auto; }
  .fd-mobile { position: relative; margin: 0; }
}

/* as cores: claro de fábrica, escuro com theme="dark". Dá para trocar qualquer uma pelo tema do projeto */
.fd-dock, .fd-mobile {
  --fd-bg: #f9fafb;
  --fd-item: #e5e7eb;
  --fd-icon: #737373;
  --fd-toggle: #f9fafb;
  --fd-toggle-icon: #737373;
  --fd-tip-bg: #f3f4f6;
  --fd-tip-border: #e5e7eb;
  --fd-tip-text: #404040;
  --fd-ring: #737373;
  --fd-active: #1d4ed8;
  --fd-active-bg: #e3eafb;
  --fd-badge: #1d4ed8;
}
.fd-dock[data-fd-theme="dark"], .fd-mobile[data-fd-theme="dark"] {
  --fd-bg: #171717;
  --fd-item: #262626;
  --fd-icon: #d4d4d4;
  --fd-toggle: #262626;
  --fd-toggle-icon: #a3a3a3;
  --fd-tip-bg: #262626;
  --fd-tip-border: #171717;
  --fd-tip-text: #fff;
  --fd-ring: #a3a3a3;
  --fd-active: #8db0ff;
  --fd-active-bg: #1e2a44;
  --fd-badge: #3b6fe0;
}

/* nada de texto herdado da página: a dock fica igual em qualquer projeto */
.fd-dock, .fd-mobile {
  box-sizing: border-box;
  font-family: ui-sans-serif, system-ui, -apple-system, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  font-style: normal;
  font-weight: 400;
  letter-spacing: normal;
  text-align: left;
  text-transform: none;
  text-shadow: none;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
.fd-dock *, .fd-dock *::before, .fd-dock *::after,
.fd-mobile *, .fd-mobile *::before, .fd-mobile *::after { box-sizing: border-box; }

/* a dock na tela larga e o botão na estreita */
.fd-dock { display: none; }
.fd-mobile { display: block; }
@media (min-width: 768px) {
  .fd-dock { display: flex; }
  .fd-mobile { display: none; }
}
.fd-dock[hidden], .fd-mobile[hidden] { display: none; }

/* o ícone ocupa o espaço inteiro, na cor do tema */
.fd-icon { display: flex; flex-shrink: 0; align-items: center; justify-content: center; margin: 0; color: var(--fd-icon); }
.fd-icon > svg, .fd-icon > img { display: block; width: 100%; height: 100%; max-width: none; margin: 0; object-fit: contain; }

/* os links e botões, sem nada do navegador nem da página */
.fd-dock__item, .fd-mobile__item, .fd-mobile__toggle {
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: none;
  cursor: pointer;
  -webkit-appearance: none;
  appearance: none;
  -webkit-tap-highlight-color: transparent;
}
.fd-dock__item:focus-visible, .fd-mobile__item:focus-visible, .fd-mobile__toggle:focus-visible {
  outline: 2px solid var(--fd-ring);
  outline-offset: 2px;
}

/* a dock: 64 px de altura, com os ícones assentados embaixo, crescendo para cima */
.fd-dock {
  align-items: flex-end;
  gap: 16px;
  width: max-content;
  height: 64px;
  padding: 0 16px 12px;
  border-radius: 16px;
  background: var(--fd-bg);
}
.fd-dock__item { position: relative; display: block; border-radius: 999px; }
.fd-dock__item:focus-visible { outline-offset: 4px; }
.fd-dock__tile {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 999px;
  background: var(--fd-item);
}
/* o ponto do item ativo, no vão embaixo do ícone */
.fd-dock__item[aria-current]::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: -7px;
  width: 4px;
  height: 4px;
  margin-left: -2px;
  border-radius: 999px;
  background: var(--fd-icon);
}
.fd-dock__tip {
  position: absolute;
  top: -32px;
  left: 50%;
  width: max-content;
  margin: 0;
  padding: 2px 8px;
  border: 1px solid var(--fd-tip-border);
  border-radius: 6px;
  background: var(--fd-tip-bg);
  color: var(--fd-tip-text);
  font-size: 12px;
  line-height: 16px;
  white-space: pre;
  pointer-events: none;
}

/* a tela estreita: o botão, e a coluna que abre para cima dele */
.fd-mobile__list {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0 0 8px;
}
.fd-mobile__item {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 999px;
  background: var(--fd-bg);
}
.fd-mobile__icon { width: 16px; height: 16px; }
.fd-mobile__item[aria-current]::after {
  content: "";
  position: absolute;
  top: 50%;
  left: -8px;
  width: 4px;
  height: 4px;
  margin-top: -2px;
  border-radius: 999px;
  background: var(--fd-icon);
}
.fd-mobile__toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 999px;
  background: var(--fd-toggle);
  color: var(--fd-toggle-icon);
}
.fd-mobile__toggle svg { display: block; width: 20px; height: 20px; }

/* número no canto do ícone */
.fd-badge {
  position: absolute;
  top: -3px;
  right: -3px;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border: 2px solid var(--fd-bg);
  border-radius: 999px;
  background: var(--fd-badge);
  color: #fff;
  font-size: 9.5px;
  font-weight: 700;
  line-height: 13px;
  text-align: center;
  pointer-events: none;
}

/* a coluna lateral (vertical): cada item tem um espaço fixo e o ícone cresce dentro dele, centralizado,
   sem mudar a altura da coluna (senão a coluna, centrada na tela, se desloca e o ícone sob o mouse "foge") */
.fd-dock[data-fd-vertical] {
  flex-direction: column;
  align-items: stretch;
  gap: 18px;
  width: 64px;
  height: max-content;
  padding: 12px 0;
  border-radius: 16px;
}
.fd-dock[data-fd-vertical] .fd-dock__item { height: 34px; }
.fd-dock[data-fd-vertical] .fd-dock__tile { position: absolute; left: 50%; top: 50%; translate: -50% -50%; width: 34px; height: 34px; }
.fd-dock[data-fd-vertical] .fd-dock__item:focus-visible { outline: none; }
.fd-dock[data-fd-vertical] .fd-dock__item:focus-visible .fd-dock__tile { outline: 2px solid var(--fd-ring); outline-offset: 3px; }
/* item ativo na coluna: fundo azul suave, ícone azul e traço vertical à esquerda (não depende só da cor) */
.fd-dock[data-fd-vertical] .fd-dock__item[aria-current] .fd-dock__tile { background: var(--fd-active-bg); }
.fd-dock[data-fd-vertical] .fd-dock__item[aria-current] .fd-icon { color: var(--fd-active); }
.fd-dock[data-fd-vertical] .fd-dock__item[aria-current]::after { left: 0; bottom: auto; top: 50%; width: 4px; height: 16px; margin: -8px 0 0; border-radius: 0 4px 4px 0; background: var(--fd-active); }
.fd-dock[data-fd-vertical] .fd-dock__tip { top: 50%; left: calc(100% + 10px); }
`
