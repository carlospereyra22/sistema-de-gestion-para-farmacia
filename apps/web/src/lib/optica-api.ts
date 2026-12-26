import type {
  AjustesDeOptica,
  AvisoDeOptica,
  CoberturasPendientes,
  CobroParaVentas,
  DatosDeReceta,
  DatosDeTrabajo,
  EstadoDeTrabajo,
  FichaDeTrabajo,
  LibroRecetario,
  PaginaDeAvisosDeOptica,
  PaginaDeRecetas,
  PaginaDeTrabajos,
  ParteDeCobro,
} from "@gestion/contracts";

import { pedir as pedirA } from "./mascotas-api";

/** Recetas y trabajos de una óptica (SISTEMA-206). Necesita conexión. */
const pedir = <T>(
  token: string,
  org: string,
  ruta: string,
  envio?: { method: "POST" | "PATCH" | "PUT"; body: unknown },
) => pedirA<T>(token, org, ruta, envio, "optica");

/** Los filtros puestos, sin los vacíos. */
const consulta = (filtros: Record<string, string | number | undefined>) =>
  new URLSearchParams(
    Object.entries(filtros).flatMap(([clave, valor]) =>
      valor === undefined || valor === "" ? [] : [[clave, String(valor)]],
    ),
  ).toString();

type Guardada = { id: string };
type Guardado = { id: string; numero: number };

export const getRecetas = (
  token: string,
  org: string,
  filtros: { buscar?: string; cliente?: string; pagina?: number },
) =>
  pedir<PaginaDeRecetas>(
    token,
    org,
    `/recetas?${consulta({ ...filtros, buscar: filtros.buscar?.trim() })}`,
  );

export const crearReceta = (
  token: string,
  org: string,
  datos: DatosDeReceta & { id: string; customerId: string },
) =>
  pedir<Guardada>(token, org, "/recetas", {
    method: "POST",
    body: datos,
  });

export const cambiarReceta = (
  token: string,
  org: string,
  id: string,
  datos: DatosDeReceta & { expectedUpdatedAt: string },
) =>
  pedir<Guardada>(token, org, `/recetas/${id}`, {
    method: "PATCH",
    body: datos,
  });

export const anularReceta = (
  token: string,
  org: string,
  id: string,
  motivo: string,
) =>
  pedir<Guardada>(token, org, `/recetas/${id}/anular`, {
    method: "POST",
    body: { motivo },
  });

export type FiltroDeTrabajos = "ABIERTOS" | "TODOS" | EstadoDeTrabajo;

export const getTrabajos = (
  token: string,
  org: string,
  filtros: {
    branchId: string;
    buscar?: string;
    cliente?: string;
    estado?: FiltroDeTrabajos;
    pagina?: number;
  },
) =>
  pedir<PaginaDeTrabajos>(
    token,
    org,
    `/trabajos?${consulta({ ...filtros, buscar: filtros.buscar?.trim() })}`,
  );

export const getTrabajo = (token: string, org: string, id: string) =>
  pedir<FichaDeTrabajo>(token, org, `/trabajos/${id}`);

export const crearTrabajo = (
  token: string,
  org: string,
  datos: DatosDeTrabajo & { id: string; branchId: string },
) => pedir<Guardado>(token, org, "/trabajos", { method: "POST", body: datos });

export const cambiarTrabajo = (
  token: string,
  org: string,
  id: string,
  datos: DatosDeTrabajo & { expectedUpdatedAt: string },
) =>
  pedir<Guardado>(token, org, `/trabajos/${id}`, {
    method: "PATCH",
    body: datos,
  });

export const pasarTrabajo = (
  token: string,
  org: string,
  { id, updatedAt }: { id: string; updatedAt: string },
  estado: Exclude<EstadoDeTrabajo, "ANULADO">,
) =>
  pedir<Guardado>(token, org, `/trabajos/${id}/estado`, {
    method: "POST",
    body: { estado, expectedUpdatedAt: updatedAt },
  });

export const anularTrabajo = (
  token: string,
  org: string,
  id: string,
  motivo: string,
) =>
  pedir<Guardado>(token, org, `/trabajos/${id}/anular`, {
    method: "POST",
    body: { motivo },
  });

/** Lo que va al carrito de Ventas para cobrar esos trabajos. */
export const getCobro = (
  token: string,
  org: string,
  branchId: string,
  parte: ParteDeCobro,
  trabajos: readonly string[],
) =>
  pedir<CobroParaVentas>(
    token,
    org,
    `/cobro?${consulta({ branchId, parte, trabajos: trabajos.join(",") })}`,
  );

export const getAvisos = (
  token: string,
  org: string,
  branchId: string,
  filtro: AvisoDeOptica,
  pagina: number,
) =>
  pedir<PaginaDeAvisosDeOptica>(
    token,
    org,
    `/avisos?${consulta({ branchId, filtro, pagina })}`,
  );

export const marcarAviso = (
  token: string,
  org: string,
  aviso: AvisoDeOptica,
  id: string,
  que: "AVISADO" | "DESCARTADO",
) =>
  pedir<Guardada>(token, org, `/avisos/${aviso}/${id}`, {
    method: "POST",
    body: { que },
  });

export const getCoberturas = (token: string, org: string, branchId: string) =>
  pedir<CoberturasPendientes>(
    token,
    org,
    `/coberturas?${consulta({ branchId })}`,
  );

export const getLibro = (
  token: string,
  org: string,
  branchId: string,
  desde: string,
  hasta: string,
) =>
  pedir<LibroRecetario>(
    token,
    org,
    `/libro?${consulta({ branchId, desde, hasta })}`,
  );

export const guardarAjustes = (
  token: string,
  org: string,
  branchId: string,
  ajustes: AjustesDeOptica,
) =>
  pedir<unknown>(token, org, "/ajustes", {
    method: "PUT",
    body: { branchId, ...ajustes },
  });
