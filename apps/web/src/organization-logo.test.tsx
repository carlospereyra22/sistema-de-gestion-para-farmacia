import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OrganizationLogo } from "./organization-logo";
import { logoPreview } from "./lib/ticket-logo";
import { logoRecordado, recordarLogo } from "./lib/logo-recordado";

const ORG = "00000000-0000-4000-8000-000000000001";
const IMAGEN = "data:image/png;base64,AAAA";

/** Un localStorage de mentira (los tests corren en node). */
function almacen() {
  const datos = new Map<string, string>();
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("logo de la cabecera (SISTEMA-144)", () => {
  it("sin logo conocido, mientras carga no muestra el de siempre", () => {
    vi.stubGlobal("localStorage", almacen());
    const html = renderToStaticMarkup(
      <OrganizationLogo organizationId={ORG} revision={0} />,
    );
    expect(html).not.toContain(logoPreview());
    expect(html).toContain("Cargando el logo de la organización");
  });

  it("al recargar muestra al instante el último logo de esa farmacia", () => {
    const storage = almacen();
    vi.stubGlobal("localStorage", storage);
    recordarLogo(ORG, { imagen: IMAGEN });
    const html = renderToStaticMarkup(
      <OrganizationLogo organizationId={ORG} revision={0} />,
    );
    expect(html).toContain(`src="${IMAGEN}"`);
    expect(html).toContain('alt="Logo de la organización"');
    expect(html).toContain("object-contain");
  });

  it("no usa el logo recordado de otra farmacia", () => {
    vi.stubGlobal("localStorage", almacen());
    recordarLogo(ORG, { imagen: IMAGEN });
    const html = renderToStaticMarkup(
      <OrganizationLogo
        organizationId="00000000-0000-4000-8000-000000000002"
        revision={0}
      />,
    );
    expect(html).not.toContain(IMAGEN);
  });
});

describe("logo recordado", () => {
  it("guarda y lee la imagen y el raster; descarta lo que no es un logo", () => {
    const storage = almacen();
    const raster = "0f".repeat(2048);
    recordarLogo(ORG, { imagen: IMAGEN, raster }, storage);
    expect(logoRecordado(ORG, storage)).toEqual({ imagen: IMAGEN, raster });
    storage.setItem(
      `gestion:logo:${ORG}`,
      JSON.stringify({ imagen: "javascript:alert(1)", raster: "xx" }),
    );
    expect(logoRecordado(ORG, storage)).toEqual({
      imagen: undefined,
      raster: undefined,
    });
    storage.setItem(`gestion:logo:${ORG}`, "{roto");
    expect(logoRecordado(ORG, storage)).toBeUndefined();
  });

  it("sin almacenamiento no falla", () => {
    const roto = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("bloqueado");
      },
    };
    expect(logoRecordado(ORG, roto)).toBeUndefined();
    expect(() => recordarLogo(ORG, { imagen: IMAGEN }, roto)).not.toThrow();
  });
});
