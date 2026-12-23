import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";

import { AvisoFiscal } from "./finanzas/aviso-fiscal";
import { Contexto, type MemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { NotasCreditoHistorial } from "./notas-credito-historial";
import { PreciosRevisarPanel } from "./precios-revisar-panel";

/**
 * Al volver a una pantalla cuya lista está vacía se ve enseguida que está
 * vacía: el cartel no desaparece mientras se vuelve a consultar (SISTEMA-194).
 */
const conMemoria = (vistas: [unknown[], unknown][], pantalla: ReactNode) =>
  renderToStaticMarkup(
    <Contexto.Provider
      value={
        {
          vistas: new Map(
            vistas.map(([clave, valor]) => [JSON.stringify(clave), valor]),
          ),
        } as unknown as MemoriaDePantallas
      }
    >
      {pantalla}
    </Contexto.Provider>,
  );
const alcance = { token: "t", organizationId: "o" };

beforeEach(() => {
  vi.stubGlobal("sessionStorage", { getItem: () => null });
});

it("Precios para revisar", () => {
  const panel = <PreciosRevisarPanel {...alcance} onCambio={() => undefined} />;
  expect(conMemoria([[["precios-para-revisar"], []]], panel)).toContain(
    "No hay precios para revisar.",
  );
  expect(conMemoria([], panel)).not.toContain("No hay precios");
});

it("Historial de notas de crédito", () => {
  const historial = (
    <NotasCreditoHistorial {...alcance} branchId="b" clientes={[]} />
  );
  expect(
    conMemoria(
      [[["notas-de-credito", "b", {}, 1], { items: [], total: 0 }]],
      historial,
    ),
  ).toContain("Todavía no hay notas de crédito.");
  expect(conMemoria([], historial)).not.toContain("Todavía no hay notas");
});

it("el aviso del monotributo ya está puesto al volver a Inicio", () => {
  const aviso = (
    <AvisoFiscal {...alcance} permissionCodes={["ACCOUNTING_READ"]} enLinea />
  );
  expect(
    conMemoria(
      [[["aviso-fiscal"], { nivel: "ATENCION", mensaje: "Cerca del tope." }]],
      aviso,
    ),
  ).toContain("Cerca del tope.");
  expect(conMemoria([[["aviso-fiscal"], null]], aviso)).toBe("");
});
