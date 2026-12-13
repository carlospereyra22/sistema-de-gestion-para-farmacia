import { describe, expect, it } from "vitest";
import {
  CLAVE_FAVICON,
  olvidarFavicon,
  recordarFavicon,
} from "./logo-recordado";

function almacen() {
  const datos = new Map<string, string>();
  return {
    datos,
    getItem: (clave: string) => datos.get(clave) ?? null,
    setItem: (clave: string, valor: string) => void datos.set(clave, valor),
    removeItem: (clave: string) => void datos.delete(clave),
  };
}

describe("ícono de la pestaña recordado", () => {
  it("guarda el último para que index.html lo ponga antes de pintar", () => {
    const storage = almacen();
    recordarFavicon("data:image/png;base64,logo", storage);
    expect(storage.datos.get(CLAVE_FAVICON)).toBe("data:image/png;base64,logo");
  });

  it("al cerrar sesión se olvida", () => {
    const storage = almacen();
    recordarFavicon("data:image/png;base64,logo", storage);
    olvidarFavicon(storage);
    expect(storage.datos.has(CLAVE_FAVICON)).toBe(false);
  });
});
