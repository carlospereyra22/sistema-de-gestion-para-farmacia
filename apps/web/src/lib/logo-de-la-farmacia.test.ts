import { expect, test } from "vitest";

import {
  archivoDeDataUrl,
  logoDeLaFarmaciaParaCatalogo,
} from "./logo-de-la-farmacia";

test("pasa a archivo un logo PNG guardado como data URL", async () => {
  const archivo = archivoDeDataUrl("data:image/png;base64,AQID", "logo");
  expect(archivo.type).toBe("image/png");
  expect([...new Uint8Array(await archivo.arrayBuffer())]).toEqual([1, 2, 3]);
});

test("rechaza lo que no es una imagen", () => {
  expect(() => archivoDeDataUrl("data:text/plain;base64,AQID", "logo")).toThrow(
    "no es una imagen válida",
  );
});

test("sin logo de la organización usa el del Comprobante A4", async () => {
  expect(
    await logoDeLaFarmaciaParaCatalogo(undefined, "data:image/jpeg;base64,AA"),
  ).toBe("data:image/jpeg;base64,AA");
  expect(await logoDeLaFarmaciaParaCatalogo(undefined, null)).toBeNull();
});
