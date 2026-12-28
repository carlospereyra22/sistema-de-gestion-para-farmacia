import { accionPorReglas } from "./acciones-sin-ia";
import { entenderSinIa, siDebenLosClientes } from "./correcciones-sin-base";

describe("las tareas se entienden aunque la IA no conteste (SISTEMA-215)", () => {
  it.each([
    [
      "cobrale 50 mil en efectivo a juan perez",
      { cliente: "juan perez", importe: "5000000", medio: "CASH" },
    ],
    [
      "me pagó Ana Ruiz $ 12.500,50 con tarjeta de débito",
      { cliente: "Ana Ruiz", importe: "1250050", medio: "CARD" },
    ],
    [
      "registrá un pago de María Gómez de 15.000 por transferencia",
      { cliente: "María Gómez", importe: "1500000", medio: "TRANSFER" },
    ],
    [
      "cobrale todo lo que debe a Pedro Díaz",
      { cliente: "Pedro Díaz", importe: null, medio: "CASH" },
    ],
    [
      "Lucas Sosa vino a pagar 8000",
      { cliente: "Lucas Sosa", importe: "800000", medio: "CASH" },
    ],
  ])("cobro: %s", (mensaje, datos) => {
    expect(accionPorReglas(mensaje)).toEqual({
      intencion: "cobrar_cliente",
      ...datos,
    });
  });

  it("pago a un proveedor, con cheque o transferencia", () => {
    expect(
      accionPorReglas("pagale 120.000 con cheque a Droguería del Sur"),
    ).toEqual({
      intencion: "pagar_proveedor",
      proveedor: "Droguería del Sur",
      importe: "12000000",
      medio: "CHECK",
    });
  });

  it.each([
    ["poné el shampoo Plusbelle a 2500", "shampoo Plusbelle", "250000"],
    ["bajá el precio del jabón Dove a 1.800", "jabón Dove", "180000"],
    [
      "subile el precio al alcohol en gel a 3000,50",
      "alcohol en gel",
      "300050",
    ],
    ["cambiá el precio de actron 600 a 4 mil", "actron 600", "400000"],
  ])("precio: %s", (mensaje, producto, importe) => {
    expect(accionPorReglas(mensaje)).toEqual({
      intencion: "cambiar_precio",
      producto,
      importe,
    });
  });

  it("«¿qué cliente me debe más?» no es deuda con un proveedor", () => {
    const deuda = { intencion: "deuda_proveedor" } as const;
    expect(
      siDebenLosClientes(deuda, "¿qué cliente me debe más?"),
    ).toMatchObject({ intencion: "reporte", temas: ["clientes"] });
    expect(siDebenLosClientes(deuda, "¿cuánto les debo?")).toBe(deuda);
  });

  it("ofertas: cambiar una y armar una nueva", () => {
    expect(accionPorReglas("reanudá la promo de pañales")).toEqual({
      intencion: "cambiar_oferta",
      oferta: "pañales",
      accion: "reanudar",
    });
    expect(accionPorReglas("armá una oferta del 15% en collares")).toEqual({
      intencion: "crear_oferta",
      productos: ["collares"],
      descuento: 15,
    });
  });

  it("stock que entra y que sale", () => {
    expect(accionPorReglas("llegaron 20 ibuprofeno 400")).toMatchObject({
      intencion: "mover_stock",
      renglones: [{ busqueda: "ibuprofeno 400", cantidad: 20 }],
    });
    expect(accionPorReglas("sacá 3 actron 600 que se rompieron")).toMatchObject(
      {
        intencion: "mover_stock",
        renglones: [{ busqueda: "actron 600", cantidad: 3 }],
      },
    );
  });

  it("compra dictada, con el costo de cada producto", () => {
    expect(
      accionPorReglas(
        "cargá una compra a Droguería del Sur: 10 ibuprofeno 400 a 1500, 5 actron a 900",
      ),
    ).toEqual({
      intencion: "crear_compra",
      proveedor: "Droguería del Sur",
      renglones: [
        { busqueda: "ibuprofeno 400", cantidad: 10, costo: "1500" },
        { busqueda: "actron", cantidad: 5, costo: "900" },
      ],
    });
  });

  // Lo que se parece a una tarea y no lo es.
  it.each([
    "¿cuánto le cobré a Juan Pérez?",
    "¿quién me pagó hoy?",
    "¿cuánto me pagó Juan Pérez este mes?",
    "¿qué oferta tengo del 20% en perfumería?",
    "cambiale el teléfono a Juan Pérez a 1155556666",
    "poné el stock mínimo del actron a 10",
    "poneme 2 actron a la venta",
    "subí todos los precios un 10%",
    "¿llegaron 20 pedidos?",
    "me faltan 3 días para cerrar el mes",
    "saca turno para mañana",
    "paga con tarjeta",
    "cobrar",
    "a que hora cobra la cajera",
  ])("no es una tarea: %s", (mensaje) => {
    expect(accionPorReglas(mensaje)).toBeNull();
  });

  it.each([
    ["Hola, buenas tardes", "ayuda"],
    ["gracias!", "ayuda"],
    ["Buenas, ¿cuánto debe Juan Pérez?", "saldo_cliente"],
    ["hola necesito saber el precio del Tafirol", "producto"],
    ["ventas de ayer", "ventas"],
    ["mostrame las ventas anuladas de la semana", "ultimas_ventas"],
    ["no me deja publicar el catálogo", "como_hago"],
    ["¿para qué sirve Tesorería?", "como_hago"],
    ["¿qué hago si se corta internet?", "como_hago"],
    ["la última compra a Bagó", "compras"],
    ["¿tengo deudas con proveedores?", "deuda_proveedor"],
    ["tengo plata parada en stock?", "reporte"],
    ["¿por qué vendí menos este mes?", "reporte"],
  ])("consulta: %s → %s", (mensaje, intencion) => {
    expect(entenderSinIa(mensaje)?.intencion).toBe(intencion);
  });
});
