// Cuentas de la base descartable de entorno.mjs: una pañalera recién creada
// con el mismo alta del panel, la plataforma y el cliente del catálogo.
const { createRequire } = require("node:module");
const { join } = require("node:path");
const [apiDir, clave] = process.argv.slice(2);
const pedir = createRequire(join(apiDir, "package.json"));
const { PrismaClient } = pedir("@prisma/client");
const { hash } = pedir("@node-rs/argon2");
const dist = (archivo) => require(join(apiDir, "dist/src", archivo));
if (!/@127\.0\.0\.1:5441\//.test(process.env.DATABASE_URL ?? ""))
  throw new Error("Sólo en la base de prueba.");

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
