import { balanceado, debe, haber } from "./asientos-reglas";
import { idDelMes } from "./contabilidad-documentos";
import {
  ESCALA_MONOTRIBUTO_INICIAL,
  asientoDeIibb,
  asientoDeIvaCompra,
  asientoDeIvaVentas,
  asientoDeLiquidacionIva,
  asientoDeMonotributo,
  evaluarMonotributo,
  impuestoIibb,
  ivaContenido,
  mensajeMonotributo,
  posicionIva,
  validarIvaCompra,
} from "./impuestos-reglas";

const escala = ESCALA_MONOTRIBUTO_INICIAL;
const topeA = escala[0]!.topeMinor;

describe("monotributo", () => {
  const evaluar = (ingresos: bigint, categoria: "A" | "B" | null = "A") =>
    evaluarMonotributo({
      ingresos12MesesMinor: ingresos,
      promedioMensualMinor: ingresos / 12n,
      categoriaActual: categoria,
      escala,
    });

  it("la escala va de menor a mayor tope", () => {
    for (let i = 1; i < escala.length; i += 1)
      expect(escala[i]!.topeMinor > escala[i - 1]!.topeMinor).toBe(true);
    expect(escala.map((item) => item.categoria).join("")).toBe("ABCDEFGHIJK");
  });

  it("lejos del tope no avisa", () => {
    const evaluacion = evaluar(topeA / 2n);
    expect(evaluacion.nivel).toBe("OK");
    expect(Math.round(evaluacion.usoBp / 100)).toBe(50);
    expect(evaluacion.categoriaQueCorresponde).toBe("A");
    expect(mensajeMonotributo(evaluacion)).toBeNull();
  });

  it("avisa desde el 80 % y alerta desde el 95 %", () => {
    expect(evaluar((topeA * 81n) / 100n).nivel).toBe("ATENCION");
    expect(evaluar((topeA * 96n) / 100n).nivel).toBe("ALERTA");
    expect(mensajeMonotributo(evaluar((topeA * 96n) / 100n))).toContain(
      "96,0 %",
    );
  });

  it("pasar el tope de la categoría indica la que corresponde", () => {
    const evaluacion = evaluar(topeA + 1n);
    expect(evaluacion.nivel).toBe("EXCEDE_CATEGORIA");
    expect(evaluacion.categoriaQueCorresponde).toBe("B");
    expect(mensajeMonotributo(evaluacion)).toContain("corresponde la B");
  });

  it("pasar el tope de la K saca del régimen", () => {
    const evaluacion = evaluar(escala.at(-1)!.topeMinor + 1n, null);
    expect(evaluacion.nivel).toBe("EXCLUSION");
    expect(evaluacion.categoriaQueCorresponde).toBeNull();
  });

  it("proyecta en cuántos meses se llega al tope", () => {
    const evaluacion = evaluarMonotributo({
      ingresos12MesesMinor: topeA - 300n,
      promedioMensualMinor: 100n,
      categoriaActual: "A",
      escala,
    });
    expect(evaluacion.mesesHastaTope).toBe(3);
  });
});

describe("IVA", () => {
  it("calcula el IVA contenido en un precio final", () => {
    expect(ivaContenido(12100n, 2100)).toBe(2100n);
    expect(ivaContenido(11050n, 1050)).toBe(1050n);
    expect(ivaContenido(10000n, 0)).toBe(0n);
    // $ 1,00 al 21 %: 0,1735… redondea a 17 centavos.
    expect(ivaContenido(100n, 2100)).toBe(17n);
  });

  it("arrastra el saldo a favor", () => {
    expect(
      posicionIva({
        debitoMinor: 1000n,
        creditoMinor: 300n,
        percepcionesMinor: 100n,
        saldoAFavorAnteriorMinor: 200n,
      }),
    ).toEqual({ aPagarMinor: 400n, saldoAFavorMinor: 0n });
    expect(
      posicionIva({
        debitoMinor: 100n,
        creditoMinor: 300n,
        percepcionesMinor: 0n,
        saldoAFavorAnteriorMinor: 50n,
      }),
    ).toEqual({ aPagarMinor: 0n, saldoAFavorMinor: 250n });
  });

  it("los asientos de IVA balancean", () => {
    expect(
      balanceado(
        asientoDeIvaVentas({
          debitoVentasMinor: 2100n,
          debitoDevolucionesMinor: 210n,
        }),
      ),
    ).toBe(true);
    const aPagar = asientoDeLiquidacionIva({
      debitoMinor: 1000n,
      creditoMinor: 300n,
      percepcionesMinor: 100n,
      saldoAFavorAnteriorMinor: 200n,
    });
    expect(balanceado(aPagar)).toBe(true);
    expect(aPagar).toContainEqual(haber({ sistema: "IVA_A_PAGAR" }, 400n));
    const aFavor = asientoDeLiquidacionIva({
      debitoMinor: 100n,
      creditoMinor: 300n,
      percepcionesMinor: 0n,
      saldoAFavorAnteriorMinor: 50n,
    });
    expect(balanceado(aFavor)).toBe(true);
    expect(aFavor).toContainEqual(debe({ sistema: "IVA_SALDO_A_FAVOR" }, 250n));
    expect(
      balanceado(
        asientoDeIvaCompra({
          ivaMinor: 2100n,
          percepcionIvaMinor: 300n,
          percepcionIibbMinor: 250n,
        }),
      ),
    ).toBe(true);
  });

  it("el IVA de la compra tiene que sumar el total", () => {
    const base = {
      totalMinor: 12650n,
      netoGravadoMinor: 10000n,
      ivaMinor: 2100n,
      percepcionIvaMinor: 300n,
      percepcionIibbMinor: 250n,
      noGravadoMinor: 0n,
    };
    expect(validarIvaCompra(base)).toBeNull();
    expect(validarIvaCompra({ ...base, ivaMinor: 2000n })).toContain(
      "sumar el total",
    );
    expect(validarIvaCompra({ ...base, noGravadoMinor: -1n })).toContain(
      "negativos",
    );
  });
});

describe("ingresos brutos y monotributo", () => {
  it("calcula ingresos brutos con la alícuota", () => {
    expect(impuestoIibb(100000n, 350)).toBe(3500n);
    expect(impuestoIibb(100000n, 0)).toBe(0n);
    expect(impuestoIibb(-5n, 350)).toBe(0n);
    expect(balanceado(asientoDeIibb(3500n))).toBe(true);
    expect(balanceado(asientoDeMonotributo(4952718n))).toBe(true);
  });

  it("el documento mensual tiene un id fijo por farmacia, tipo y mes", () => {
    const id = idDelMes("org", "IIBB", "2026-11");
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(idDelMes("org", "IIBB", "2026-11")).toBe(id);
    expect(idDelMes("org", "IIBB", "2026-12")).not.toBe(id);
  });
});
