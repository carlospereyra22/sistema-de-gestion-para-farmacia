import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CierreDeCaja, CuentaContable, CuentaTesoreria } from "./api";
import { DialogoAsiento } from "./contabilidad-dialogos";
import { MenuFinanzas } from "./menu-finanzas";
import { DialogoOperacion, DialogoRetiro } from "./tesoreria-dialogos";

const alcance = { token: "t", organizationId: "o" };
const nada = () => undefined;

const cuenta = (datos: Partial<CuentaTesoreria>): CuentaTesoreria => ({
  id: "c1",
  tipo: "BANCO",
  nombre: "Banco Nación",
  detalle: null,
  rol: null,
  activa: true,
  cuentaContableId: null,
  cashRegisterId: null,
  sucursal: null,
  cajaAbierta: false,
  saldoMinor: "150000",
  ingresosHoyMinor: "0",
  egresosHoyMinor: "0",
  ultimoMovimiento: null,
  tieneSaldoInicial: false,
  ...datos,
});

const cuentas = [
  cuenta({
    id: "tarjetas",
    tipo: "TARJETAS",
    nombre: "Tarjetas a acreditar",
    rol: "TARJETAS",
  }),
  cuenta({ id: "banco", rol: "TRANSFERENCIA" }),
  cuenta({ id: "caja", tipo: "CAJA", nombre: "Caja 1", cajaAbierta: true }),
];

describe("menú de Finanzas", () => {
  const clase = (activo: boolean) => (activo ? "activo" : "normal");

  it("es un solo renglón que abre Tesorería y Contabilidad", () => {
    const html = renderToStaticMarkup(
      <MenuFinanzas
        icono="/finanzas.png"
        secciones={["Tesorería", "Contabilidad"]}
        activa="Contabilidad"
        claseBoton={clase}
        onElegir={nada}
      />,
    );
    expect(html).toContain('aria-label="Finanzas"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('class="activo"');
  });

  it("no aparece sin permiso para ninguna de las dos", () => {
    const html = renderToStaticMarkup(
      <MenuFinanzas
        icono="/finanzas.png"
        secciones={[]}
        activa={null}
        claseBoton={clase}
        onElegir={nada}
      />,
    );
    expect(html).toBe("");
  });
});

describe("diálogos de Tesorería", () => {
  it("la liquidación de tarjetas pide comisión y retenciones y va al banco", () => {
    const html = renderToStaticMarkup(
      <DialogoOperacion
        alcance={alcance}
        tipo="LIQUIDACION"
        cuentas={cuentas}
        plan={null}
        onClose={nada}
        onListo={nada}
      />,
    );
    expect(html).toContain("Acreditar liquidación de tarjetas");
    expect(html).toContain("Total liquidado");
    expect(html).toContain("Comisión y cargos");
    expect(html).toContain("Retenciones e impuestos");
    expect(html).toContain("Llega al banco");
    expect(html).toContain("Tarjetas a acreditar");
  });

  it("el ajuste muestra el saldo del sistema y pide el real", () => {
    const html = renderToStaticMarkup(
      <DialogoOperacion
        alcance={alcance}
        tipo="AJUSTE"
        cuentaId="banco"
        cuentas={cuentas}
        plan={null}
        onClose={nada}
        onListo={nada}
      />,
    );
    expect(html).toContain("Saldo en el sistema");
    expect(html).toContain("$ 1.500,00");
    expect(html).toContain("Saldo real");
    expect(html).toContain("Motivo del ajuste");
  });

  it("el movimiento de una caja avisa que va a la sesión abierta", () => {
    const html = renderToStaticMarkup(
      <DialogoOperacion
        alcance={alcance}
        tipo="EGRESO"
        cuentaId="caja"
        cuentas={cuentas}
        plan={null}
        onClose={nada}
        onListo={nada}
      />,
    );
    expect(html).toContain("Sale plata");
    expect(html).toContain("sesión abierta");
    // Lo de una caja va con la fecha de hoy: no se elige.
    expect(html).not.toContain("Fecha del movimiento");
  });

  it("el retiro propone lo contado y elige el banco como destino", () => {
    const cierre: CierreDeCaja = {
      numero: 3,
      id: "s1",
      cerradaAt: "2026-12-13T23:00:00.000Z",
      abiertaAt: "2026-12-13T11:00:00.000Z",
      caja: "Caja 1",
      cuentaId: "caja",
      sucursal: "Central",
      cerro: "Ana",
      esperadoMinor: "500000",
      contadoMinor: "498000",
      diferenciaMinor: "-2000",
      motivo: null,
      archivada: false,
      retiradoMinor: null,
      retiradoA: null,
      puedeRetirar: true,
    };
    const html = renderToStaticMarkup(
      <DialogoRetiro
        alcance={alcance}
        cierre={cierre}
        cuentas={cuentas}
        onClose={nada}
        onListo={nada}
      />,
    );
    expect(html).toContain('value="4.980,00"');
    expect(html).toContain("Banco Nación");
  });
});

it("el asiento manual arranca con dos líneas y totales en cero", () => {
  const plan: CuentaContable[] = [
    {
      id: "a",
      codigo: "1.1.01",
      nombre: "Caja",
      tipo: "ACTIVO",
      imputable: true,
      nivel: 3,
      padreId: null,
      sistema: "CAJA",
      activa: true,
      usada: true,
    },
  ];
  const html = renderToStaticMarkup(
    <DialogoAsiento
      alcance={alcance}
      plan={plan}
      onClose={nada}
      onListo={nada}
    />,
  );
  expect(html).toContain("Nuevo asiento");
  expect(html).toContain("Cuenta de la línea 1");
  expect(html).toContain("Cuenta de la línea 2");
  expect(html).not.toContain("Cuenta de la línea 3");
  expect(html).toContain("Agregar línea");
});
