import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { GUIA_DEL_SISTEMA, seccionesParaLaPregunta } from "./guia-del-sistema";

describe("guía del sistema de farmacia para el asistente (SISTEMA-135)", () => {
  it.each([
    ["¿cómo cargo una compra?", "Compras"],
    ["¿cómo abro la caja?", "Caja"],
    ["¿cómo cobro una venta?", "Ventas"],
    ["¿cómo hago una nota de crédito?", "Ventas"],
    ["¿cómo registro un cobro de la cuenta corriente?", "Cuentas corrientes"],
    ["¿cómo pago una factura de un proveedor?", "Cuentas por pagar"],
    ["¿cómo creo una oferta?", "Ofertas"],
    ["¿cómo cambio los permisos de un usuario?", "Usuarios y permisos"],
    ["¿cómo creo un cliente nuevo?", "Clientes"],
    ["¿cómo hago un ajuste de stock?", "Inventario"],
    ["¿por qué no puedo cambiar el pvp?", "Productos"],
    [
      "¿cómo cambio muchos precios de una lista de precios?",
      "Listas de precios",
    ],
  ])("%s → %s", (pregunta, pantalla) => {
    expect(seccionesParaLaPregunta(pregunta)[0]?.pantalla).toBe(pantalla);
  });

  it("si no tiene nada que ver, ninguna", () => {
    expect(seccionesParaLaPregunta("¿va a llover mañana?")).toEqual([]);
  });

  it("sin el módulo, la sección no se usa", () => {
    const sinPreventa = { catalogo: true, preventa: false, puntos: false };
    expect(
      seccionesParaLaPregunta(
        "¿cómo hago un pedido de preventa?",
        2,
        sinPreventa,
      ).map((s) => s.pantalla),
    ).not.toContain("Preventa");
    expect(
      seccionesParaLaPregunta("¿cómo hago un pedido de preventa?")[0]?.pantalla,
    ).toBe("Preventa");
  });
});

describe("la guía nombra los botones como se ven", () => {
  const de = (pantalla: string) =>
    GUIA_DEL_SISTEMA.find((s) => s.pantalla === pantalla)!.texto;

  it("cada pantalla con botones los nombra entre «»", () => {
    for (const seccion of GUIA_DEL_SISTEMA.filter(
      // Reportes son pestañas; sin internet no hay nada que tocar.
      (s) => !["Reportes", "Sin internet"].includes(s.pantalla),
    ))
      expect(seccion.texto).toMatch(/«[^»]+»/);
  });

  it("el alta de clientes es «Nuevo cliente» con los campos de la ficha", () => {
    const clientes = de("Clientes");
    expect(clientes).toContain("«Nuevo cliente»");
    expect(clientes).toContain("«Domicilio de facturación»");
    expect(clientes).toContain("«Guardar cliente»");
    expect(clientes).not.toMatch(/bot[oó]n de alta/i);
  });

  it("el PVP del padrón es el precio de venta y se actualiza solo", () => {
    const productos = de("Productos");
    expect(productos).toContain("PVP");
    expect(productos).toContain("9 y a las 17");
    expect(productos).toContain("«Precio fijo»");
  });

  it("farmacia no tiene remitos ni cotizaciones", () => {
    for (const seccion of GUIA_DEL_SISTEMA)
      expect(seccion.texto).not.toMatch(/\bremitos?\b(?! \/)|cotizaci/i);
  });
});

describe("la guía contesta lo que la IA no clasificó (SISTEMA-146)", () => {
  it("«necesito cargar un proveedor nuevo me enseñas?» va a Proveedores", () => {
    expect(
      seccionesParaLaPregunta(
        "necesito cargar un proveedor nuevo me enseñas?",
      )[0]?.pantalla,
    ).toBe("Proveedores");
  });
});

