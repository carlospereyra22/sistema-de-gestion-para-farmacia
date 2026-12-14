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
