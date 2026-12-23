// Limpieza automática de versiones viejas en el servidor (SISTEMA-149).
//
//   node limpiar-versiones.cjs <carpeta de versiones> <carpeta de respaldos> <versión activa> [rutas protegidas...]
//
// Cada publicación deja una carpeta de versión (código, dependencias y
// compilación) y un respaldo completo de la base tomado justo antes. Nada los
// borraba: el disco se llenaría con el tiempo. Los scripts de publicación
// (update-release.sh, update-preproduction-release.sh, deploy/docker/actualizar.sh)
// la llaman solos al final de cada publicación correcta; no se corre a mano.
//
// Se conservan las CONSERVAR versiones y respaldos más nuevos y, siempre, la
// versión activa, la anterior (para la vuelta atrás), la que apunta `current` y
// las rutas protegidas extra (ej. la carpeta de systemd tras el pase a Docker).
// Con --ver al final dice qué borraría, sin borrar. También la usa la revisión
// diaria del disco (disco/vigilar-disco.sh) con todos los proyectos del servidor.
// Los respaldos diarios y semanales tienen su propia retención (backups/retention.cjs).
const fs = require("node:fs");
const path = require("node:path");

const CONSERVAR = 5;
const VERSION = /^\d{8}-\d{6}-[a-f0-9]{8}$/;
const RESPALDO = /^(\d{8}-\d{6}-[a-f0-9]{8})\.dump$/;

// Nombres de versión que sobran: los más viejos, salvo los protegidos.
function versionesABorrar(nombres, protegidas, conservar = CONSERVAR) {
  return nombres
    .filter((nombre) => VERSION.test(nombre))
    .sort()
    .reverse()
    .slice(conservar)
    .filter((nombre) => !protegidas.has(nombre));
}

// Respaldos previos a publicar que sobran, con la misma regla.
function respaldosABorrar(nombres, protegidas, conservar = CONSERVAR) {
  return nombres
    .filter((nombre) => RESPALDO.test(nombre))
    .sort()
    .reverse()
    .slice(conservar)
    .filter((nombre) => !protegidas.has(nombre.replace(/\.dump$/, "")));
}

// Saca el id de versión de una ruta como /home/ubuntu/gestion-releases/<id>/apps/api.
function idDeRuta(carpetaVersiones, ruta) {
  if (!ruta) return null;
  const relativa = path.relative(carpetaVersiones, ruta.trim());
  const primero = relativa.split(path.sep)[0];
  return VERSION.test(primero) ? primero : null;
}

function leerSiExiste(archivo) {
  try {
    return fs.readFileSync(archivo, "utf8");
  } catch {
    return null;
  }
}

function protegidasDe(carpetaVersiones, activa, extras = []) {
  const protegidas = new Set([activa]);
  for (const ruta of extras) {
    const idExtra = VERSION.test(ruta)
      ? ruta
      : idDeRuta(carpetaVersiones, ruta);
    if (idExtra) protegidas.add(idExtra);
  }
  const anterior = leerSiExiste(
    path.join(carpetaVersiones, activa, "previous-working-directory.txt"),
  );
  const idAnterior = idDeRuta(carpetaVersiones, anterior);
  if (idAnterior) protegidas.add(idAnterior);
  try {
    const actual = idDeRuta(
      carpetaVersiones,
      fs.realpathSync(path.join(carpetaVersiones, "current")),
    );
    if (actual) protegidas.add(actual);
  } catch {
    // Sin enlace `current` (producción en systemd no lo usa).
  }
  return protegidas;
}

function limpiar(
  carpetaVersiones,
  carpetaRespaldos,
  activa,
  conservar = CONSERVAR,
  extras = [],
  ver = false,
) {
  if (!VERSION.test(activa))
    throw new Error(`Versión activa inválida: ${activa}`);
  const protegidas = protegidasDe(carpetaVersiones, activa, extras);

  const carpetas = fs
    .readdirSync(carpetaVersiones, { withFileTypes: true })
    .filter((entrada) => entrada.isDirectory() && !entrada.isSymbolicLink())
    .map((entrada) => entrada.name);
  for (const nombre of versionesABorrar(carpetas, protegidas, conservar)) {
    if (!ver)
      fs.rmSync(path.join(carpetaVersiones, nombre), {
        recursive: true,
        force: true,
      });
    console.log(`Versión vieja ${ver ? "que sobra" : "eliminada"}: ${nombre}`);
  }

  if (fs.existsSync(carpetaRespaldos)) {
    const archivos = fs
      .readdirSync(carpetaRespaldos, { withFileTypes: true })
      .filter((entrada) => entrada.isFile())
      .map((entrada) => entrada.name);
    for (const nombre of respaldosABorrar(archivos, protegidas, conservar)) {
      if (!ver) fs.unlinkSync(path.join(carpetaRespaldos, nombre));
      console.log(
        `Respaldo previo a publicar ${ver ? "que sobra" : "eliminado"}: ${nombre}`,
      );
    }
  }
}

module.exports = {
  versionesABorrar,
  respaldosABorrar,
  idDeRuta,
  limpiar,
  CONSERVAR,
};

if (require.main === module) {
  const [carpetaVersiones, carpetaRespaldos, activa, ...extras] = process.argv
    .slice(2)
    .filter((opcion) => opcion !== "--ver");
  if (!carpetaVersiones || !carpetaRespaldos || !activa) {
    console.error(
      "Uso: node limpiar-versiones.cjs <carpeta de versiones> <carpeta de respaldos> <versión activa> [rutas protegidas...]",
    );
    process.exit(2);
  }
  limpiar(
    carpetaVersiones,
    carpetaRespaldos,
    activa,
    CONSERVAR,
    extras,
    process.argv.includes("--ver"),
  );
}
