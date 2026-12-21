import { createContext, useCallback, useContext } from "react";
import type { ModuloDeGestion } from "@gestion/contracts";
import type { CurrentUserProfile } from "./api";
import type { WorkspaceView } from "./workspace-location";

/**
 * Varias empresas por persona (SISTEMA-178): la misma cuenta entra a todas, y en
 * cada una con su rol, sus sucursales y sus módulos. Se trabaja en una por vez.
 */
export type Membresia = CurrentUserProfile["organizations"][number];

export type EmpresaDelUsuario = {
  id: string;
  nombre: string;
  /** Entra a los reportes de esa empresa. */
  veReportes: boolean;
  /** Para ver sus reportes con sus palabras sin pasarse a ella. */
  modulosApagados: readonly string[];
};

/** Las empresas donde sigue activo; si no quedó ninguna, las que haya. */
export function membresiasActivas(
  perfil: Pick<CurrentUserProfile, "organizations">,
): Membresia[] {
  const activas = perfil.organizations.filter(({ active }) => active !== false);
  return activas.length ? activas : perfil.organizations;
}

export const nombreDeEmpresa = (membresia: Membresia | undefined) =>
  membresia?.organization?.ticketHeader?.name || membresia?.organization?.name;

const permisosDe = (membresia: Membresia | undefined): string[] =>
  membresia?.roles?.flatMap(({ role }) =>
    role.permissions.map(({ permission }) => permission.code),
  ) ?? [];

export function empresasDelPerfil(
  perfil: Pick<CurrentUserProfile, "organizations">,
): EmpresaDelUsuario[] {
  return membresiasActivas(perfil)
    .map((membresia) => ({
      id: membresia.organizationId,
      nombre: nombreDeEmpresa(membresia) ?? "Empresa",
      veReportes: permisosDe(membresia).includes("REPORT_READ"),
      modulosApagados: membresia.organization?.modulosApagados ?? [],
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es-AR"));
}

/** La empresa elegida si todavía entra a ella; si no, la primera. */
export function membresiaElegida(
  perfil: Pick<CurrentUserProfile, "organizations">,
  empresaId?: string | null,
): Membresia | undefined {
  const activas = membresiasActivas(perfil);
  return (
    activas.find(({ organizationId }) => organizationId === empresaId) ??
    activas[0]
  );
}

/** Permisos que no tienen sentido con su módulo apagado. */
const PERMISOS_DEL_MODULO: Partial<Record<ModuloDeGestion, readonly string[]>> =
  {
    OFERTAS: ["OFFER_READ", "OFFER_MANAGE"],
    COMPRAS: [
      "PURCHASE_READ",
      "PURCHASE_MANAGE",
      "PURCHASE_RECEIVE",
      "PAYABLE_READ",
      "PAYABLE_MANAGE",
      "PAYABLE_PAY",
    ],
    FINANZAS: [
      "TREASURY_READ",
      "TREASURY_MANAGE",
      "ACCOUNTING_READ",
      "ACCOUNTING_MANAGE",
    ],
  };

/**
 * Lo que la persona puede usar en esa empresa: sus permisos sin los de los
 * módulos apagados. La API es la que corta; esto decide qué se muestra.
 */
export function permisosEnEmpresa(membresia: Membresia | undefined): string[] {
  const apagados = membresia?.organization?.modulosApagados ?? [];
  const fuera = new Set(
    apagados.flatMap(
      (modulo) => PERMISOS_DEL_MODULO[modulo as ModuloDeGestion] ?? [],
    ),
  );
  return permisosDe(membresia).filter((codigo) => !fuera.has(codigo));
}

/** Pantallas que comparten permiso con otras: las apaga su módulo. */
const MODULO_DE_LA_VISTA: Partial<Record<WorkspaceView, ModuloDeGestion>> = {
  Transferencias: "TRANSFERENCIAS",
  Proveedores: "COMPRAS",
};

export const vistaHabilitada = (
  vista: WorkspaceView,
  apagados: readonly string[],
) => {
  const modulo = MODULO_DE_LA_VISTA[vista];
  return !modulo || !apagados.includes(modulo);
};

const clave = (correo: string) =>
  `empresa-activa:${correo.trim().toLowerCase()}`;

/**
 * La elección vive en la pestaña (dos pestañas pueden tener empresas
 * distintas) y en el navegador, para abrir la próxima vez en la última usada.
 */
export function empresaRecordada(correo: string): string | null {
  try {
    return (
      window.sessionStorage.getItem(clave(correo)) ??
      window.localStorage.getItem(clave(correo))
    );
  } catch {
    return null;
  }
}

export function recordarEmpresa(correo: string, empresaId: string) {
  try {
    window.sessionStorage.setItem(clave(correo), empresaId);
    window.localStorage.setItem(clave(correo), empresaId);
  } catch {
    /* Sin almacenamiento, vuelve a abrir en la primera. */
  }
}

export type ContextoDeEmpresas = {
  empresas: readonly EmpresaDelUsuario[];
  actualId?: string;
  modulosApagados: readonly string[];
  cambiar: (empresaId: string) => void;
};

/** Sin proveedor (pruebas, vistas sueltas) hay una sola empresa con todo. */
export const EmpresasContext = createContext<ContextoDeEmpresas>({
  empresas: [],
  modulosApagados: [],
  cambiar: () => {},
});

export const useEmpresas = () => useContext(EmpresasContext);

/** El módulo está prendido en la empresa en la que se trabaja. */
export const useModulo = (modulo: ModuloDeGestion) =>
  !useContext(EmpresasContext).modulosApagados.includes(modulo);

/**
 * Las mismas palabras para otro rubro (SISTEMA-178): sin medicamentos, el
 * laboratorio de un producto es su marca y nadie busca por droga. Los datos son
 * los mismos; cambia cómo se los nombra.
 */
const PALABRAS: readonly (readonly [RegExp, string])[] = [
  [/\bNuevo laboratorio\b/g, "Nueva marca"],
  [/\bEste laboratorio\b/g, "Esta marca"],
  [/\bEditar laboratorio\b/g, "Editar marca"],
  [/\bdel laboratorio\b/g, "de la marca"],
  [/\bun laboratorio\b/g, "una marca"],
  [/\blaboratorios enteros\b/g, "marcas enteras"],
  [/\blaboratorios ocultos\b/g, "marcas ocultas"],
  [/\bLaboratorio completo\b/g, "Marca completa"],
  [/\bLaboratorios más vendidos\b/g, "Marcas más vendidas"],
  [/\bLaboratorio/g, "Marca"],
  [/\blaboratorio/g, "marca"],
  [/, droga o /g, " o "],
  [/\bdroga, /g, ""],
];

export const textoDelRubro = (texto: string, conMedicamentos: boolean) =>
  conMedicamentos
    ? texto
    : PALABRAS.reduce((hasta, [de, a]) => hasta.replace(de, a), texto);

/** `t("Ventas por laboratorio")` con las palabras de la empresa actual. */
export const useTextosDelRubro = () => {
  const conMedicamentos = useModulo("MEDICAMENTOS");
  return useCallback(
    (texto: string) => textoDelRubro(texto, conMedicamentos),
    [conMedicamentos],
  );
};
