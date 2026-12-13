import {
  alcanceDelMinimo,
  avisosDelCatalogo,
  decodificarBanner,
  decodificarBannerCelular,
  encuadreCelular,
  etiquetaDeVarios,
  faltaParaMinimo,
  idsDelBanner,
  minimoDeCompra,
  minimoQueAplica,
  normalizarDestino,
  ordenValido,
  separacionDeAvisos,
  tituloBanner,
  versionBanner,
} from "./catalogo-banners";
import { decodeProductImage } from "../catalog/product-image";

function jpeg(ancho: number, alto: number, relleno = 0) {
  const cabecera = Buffer.from([
    0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 0, 0, 0, 1, 1, 0x11, 0, 0xff, 0xda, 0,
    8, 1, 1, 0, 0, 63, 0,
  ]);
  cabecera.writeUInt16BE(alto, 7);
  cabecera.writeUInt16BE(ancho, 9);
  const bytes = Buffer.concat([
    cabecera,
    Buffer.alloc(relleno, 1),
    Buffer.from([0xff, 0xd9]),
  ]);
  return `data:image/jpeg;base64,${bytes.toString("base64")}`;
}

const UUID = "0b6f1e9c-3f7a-4b8e-9c2d-1a2b3c4d5e6f";

describe("banners del catálogo (SISTEMA-124)", () => {
  it("acepta imágenes apaisadas hasta 2400 × 1200 y 400 KB (SISTEMA-143)", () => {
    expect(decodificarBanner(jpeg(2400, 1200)).length).toBeGreaterThan(0);
    expect(
      decodificarBanner(jpeg(2400, 800, 399 * 1024)).length,
    ).toBeGreaterThan(0);
    expect(() => decodificarBanner(jpeg(2401, 800))).toThrow("2400 × 1200");
    expect(() => decodificarBanner(jpeg(1600, 1201))).toThrow("2400 × 1200");
    expect(() => decodificarBanner(jpeg(2400, 800, 401 * 1024))).toThrow(
      "400 KB",
    );
  });

  it("la imagen para celular es alta: hasta 1200 × 1600 y 300 KB (SISTEMA-140)", () => {
    expect(decodificarBannerCelular(jpeg(1080, 1350)).length).toBeGreaterThan(
      0,
    );
    expect(decodificarBannerCelular(jpeg(1200, 1600)).length).toBeGreaterThan(
      0,
    );
    expect(() => decodificarBannerCelular(jpeg(1201, 1350))).toThrow(
      "1200 × 1600",
    );
    expect(() => decodificarBannerCelular(jpeg(1080, 1601))).toThrow(
      "1200 × 1600",
    );
    expect(() =>
      decodificarBannerCelular(jpeg(1080, 1350, 301 * 1024)),
    ).toThrow("300 KB");
    // La apaisada sigue sin aceptar imágenes altas.
    expect(() => decodificarBanner(jpeg(1080, 1350))).toThrow("2400 × 1200");
  });

  it("el encuadre en el celular es uno de los cuatro (SISTEMA-140)", () => {
    for (const valor of ["IZQUIERDA", "CENTRO", "DERECHA", "ENTERA"])
      expect(encuadreCelular(valor)).toBe(valor);
    expect(() => encuadreCelular("ARRIBA")).toThrow("parte del banner");
  });

  it("la foto de producto conserva sus límites de siempre", () => {
    expect(() => decodeProductImage(jpeg(1025, 600))).toThrow("1024 × 1024");
    expect(() => decodeProductImage(jpeg(800, 600, 61 * 1024))).toThrow();
  });

  it("normaliza el destino de cada tipo", () => {
    expect(normalizarDestino(null, "x")).toBeNull();
    expect(normalizarDestino("", null)).toBeNull();
    expect(normalizarDestino("ALL_OFFERS", "lo que sea")).toEqual({
      tipo: "ALL_OFFERS",
      valor: null,
      valores: [],
    });
    expect(normalizarDestino("SEARCH", "  agua   mineral ")).toEqual({
      tipo: "SEARCH",
      valor: "agua mineral",
      valores: [],
    });
    // Un solo id como antes: queda en la lista.
    expect(normalizarDestino("LABORATORY", UUID.toUpperCase())).toEqual({
      tipo: "LABORATORY",
      valor: null,
      valores: [UUID],
    });
    expect(normalizarDestino("PRODUCT", UUID)).toEqual({
      tipo: "PRODUCT",
      valor: null,
      valores: [UUID],
    });
  });

  it("lleva a varios: sin repetir y con tope (SISTEMA-125)", () => {
    const otro = "0d9f6c2e-8a51-4b1f-9e2a-3c4d5e6f7a8b";
    expect(
      normalizarDestino("OFFER", null, [UUID, otro, UUID.toUpperCase()]),
    ).toEqual({ tipo: "OFFER", valor: null, valores: [UUID, otro] });
    expect(() => normalizarDestino("CATEGORY", null, [])).toThrow("categorías");
    expect(() => normalizarDestino("PRODUCT", null, [UUID, "x"])).toThrow(
      "productos",
    );
    const muchos = Array.from(
      { length: 51 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    expect(() => normalizarDestino("PRODUCT", null, muchos)).toThrow("50");
    expect(
      idsDelBanner({ linkType: "OFFER", linkValue: UUID, linkValues: [] }),
    ).toEqual([UUID]);
    expect(
      idsDelBanner({ linkType: "SEARCH", linkValue: "agua", linkValues: [] }),
    ).toEqual([]);
    expect(etiquetaDeVarios(["Bayer"])).toBe("Bayer");
    expect(etiquetaDeVarios(["Bayer", "Roemmers"])).toBe("Bayer y Roemmers");
    expect(etiquetaDeVarios(["A", "B", "C", "D"])).toBe("A, B y 2 más");
    expect(etiquetaDeVarios([])).toBeNull();
  });

  it("rechaza destinos incompletos o desconocidos", () => {
    expect(() => normalizarDestino("OTRO", UUID)).toThrow("a dónde lleva");
    expect(() => normalizarDestino("SEARCH", "   ")).toThrow("qué se busca");
    expect(() => normalizarDestino("SEARCH", "a".repeat(81))).toThrow();
    expect(() => normalizarDestino("OFFER", "no-es-un-id")).toThrow("oferta");
    expect(() => normalizarDestino("PRODUCT", "")).toThrow("producto");
  });

  it("valida el nombre del banner", () => {
    expect(tituloBanner("  Promo   de verano ")).toBe("Promo de verano");
    expect(() => tituloBanner("  ")).toThrow("nombre");
    expect(() => tituloBanner("a".repeat(81))).toThrow("80");
  });

  it("limpia los avisos y respeta el tope", () => {
    expect(avisosDelCatalogo(["  Envío  gratis ", "", "  "])).toEqual([
      "Envío gratis",
    ]);
    expect(avisosDelCatalogo([])).toEqual([]);
    expect(() => avisosDelCatalogo(["a", "b", "c", "d", "e", "f"])).toThrow(
      "hasta 5",
    );
    expect(() => avisosDelCatalogo(["a".repeat(121)])).toThrow("120");
  });

  it("valida la separación entre avisos", () => {
    expect(separacionDeAvisos("WIDE")).toBe("WIDE");
    expect(() => separacionDeAvisos("ENORME")).toThrow("separación");
  });

  it("el orden tiene que traer todos los banners una vez", () => {
    expect(ordenValido(["a", "b", "c"], ["c", "a", "b"])).toEqual([
      "c",
      "a",
      "b",
    ]);
    expect(() => ordenValido(["a", "b"], ["a"])).toThrow("cambiaron");
    expect(() => ordenValido(["a", "b"], ["a", "a"])).toThrow("cambiaron");
    expect(() => ordenValido(["a", "b"], ["a", "c"])).toThrow("cambiaron");
  });

  it("lee el pedido mínimo en centavos y dice cuánto falta", () => {
    expect(minimoDeCompra(null)).toBeNull();
    expect(minimoDeCompra(" ")).toBeNull();
    expect(minimoDeCompra("0")).toBeNull();
    expect(minimoDeCompra("5000000")).toBe(5_000_000n);
    expect(() => minimoDeCompra("-100")).toThrow("mínimo");
    expect(() => minimoDeCompra("12,5")).toThrow("mínimo");
    expect(faltaParaMinimo(3_000_000n, 5_000_000n)).toBe(2_000_000n);
    expect(faltaParaMinimo(5_000_000n, 5_000_000n)).toBe(0n);
    expect(faltaParaMinimo(100n, null)).toBe(0n);
  });

  it("el mínimo puede valer sólo para el envío a domicilio (SISTEMA-125)", () => {
    expect(minimoQueAplica(5000n, "ALL", "PICKUP")).toBe(5000n);
    expect(minimoQueAplica(5000n, "ALL", "DELIVERY")).toBe(5000n);
    expect(minimoQueAplica(5000n, "DELIVERY", "PICKUP")).toBeNull();
    expect(minimoQueAplica(5000n, "DELIVERY", "DELIVERY")).toBe(5000n);
    expect(minimoQueAplica(null, "DELIVERY", "DELIVERY")).toBeNull();
    expect(alcanceDelMinimo("DELIVERY")).toBe("DELIVERY");
    expect(() => alcanceDelMinimo("OTRO")).toThrow("mínimo");
  });

  it("la versión cambia con la fecha", () => {
    const antes = versionBanner(new Date("2026-11-28T12:00:00Z"));
    const despues = versionBanner(new Date("2026-11-28T12:00:01Z"));
    expect(antes).not.toBe(despues);
  });
});
