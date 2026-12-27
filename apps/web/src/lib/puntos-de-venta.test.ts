import type { PuntoDeVentaArca } from "@gestion/contracts";
import { describe, expect, it } from "vitest";
import {
  formatearPunto,
  numeroDeComprobante,
  proximoNumero,
  puntosParaElegir,
  puntosQueNoSirven,
  puntosSinLeer,
  textoParaElContador,
} from "./puntos-de-venta";
import { sucursalDeEjemplo, vinculoDeEjemplo } from "./vinculo-de-ejemplo";

const punto = (
  numero: number,
  cambios: Partial<PuntoDeVentaArca> = {},
): PuntoDeVentaArca => ({
  numero,
  tipo: "CAE - Monotributo",
  sirve: true,
  motivo: null,
  sucursalId: null,
  enOtraEmpresa: false,
  ...cambios,
});

describe("puntos de venta de ARCA (SISTEMA-98 y SISTEMA-207)", () => {
  it("muestra el número como sale en la factura", () => {
    expect(formatearPunto(3)).toBe("00003");
    expect(proximoNumero(3, 0)).toBe("00003-00000001");
    expect(proximoNumero(3, 127)).toBe("00003-00000128");
    expect(numeroDeComprobante(12, 127)).toBe("00012-00000127");
  });

  it("cada sucursal elige entre los que sirven y nadie usa, más el propio", () => {
    const puntos = [
      punto(1, { sucursalId: "centro" }),
      punto(2, { sucursalId: "norte" }),
      punto(3),
      punto(4, { enOtraEmpresa: true }),
      punto(5, { sirve: false, motivo: "Está bloqueado en ARCA." }),
    ];
    expect(
      puntosParaElegir(puntos, "centro").map(({ numero }) => numero),
    ).toEqual([1, 3]);
    expect(puntosQueNoSirven(puntos)).toEqual([
      {
        numero: 4,
        tipo: "CAE - Monotributo",
        motivo: "Lo usa otra empresa con este mismo CUIT.",
      },
      {
        numero: 5,
        tipo: "CAE - Monotributo",
        motivo: "Está bloqueado en ARCA.",
      },
    ]);
  });

  it("arma la lista para el contador con número, sistema y domicilio", () => {
    const texto = textoParaElContador(
      [
        {
          sucursalId: "centro",
          sucursal: "Centro",
          numero: 4,
          sistema: "Factura electrónica - Monotributo - Web Services",
          domicilio: "San Martín 123, Posadas, Misiones",
        },
        {
          sucursalId: "norte",
          sucursal: "Norte",
          numero: 5,
          sistema: "Factura electrónica - Monotributo - Web Services",
          domicilio: "",
        },
      ],
      {
        cuit: "30711111118",
        razonSocial: "Farmacia Norte SRL",
        condicionIva: "MONOTAX",
        faltan: [],
      },
    );
    expect(texto).toContain("Farmacia Norte SRL (CUIT 30-71111111-8)");
    expect(texto).toContain(
      "Centro\n- Número: 4\n- Sistema: Factura electrónica - Monotributo - Web Services\n- Domicilio: San Martín 123, Posadas, Misiones",
    );
    expect(texto).toContain("- Domicilio: el del local");
    expect(texto).toContain("3 días hábiles");
  });

  it("mientras se espera la aprobación ya se sabe cuáles crear, sin el número", () => {
    const vinculo = vinculoDeEjemplo({
      sucursales: [
        sucursalDeEjemplo({ punto: 3 }),
        sucursalDeEjemplo({ id: "norte", nombre: "Norte" }),
        sucursalDeEjemplo({ id: "sur", nombre: "Sur" }),
      ],
    });
    const faltan = puntosSinLeer(vinculo);
    expect(faltan).toMatchObject([
      { sucursal: "Norte", numero: null },
      { sucursal: "Sur", numero: null },
    ]);
    const texto = textoParaElContador(faltan, vinculo.perfil);
    expect(texto).toContain(
      "Norte\n- Número: el que sigue al último que tengas",
    );
    // Dos sucursales nunca comparten punto: el segundo no es el mismo número.
    expect(texto).toContain(
      "Sur\n- Número: el siguiente, distinto de los de arriba",
    );
    // Sin la condición de IVA no se sabe qué opción hay que elegir en ARCA.
    expect(puntosSinLeer({ ...vinculo, sistemaDelPunto: null })).toEqual([]);
  });
});
