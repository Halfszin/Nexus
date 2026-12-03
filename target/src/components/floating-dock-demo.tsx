"use client"

import { useState, type ReactNode } from "react"
import { FloatingDock } from "./ui/floating-dock"

/**
 * A dock escura no centro de uma página quase preta, com sete itens: o clique marca o item ativo. Na tela estreita, o
 * botão desce 80 px, para a coluna aberta caber no meio da tela. A Órbita é uma marca fictícia. Os ícones são os do
 * Tabler (licença MIT), desenhados aqui.
 */
export default function FloatingDockDemo() {
  const [active, setActive] = useState("Início")
  const links = [
    { title: "Início", icon: <IconHome /> },
    { title: "Produtos", icon: <IconTerminal2 /> },
    { title: "Componentes", icon: <IconNewSection /> },
    { title: "Órbita", icon: <OrbitaLogo /> },
    { title: "Novidades", icon: <IconExchange /> },
    { title: "X", icon: <IconBrandX /> },
    { title: "GitHub", icon: <IconBrandGithub /> },
  ].map(link => ({ ...link, active: link.title === active, onClick: () => setActive(link.title) }))

  return (
    <div className="fd-demo">
      <style dangerouslySetInnerHTML={{ __html: DEMO_CSS }} />
      <FloatingDock items={links} theme="dark" mobileClassName="fd-demo__mobile" />
    </div>
  )
}

function Icon({ children }: { children: ReactNode }) {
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
      {children}
    </svg>
  )
}

function IconHome() {
  return (
    <Icon>
      <path d="M5 12l-2 0l9 -9l9 9l-2 0" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-7" />
      <path d="M9 21v-6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6" />
    </Icon>
  )
}

function IconTerminal2() {
  return (
    <Icon>
      <path d="M8 9l3 3l-3 3" />
      <path d="M13 15l3 0" />
      <path d="M3 6a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2l0 -12" />
    </Icon>
  )
}

function IconNewSection() {
  return (
    <Icon>
      <path d="M9 12l6 0" />
      <path d="M12 9l0 6" />
      <path d="M4 6v-1a1 1 0 0 1 1 -1h1m5 0h2m5 0h1a1 1 0 0 1 1 1v1m0 5v2m0 5v1a1 1 0 0 1 -1 1h-1m-5 0h-2m-5 0h-1a1 1 0 0 1 -1 -1v-1m0 -5v-2m0 -5" />
    </Icon>
  )
}

function IconExchange() {
  return (
    <Icon>
      <path d="M3 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" />
      <path d="M17 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" />
      <path d="M19 8v5a5 5 0 0 1 -5 5h-3l3 -3m0 6l-3 -3" />
      <path d="M5 16v-5a5 5 0 0 1 5 -5h3l-3 -3m0 6l3 -3" />
    </Icon>
  )
}

function IconBrandX() {
  return (
    <Icon>
      <path d="M4 4l11.733 16h4.267l-11.733 -16l-4.267 0" />
      <path d="M4 20l6.768 -6.768m2.46 -2.46l6.772 -6.772" />
    </Icon>
  )
}

function IconBrandGithub() {
  return (
    <Icon>
      <path d="M9 19c-4.3 1.4 -4.3 -2.5 -6 -3m12 5v-3.5c0 -1 .1 -1.4 -.5 -2c2.8 -.3 5.5 -1.4 5.5 -6a4.6 4.6 0 0 0 -1.3 -3.2a4.2 4.2 0 0 0 -.1 -3.2s-1.1 -.3 -3.5 1.3a12.3 12.3 0 0 0 -6.2 0c-2.4 -1.6 -3.5 -1.3 -3.5 -1.3a4.2 4.2 0 0 0 -.1 3.2a4.6 4.6 0 0 0 -1.3 3.2c0 4.6 2.7 5.7 5.5 6c-.6 .6 -.6 1.2 -.5 2v3.5" />
    </Icon>
  )
}

/** A marca da Órbita, fictícia: um planeta com o anel, nas cores dela. */
function OrbitaLogo() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="6.5" fill="#8b5cf6" />
      <ellipse cx="12" cy="12" rx="10.5" ry="3.6" transform="rotate(-24 12 12)" stroke="#f0abfc" strokeWidth="1.6" />
    </svg>
  )
}

const DEMO_CSS = `
.fd-demo {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  min-height: 100svh;
  padding: 32px;
  overflow: hidden;
  background: #0a0a0a;
}
.fd-demo__mobile { translate: 0 80px; }
`
