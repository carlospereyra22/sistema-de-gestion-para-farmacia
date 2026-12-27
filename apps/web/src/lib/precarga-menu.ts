import {
  getUsers,
  getUserCreateOptions,
  getRoles,
  getParties,
  getNombresDeListas,
} from "./api";
import type { MemoriaDePantallas } from "./memoria-de-pantallas";
import { vistaContabilidad, vistaTesoreria } from "../finanzas/api";
import { mensajesApi } from "./mensajes-api";
import { preventaApi } from "./preventa-api";
import { getPedidosUnificados } from "./pedidos-api";
import { diaLocal, seccionInicial } from "./preventa";
import { enFondo } from "./pedidos-de-pantalla";
import { getSubscriptionStatus } from "./subscription-status";

export const fechasPedidos = (dias: number) => ({
  desde: diaLocal(dias),
  hasta: diaLocal(0),
});

export async function leerAdministracion(
  token: string,
  organizationId: string,
) {
  const [usuarios, roles, opciones] = await Promise.all([
    getUsers(token, organizationId),
    getRoles(token, organizationId),
    getUserCreateOptions(token, organizationId),
  ]);
  return { usuarios, roles, opciones };
}

// Sólo lecturas sin efectos al abrir. Nunca marcar pedidos o mensajes como vistos,
// iniciar una visita, sincronizar Tesorería o crear el plan de cuentas desde acá.
export function precargarMenu(
  token: string,
  organizationId: string,
  memoria: MemoriaDePantallas,
  ver: {
    tesoreria: boolean;
    contabilidad: boolean;
    administracion: boolean;
    clientes: boolean;
    conCuentas: boolean;
    mensajes: boolean;
    pedidos: boolean;
    preventa: boolean;
  },
) {
  let vigente = true;
  const preparar = (nombre: string, tarea: () => Promise<void>) => {
    void enFondo(
      async () => {
        if (vigente) await tarea();
      },
      "baja",
      nombre,
    ).catch(() => {});
  };
  if (ver.clientes) {
    if (!ver.conCuentas)
      preparar("Clientes", async () => {
        if (!memoria.clientes) {
          const datos = await getParties(token, organizationId, "customers");
          if (vigente) memoria.clientes ??= datos;
        }
      });
    preparar("Clientes", async () => {
      if (!memoria.listasClientes) {
        const datos = await getNombresDeListas(token, organizationId);
        if (vigente) memoria.listasClientes ??= datos;
      }
    });
  }
  if (ver.mensajes)
    preparar("Catálogo online", async () => {
      if (memoria.mensajes) return;
      const datos = await mensajesApi.bandeja(token, organizationId);
      if (vigente) memoria.mensajes ??= datos;
    });
  if (ver.pedidos)
    preparar("Pedidos", async () => {
      if (memoria.pedidos) return;
      const fechas = fechasPedidos(29);
      const datos = await getPedidosUnificados(token, organizationId, {
        ...fechas,
        pagina: 1,
      });
      if (!vigente) return;
      memoria.pedidos ??= { clave: JSON.stringify(fechas), datos };
      if (datos.origenes.preventa && !memoria.preventa) {
        const contexto = await preventaApi.contexto(token, organizationId);
        if (vigente) memoria.preventa ??= contexto;
      }
    });
  if (ver.preventa)
    preparar("Preventa", async () => {
      const contexto =
        memoria.preventa ?? (await preventaApi.contexto(token, organizationId));
      if (!vigente) return;
      memoria.preventa ??= contexto;
      if (
        memoria.pedidosPreventa ||
        seccionInicial(memoria.preventa.permisos) !== "pedidos"
      )
        return;
      const consulta = { ...fechasPedidos(30), mios: false };
      const datos = await preventaApi.pedidos(token, organizationId, consulta);
      if (vigente)
        memoria.pedidosPreventa ??= { clave: JSON.stringify(consulta), datos };
    });
  const alcance = { token, organizationId };
  // El botón compartido adelanta ambas lecturas ya autorizadas en la cola.
  if (ver.tesoreria)
    preparar("Finanzas", async () => {
      if (memoria.tesoreria) return;
      const { resumen } = await vistaTesoreria(alcance);
      if (vigente && resumen) memoria.tesoreria ??= resumen;
    });
  if (ver.contabilidad)
    preparar("Finanzas", async () => {
      if (memoria.diario) return;
      const { diario, periodos } = await vistaContabilidad(alcance);
      if (vigente && diario && !memoria.diario) {
        memoria.diario = diario;
        memoria.pendientes ??= periodos;
      }
    });
  if (ver.administracion) {
    preparar("Usuarios", async () => {
      if (memoria.administracion) return;
      const datos = await leerAdministracion(token, organizationId);
      if (vigente) memoria.administracion ??= datos;
    });
    preparar("Roles y permisos", async () => {
      if (memoria.suscripcion) return;
      const datos = await getSubscriptionStatus(token, organizationId);
      if (vigente) memoria.suscripcion ??= datos;
    });
  }
  return () => {
    vigente = false;
  };
}
