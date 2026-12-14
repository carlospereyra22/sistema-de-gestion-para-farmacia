import * as express from "express";
import type { AddressInfo } from "node:net";

import { bigintComoTexto } from "./json-bigint";

describe("respuestas JSON con BigInt", () => {
  it("convierte BigInt a texto, también anidado, y deja el resto igual", () => {
    const texto = JSON.stringify(
      {
        total: 125000n,
        lineas: [{ costo: 10n, nombre: "Actron" }],
        nulo: null,
      },
      bigintComoTexto,
    );
    expect(JSON.parse(texto)).toEqual({
      total: "125000",
      lineas: [{ costo: "10", nombre: "Actron" }],
      nulo: null,
    });
  });

  it("express responde 200 en vez de 500 con el replacer configurado", async () => {
    const app = express();
    app.set("json replacer", bigintComoTexto);
    app.get("/", (_pedido, respuesta) => {
      respuesta.json([{ unitCostMinor: 99n }]);
    });
    const servidor = app.listen(0);
    try {
      const { port } = servidor.address() as AddressInfo;
      const respuesta = await fetch(`http://127.0.0.1:${port}/`);
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual([{ unitCostMinor: "99" }]);
    } finally {
      servidor.close();
    }
  });
});
