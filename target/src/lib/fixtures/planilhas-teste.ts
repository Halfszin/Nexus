// Dados de teste: catálogo e LP reduzidos com preços inventados, vendedores e escola fictícios.
import catalogo from "./catalogo-teste.json" with { type: "json" }
import lp from "./lp-teste.json" with { type: "json" }
import { usarPlanilhas } from "../tango.ts"
import { usarEscola, usarVendedores } from "../rules.ts"
import type { Catalogo, ListaLP } from "../planilhas.ts"

export const VENDEDORES_TESTE = ["Ana Teste", "Joao Teste", "Carla Escola", "Bruno Teste"]
export const ESCOLA_TESTE = { vendedor: "Carla Escola", nome: "ESCOLA EXEMPLO" }
usarPlanilhas({ catalogo: catalogo as unknown as Catalogo, lp: lp as ListaLP })
usarVendedores(VENDEDORES_TESTE)
usarEscola(ESCOLA_TESTE)
