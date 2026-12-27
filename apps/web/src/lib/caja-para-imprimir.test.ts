import { describe, expect, it } from "vitest";

import type { SesionParaImprimir } from "./api";
import {
  hojaDeCaja,
  tramoDeSesion,
  turnoDe,
  usuariosDeCaja,
  type FiltroDeCaja,
} from "./caja-para-imprimir";
import { atajoDeFechas } from "./report-view";

const uuid = "11111111-2222-4333-8444-555555555555";
const sesion = (
  cambio: Partial<SesionParaImprimir> = {},
): SesionParaImprimir => ({
  id: "s1",
  cashRegisterId: "c1",
  cashRegisterName: "Mostrador",
  registerResponsibleName: "Rita",
  openedAt: "2026-12-26T11:00:00.000Z",
  closedAt: "2026-12-27T23:00:00.000Z",
  openedBy: "Ana",
  closedBy: "Juan",
  reason: "Faltó un billete",
  openingAmountMinor: "100000",
  closingAmountMinor: "169000",
  cashSalesMinor: "80000",
  saleChangeMinor: "0",
  cardMinor: "55500",
  transferMinor: "0",
  mercadoPagoMinor: "0",
  manualInMinor: "0",
  manualOutMinor: "10000",
  expectedAmountMinor: "170000",
  differenceMinor: "-1000",
  movements: [
    {
      id: "m1",
      type: "OUT",
      amountMinor: "10000",
      reason: "Compra de bolsas <b>",
      category: "MANUAL",
      createdAt: "2026-12-27T15:00:00.000Z",
      actorName: "Juan",
    },
  ],
  cashPayments: [
    {
      id: "p1",
      saleId: uuid,
      amountMinor: "50000",
      // 26/12 a las 23:30 en Argentina: es del 26, aunque en UTC sea el 27.
      createdAt: "2026-12-27T02:30:00.000Z",
      actorName: "Ana",
    },
    {
      id: "p2",
      saleId: uuid,
      amountMinor: "30000",
      createdAt: "2026-12-27T14:00:00.000Z",
      actorName: "Ana",
    },
  ],
  ...cambio,
});
const filtro = (cambio: Partial<FiltroDeCaja> = {}): FiltroDeCaja => ({
  desde: "2026-12-26",
  hasta: "2026-12-27",
  cajaId: "",
  usuario: "",
  tipo: "",
  vista: "movimientos",
  totalPorCaja: false,
  ...cambio,
});
const datos = {
  empresa: "Farmacia Sur",
  sucursal: "Centro",
  ahora: new Date("2026-12-27T23:30:00.000Z"),
};
const texto = (html: string) =>
  html
    .replace(/<[^>]+>/g, "|")
    .replace(/\|+/g, "|")
    .replace(/\s+/g, " ");

