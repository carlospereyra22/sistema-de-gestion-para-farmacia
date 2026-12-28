import { describe, expect, it } from "vitest";
import type { CurrentUserProfile } from "./api";
import {
  empresasDelPerfil,
  membresiaElegida,
  permisosEnEmpresa,
  textoDelRubro,
  vistaHabilitada,
} from "./empresas";

type Perfil = Pick<CurrentUserProfile, "organizations">;

const membresia = (
  organizationId: string,
  name: string,
  permisos: string[],
  extra: { active?: boolean; modulosApagados?: string[] } = {},
) => ({
  organizationId,
  active: extra.active ?? true,
  organization: { name, modulosApagados: extra.modulosApagados ?? [] },
  roles: [
    {
      role: {
        permissions: permisos.map((code) => ({ permission: { code } })),
      },
    },
  ],
});

const perfil = (...organizations: ReturnType<typeof membresia>[]) =>
  ({ organizations }) as unknown as Perfil;

describe("varias empresas por persona", () => {
  const dos = perfil(
    membresia("p", "Pañalera Sol", ["SALE_READ"], {
      modulosApagados: ["MEDICAMENTOS"],
    }),
    membresia("f", "Farmacia Sol", ["REPORT_READ"]),
    membresia("x", "Cerrada", ["REPORT_READ"], { active: false }),
  );

  it("lista sólo las activas, en orden, con lo que se ve en cada una", () => {
    expect(empresasDelPerfil(dos)).toEqual([
      {
        id: "f",
        nombre: "Farmacia Sol",
        veReportes: true,
        modulosApagados: [],
      },
      {
        id: "p",
        nombre: "Pañalera Sol",
        veReportes: false,
        modulosApagados: ["MEDICAMENTOS"],
      },
    ]);
  });

  it("abre la recordada si todavía entra; si no, la primera activa", () => {
    expect(membresiaElegida(dos, "f")?.organizationId).toBe("f");
    expect(membresiaElegida(dos, "x")?.organizationId).toBe("p");
    expect(membresiaElegida(dos, null)?.organizationId).toBe("p");
  });
});

describe("módulos apagados", () => {
  it("saca sus permisos y deja los demás", () => {
    const { organizations } = perfil(
      membresia("p", "Pañalera", ["SALE_READ", "OFFER_READ", "PAYABLE_PAY"], {
        modulosApagados: ["OFERTAS"],
      }),
    );
    expect(permisosEnEmpresa(organizations[0])).toEqual([
      "SALE_READ",
      "PAYABLE_PAY",
    ]);
  });

  it("apaga las pantallas que no tienen permiso propio", () => {
    expect(vistaHabilitada("Proveedores", ["COMPRAS"])).toBe(false);
    expect(vistaHabilitada("Transferencias", ["COMPRAS"])).toBe(true);
    expect(vistaHabilitada("Ventas", ["COMPRAS", "OFERTAS"])).toBe(true);
  });
});

describe("Mascotas, sólo en una veterinaria (SISTEMA-202)", () => {
  it("no aparece en otro rubro aunque no figure como apagado", () => {
    // El perfil guardado en la PC antes de que el módulo existiera.
    expect(vistaHabilitada("Mascotas", [])).toBe(false);
    for (const rubro of ["FARMACIA", "PANALERA", "COMERCIO"] as const)
      expect(vistaHabilitada("Mascotas", [], rubro)).toBe(false);
    expect(vistaHabilitada("Mascotas", [], "VETERINARIA")).toBe(true);
    expect(vistaHabilitada("Mascotas", ["MASCOTAS"], "VETERINARIA")).toBe(
      false,
    );
  });

  it("los ejemplos y el seguimiento son de veterinaria", () => {
    const t = (texto: string) => textoDelRubro(texto, false, "VETERINARIA");
    expect(t("Ej. Actron 600")).toBe("Ej. Alimento perro adulto x 15 kg");
    expect(t("Te escribimos por tu tratamiento:")).toBe(
      "Te escribimos por tu mascota:",
    );
    expect(t("Ventas por laboratorio")).toBe("Ventas por marca");
  });
});

