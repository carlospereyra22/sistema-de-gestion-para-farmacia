import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ICONOS_MENU_LATERAL } from "./iconos-menu-lateral";
import {
  MATICES,
  MATIZ_DE_VISTA,
  matizDeCategoria,
  matizDeLista,
  matizPorOrden,
} from "./matices";

const tema = readFileSync(
  fileURLToPath(new URL("../tema.css", import.meta.url)),
  "utf8",
);

describe("matices del modo oscuro", () => {
  it("cada matiz tiene su color en tema.css, sólo en oscuro", () => {
    for (const matiz of MATICES)
      expect(tema).toContain(`:root.dark [data-matiz="${matiz}"]`);
    expect(tema).not.toMatch(/^\s*\[data-matiz/m);
  });

  it("cada módulo del menú tiene el suyo", () => {
    const sinColor = Object.keys(ICONOS_MENU_LATERAL).filter(
      (nombre) =>
        // No son vistas: el grupo y las pestañas de Administración.
        !["Finanzas", "Usuarios", "Roles y permisos"].includes(nombre) &&
        !(nombre in MATIZ_DE_VISTA),
    );
    expect(sinColor).toEqual([]);
  });

  it("una categoría tiene siempre el mismo color, con o sin acentos", () => {
    expect(matizDeCategoria("Medicamentos")).toBe("violeta");
    expect(matizDeCategoria("PERFUMERÍA")).toBe("ambar");
    expect(matizDeCategoria("Pañales")).toBe(matizDeCategoria("panales"));
    expect(matizDeCategoria("Tornillos")).toBe(matizDeCategoria("Tornillos"));
    expect(MATICES).toContain(matizDeCategoria(""));
  });

  it("las filas y listas largas vuelven a empezar", () => {
    expect(matizPorOrden(0)).toBe("marca");
    expect(MATICES).toContain(matizPorOrden(99));
    expect(MATICES).toContain(matizDeLista(99));
  });
});
