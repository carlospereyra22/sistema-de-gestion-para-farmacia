import { expect, test, vi } from "vitest";

import { volverAlLogoDeLaEmpresa } from "./logo-de-la-farmacia";

const empresa = "data:image/webp;base64,AA";

test("saca el logo propio para seguir al de la empresa, sin copiarlo", async () => {
  const logos = { propio: null, deLaFarmacia: empresa };
  const guardar = vi.fn().mockResolvedValue(logos);
  expect(
    await volverAlLogoDeLaEmpresa(
      async () => ({
        propio: "data:image/jpeg;base64,BB",
        deLaFarmacia: empresa,
      }),
      guardar,
    ),
  ).toBe(logos);
  expect(guardar).toHaveBeenCalledExactlyOnceWith(null);
});

test("si ya usa el de la empresa, no guarda nada", async () => {
  const guardar = vi.fn();
  const logos = { propio: null, deLaFarmacia: empresa };
  expect(await volverAlLogoDeLaEmpresa(async () => logos, guardar)).toBe(logos);
  expect(guardar).not.toHaveBeenCalled();
});

test("si la empresa no tiene logo, avisa y conserva el propio", async () => {
  const guardar = vi.fn();
  await expect(
    volverAlLogoDeLaEmpresa(
      async () => ({ propio: "data:image/png;base64,BB", deLaFarmacia: null }),
      guardar,
    ),
  ).rejects.toThrow("La empresa no tiene logo");
  expect(guardar).not.toHaveBeenCalled();
});
