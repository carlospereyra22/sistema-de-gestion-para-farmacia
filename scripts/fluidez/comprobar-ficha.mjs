// Se ejecuta en un perfil de navegador descartable mediante --solo-ficha.
import {
  almacenDeFicha,
  baseDeFicha,
  fichaParaGuardar,
  sincronizarFicha,
  buscarEnFicha,
  preciosDeListaEnFicha,
} from "../../apps/web/src/lib/ficha-local.ts";
export async function comprobar() {
  const db = almacenDeFicha();
  const verificar = (condicion, texto) => {
    if (!condicion) throw Error(texto);
  };
  const producto = (nombre, i) => ({
    id: "aa" + i,
    nombre,
    precio: "900",
    activo: true,
    codigos: ["779" + i],
    disponible: 5,
  });
  const fuente = (nombre, n = 502, version = "v1") => ({
    versiones: async () => ({
      partes: { aa: version },
      listas: [],
      generalId: "general",
      diccionario: { version: "ok", categorias: [], laboratorios: [] },
    }),
    partes: async () => ({
      versiones: { aa: version },
      productos: Array.from({ length: n }, (_, i) => producto(nombre, i)),
    }),
  });
  const a = baseDeFicha("uno@prueba", "org", "b"),
    b = baseDeFicha("dos@prueba", "org", "b"),
    c = baseDeFicha("uno@prueba", "org", "otra"),
    anterior = baseDeFicha("viejo@prueba", "org", "b");
  await db.reemplazarParte(anterior, "aa", "v1", [
    fichaParaGuardar(producto("Viejo", 0)),
  ]);
  await Promise.all([
    sincronizarFicha(db, a, fuente("Acido")),
    sincronizarFicha(db, b, fuente("Otro")),
    sincronizarFicha(db, c, fuente("Distinto")),
    sincronizarFicha(db, anterior, fuente("Viejo", 1)),
  ]);
  for (const [clave, nombre] of [
    [a, "Acido"],
    [b, "Otro"],
    [c, "Distinto"],
    [anterior, "Viejo"],
  ]) {
    verificar(
      (await db.porCodigo(clave, "7790"))?.nombre === nombre,
      "codigo " + nombre,
    );
    verificar(
      (await db.porIds(clave, ["aa1", "aa0"]))[0]?.nombre === nombre,
      "id " + nombre,
    );
    verificar(
      (await buscarEnFicha(db, clave, nombre.slice(0, 3)))[0]?.nombre ===
        nombre,
      "prefijo " + nombre,
    );
    verificar(
      (await buscarEnFicha(db, clave, nombre))[0]?.nombre === nombre,
      "palabra " + nombre,
    );
    const precios = await preciosDeListaEnFicha(db, clave, "general");
    verificar(
      precios.prices.length === (clave === anterior ? 1 : 502),
      "precios " + nombre,
    );
  }

  const ids = ["aa501", "aa0", "aa215", "aa215", "aa119", "aa129", "aa500"];
  verificar(
    JSON.stringify(
      (await db.porIds(a, [...ids, "aa999", "zz0"])).map((p) => p.id),
    ) === JSON.stringify(ids),
    "orden, repetidos y faltantes en la lectura por id",
  );
  // Provocar un error de clonación después de pedir los borrados de la parte.
  const invalida = {
    ...fichaParaGuardar(producto("Invalida", 0)),
    extra: () => null,
  };
  let aborto = false;
  try {
    await db.reemplazarParte(a, "aa", "invalida", [invalida]);
  } catch (error) {
    aborto = error.name === "DataCloneError";
  }
  verificar(
    aborto &&
      (await db.versiones(a)).aa === "v1" &&
      (await db.porCodigo(a, "779501"))?.nombre === "Acido",
    "la parte anterior debe sobrevivir al aborto",
  );
  await sincronizarFicha(db, a, fuente("Nuevo", 1, "v2"));
  verificar(!(await db.porCodigo(a, "7791")), "índice anterior");
  verificar((await db.porCodigo(a, "7790"))?.nombre === "Nuevo", "nuevo");
  await db.borrar("uno@prueba|");
  verificar(
    !(await db.porCodigo(a, "7790")) && !(await db.porCodigo(c, "7790")),
    "borrar ambas sucursales",
  );
  verificar((await db.porCodigo(b, "7790"))?.nombre === "Otro", "aislamiento");
  const abrir = indexedDB.open("gestion-ficha");
  const contar = await new Promise((resolve, reject) => {
    abrir.onerror = () => reject(abrir.error);
    abrir.onsuccess = () => {
      const req = abrir.result
        .transaction("productos")
        .objectStore("productos")
        .count();
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
      abrir.result.close();
    };
  });
  verificar(contar === 5, "quedaron filas huérfanas " + contar);
  await sincronizarFicha(db, c, fuente("Restaurado", 1));
  verificar(
    (await db.porCodigo(c, "7790"))?.nombre === "Restaurado",
    "reinicio",
  );
  // El bloque tiene el prefijo, pero la segunda ficha sólo contiene el
  // mismo texto en el interior de otra palabra. No debe entrar por error.
  await db.reemplazarParte(c, "aa", "v3", [
    fichaParaGuardar(producto("Ácido ácida", 0)),
    fichaParaGuardar(producto("Antiácido", 1)),
  ]);
  const coincidencias = await buscarEnFicha(db, c, "aci");
  verificar(
    coincidencias.length === 1 && coincidencias[0].id === "aa0",
    "prefijo ajeno o coincidencia duplicada",
  );
  await db.reemplazarParte(c, "aa", "v4", []);
  verificar(
    !(await db.porCodigo(c, "7790")) &&
      !(await buscarEnFicha(db, c, "aci")).length,
    "parte vacía con índice anterior",
  );
  const antes = performance.now();
  const partes = Object.fromEntries(
    Array.from({ length: 32 }, (_, i) => [
      i.toString(16).padStart(2, "0"),
      "v1",
    ]),
  );
  const grande = baseDeFicha("tercero", "org", "b");
  const f = {
    versiones: async () => ({
      partes,
      listas: [],
      generalId: "general",
      diccionario: { version: "ok", categorias: [], laboratorios: [] },
    }),
    partes: async (keys) => ({
      versiones: partes,
      productos: keys.flatMap((k) =>
        Array.from({ length: 781 }, (_, i) => {
          const n = parseInt(k, 16) * 781 + i;
          return {
            ...producto("Ibuprofeno " + (i % 5) + " Forte " + n, n),
            droga: "Ácido " + (i % 900),
            marca: "Laboratorio " + (i % 300),
            presentacion: "x 30 unidades",
            id: k + "000000-0000-4000-8000-" + String(i).padStart(12, "0"),
          };
        }),
      ),
    }),
  };
  await sincronizarFicha(db, grande, f);
  const t = performance.now();
  const precios = await preciosDeListaEnFicha(db, grande, "general");
  verificar(precios.prices.length === 24992, "cantidad incorrecta");
  const p = performance.now();
  const res = await buscarEnFicha(db, grande, "ibu");
  verificar(res.length === 50, "no busca");
  const fin = performance.now();
  verificar(
    (await db.porCodigo(grande, "77924991"))?.nombre.endsWith("24991"),
    "último código",
  );
  const codigo = performance.now() - fin;
  const ejemplo = await buscarEnFicha(db, grande, "ácido 655");
  verificar(
    ejemplo.length > 0 && ejemplo.every((f) => f.texto.includes("655")),
    "palabras en el mismo producto",
  );
  return {
    productos: precios.prices.length,
    guardarMs: Math.round(t - antes),
    preciosMs: Math.round(p - t),
    buscarMs: Math.round(fin - p),
    codigoMs: Math.ceil(codigo),
  };
}
