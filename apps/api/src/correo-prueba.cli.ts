import { configuracionCorreo } from "./correo/configuracion-correo";
import { CorreoService } from "./correo/correo.service";

// Manda un correo de prueba con la configuración SMTP_* de este ambiente
// (SISTEMA-172), para comprobarla antes de abrir el registro del catálogo.
// No toca la base. En la PC con Docker:
//   wsl docker exec gestion-local-api-1-1 node dist/src/correo-prueba.cli.js tu@correo.com
// Sin Docker:
//   pnpm --filter @gestion/api correo-prueba tu@correo.com
async function main(): Promise<void> {
  const [para] = process.argv.slice(2);
  if (!para || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para))
    throw new Error("Uso: correo-prueba <correo-de-destino>");
  const configuracion = configuracionCorreo();
  if (!configuracion)
    throw new Error(
      "Falta configurar el correo: cargá al menos SMTP_HOST y SMTP_FROM (ver docs/CATALOGO_ONLINE.md).",
    );
  console.log(
    `Mandando por ${configuracion.host}:${configuracion.port} (${configuracion.secure ? "TLS" : "STARTTLS"}) desde ${configuracion.from}...`,
  );
  await new CorreoService().enviar({
    para,
    nombreRemitente: "Prueba del catálogo",
    asunto: "Correo de prueba del catálogo",
    texto:
      "Si te llegó este correo, el envío está bien configurado: el registro del catálogo ya puede mandar los links.",
    html: "<p>Si te llegó este correo, el envío está bien configurado: el registro del catálogo ya puede mandar los links.</p>",
  });
  console.log(
    `Listo: el servidor de correo lo aceptó. Revisá la casilla de ${para} (y la carpeta de spam).`,
  );
}

main().catch((error: unknown) => {
  console.error(
    `No se pudo mandar: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
});
