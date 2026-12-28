import { describe, expect, it } from "vitest";
import type { ConfiguracionMp } from "./mercado-pago-api";
import {
  anotarFarmacia,
  completarConElPunto,
  comprobanteDelCobro,
  faltaEnUbicacion,
  opcionParecida,
  pasosMp,
  recibirVuelta,
  separarDireccion,
  tiempoRestante,
  tomarPermiso,
} from "./mercado-pago";

function almacen() {
  const datos = new Map<string, string>();
  return {
    getItem: (clave: string) => datos.get(clave) ?? null,
    setItem: (clave: string, valor: string) => void datos.set(clave, valor),
    removeItem: (clave: string) => void datos.delete(clave),
  };
}

describe("vuelta del permiso de Mercado Pago", () => {
  const vuelta = (search: string) => ({
    pathname: "/mercado-pago/vuelta",
    search,
  });

  it("guarda el permiso para la farmacia que lo pidió y sirve una vez", () => {
    const caja = almacen();
    anotarFarmacia(caja, "org-1");
    expect(recibirVuelta(caja, vuelta("?code=TG-1&state=abc"))).toBe(
      "/?pagina=organizacion&seccion=mercadopago",
    );
    expect(tomarPermiso(caja, "org-2")).toBeUndefined();
    expect(tomarPermiso(caja, "org-1")).toMatchObject({
      code: "TG-1",
      state: "abc",
      rechazado: false,
    });
    expect(tomarPermiso(caja, "org-1")).toBeUndefined();
  });

  it("avisa si no se dio el permiso e ignora una vuelta vacía que nadie pidió", () => {
    const caja = almacen();
    anotarFarmacia(caja, "org-1");
    recibirVuelta(caja, vuelta("?error=access_denied"));
    expect(tomarPermiso(caja, "org-1")?.rechazado).toBe(true);
    recibirVuelta(caja, vuelta("?error=access_denied"));
    expect(tomarPermiso(caja, "org-1")).toBeUndefined();
  });

  it("si la pestaña perdió la farmacia, el código sirve para la abierta (SISTEMA-182)", () => {
    const caja = almacen();
    // Sin anotarFarmacia: el navegador perdió la memoria de la pestaña.
    recibirVuelta(caja, vuelta("?code=TG-9&state=x"));
    expect(tomarPermiso(caja, "org-1")).toMatchObject({
      organizationId: "org-1",
      code: "TG-9",
      state: "x",
      rechazado: false,
    });
    // Sirve una sola vez.
    expect(tomarPermiso(caja, "org-1")).toBeUndefined();
  });

  it("no toca las demás direcciones", () => {
    expect(
      recibirVuelta(almacen(), { pathname: "/", search: "?code=1&state=2" }),
    ).toBeUndefined();
  });
});

describe("datos del cobro", () => {
  it("cuenta el tiempo que queda sin pasar a negativo", () => {
    const vence = "2026-12-10T12:05:00.000Z";
    const ahora = new Date("2026-12-10T12:00:55.000Z").getTime();
    expect(tiempoRestante(vence, ahora)).toBe("4:05");
    expect(tiempoRestante(vence, ahora + 600_000)).toBe("0:00");
  });

  it("encuentra la provincia o ciudad aunque esté escrita distinto", () => {
    const opciones = ["Capital Federal", "Tucumán", "San Miguel de Tucumán"];
    expect(opcionParecida(opciones, "tucuman")).toBe("Tucumán");
    expect(opcionParecida(opciones, " SAN MIGUEL DE TUCUMÁN ")).toBe(
      "San Miguel de Tucumán",
    );
    expect(opcionParecida(opciones, "CABA")).toBe("Capital Federal");
    expect(opcionParecida(opciones, "Otra")).toBeUndefined();
    expect(opcionParecida(opciones, "")).toBeUndefined();
  });

  it("completa el alta con el punto y queda lista (SISTEMA-218)", () => {
    const punto = { latitud: -27.37, longitud: -55.9 };
    const mapa = {
      provincia: "Misiones",
      ciudad: "Posadas",
      calle: "Bolívar",
      numero: "2025",
    };
    const lista = completarConElPunto(punto, mapa, "");
    expect(lista).toEqual({ ...punto, ...mapa });
    expect(faltaEnUbicacion(lista)).toBeUndefined();
    // Sin altura en el mapa no traba: queda sin número.
    const sinAltura = completarConElPunto(punto, { ...mapa, numero: "" }, "");
    expect(sinAltura.numero).toBe("S/N");
    expect(faltaEnUbicacion(sinAltura)).toBeUndefined();
  });

  it("en la calle de la sucursal vale el número cargado, no el del vecino", () => {
    const mapa = {
      provincia: "Misiones",
      ciudad: "Posadas",
      calle: "Avenida San Martín",
      numero: "1240",
    };
    expect(completarConElPunto({}, mapa, "Av. San Martín 1234")).toMatchObject({
      calle: "Av. San Martín",
      numero: "1234",
    });
    expect(completarConElPunto({}, mapa, "Junín 55")).toMatchObject({
      calle: "Avenida San Martín",
      numero: "1240",
    });
  });

  it("lo que no se encontró deja lo que estaba", () => {
    const antes = {
      provincia: "Misiones",
      ciudad: "Posadas",
      calle: "Junín",
      numero: "55",
    };
    const nada = { provincia: null, ciudad: null, calle: "", numero: "" };
    expect(completarConElPunto(antes, nada, "")).toEqual(antes);
    // Una ciudad de otra provincia no sirve: se elige.
    expect(
      completarConElPunto(antes, { ...nada, provincia: "Chaco" }, "").ciudad,
    ).toBeUndefined();
  });

  it("separa la calle del número", () => {
    expect(separarDireccion("Av. San Martín 1234, local 2")).toEqual({
      calle: "Av. San Martín",
      numero: "1234",
    });
    expect(separarDireccion("9 de Julio 55")).toEqual({
      calle: "9 de Julio",
      numero: "55",
    });
    expect(separarDireccion("Ruta 9")).toEqual({ calle: "Ruta", numero: "9" });
    expect(separarDireccion("San Martín")).toEqual({
      calle: "San Martín",
      numero: "",
    });
  });

  it("dice qué falta para dar de alta la sucursal", () => {
    const completa = {
      provincia: "Tucumán",
      ciudad: "Yerba Buena",
      calle: "Aconquija",
      numero: "10",
      latitud: 0,
      longitud: 0,
    };
    expect(faltaEnUbicacion(completa)).toBeUndefined();
    expect(faltaEnUbicacion({ ...completa, latitud: undefined })).toContain(
      "mapa",
    );
    expect(faltaEnUbicacion({})).toContain("provincia");
  });
});

