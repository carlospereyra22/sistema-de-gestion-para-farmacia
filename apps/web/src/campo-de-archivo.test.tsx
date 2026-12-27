import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CampoDeArchivo } from "./campo-de-archivo";

const campo = (elegido?: string, disabled = false) =>
  renderToStaticMarkup(
    <CampoDeArchivo
      etiqueta="Certificado"
      acepta=".crt,.pem"
      elegido={elegido}
      disabled={disabled}
      onElegir={() => undefined}
    />,
  );

describe("elegir un archivo (SISTEMA-207)", () => {
  it("sin elegir ofrece un botón del sistema, no el del navegador", () => {
    const html = campo();
    expect(html).toContain("Elegir archivo");
    expect(html).toContain("Todavía no elegiste ninguno.");
    expect(html).toMatch(/<input type="file"[^>]*accept=".crt,.pem"/);
    expect(html).toMatch(/<input[^>]*class="sr-only"/);
  });

  it("muestra el nombre del elegido y deja cambiarlo", () => {
    const html = campo("empresa.crt");
    expect(html).toContain("empresa.crt");
    expect(html).toContain("Cambiar archivo");
  });

  it("apagado no se puede tocar", () => {
    expect(campo(undefined, true)).toMatch(/<button[^>]*disabled=""/);
  });
});
