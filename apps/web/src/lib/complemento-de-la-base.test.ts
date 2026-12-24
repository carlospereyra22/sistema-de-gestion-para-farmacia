import { afterEach, expect, it, vi } from "vitest";
import {
  buscarPrimeroConPrecio,
  complementoDeLaBase,
} from "./complemento-de-la-base";

const CODIGO = "7798181641411";
const ficha = {
  code: CODIGO,
  gtin14: "0" + CODIGO,
  name: "Sancor Bebe 1 Advanced Brick X 200 Ml",
  brand: "SANCOR BEBE ADVANCED",
  presentation: "200 ml",
  scope_group: "Nutrición infantil y especializada",
  source: "tienda",
  fingerprint: "a",
  license: "",
  image: { data_url: "data:image/jpeg;base64,externa" },
};
const servidor = (medicina: unknown, externa: unknown) => {
  const fetch = vi.fn((url: string) =>
    Promise.resolve(
      new Response(
        JSON.stringify(
          String(url).includes("medicine-references") ? medicina : externa,
        ),
      ),
    ),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());

it("lo que está en la base con precios no pregunta en la de fotos", async () => {
  const externa = vi.fn();
  await buscarPrimeroConPrecio(() => Promise.resolve(true), externa);
  expect(externa).not.toHaveBeenCalled();
  await buscarPrimeroConPrecio(() => Promise.resolve(false), externa);
  await buscarPrimeroConPrecio(() => Promise.reject(new Error("x")), externa);
  expect(externa).toHaveBeenCalledTimes(2);
});

it("elegido por nombre, trae la foto y la ficha de la otra base", async () => {
  servidor({ matches: [] }, { reference: [ficha] });
  const dato = await complementoDeLaBase("t", "org", { barcode: CODIGO });
  expect(dato.foto).toBe("data:image/jpeg;base64,externa");
  expect(dato.ficha?.brand).toBe("SANCOR BEBE ADVANCED");
});

it("la foto que ya trae la base con precios tiene prioridad", async () => {
  const fetch = servidor(
    { matches: [{ foto: "propia" }] },
    { reference: [ficha] },
  );
  expect(
    (await complementoDeLaBase("t", "org", { barcode: CODIGO })).foto,
  ).toBe("propia");
  fetch.mockClear();
  expect(
    (await complementoDeLaBase("t", "org", { barcode: CODIGO, foto: "ya" }))
      .foto,
  ).toBe("ya");
  // Ya la tenía: no la vuelve a pedir.
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("con otro código, sin código o sin respuesta, se carga sin foto", async () => {
  servidor(
    { matches: [] },
    {
      reference: [
        { ...ficha, code: "7798181642500", gtin14: "07798181642500" },
      ],
    },
  );
  expect(await complementoDeLaBase("t", "org", { barcode: CODIGO })).toEqual(
    {},
  );
  expect(await complementoDeLaBase("t", "org", { barcode: "" })).toEqual({});
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("red")));
  expect(await complementoDeLaBase("t", "org", { barcode: CODIGO })).toEqual(
    {},
  );
});