describe("cada módulo y cada rubro tiene su guía (SISTEMA-215)", () => {
  it.each([
    ["¿cómo cargo la plata que tengo en el banco?", "Tesorería"],
    ["¿cómo le doy acceso a mi contadora?", "Contabilidad"],
    ["¿cómo genero los asientos del mes?", "Contabilidad"],
    ["¿cómo cargo una vacuna?", "Mascotas"],
    ["¿cómo doy un turno para un perro?", "Mascotas"],
    ["¿cómo cargo una receta de anteojos?", "Trabajos"],
    ["¿cómo tomo una seña de un trabajo?", "Trabajos"],
    ["¿cómo cargo un body con talles y colores?", "Productos"],
    ["¿cómo imprimo etiquetas para la góndola?", "Productos"],
    ["necesito abrir una caja x100 en blisters", "Productos"],
    ["¿cómo creo una categoría?", "Categorías"],
    ["¿cómo hago para redondear los precios?", "Redondeo"],
    ["¿dónde pongo el stock mínimo?", "Stock mínimo"],
    ["¿cómo configuro los puntos?", "Puntos"],
    ["¿cómo armo una ruleta?", "Juegos"],
    ["¿cómo hago un seguimiento a un cliente?", "Seguimientos"],
    ["¿qué hago para facturar electrónico?", "Facturación"],
    ["¿cómo conecto mercado pago?", "Mercado Pago"],
    ["¿dónde cambio el logo?", "Tickets e impresión"],
    ["¿cómo se cambia la contraseña?", "Mi cuenta"],
    ["se cortó internet, ¿cómo vendo?", "Sin internet"],
    ["¿cómo publico la tienda online?", "Tienda online"],
    // El nombre de antes se sigue entendiendo (SISTEMA-218).
    ["¿cómo publico el catálogo online?", "Tienda online"],
  ])("%s → %s", (pregunta, pantalla) => {
    expect(seccionesParaLaPregunta(pregunta)[0]?.pantalla).toBe(pantalla);
  });

  it("compara palabras, no pedazos: «marca» no es «arca» ni «archivar», «iva»", () => {
    for (const pregunta of ["¿cómo pongo la marca?", "¿cómo archivar algo?"])
      expect(
        seccionesParaLaPregunta(pregunta).map((s) => s.pantalla),
      ).not.toContain("Facturación");
  });

  it("no explica lo de otro rubro ni un módulo apagado", () => {
    const farmacia = {
      catalogo: true,
      preventa: true,
      puntos: true,
      mascotas: false,
      optica: false,
      finanzas: false,
    };
    const pantallas = [
      "¿cómo cargo una vacuna?",
      "¿cómo cargo una receta de anteojos?",
      "¿cómo genero los asientos?",
    ].flatMap((p) =>
      seccionesParaLaPregunta(p, 3, farmacia).map((s) => s.pantalla),
    );
    for (const ajena of ["Mascotas", "Trabajos", "Contabilidad"])
      expect(pantallas).not.toContain(ajena);
  });
});

/**
 * Si se le cambia el nombre a un botón y no a la guía, el asistente explica mal
 * (en SISTEMA-215 había cinco así). Se busca cada «botón» en la web.
 */
describe("los botones que nombra la guía existen en la web (SISTEMA-215)", () => {
  const web = join(__dirname, "../../../web/src");
  const fuente = readdirSync(web, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.|guia-/.test(f))
    .map((f) => readFileSync(join(web, f), "utf8"))
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
  const unido = (texto: string) => texto.replace(/\s+/g, " ");
  // La segunda, sin las etiquetas: «Preparar<span> transferencia</span>».
  const pantallas =
    unido(fuente) + unido(fuente.replace(/<\/?[a-z][^<>]*>/g, ""));

  it.each(GUIA_DEL_SISTEMA.map((s) => [s.pantalla, s.texto] as const))(
    "%s",
    (_, texto) => {
      const faltan = texto
        .split("\n")
        // Las frases de ejemplo para el asistente no son botones.
        .filter((linea) => !linea.startsWith("Desde el asistente"))
        .flatMap((linea) => [...linea.matchAll(/«([^»]+)»/g)])
        .map((m) => m[1]!.replace(/^[↑↓]\s*/, "").replace(/[.:…]+$/, ""))
        .filter((boton) => !pantallas.includes(boton));
      expect(faltan).toEqual([]);
    },
  );
});
