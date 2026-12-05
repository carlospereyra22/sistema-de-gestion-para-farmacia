import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PlatformModulos } from "./platform-modulos";

describe("módulos de una farmacia en el panel de plataforma", () => {
  const props = {
    token: "t",
    organizationId: "o",
    onChanged: () => undefined,
    onError: () => undefined,
  };

  it("muestra el catálogo online como un switch con su estado", () => {
    const apagado = renderToStaticMarkup(
      <PlatformModulos {...props} catalogEnabled={false} />,
    );
    expect(apagado).toContain("Catálogo online");
    expect(apagado).toContain('role="switch"');
    expect(apagado).toContain('aria-checked="false"');
    expect(
      renderToStaticMarkup(<PlatformModulos {...props} catalogEnabled />),
    ).toContain('aria-checked="true"');
  });
});

describe("preventa en el panel de plataforma", () => {
  it("tiene su propio switch, independiente del catálogo", () => {
    const html = renderToStaticMarkup(
      <PlatformModulos
        token="t"
        organizationId="o"
        catalogEnabled={false}
        preventaEnabled
        onChanged={() => undefined}
        onError={() => undefined}
      />,
    );
    expect(html).toContain("Preventa");
    expect(html).toContain('aria-label="Preventa"');
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    // Catálogo, Preventa, Puntos de clientes (SISTEMA-129) y Juegos (SISTEMA-133).
    expect(html.match(/role="switch"/g)).toHaveLength(4);
  });
});

describe("puntos de clientes en el panel de plataforma (SISTEMA-129)", () => {
  it("tiene su propio switch, apagado por defecto", () => {
    const props = {
      token: "t",
      organizationId: "o",
      catalogEnabled: false,
      onChanged: () => undefined,
      onError: () => undefined,
    };
    const apagado = renderToStaticMarkup(<PlatformModulos {...props} />);
    expect(apagado).toContain('aria-label="Puntos de clientes"');
    expect(apagado).not.toContain('aria-checked="true"');
    expect(
      renderToStaticMarkup(<PlatformModulos {...props} pointsEnabled />),
    ).toContain('aria-checked="true"');
  });
});

describe("juegos en el panel de plataforma (SISTEMA-133)", () => {
  it("tiene su propio switch, apagado por defecto", () => {
    const props = {
      token: "t",
      organizationId: "o",
      catalogEnabled: true,
      onChanged: () => undefined,
      onError: () => undefined,
    };
    const apagado = renderToStaticMarkup(<PlatformModulos {...props} />);
    expect(apagado).toContain('aria-label="Juegos"');
    // Sólo el catálogo está prendido.
    expect(apagado.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(
      renderToStaticMarkup(<PlatformModulos {...props} juegosEnabled />).match(
        /aria-checked="true"/g,
      ),
    ).toHaveLength(2);
  });
});