describe("guía para conectar Mercado Pago", () => {
  const datos = (cambio: {
    estado?: "ACTIVA" | "REVINCULAR";
    activa?: boolean;
    primerCobro?: boolean;
  }) =>
    ({
      conexion: cambio.estado ? { estado: cambio.estado } : null,
      primerCobro: Boolean(cambio.primerCobro),
      sucursales: [{ activa: Boolean(cambio.activa) }, { activa: false }],
    }) as ConfiguracionMp;
  const estados = (cambio: Parameters<typeof datos>[0]) =>
    pasosMp(datos(cambio)).pasos.map(({ estado }) => estado);

  it("lleva de a un paso, sin saltear", () => {
    expect(estados({})).toEqual(["pendiente", "bloqueado", "bloqueado"]);
    expect(estados({ estado: "ACTIVA" })).toEqual([
      "completo",
      "pendiente",
      "bloqueado",
    ]);
    expect(estados({ estado: "ACTIVA", activa: true })).toEqual([
      "completo",
      "completo",
      "pendiente",
    ]);
    const lista = pasosMp(
      datos({ estado: "ACTIVA", activa: true, primerCobro: true }),
    );
    expect(lista.siguiente).toBeUndefined();
    expect(lista.titulo).toContain("ya cobra");
  });

  it("si venció el permiso vuelve al primer paso", () => {
    const guia = pasosMp(
      datos({ estado: "REVINCULAR", activa: true, primerCobro: true }),
    );
    expect(guia.pasos[0].estado).toBe("problema");
    expect(guia.siguiente).toBe(0);
    expect(guia.titulo).toContain("falta 1 paso");
  });
});

describe("comprobante al cobrar con Mercado Pago", () => {
  const con = (cambio: Partial<Parameters<typeof comprobanteDelCobro>[0]>) =>
    comprobanteDelCobro({
      conMercadoPago: true,
      puedeFacturar: true,
      ...cambio,
    });

  it("va solo a factura, pero se puede elegir", () => {
    expect(con({})).toBe("INVOICE");
    expect(con({ elegidoConMercadoPago: "INTERNAL" })).toBe("INTERNAL");
  });

  it("no cambia los demás medios ni las farmacias que no facturan", () => {
    expect(con({ conMercadoPago: false })).toBe("INTERNAL");
    expect(
      con({ conMercadoPago: false, elegidoConMercadoPago: "INVOICE" }),
    ).toBe("INTERNAL");
    expect(con({ puedeFacturar: false })).toBe("INTERNAL");
  });

  it("arranca en lo que eligió la sucursal y se puede cambiar en esa venta", () => {
    const efectivo = { conMercadoPago: false, facturaPorDefecto: true };
    expect(con(efectivo)).toBe("INVOICE");
    expect(con({ ...efectivo, elegido: "INTERNAL" })).toBe("INTERNAL");
    // Una sucursal que todavía no factura sigue con comprobante interno.
    expect(con({ ...efectivo, puedeFacturar: false })).toBe("INTERNAL");
    expect(
      con({
        conMercadoPago: false,
        facturaPorDefecto: false,
        elegido: "INVOICE",
      }),
    ).toBe("INVOICE");
  });
});
