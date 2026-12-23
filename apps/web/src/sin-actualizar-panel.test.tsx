import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmpresasContext } from "./lib/empresas";
import { ListaSinActualizar } from "./sin-actualizar-panel";

const medicamento = {
  productId: "p1",
  nombre: "MAGNESIO CITRATO",
  presentacion: "cáps.x 60",
  precioGeneralMinor: "1720000",
  precioDesde: "2026-11-05T15:00:00.000Z",
  link: "https://preciosderemedios.com.ar/result/?busqueda=magnesio" as
    string | null,
};
const pintar = (
  montos: Record<string, string | null> = {},
  link = medicamento.link,
  cambioPendiente = false,
) =>
  renderToStaticMarkup(
    <ListaSinActualizar
      productos={[{ ...medicamento, link, cambioPendiente }]}
      montos={montos}
      page={1}
      busy={false}
      onPage={() => undefined}
      onMonto={() => undefined}
      onGuardar={() => undefined}
    />,
  );

describe("medicamentos sin actualización automática (SISTEMA-165)", () => {
  it("muestra el último precio, desde cuándo, y dónde cargar el nuevo", () => {
    const html = pintar();
    expect(html).toContain("Sin actualización automática (1)");
    expect(html).toContain("17.200,00");
    expect(html).toMatch(/desde el.*0?5\/11\/2026/);
    expect(html).toContain('aria-label="Nuevo precio de MAGNESIO CITRATO"');
  });

  it("avisa si cambió y todavía no se leyó (SISTEMA-166)", () => {
    expect(pintar({}, medicamento.link, true)).toContain("próxima corrida");
    expect(pintar()).not.toContain("próxima corrida");
  });

  it("abre la ficha en otra pestaña, sólo si tiene link", () => {
    const html = pintar();
    expect(html).toContain(`href="${medicamento.link}"`);
    expect(html).toContain('target="_blank"');
    expect(pintar({}, null)).not.toContain("Ver precio de");
  });

  it("en una pañalera habla de productos (SISTEMA-193)", () => {
    const html = renderToStaticMarkup(
      <EmpresasContext.Provider
        value={{
          empresas: [],
          rubro: "PANALERA",
          modulosApagados: ["MEDICAMENTOS"],
          cambiar: () => {},
        }}
      >
        <ListaSinActualizar
          productos={Array.from({ length: 11 }, (_, i) => ({
            ...medicamento,
            productId: `p${i}`,
            cambioPendiente: false,
          }))}
          montos={{}}
          page={1}
          busy={false}
          onPage={() => undefined}
          onMonto={() => undefined}
          onGuardar={() => undefined}
        />
      </EmpresasContext.Provider>,
    );
    expect(html).toContain("Productos sin actualización automática");
    expect(html).not.toMatch(/medicamento/i);
  });

  it("sólo deja guardar un precio distinto", () => {
    const boton = (html: string) => /<button[^>]*>/.exec(html)![0];
    expect(boton(pintar())).toContain('disabled=""');
    expect(boton(pintar({ p1: "1720000" }))).toContain('disabled=""');
    expect(boton(pintar({ p1: "1900000" }))).not.toContain('disabled=""');
  });
});
