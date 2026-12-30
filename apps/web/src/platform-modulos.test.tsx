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

  it("muestra la tienda online como un switch con su estado", () => {
    const apagado = renderToStaticMarkup(
      <PlatformModulos {...props} catalogEnabled={false} />,
    );
    expect(apagado).toContain("Tienda online");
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
    expect(html).toContain("App preventista");
    expect(html).toContain('aria-label="App preventista"');
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    // Catálogo, Preventa, Puntos de clientes (SISTEMA-129), Juegos
    // (SISTEMA-133), las dos IA (SISTEMA-135), Mercado Pago (SISTEMA-136),
    // MODO y Payway (SISTEMA-225).
    expect(html.match(/role="switch"/g)).toHaveLength(9);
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

describe("IA del catálogo y de la gestión en el panel de plataforma (SISTEMA-135)", () => {
  it("cada una con su propio switch", () => {
    const html = renderToStaticMarkup(
      <PlatformModulos
        token="t"
        organizationId="o"
        catalogEnabled
        iaGestionEnabled
        onChanged={() => undefined}
        onError={() => undefined}
      />,
    );
    expect(html).toContain('aria-label="IA de la tienda"');
    expect(html).toContain('aria-label="IA de la gestión"');
    // Prendidos: el catálogo y la IA de la gestión; la IA del catálogo, no.
    expect(html.match(/aria-checked="true"/g)).toHaveLength(2);
    expect(html).toMatch(
      /aria-checked="false" aria-label="IA de la tienda"|aria-label="IA de la tienda"[^>]*aria-checked="false"/,
    );
  });
});

describe("módulos atados al plan (SISTEMA-152)", () => {
  it("con Gestión no deja prender el catálogo ni la IA", () => {
    const html = renderToStaticMarkup(
      <PlatformModulos
        token="t"
        organizationId="o"
        catalogEnabled={false}
        plan={{ name: "Gestión", catalogIncluded: false, iaIncluded: false }}
        onChanged={() => undefined}
        onError={() => undefined}
      />,
    );
    expect(html).toContain("No viene con el plan Gestión");
    expect(html.match(/disabled=""/g)).toHaveLength(3);
  });
});
