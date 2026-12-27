import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AvisoDisco } from "./platform-aviso-disco";

const GB = 1024 ** 3;

describe("aviso de disco en el panel", () => {
  it("no muestra nada si el disco está bien", () => {
    expect(
      renderToStaticMarkup(
        <AvisoDisco
          disco={{
            totalBytes: 100 * GB,
            libreBytes: 50 * GB,
            usadoPorcentaje: 50,
            nivel: "ok",
          }}
        />,
      ),
    ).toBe("");
  });

  it("avisa si falta memoria aunque el disco esté bien (SISTEMA-210)", () => {
    const uso = { totalBytes: 12 * GB, libreBytes: 2 * GB };
    const disco = {
      totalBytes: 100 * GB,
      libreBytes: 50 * GB,
      usadoPorcentaje: 50,
      nivel: "ok" as const,
    };
    const html = renderToStaticMarkup(
      <AvisoDisco
        disco={{
          ...disco,
          memoria: { ...uso, usadoPorcentaje: 83, nivel: "alerta" },
        }}
      />,
    );
    expect(html).toContain("La memoria del servidor pasó el 80 % (83 %)");
    expect(html).toContain("Quedan 2 GB");
    expect(html).not.toContain("El disco");
    const critica = renderToStaticMarkup(
      <AvisoDisco
        disco={{
          ...disco,
          memoria: { ...uso, usadoPorcentaje: 92, nivel: "critico" },
        }}
      />,
    );
    expect(critica).toContain("bg-rose-50");
  });

  it("muestra la alerta con su porcentaje", () => {
    const html = renderToStaticMarkup(
      <AvisoDisco
        disco={{
          totalBytes: 100 * GB,
          libreBytes: 8 * GB,
          usadoPorcentaje: 92,
          nivel: "critico",
        }}
      />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("casi lleno (92 %)");
    expect(html).toContain("bg-rose-50");
  });
});