describe("Trabajos, sólo en una óptica (SISTEMA-206)", () => {
  it("no aparece en otro rubro aunque no figure como apagado", () => {
    expect(vistaHabilitada("Trabajos", [])).toBe(false);
    for (const rubro of ["PANALERA", "VETERINARIA", "COMERCIO"] as const)
      expect(vistaHabilitada("Trabajos", [], rubro)).toBe(false);
    expect(vistaHabilitada("Trabajos", [], "OPTICA")).toBe(true);
    expect(vistaHabilitada("Mascotas", [], "OPTICA")).toBe(false);
    expect(vistaHabilitada("Trabajos", ["OPTICA"], "OPTICA")).toBe(false);
  });

  it("los ejemplos y el seguimiento son de óptica", () => {
    const t = (texto: string) => textoDelRubro(texto, false, "OPTICA");
    expect(t("Ej. Actron 600")).toBe("Ej. Solución para lentes x 355 ml");
    expect(t("Te escribimos por tu tratamiento:")).toBe(
      "Te escribimos por lo que usás:",
    );
    expect(t("Ventas por laboratorio")).toBe("Ventas por marca");
  });
});

describe("palabras del rubro", () => {
  it("en una farmacia no cambia nada", () => {
    expect(textoDelRubro("Ventas por laboratorio", true)).toBe(
      "Ventas por laboratorio",
    );
  });

  it("sin medicamentos el laboratorio es la marca", () => {
    for (const [texto, esperado] of [
      ["Ventas por laboratorio", "Ventas por marca"],
      ["Nuevo laboratorio", "Nueva marca"],
      ["Sin laboratorio", "Sin marca"],
      ["Lleva al laboratorio", "Lleva a la marca"],
      ["Lleva a los laboratorios", "Lleva a las marcas"],
      [
        "Ningún laboratorio tiene mínimo propio.",
        "Ninguna marca tiene mínimo propio.",
      ],
      [
        "Todos los productos del laboratorio.",
        "Todos los productos de la marca.",
      ],
      ["Categorías y laboratorios", "Categorías y marcas"],
      ["Laboratorios más vendidos", "Marcas más vendidas"],
      ["Producto, droga, laboratorio o código", "Producto, marca o código"],
      ["Laboratorio nuevo", "Marca nueva"],
      [
        "Elegí a qué productos, categorías o laboratorios se aplica.",
        "Elegí a qué productos, categorías o marcas se aplica.",
      ],
      [
        "Un pedido de cotización para mandarle a las droguerías.",
        "Un pedido de cotización para mandarle a los proveedores.",
      ],
      ["Droguería (opcional)", "Proveedor (opcional)"],
      ["Ej.: Droguería del Sud", "Ej.: Distribuidora del Sud"],
      ["Cód. droguería: 0101418", "Cód. proveedor: 0101418"],
    ] as const)
      expect(textoDelRubro(texto, false)).toBe(esperado);
  });

  it("los ejemplos y el seguimiento son del rubro, aun con Medicamentos prendido", () => {
    for (const conMedicamentos of [true, false]) {
      const t = (texto: string) =>
        textoDelRubro(texto, conMedicamentos, "PANALERA");
      expect(t("Ej.: Actron, ibuprofeno 400…")).toBe(
        "Ej.: Sancor Bebé 1, Calcusan bebé…",
      );
      expect(t("Buscador de medicamentos")).toBe("Buscador de productos");
      expect(t("Cada cuántos días lo toma")).toBe(
        "Cada cuántos días lo repone",
      );
    }
    expect(textoDelRubro("Ej. Actron 600", false, "COMERCIO")).toBe(
      "Ej. Yerba mate 1 kg",
    );
    expect(textoDelRubro("Ej. Actron 600", true, "FARMACIA")).toBe(
      "Ej. Actron 600",
    );
  });
});
