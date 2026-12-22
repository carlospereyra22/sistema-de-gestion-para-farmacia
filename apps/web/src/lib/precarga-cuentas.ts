import {
  getAccountItems,
  getCustomerAccountMovements,
  getCustomerAccounts,
  getParties,
} from "./api";
import { sesionDeCopias, verificarSesionDeCopias } from "./sesion-de-copias";
import { getAccountDueDates } from "./account-due-dates";

// Con conexión se dejan guardados en la PC los clientes, sus cuentas, los
// vencimientos y los artículos y movimientos de cada cliente que debe. El
// estado de cuenta ya no se guarda entero (11,5 MB con 3.000 clientes): sin
// conexión se arma con esos movimientos (SISTEMA-78)
// (SISTEMA-70): si se corta internet se puede vender a cuenta y cobrar aunque
// nadie haya entrado antes a Cuentas corrientes. La copia la guarda la caché
// local de lecturas.

type Programar = <T>(tarea: () => Promise<T>) => Promise<T>;
const directo: Programar = (tarea) => tarea();
export async function precargarCuentas(
  token: string,
  organizationId: string,
  branchId: string,
  maximo = 300,
  resumen: Programar = directo,
  detalle: Programar = directo,
  alRecibir?: (
    cuentas: Awaited<ReturnType<typeof getCustomerAccounts>>,
    clientes?: Awaited<ReturnType<typeof getParties>>,
    vencimientos?: Awaited<ReturnType<typeof getAccountDueDates>>,
  ) => void,
) {
  const sesion = sesionDeCopias();
  if (ultimaSesion !== sesion) {
    olvidarMovimientosPrecargados();
    ultimaSesion = sesion;
  }
  const [cuentas, clientes, vencimientos] = await resumen(() =>
    Promise.all([
      getCustomerAccounts(token, organizationId, branchId),
      getParties(token, organizationId, "customers").catch(() => undefined),
      getAccountDueDates(token, organizationId, branchId).catch(
        () => undefined,
      ),
    ]),
  );
  verificarSesionDeCopias(sesion);
  alRecibir?.(cuentas, clientes, vencimientos);
  // Los precios de cada lista ya no se guardan acá (29 MB con 60.000
  // productos): sin conexión salen de la ficha de venta (SISTEMA-177).
  const conDeuda = cuentas
    .filter((cuenta) => !cuenta.porEnviar && cuenta.balanceMinor !== "0")
    .slice(0, maximo);
  // De a uno: no compite con lo que se está usando en pantalla.
  for (const cuenta of conDeuda) {
    verificarSesionDeCopias(sesion);
    await detalle(async () => {
      await getAccountItems(token, organizationId, branchId, cuenta.id).catch(
        () => undefined,
      );
      // Sus movimientos: el listado ya no los trae (SISTEMA-75). Sólo si la
      // cuenta cambió desde la última vez (nunca se borran movimientos, así que
      // el saldo y la cantidad alcanzan para saberlo).
      verificarSesionDeCopias(sesion);
      const clave = `${organizationId}|${branchId}|${cuenta.id}`;
      const version = `${cuenta.balanceMinor}|${cuenta.movementCount ?? ""}`;
      if (movimientosPrecargados.get(clave) === version) return;
      await getCustomerAccountMovements(
        token,
        organizationId,
        branchId,
        cuenta.id,
      )
        .then(() => {
          verificarSesionDeCopias(sesion);
          movimientosPrecargados.set(clave, version);
        })
        .catch(() => undefined);
    });
  }
}

let ultimaSesion = -1;
const movimientosPrecargados = new Map<string, string>();

/** Para los tests. */
export function olvidarMovimientosPrecargados() {
  movimientosPrecargados.clear();
}
