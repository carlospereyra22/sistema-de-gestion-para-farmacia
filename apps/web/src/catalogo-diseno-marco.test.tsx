import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { DisenoCatalogo, SeccionDiseno } from "@gestion/contracts";

import {
  GrupoBarraSuperior,
  GrupoTarjeta,
  PanelPie,
} from "./catalogo-diseno-marco";
import { EditorSeccion } from "./catalogo-diseno-secciones";
import { avisosDelDiseno } from "./lib/catalogo-diseno";
import { DISENO_TIENDA } from "./lib/catalogo-diseno-tienda";

const nada = () => undefined;
const tienda = {
  ...DISENO_TIENDA,
  secciones: DISENO_TIENDA.secciones.map((s, i) => ({ ...s, id: `s${i}` })),
} as DisenoCatalogo;
/** Un diseño de antes: sin nada de lo nuevo. */
const viejo = {
  ...tienda,
  estilo: { ...tienda.estilo, tarjeta: undefined },
  barraSuperior: undefined,
  redes: undefined,
  pie: undefined,
  ventanaEntrada: undefined,
  botonSubir: undefined,
  secciones: [],
} as DisenoCatalogo;

describe("editor del diseño: lo que rodea a la página (SISTEMA-189)", () => {
  it("un diseño de antes se abre con todo apagado", () => {
    const html = renderToStaticMarkup(
      <>
        <GrupoBarraSuperior diseno={viejo} onCambiar={nada} onActivar={nada} />
        <PanelPie diseno={viejo} onCambiar={nada} onParte={nada} />
        <GrupoTarjeta onCambiar={nada} />
      </>,
    );
    expect(html).toContain("Tus redes");
    expect(html).not.toContain("Columnas de enlaces");
    expect(html).not.toContain("Texto de las cuotas");
  });

  it("la velocidad de la barra aparece con el movimiento prendido (SISTEMA-198)", () => {
    const barra = tienda.barraSuperior!;
    const ver = (movimiento?: "LENTA") =>
      renderToStaticMarkup(
        <GrupoBarraSuperior
          diseno={{ ...tienda, barraSuperior: { ...barra, movimiento } }}
          onCambiar={nada}
          onActivar={nada}
        />,
      );
    expect(ver()).toContain("En movimiento");
    expect(ver()).not.toContain("Velocidad");
    expect(ver("LENTA")).toContain("Velocidad");
    expect(ver("LENTA")).toContain("Máxima");
  });

  it("en Tienda, al prender la franja, sus avisos van en la barra (SISTEMA-200)", () => {
    const ver = (visible: boolean) =>
      renderToStaticMarkup(
        <GrupoBarraSuperior
          diseno={{
            ...tienda,
            // Quieta: en movimiento ya muestra las opciones de la cinta.
            barraSuperior: { ...tienda.barraSuperior!, movimiento: undefined },
            avisos: { ...tienda.avisos, visible },
          }}
          onCambiar={nada}
          onActivar={nada}
        />,
      );
    expect(ver(false)).toContain("En movimiento");
    expect(ver(false)).not.toContain("Separación");
    expect(ver(true)).toContain("Tus avisos pasan en esta misma cinta");
    expect(ver(true)).toContain("Separación");
  });

  it("con Tienda muestra las partes del pie", () => {
    const html = renderToStaticMarkup(
      <PanelPie diseno={tienda} onCambiar={nada} onParte={nada} />,
    );
    for (const parte of [
      "Novedades por mail",
      "Columnas de enlaces",
      "Botón de arrepentimiento",
      "Ventana al entrar",
      "Volver arriba",
    ])
      expect(html).toContain(parte);
  });

  it("todas las secciones de Tienda se pueden editar y arrancan quietas", () => {
    for (const seccion of tienda.secciones)
      expect(
        renderToStaticMarkup(
          <EditorSeccion seccion={seccion} onCambiar={nada} />,
        ).length,
      ).toBeGreaterThan(100);
    for (const seccion of tienda.secciones as SeccionDiseno[])
      if ("pasaSola" in seccion) expect(seccion.pasaSola).toBe("NO");
  });

  it("avisa si las redes están prendidas y no hay ninguna cargada", () => {
    // Sin sección: se completa en la pestaña Encabezado.
    expect(avisosDelDiseno(tienda)).toEqual([
      {
        titulo: "Tus redes",
        detalle: "Todavía no cargaste ninguna.",
        seccionId: null,
      },
    ]);
    expect(avisosDelDiseno(viejo)).toEqual([]);
    expect(
      avisosDelDiseno({
        ...tienda,
        redes: {
          facebook: "",
          instagram: "https://www.instagram.com/tienda",
          tiktok: "",
          youtube: "",
        },
      }),
    ).toEqual([]);
  });
});
