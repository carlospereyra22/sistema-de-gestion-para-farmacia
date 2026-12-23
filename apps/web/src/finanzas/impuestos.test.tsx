import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { aPuntosBasicos, iva21DeNeto, porcentaje } from "../lib/finanzas";
import type { EvaluacionMonotributo, MesFiscal, ResumenImpuestos } from "./api";
import { Contexto, type MemoriaDePantallas } from "../lib/memoria-de-pantallas";
import { CondicionFiscalCard, PanelIva, PanelMonotributo } from "./impuestos";

const nada = () => undefined;

const evaluacion = (
  datos: Partial<EvaluacionMonotributo>,
): EvaluacionMonotributo => ({
  categoriaQueCorresponde: "C",
  categoriaDeReferencia: "C",
  topeMinor: "2000000000",
  usoBp: 5000,
  margenMinor: "1000000000",
  nivel: "OK",
  mesesHastaTope: null,
  cuotaMinor: "5000000",
  mensaje: null,
  ...datos,
});

const mes = (datos: Partial<MesFiscal>): MesFiscal => ({
  periodo: "2026-11",
  enCurso: false,
  ventasNetasMinor: "100000000",
  facturadoMinor: "100000000",
  debitoMinor: "0",
  sinAlicuotaMinor: "0",
  creditoMinor: "0",
  percepcionIvaMinor: "0",
  percepcionIibbMinor: "0",
  comprasSinIva: 0,
  ivaAPagarMinor: "0",
  ivaSaldoAFavorMinor: "0",
  baseIibbMinor: "0",
  iibbMinor: "0",
  ...datos,
});

const resumen = (datos: Partial<ResumenImpuestos>): ResumenImpuestos => ({
  condicionFiscal: "MONOTRIBUTO",
  categoriaMonotributo: "C",
  alicuotaIibbBp: null,
  escala: [
    {
      categoria: "C",
      topeMinor: "2000000000",
      cuotaMinor: "5000000",
      vigenteDesde: "2026-08-01",
    },
  ],
  meses: [mes({}), mes({ periodo: "2026-12", enCurso: true })],
  monotributo: {
    facturado12MesesMinor: "1000000000",
    ventas12MesesMinor: "1000000000",
    porFacturado: evaluacion({}),
    porVentas: evaluacion({}),
  },
  ...datos,
});

describe("ayudas de impuestos", () => {
  it("muestra porcentajes de centésimos de por ciento", () => {
    expect(porcentaje(350)).toBe("3,5 %");
    expect(porcentaje(2100)).toBe("21 %");
    expect(porcentaje(8125)).toBe("81,25 %");
  });

  it("lee porcentajes escritos con coma o punto", () => {
    expect(aPuntosBasicos("3,5")).toBe(350);
    expect(aPuntosBasicos("4.25")).toBe(425);
    expect(aPuntosBasicos("abc")).toBeNull();
    expect(aPuntosBasicos("101")).toBeNull();
  });

  it("sugiere el IVA al 21 % redondeado al centavo", () => {
    expect(iva21DeNeto(10000n)).toBe(2100n);
    expect(iva21DeNeto(333n)).toBe(70n);
  });
});

describe("panel del monotributo", () => {
  it("muestra el uso del tope y la escala con la categoría actual", () => {
    const html = renderToStaticMarkup(
      <PanelMonotributo
        datos={resumen({})}
        puedeOperar
        onEditarEscala={nada}
      />,
    );
    expect(html).toContain("50 % del tope de la C");
    expect(html).toContain("C (actual)");
    expect(html).toContain("01/08/2026");
    expect(html).not.toContain('role="alert"');
  });

  it("avisa cuando se acerca al tope y cuando se vendió más de lo facturado", () => {
    const html = renderToStaticMarkup(
      <PanelMonotributo
        datos={resumen({
          monotributo: {
            facturado12MesesMinor: "1700000000",
            ventas12MesesMinor: "1900000000",
            porFacturado: evaluacion({
              usoBp: 8500,
              nivel: "ATENCION",
              mensaje: "Usaste el 85 % del tope de la categoría C.",
            }),
            porVentas: evaluacion({ usoBp: 9500, nivel: "ALERTA" }),
          },
        })}
        puedeOperar={false}
        onEditarEscala={nada}
      />,
    );
    expect(html).toContain("Usaste el 85 % del tope");
    expect(html).toContain("Se vendió más de lo facturado");
    expect(html).not.toContain("lucide-pencil");
  });

  it("pide la categoría cuando no está elegida", () => {
    const html = renderToStaticMarkup(
      <PanelMonotributo
        datos={resumen({ categoriaMonotributo: null })}
        puedeOperar
        onEditarEscala={nada}
      />,
    );
    expect(html).toContain("Falta la categoría del monotributo");
  });
});

describe("panel de IVA", () => {
  it("muestra la posición del último mes cerrado y los faltantes", () => {
    const html = renderToStaticMarkup(
      <PanelIva
        datos={resumen({
          condicionFiscal: "RESPONSABLE_INSCRIPTO",
          meses: [
            mes({
              debitoMinor: "2100000",
              creditoMinor: "1000000",
              ivaAPagarMinor: "1100000",
              sinAlicuotaMinor: "50000",
              comprasSinIva: 2,
            }),
            mes({ periodo: "2026-12", enCurso: true }),
          ],
        })}
      />,
    );
    expect(html).toContain("IVA a pagar");
    expect(html).toContain("sin alícuota de IVA");
    expect(html).toContain("2 facturas de proveedor no tienen el IVA cargado");
  });
});

describe("condición fiscal", () => {
  const tarjeta = (
    datos: Partial<ResumenImpuestos>,
    escrito?: { condicion: string; categoria: string; iibb: string },
  ) => {
    const memoria = {
      vistas: new Map(escrito ? [["puesto:impuestos.condicion", escrito]] : []),
    } as unknown as MemoriaDePantallas;
    return renderToStaticMarkup(
      <Contexto.Provider value={memoria}>
        <CondicionFiscalCard
          alcance={{ token: "t", organizationId: "o" }}
          datos={resumen(datos)}
          puedeOperar
          onGuardado={nada}
        />
      </Contexto.Provider>,
    );
  };
  const guardarApagado = (html: string) =>
    /<button(?=[^>]*disabled="")[^>]*>(?:(?!<\/button>).)*Guardar/.test(html);

  it("sin tocar nada no hay qué guardar, tampoco con 0 % guardado", () => {
    expect(guardarApagado(tarjeta({}))).toBe(true);
    const enCero = tarjeta({ alicuotaIibbBp: 0 });
    expect(guardarApagado(enCero)).toBe(true);
    expect(enCero).toContain('value="0"');
  });

  it("al volver sigue lo escrito, y si no es un porcentaje se puede avisar", () => {
    const html = tarjeta(
      {},
      { condicion: "MONOTRIBUTO", categoria: "C", iibb: "tres" },
    );
    expect(html).toContain('value="tres"');
    expect(guardarApagado(html)).toBe(false);
  });
});
