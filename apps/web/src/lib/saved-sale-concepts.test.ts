import { expect, it } from "vitest";
import {
  conceptDescription,
  conceptStorageKey,
  CONCEPTO_COMUN,
  readConcepts,
  saveConcept,
} from "./saved-sale-concepts";

function storage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}
const comun = (description: string) => ({ description, ...CONCEPTO_COMUN });

it("reutiliza los guardados sin repetirlos por mayúsculas o espacios", () => {
  const store = storage();
  const key = conceptStorageKey("org", "user");
  saveConcept(store, key, comun(" Pastilla suelta "));
  saveConcept(store, key, comun("pastilla suelta"));
  expect(readConcepts(store, key)).toEqual([comun("Pastilla suelta")]);
});
it("recuerda si es un servicio y su IVA, y se pueden cambiar", () => {
  const store = storage();
  const key = conceptStorageKey("org", "user");
  saveConcept(store, key, comun("Consulta"));
  saveConcept(store, key, {
    description: "consulta",
    isService: true,
    vatRate: "IVA_10_5",
  });
  expect(readConcepts(store, key)).toEqual([
    { description: "Consulta", isService: true, vatRate: "IVA_10_5" },
  ]);
});
it("lee los que se guardaron cuando sólo se recordaba la descripción", () => {
  const store = storage();
  store.setItem("key", JSON.stringify(["Baño", "Pastilla"]));
  expect(readConcepts(store, "key")).toEqual([
    comun("Baño"),
    comun("Pastilla"),
  ]);
});
it("separa los guardados por empresa y usuario", () => {
  const store = storage();
  saveConcept(store, conceptStorageKey("org", "user"), comun("Pastilla"));
  expect(readConcepts(store, conceptStorageKey("other", "user"))).toEqual([]);
  expect(readConcepts(store, conceptStorageKey("org", "other"))).toEqual([]);
});
it("rechaza descripciones inválidas y no pisa lo que no pudo leer", () => {
  for (const value of ["ab", "a".repeat(161), "Pas\ntilla"])
    expect(conceptDescription(value)).toBeUndefined();
  const store = storage();
  for (const roto of ["broken", '[{"vatRate":"OTRA","description":"Baño"}]']) {
    store.setItem("key", roto);
    expect(() => saveConcept(store, "key", comun("Pastilla"))).toThrow();
    expect(store.getItem("key")).toBe(roto);
  }
});
it("si el navegador no deja guardar, falla en vez de decir que guardó", () => {
  const store = {
    getItem: () => null,
    setItem: () => {
      throw new Error("Storage unavailable");
    },
  };
  expect(() => saveConcept(store, "key", comun("Pastilla"))).toThrow(
    "Storage unavailable",
  );
});
