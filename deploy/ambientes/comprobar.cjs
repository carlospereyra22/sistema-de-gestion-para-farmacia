// ¿Anda todo en test o en producción? (SISTEMA-215)
//
//   node deploy/ambientes/comprobar.cjs test
//   node deploy/ambientes/comprobar.cjs produccion
//
// Sólo lee: no cambia nada y nunca muestra una clave. Sale con 0 si todo anda, 2 si
// falta cargar una cuenta de afuera y 1 si algo que tenía que andar no anda.
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { SITIOS } = require("./sonda.cjs");

const PROYECTO = { test: "gestion-preprod", produccion: "gestion" };

function correrEnElServidor(ambiente) {
  const programa = `(function(module){${fs.readFileSync(path.join(__dirname, "sonda.cjs"), "utf8")}\nmodule.exports.principal(${JSON.stringify(ambiente)});})({exports:{}});`;
  const clave =
    process.env.GESTION_PREPROD_SSH_KEY ||
    path.join(os.homedir(), ".ssh", "oracle-gestion.key");
  const servidor = `${process.env.GESTION_PREPROD_SSH_USER || "ubuntu"}@${process.env.GESTION_PREPROD_HOST || "163.176.241.51"}`;
  const p = PROYECTO[ambiente];
  const orden = [
    `sudo -n docker ps --format 'CONTENEDOR {{.Names}} {{.Status}}' --filter name=^${p}-api- --filter name=^${p}-worker- </dev/null`,
    `sudo -n docker exec ${p}-worker-1 sh -c 'echo WORKER; env | grep -E "_(SCHEDULER|WORKER)=off" | cut -d= -f1 | sed "s/^/APAGADA /"' </dev/null`,
    `sudo -n docker exec -i ${p}-api-1-1 node -`,
  ].join("; ");
  return new Promise((listo, mal) => {
    const ssh = spawn(
      "ssh",
      [
        ...["-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes"],
        ...["-o", "ConnectTimeout=15", "-i", clave, servidor, orden],
      ],
      { stdio: ["pipe", "pipe", "ignore"], timeout: 120_000 },
    );
    let salida = "";
    ssh.stdout.on("data", (parte) => (salida += parte));
    ssh.on("error", mal);
    ssh.on("close", () => listo(salida));
    ssh.stdin.end(programa);
  });
}

/** Las copias de la API y el worker, de lo que contesta `docker ps`. */
function leerContenedores(salida, ambiente) {
  const p = PROYECTO[ambiente];
  const estado = new Map(
    [...salida.matchAll(/^CONTENEDOR (\S+) (.+)$/gm)].map((m) => [m[1], m[2]]),
  );
  const caidos = [`${p}-api-1-1`, `${p}-api-2-1`, `${p}-worker-1`].filter(
    (nombre) => {
      const como = estado.get(nombre) ?? "";
      return !como.startsWith("Up") || /unhealthy/.test(como);
    },
  );
  return {
    nombre: "Las dos copias del sistema y el worker",
    estado: caidos.length ? "FALLA" : "OK",
    detalle: caidos.length ? `caídos: ${caidos.join(", ")}` : "",
  };
}

/** Lo que el sistema hace solo: precios, facturas en espera, cobros, avisos. */
function leerTareas(salida) {
  const apagadas = [...salida.matchAll(/^APAGADA (\S+)$/gm)].map((m) => m[1]);
  const contesto = /^WORKER$/m.test(salida);
  return {
    nombre: "Tareas automáticas",
    estado: contesto && !apagadas.length ? "OK" : "FALLA",
    detalle: !contesto
      ? "el worker no contestó"
      : apagadas.length
        ? `apagadas: ${apagadas.join(", ")}`
        : "",
  };
}

async function comprobarWebs(ambiente, pedir = fetch) {
  const { gestion, catalogo } = SITIOS[ambiente];
  const mirar = async (url) => {
    try {
      const r = await pedir(url, { signal: AbortSignal.timeout(20_000) });
      return [r.status, r.headers.get("content-type") ?? ""];
    } catch {
      return [0, ""];
    }
  };
  const probar = async (nombre, sitio, ruta, esperado) => {
    const [[pagina], [api, tipo]] = await Promise.all([
      mirar(`${sitio}/`),
      mirar(sitio + ruta),
    ]);
    const detalle =
      pagina !== 200
        ? "la página no abre"
        : api !== esperado || !tipo.includes("json")
          ? "la página abre pero no llega al sistema"
          : "";
    return { nombre, estado: detalle ? "FALLA" : "OK", detalle };
  };
  return Promise.all([
    ...gestion.map((sitio) =>
      probar(`Web ${new URL(sitio).host}`, sitio, "/api/v1/health", 200),
    ),
    probar(
      `Catálogo ${new URL(catalogo).host}`,
      catalogo,
      "/api/v1/catalogo/negocio-que-no-existe",
      404,
    ),
  ]);
}

function informe(ambiente, resultados) {
  const orden = { FALLA: 0, FALTA: 1, OK: 2 };
  const renglones = [...resultados]
    .sort((a, b) => orden[a.estado] - orden[b.estado])
    .map(
      ({ estado, nombre, detalle, como }) =>
        `  ${estado.padEnd(6)}${nombre}${detalle ? ` (${detalle})` : ""}${como ? `\n        ${como}` : ""}`,
    );
  const cuantos = (e) => resultados.filter(({ estado }) => estado === e).length;
  return {
    codigo: cuantos("FALLA") ? 1 : cuantos("FALTA") ? 2 : 0,
    texto: [
      `FUNCIONES DE ${ambiente.toUpperCase()}: ${cuantos("OK")} andan, ${cuantos("FALTA")} por cargar, ${cuantos("FALLA")} con fallas.`,
      ...renglones,
    ].join("\n"),
  };
}

async function principal(ambiente) {
  if (!PROYECTO[ambiente]) {
    console.log("Uso: node deploy/ambientes/comprobar.cjs test|produccion");
    return 1;
  }
  const [salida, webs] = await Promise.all([
    correrEnElServidor(ambiente),
    comprobarWebs(ambiente),
  ]);
  const sonda = /^SONDA (.+)$/m.exec(salida);
  const { texto, codigo } = informe(ambiente, [
    ...webs,
    leerContenedores(salida, ambiente),
    leerTareas(salida),
    ...(sonda
      ? JSON.parse(sonda[1])
      : [
          {
            nombre: "Control desde el servidor",
            estado: "FALLA",
            detalle: "no contestó",
          },
        ]),
  ]);
  console.log(texto);
  return codigo;
}

if (require.main === module)
  principal(process.argv[2]).then((codigo) => {
    process.exitCode = codigo;
  });

module.exports = { comprobarWebs, informe, leerContenedores, leerTareas };
