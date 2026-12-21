import { NestFactory } from "@nestjs/core";

// Conecta una farmacia de la PC con una cuenta de PRUEBA de Mercado Pago, sin
// pasar por el permiso (que necesita una dirección HTTPS). Toma el token de
// MP_PRUEBA_ACCESS_TOKEN y rechaza cuentas reales. Ver docs/MERCADO_PAGO.md.
//   pnpm --filter @gestion/api mercado-pago-prueba <email-del-usuario> [farmacia]
async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production")
    throw new Error("Este comando es sólo para probar en la PC.");
  for (const tarea of [
    "PRICE_REFRESH_SCHEDULER",
    "SUBSCRIPTION_SCHEDULER",
    "CATALOG_APORTES_SCHEDULER",
    "MEDICINE_PHOTOS_SCHEDULER",
    "POINTS_EXPIRY_SCHEDULER",
    "CATALOG_CHAT_BOT_WORKER",
    "MERCADO_PAGO_WORKER",
    "SEGUIMIENTOS_WORKER",
    "FISCAL_QUEUE_WORKER",
  ])
    process.env[tarea] = "off";
  const token = process.env.MP_PRUEBA_ACCESS_TOKEN?.trim();
  const [email, farmacia] = process.argv.slice(2);
  if (!token || !email)
    throw new Error(
      "Uso: mercado-pago-prueba <email-del-usuario> [farmacia], con MP_PRUEBA_ACCESS_TOKEN cargado.",
    );
  const { AppModule } = await import("./app.module");
  const { PrismaService } = await import("./prisma/prisma.service");
  const { MercadoPagoCliente } =
    await import("./mercado-pago/mercado-pago-cliente");
  const { MercadoPagoConexionService } =
    await import("./mercado-pago/conexion.service");
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ["error", "warn"],
  });
  try {
    const cuenta = await app.get(MercadoPagoCliente).cuenta(token);
    if (!cuenta.tags?.includes("test_user"))
      throw new Error("Ese token no es de una cuenta de prueba.");
    const prisma = app.get(PrismaService);
    const miembro = await prisma.userOrganization.findMany({
      where: {
        active: true,
        user: { email },
        ...(farmacia ? { organization: { name: farmacia } } : {}),
      },
      select: {
        userId: true,
        organizationId: true,
        organization: { select: { name: true } },
      },
    });
    if (miembro.length !== 1)
      throw new Error(
        miembro.length
          ? `Indicá la farmacia: ${miembro.map((m) => m.organization.name).join(" | ")}`
          : "Ese usuario no está en ninguna farmacia con ese nombre.",
      );
    const { userId, organizationId, organization } = miembro[0]!;
    await prisma.organization.update({
      where: { id: organizationId },
      data: { mercadoPagoEnabled: true },
    });
    await app
      .get(MercadoPagoConexionService)
      .guardarCuenta(userId, organizationId, {
        access_token: token,
        user_id: cuenta.id,
        // Clave pública de la cuenta de prueba, para el formulario de tarjeta
        // del catálogo (SISTEMA-179): con el permiso llega sola.
        public_key: process.env.MP_PRUEBA_PUBLIC_KEY?.trim() || undefined,
      });
    console.log(
      `${organization.name}: conectada con la cuenta de prueba ${cuenta.id}.`,
    );
  } finally {
    await app.close();
  }
}

main().catch((causa: unknown) => {
  console.error(causa instanceof Error ? causa.message : "Error desconocido.");
  process.exitCode = 1;
});
