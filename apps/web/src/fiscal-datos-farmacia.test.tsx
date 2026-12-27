import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { FiscalProfile } from "./lib/api";
import { DatosDeLaFarmacia } from "./fiscal-datos-farmacia";

const HOY = new Date("2026-11-11T12:00:00Z");
const vacio: FiscalProfile = {
  legalName: "",
  cuit: "",
  vatCondition: "",
  address: "",
  city: "",
  province: "",
  postalCode: "",
  grossIncomeId: "",
  activityStart: "",
};

const completo: FiscalProfile = {
  legalName: "Comercio de Ejemplo SRL",
  cuit: "20247237837",
  vatCondition: "MONOTAX",
  address: "San Martín 123",
  city: "Posadas",
  province: "Misiones",
  postalCode: "3300",
  grossIncomeId: "901-123456-7",
  activityStart: "2020-03-01",
};

const render = (
  profile: FiscalProfile,
  extra: Partial<Parameters<typeof DatosDeLaFarmacia>[0]> = {},
) =>
  renderToStaticMarkup(
    <DatosDeLaFarmacia
      token="t"
      organizationId="o"
      profile={profile}
      busy={false}
      buscarEnArca
      conSiguiente
      onChange={() => undefined}
      onGuardar={() => undefined}
      hoy={HOY}
      {...extra}
    />,
  );

/** El botón que manda el formulario, con todos sus atributos. */
const botonPrincipal = (html: string) =>
  html.match(/<button type="submit"[^>]*>/)?.[0] ?? "";

describe("datos fiscales de la empresa (SISTEMA-96)", () => {
  it("vacío: CUIT primero, tres bloques con ayuda y sin select nativo", () => {
    const html = render(vacio);
    expect(html.indexOf("CUIT de la empresa")).toBeLessThan(
      html.indexOf("Razón social"),
    );
    for (const bloque of [
      "Identificación",
      "Domicilio fiscal",
      "Datos impositivos",
    ])
      expect(html).toContain(bloque);
    expect(html).toContain("constancia de inscripción");
    expect(html).toContain("No contribuyente");
    expect(html).toContain("Buscar en ARCA");
    expect(html).not.toContain("<select");
    expect(html).toContain("Guardar y continuar");
    expect(html).toContain("Guardar borrador");
  });

  it("con el alta terminada no hay paso siguiente: sólo se guardan los cambios", () => {
    const html = render(completo, { conSiguiente: false });
    expect(html).toContain("Guardar cambios");
    expect(html).not.toContain("Guardar y continuar");
    expect(html).not.toContain("Guardar borrador");
    expect(botonPrincipal(html)).not.toContain("disabled=");
  });

  it("completo: deja guardar y seguir", () => {
    const html = render(completo);
    expect(botonPrincipal(html)).not.toBe("");
    expect(botonPrincipal(html)).not.toContain("disabled=");
  });

  it("sin el interruptor no ofrece buscar en ARCA", () => {
    expect(render(vacio, { buscarEnArca: false })).not.toContain(
      "Buscar en ARCA",
    );
  });

  it("autocompletado: muestra ¿Estos son tus datos? con Confirmar y Corregir a mano", () => {
    const html = render(
      { ...vacio, cuit: "20247237837" },
      {
        busquedaInicial: {
          estado: "encontrado",
          datos: {
            cuit: "20247237837",
            nombre: "FARMACIA JUNCOS SRL",
            condicionIva: "Monotributista",
            domicilio: "SAN MARTIN 123",
            localidad: "POSADAS",
            provincia: "MISIONES",
            codigoPostal: "3300",
            estado: "ACTIVO",
            environment: "HOMOLOGATION",
          },
        },
      },
    );
    expect(html).toContain("¿Estos son tus datos?");
    expect(html).toContain("FARMACIA JUNCOS SRL");
    expect(html).toContain("SAN MARTIN 123, POSADAS, MISIONES, 3300");
    expect(html).toContain("Confirmar");
    expect(html).toContain("Corregir a mano");
  });

  it("si el padrón falla, lo dice y deja cargar a mano", () => {
    const html = render(
      { ...vacio, cuit: "20247237837" },
      {
        busquedaInicial: {
          estado: "error",
          mensaje:
            "Sin conexión no se puede buscar en ARCA. Cargá los datos a mano.",
        },
      },
    );
    expect(html).toContain("Cargá los datos a mano");
    // Los campos siguen abiertos para escribir.
    expect(html).not.toMatch(/<input[^>]*disabled=""/);
  });

  it("la inscripta elige qué factura A tiene; las demás ni la ven", () => {
    const inscripta = { ...completo, vatCondition: "REGISTERED" };
    const html = render(inscripta);
    expect(html).toContain("Factura A común");
    expect(html).not.toContain("data-revisar");
    expect(render({ ...inscripta, aConRetencion: true })).toContain(
      "Operación sujeta a retención",
    );
    expect(render(completo)).not.toContain("Factura A");
  });

  it("CUIT con dígito incorrecto: avisa en el campo y es el que se revisa", () => {
    const html = render({ ...vacio, cuit: "20247237836" });
    expect(html).toContain("dígito verificador");
    expect(html.match(/data-revisar/g)).toHaveLength(1);
  });

  it("al querer seguir marca los datos que faltan, hasta completarlos", () => {
    const faltan = ["Razón social", "CUIT", "Inicio de actividades"];
    const marcados = (perfil: FiscalProfile) =>
      render(perfil, { faltan }).match(/Falta completar este dato/g)?.length ??
      0;
    expect(render(vacio)).not.toContain("Falta completar");
    expect(marcados(vacio)).toBe(3);
    expect(marcados({ ...vacio, legalName: "Comercio" })).toBe(2);
    expect(marcados(completo)).toBe(0);
  });
});