describe("imprimir caja", () => {
  it("lleva el saldo renglón por renglón hasta el esperado del cierre", () => {
    const hoja = texto(hojaDeCaja([sesion()], filtro(), datos));
    expect(hoja).toContain(
      "26/12 08:00|Apertura · Fondo inicial|Ana|$ 1.000,00",
    );
    expect(hoja).toMatch(
      /26\/12 23:30\|Venta · 11111111\|Ana\|\$ 500,00\|\$ 1\.500,00/,
    );
    expect(hoja).toMatch(
      /27\/12 11:00\|Venta · 11111111\|Ana\|\$ 300,00\|\$ 1\.800,00/,
    );
    expect(hoja).toContain("Juan|$ 100,00|$ 1.700,00");
    expect(hoja).toContain(
      "27/12 20:00|Cierre · Contado|Esperado $ 1.700,00 · Faltante $ 10,00 · Faltó un billete|Juan|$ 1.690,00",
    );
    expect(hoja).toContain("Efectivo esperado|$ 1.700,00");
    expect(hoja).toContain("Tarjeta $ 555,00");
    expect(hoja).not.toContain("No coincide");
  });

  it("filtrado por día arranca del saldo anterior y usa la hora argentina", () => {
    const tramo = tramoDeSesion(sesion(), filtro({ desde: "2026-12-27" }));
    expect(tramo.saldoInicial).toBe(150000n);
    expect(tramo.movimientos.map((m) => m.id)).toEqual(["p2", "m1"]);
    const hoja = texto(
      hojaDeCaja([sesion()], filtro({ desde: "2026-12-27" }), datos),
    );
    expect(hoja).toContain("Saldo anterior|$ 1.500,00");
    // La tarjeta es de toda la sesión, que empezó antes: no se atribuye al día.
    expect(hoja).not.toContain("Tarjeta");
  });

  it("si cerró después del período, no muestra el arqueo", () => {
    const hoja = texto(
      hojaDeCaja([sesion()], filtro({ hasta: "2026-12-26" }), datos),
    );
    expect(hoja).toContain("Saldo final|$ 1.500,00");
    expect(hoja).not.toContain("Cierre · Contado");
  });

  it("por usuario o tipo saca el saldo, que no sería el de la caja", () => {
    const porUsuario = texto(
      hojaDeCaja([sesion()], filtro({ usuario: "Juan" }), datos),
    );
    expect(porUsuario).toContain("1 movimiento");
    expect(porUsuario).not.toContain("|Saldo|");
    expect(porUsuario).not.toContain("Venta ·");
    const porTipo = texto(
      hojaDeCaja([sesion()], filtro({ tipo: "ventas" }), datos),
    );
    expect(porTipo).toContain("2 movimientos");
    expect(porTipo).toContain("Movimiento neto|$ 800,00");
  });

  it("avisa cuando el esperado guardado no coincide con lo que quedó", () => {
    const anulada = sesion({ cashPayments: [] });
    expect(texto(hojaDeCaja([anulada], filtro(), datos))).toContain(
      "No coincide con el saldo",
    );
  });

  it("en Cierres va un renglón por caja y la que sigue abierta no suma", () => {
    const abierta = sesion({
      id: "s2",
      cashRegisterName: "Depósito",
      closedAt: null,
      closedBy: null,
      closingAmountMinor: null,
      differenceMinor: null,
    });
    const hoja = texto(
      hojaDeCaja([sesion(), abierta], filtro({ vista: "cierres" }), datos),
    );
    expect(hoja).toContain("1 cierre");
    expect(hoja).toContain("sigue abierta");
    expect(hoja).toContain("Faltante $ 10,00");
    expect(hoja).toContain("Contado|$ 1.690,00");
    expect(hoja).toContain("Diferencia|- $ 10,00");
  });

  it("filtra por caja, escapa los motivos y dice si no hay nada", () => {
    const otra = hojaDeCaja([sesion()], filtro({ cajaId: "otra" }), datos);
    expect(otra).toContain("Sin movimientos con estos filtros");
    const hoja = hojaDeCaja([sesion()], filtro(), datos);
    expect(hoja).toContain("Compra de bolsas &lt;b&gt;");
    expect(hoja).not.toContain("N° ");
  });

  it("dice el turno en corto y una sola vez a quien abrió y cerró", () => {
    expect(turnoDe(sesion())).toEqual({
      horario: "26/12 08:00 a 27/12 20:00",
      quien: "Abrió Ana · Cerró Juan",
    });
    expect(
      turnoDe(
        sesion({ openedAt: "2026-12-27T20:02:00.000Z", closedBy: "Ana" }),
      ),
    ).toEqual({ horario: "27/12 17:02 a 20:00", quien: "Ana" });
    expect(turnoDe(sesion({ closedAt: null, closedBy: null }))).toEqual({
      horario: "26/12 08:00 · sigue abierta",
      quien: "Ana",
    });
  });

  it("nombra la caja en la tabla sólo si hay más de una", () => {
    const una = hojaDeCaja([sesion()], filtro(), datos);
    expect(una).toContain('<p class="destacado">Mostrador</p>');
    expect(una).not.toContain('class="grupo"');
    expect(texto(una)).toContain("Abrió:| 26/12/2026 08:00 · Ana");
    expect(texto(una)).toContain("Cerró:| 27/12/2026 20:00 · Juan");
    expect(
      texto(hojaDeCaja([sesion({ closedAt: null })], filtro(), datos)),
    ).toContain("Cerró:| Sigue abierta");
    const dos = hojaDeCaja(
      [
        sesion(),
        sesion({
          id: "s2",
          cashRegisterId: "c2",
          cashRegisterName: "Depósito",
        }),
      ],
      filtro(),
      datos,
    );
    expect(dos).toContain('<p class="destacado">Todas las cajas</p>');
    expect(dos.match(/class="grupo"/g)).toHaveLength(2);
  });

  it("suma ingresos y egresos al terminar cada caja, si se pide", () => {
    const dos = [
      sesion(),
      sesion({
        id: "s2",
        cashRegisterId: "c2",
        cashRegisterName: "Depósito",
        movements: [],
      }),
    ];
    const con = (cambio: Partial<FiltroDeCaja>, sesiones = dos) =>
      texto(hojaDeCaja(sesiones, filtro(cambio), datos));
    const hoja = con({ totalPorCaja: true });
    // El de cada caja va después de su cierre y antes de la siguiente.
    expect(hoja).toMatch(
      /Cierre · Contado.*Total Mostrador\|\$ 800,00\|\$ 100,00\|.*Depósito\|.*Total Depósito\|\$ 800,00\|\$ 0,00\|/,
    );
    expect(con({})).not.toContain("Total Mostrador");
    // Con un filtro no hay saldo, y el total es sólo de lo que se ve.
    expect(con({ totalPorCaja: true, tipo: "manuales" })).toContain(
      "|Total|$ 0,00|$ 100,00|",
    );
    expect(con({ totalPorCaja: true }, [sesion()])).toContain(
      "|Total|$ 800,00|$ 100,00|",
    );
    expect(con({ totalPorCaja: true, vista: "cierres" })).not.toContain(
      "Total Mostrador",
    );
  });

  it("ofrece los usuarios que movieron la caja y reconoce los atajos", () => {
    expect(usuariosDeCaja([sesion()])).toEqual(["Ana", "Juan"]);
    expect(atajoDeFechas("2026-12-27", "2026-12-27", "2026-12-27")).toBe(
      "today",
    );
    expect(atajoDeFechas("2026-12-03", "2026-12-09", "2026-12-27")).toBe(
      "custom",
    );
  });
});
