// Cuentas de la base descartable de entorno.mjs: una pañalera recién creada
// con el mismo alta del panel, la plataforma y el cliente del catálogo.
const { createRequire } = require("node:module");
const { randomUUID } = require("node:crypto");
const { join } = require("node:path");
const [apiDir, clave] = process.argv.slice(2);
const pedir = createRequire(join(apiDir, "package.json"));
const { PrismaClient } = pedir("@prisma/client");
const { hash } = pedir("@node-rs/argon2");
const dist = (archivo) => require(join(apiDir, "dist/src", archivo));
if (!/@127\.0\.0\.1:5441\//.test(process.env.DATABASE_URL ?? ""))
  throw new Error("Sólo en la base de prueba.");

async function cargarMascotas(db, organizationId, duenoId) {
  const { MascotasService } = dist("mascotas/mascotas.service.js");
  const mascotas = new MascotasService(db);
  const { TurnosService } = dist("mascotas/turnos.service.js");
  const turnos = new TurnosService(db);
  const sucursal = await db.branch.findFirstOrThrow({
    where: { organizationId },
  });
  const dia = (dias) =>
    new Date(Date.now() - 3 * 3_600_000 + dias * 86_400_000)
      .toISOString()
      .slice(0, 10);
  const nombres = ["Luna", "Simón", "Michi", "Rocco", "Olivia", "Toby"];
  let dueno;
  for (let n = 0; n < 45; n++) {
    // Los tres primeros animales son del mismo dueño.
    const cliente =
      n === 1 || n === 2
        ? dueno
        : await db.customer.create({
            data: {
              organizationId,
              name: `Dueño ${String(n + 1).padStart(2, "0")}`,
              billingPhone: n % 5 ? `+54 9 376 4${String(100000 + n)}` : null,
            },
          });
    dueno = cliente;
    const id = randomUUID();
    await mascotas.crear(duenoId, organizationId, {
      id,
      customerId: cliente.id,
      name: nombres[n % nombres.length],
      especie: n % 3 ? "PERRO" : "GATO",
      raza: n % 2 ? "Mestizo" : null,
      sexo: n % 2 ? "MACHO" : "HEMBRA",
      castrada: n % 4 === 0,
      nacimiento: dia(-400 - n * 40),
      alergias: n === 0 ? "Penicilina" : null,
    });
    for (const [tipo, titulo, hace, proxima] of [
      ["VACUNA", "Antirrábica", 380, n * 3 - 20],
      ["CONSULTA", "Control general", 60, null],
      ["DESPARASITACION", "Interna", 30, n % 4 ? null : 5],
    ])
      await mascotas.atender(duenoId, organizationId, id, {
        id: randomUUID(),
        tipo,
        titulo,
        fecha: dia(-hace),
        pesoGramos: 8000 + n * 150 - hace * 5,
        proximaFecha: proxima === null ? null : dia(proxima),
        detalle:
          tipo === "CONSULTA"
            ? "Buen estado general. Se indica control anual y alimento balanceado."
            : null,
        indicaciones:
          tipo === "CONSULTA"
            ? "Dos raciones por día.\nReposo 48 horas."
            : null,
      });
    if (n < 16)
      await turnos.dar(duenoId, organizationId, {
        id: randomUUID(),
        branchId: sucursal.id,
        mascotaId: id,
        fecha: dia(n % 4),
        hora: `${String(9 + Math.floor(n / 4) * 2).padStart(2, "0")}:30`,
        minutos: 30,
        tipo: n % 2 ? "CONSULTA" : "VACUNA",
        motivo: n % 2 ? "Control general" : "Antirrábica",
        profesional: n % 3 ? "Dra. Gómez" : "Dr. Sosa",
      });
  }
}

(async () => {
  const db = new PrismaClient();
  const { PlatformOrganizationsService } = dist(
    "platform/platform-organizations.service.js",
  );
  const { PlatformBillingService } = dist(
    "platform/platform-billing.service.js",
  );
  const { createPlatformAdmin } = dist("platform/platform-admin.commands.js");
  const passwordHash = await hash(clave);
  await createPlatformAdmin(db, "plataforma@fluidez.local", passwordHash);
  const admin = await db.user.findUniqueOrThrow({
    where: { email: "plataforma@fluidez.local" },
  });
  const { id } = await new PlatformOrganizationsService(
    db,
    new PlatformBillingService(db),
  ).create(admin.id, {
    organizationName: "Pañalera Nueva",
    branchName: "Casa Central",
    ownerEmail: "panalera@fluidez.local",
    trialDays: 30,
    rubro: "PANALERA",
  });
  await db.user.update({
    where: { email: "panalera@fluidez.local" },
    data: { passwordHash, mustChangePassword: false },
  });
  // Una veterinaria con mascotas (SISTEMA-202).
  const vet = await new PlatformOrganizationsService(
    db,
    new PlatformBillingService(db),
  ).create(admin.id, {
    organizationName: "Veterinaria Nueva",
    branchName: "Casa Central",
    ownerEmail: "veterinaria@fluidez.local",
    trialDays: 30,
    rubro: "VETERINARIA",
  });
  const duenoVet = await db.user.update({
    where: { email: "veterinaria@fluidez.local" },
    data: { passwordHash, mustChangePassword: false },
  });
  await cargarMascotas(db, vet.id, duenoVet.id);
  // Una óptica (SISTEMA-206) y un comercio (SISTEMA-215) como salen al crearlos.
  for (const [organizationName, ownerEmail, rubro] of [
    ["Óptica Nueva", "optica@fluidez.local", "OPTICA"],
    ["Comercio Nuevo", "comercio@fluidez.local", "COMERCIO"],
  ]) {
    await new PlatformOrganizationsService(
      db,
      new PlatformBillingService(db),
    ).create(admin.id, {
      organizationName,
      branchName: "Casa Central",
      ownerEmail,
      trialDays: 30,
      rubro,
    });
    await db.user.update({
      where: { email: ownerEmail },
      data: { passwordHash, mustChangePassword: false },
    });
  }
  await db.catalogPortalUser.updateMany({
    where: { email: "portal@fluidez.local" },
    data: { passwordHash },
  });
  // Los empleados de prueba nunca entran; el dueño ve las dos sucursales.
  const branch = await db.branch.findFirstOrThrow({
    where: { organizationId: id },
  });
  console.log("Pañalera", id, branch.id);
  await db.$disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
