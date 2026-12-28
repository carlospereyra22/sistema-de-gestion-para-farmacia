import { sinTipeos } from "./asistente-gestion-reglas";
import {
  consultaPorReglas,
  entenderSinIa,
  siNoQuedoClaro,
  siPreguntaComoSeHace,
} from "./correcciones-sin-base";
import { FRASES_REALES } from "./frases-reales";
import { seccionesParaLaPregunta } from "./guia-del-sistema";
import { HERRAMIENTAS } from "./herramientas";

describe("lo que la IA llamó «ayuda» o no entendió (SISTEMA-146)", () => {
  it("una pregunta de verdad no recibe el saludo: va la guía", () => {
    expect(
      siNoQuedoClaro(
        { intencion: "ayuda" },
        "necesito cargar un proveedor nuevo me enseñas?",
      ),
    ).toMatchObject({ intencion: "como_hago" });
  });

  it("un saludo sigue siendo un saludo", () => {
    expect(siNoQuedoClaro({ intencion: "ayuda" }, "hola")).toEqual({
      intencion: "ayuda",
    });
  });

  it("«quiero crear un cliente» es un alta, aunque la IA diga ayuda", () => {
    expect(
      siNoQuedoClaro({ intencion: "ayuda" }, "quiero crear un cliente"),
    ).toMatchObject({ intencion: "crear_cliente" });
  });

  it("«¿para qué servís?» no es fuera de tema (SISTEMA-215)", () => {
    const fuera = { intencion: "fuera_de_tema" } as const;
    expect(siNoQuedoClaro(fuera, "¿para qué servís?")).toEqual({
      intencion: "ayuda",
    });
    expect(siNoQuedoClaro(fuera, "contame un chiste")).toBe(fuera);
  });

  it("«gracias» es un cierre", () => {
    expect(siNoQuedoClaro({ intencion: "ayuda" }, "gracias")).toBe("de_nada");
  });

  it("lo que no está en la guía queda sin entender", () => {
    expect(
      siNoQuedoClaro({ intencion: "desconocida" }, "zzz qwerty asdf"),
    ).toEqual({ intencion: "desconocida" });
  });

  it("lo que la IA entendió bien no se toca", () => {
    const saldo = { intencion: "saldo_cliente", cliente: "Juan" } as const;
    expect(siNoQuedoClaro(saldo, "cuanto debe juan")).toBe(saldo);
  });

  it("«¿cómo cargo una compra?» se explica aunque la IA quiera cargarla", () => {
    expect(
      siPreguntaComoSeHace(
        { intencion: "crear_compra", renglones: [] },
        "comoo cargo una conpra",
      ),
    ).toMatchObject({ intencion: "como_hago" });
  });
});

describe("las consultas comunes sin IA (SISTEMA-146)", () => {
  it.each([
    ["cuales fueron las ultimas ventas", "ultimas_ventas"],
    ["mostrame las ultimas 5 ventas", "ultimas_ventas"],
    ["como esta la caja", "caja"],
    ["cuanta plata hay en caja", "caja"],
    ["que ofertas hay activas", "ofertas"],
    ["que vence este mes", "vencimientos"],
    ["cuanto se vendio hoy", "ventas"],
    ["que cliente me debe mas", "reporte"],
    ["que producto vendo mas", "reporte"],
    ["ultimas compras", "compras"],
  ])("«%s» → %s", (mensaje, intencion) => {
    expect(consultaPorReglas(mensaje)?.intencion).toBe(intencion);
  });

  it("toma el nombre como lo escribió", () => {
    expect(consultaPorReglas("¿Cuánto debe Juan Pérez?")).toEqual({
      intencion: "saldo_cliente",
      cliente: "Juan Pérez",
    });
    expect(consultaPorReglas("cuanto le debemos a Droguería del Sur")).toEqual({
      intencion: "deuda_proveedor",
      proveedor: "Droguería del Sur",
    });
    expect(consultaPorReglas("cuanto sale el actron 600")).toEqual({
      intencion: "producto",
      producto: "actron 600",
    });
    expect(consultaPorReglas("precio del tafirol")).toEqual({
      intencion: "producto",
      producto: "tafirol",
    });
    expect(consultaPorReglas("hay stock de ibuprofeno 400?")).toEqual({
      intencion: "producto",
      producto: "ibuprofeno 400",
    });
    expect(consultaPorReglas("cuantos puntos tiene Maria Gomez")).toEqual({
      intencion: "puntos_cliente",
      cliente: "Maria Gomez",
    });
  });

  it.each([
    "como abro la caja",
    "necesito abrir una caja x100 en blisters como es",
    "hola",
    "contame un chiste",
  ])("«%s» no es una consulta", (mensaje) => {
    expect(consultaPorReglas(mensaje)).toBeNull();
  });

  it("una venta escrita sigue siendo una venta", () => {
    expect(
      entenderSinIa("armame una venta con 2 ibuprofeno 400 y un actron")
        ?.intencion,
    ).toBe("crear_venta");
  });
});

describe("errores de tipeo (SISTEMA-146)", () => {
  it.each([
    ["comoo", "como"],
    ["conpra", "compra"],
    ["kaja", "caja"],
    ["kiero", "quiero"],
  ])("«%s» → «%s»", (escrito, corregido) => {
    expect(sinTipeos(escrito)).toBe(corregido);
  });

  it("la guía encuentra Compras aunque esté mal escrito", () => {
    expect(seccionesParaLaPregunta("comoo cargo una conpra")[0]?.pantalla).toBe(
      "Compras",
    );
  });
});

/**
 * Sin IA se puede no entender, pero nunca hacer algo que no se pidió: «mostrame
 * las ventas anuladas de hoy» armaba una venta (SISTEMA-215).
 */
describe("sin IA, ninguna frase se toma por una acción que no es", () => {
  const acciones = new Set<string>(
    HERRAMIENTAS.filter((h) => h.haceAlgo).map((h) => h.nombre),
  );

  it.each(FRASES_REALES.map((f) => [f.frase, f.esperado] as const))(
    "%s",
    (frase, esperado) => {
      const leida = siPreguntaComoSeHace(entenderSinIa(frase), frase);
      if (leida && acciones.has(leida.intencion))
        expect(esperado).toContain(leida.intencion);
    },
  );
});
