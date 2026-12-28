import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  SetMetadata,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  MODULO_SOLO_DE,
  MODULOS_DE_GESTION,
  RUBROS,
  type ModuloDeGestion,
  type Rubro,
} from "@gestion/contracts";
import type { Prisma } from "@prisma/client";
import type { Observable } from "rxjs";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Módulos de la gestión por empresa (SISTEMA-178). La base guarda sólo los
 * apagados: una empresa sin ninguno tiene todo, como las farmacias de siempre.
 */
export const NOMBRE_DEL_MODULO: Record<ModuloDeGestion, string> = {
  MEDICAMENTOS: "Medicamentos",
  MASCOTAS: "Mascotas",
  OPTICA: "Recetas y trabajos",
  BASE_PVP: "Base de medicamentos y PVP",
  SEGUIMIENTOS: "Seguimientos",
  OFERTAS: "Ofertas",
  COMPRAS: "Compras",
  TRANSFERENCIAS: "Transferencias",
  FINANZAS: "Finanzas",
};

export const esModulo = (valor: string): valor is ModuloDeGestion =>
  (MODULOS_DE_GESTION as readonly string[]).includes(valor);

/** Los que arrancan apagados en una empresa nueva de ese rubro. */
export const apagadosDelRubro = (rubro: Rubro): ModuloDeGestion[] => [
  ...(RUBROS.find(({ codigo }) => codigo === rubro)?.apagados ?? []),
];

/** Sin repetidos, sin desconocidos y siempre en el mismo orden. */
export const ordenarModulos = (valores: readonly string[]): ModuloDeGestion[] =>
  MODULOS_DE_GESTION.filter((modulo) => valores.includes(modulo));

/** Si el módulo existe en ese rubro (SISTEMA-192). */
export const existeEnElRubro = (modulo: ModuloDeGestion, rubro: Rubro) =>
  (MODULO_SOLO_DE[modulo] ?? rubro) === rubro;

/**
 * Los que de verdad no tiene la empresa: los que le apagaron y los que su rubro
 * no lleva (SISTEMA-192). Leer siempre por acá, no la columna sola.
 */
export const modulosQueNoTiene = (empresa: {
  rubro: Rubro;
  modulosApagados: readonly string[];
}): string[] =>
  ordenarModulos([
    ...empresa.modulosApagados,
    ...MODULOS_DE_GESTION.filter(
      (modulo) => !existeEnElRubro(modulo, empresa.rubro),
    ),
  ]);

/**
 * Las empresas conectadas a la base externa de productos (perfumería,
 * maquillaje, higiene, bebés: nombre, foto y categoría por código). Toda
 * farmacia y toda pañalera, también las que se creen después, sin anotarlas en
 * ningún lado (SISTEMA-194, pedido del usuario); otro comercio, si le
 * prendieron la base.
 */
export const CONECTADAS_A_LA_BASE = {
  OR: [
    { rubro: { in: ["FARMACIA", "PANALERA"] } },
    { NOT: { modulosApagados: { has: "BASE_PVP" } } },
  ],
} satisfies Prisma.OrganizationWhereInput;

type Cliente = Pick<Prisma.TransactionClient, "organization">;

export async function moduloApagado(
  cliente: Cliente,
  organizationId: string,
  modulo: ModuloDeGestion,
): Promise<boolean> {
  const empresa = await cliente.organization.findUnique({
    where: { id: organizationId },
    select: { rubro: true, modulosApagados: true },
  });
  return empresa ? modulosQueNoTiene(empresa).includes(modulo) : false;
}

const MODULO_REQUERIDO = "modulo-requerido";

/**
 * La ruta necesita ese módulo prendido. Va en lo que empieza algo nuevo; lo que
 * termina algo ya empezado (recibir, pagar, anular) queda libre, para que apagar
 * un módulo no deje nada trabado. Con varios alcanza con tener uno.
 */
export const RequiereModulo = (
  ...modulos: [ModuloDeGestion, ...ModuloDeGestion[]]
) => SetMetadata(MODULO_REQUERIDO, modulos);

/** Las empresas que no lo tienen: apagado o fuera de su rubro. */
const sinElModulo = (
  modulo: ModuloDeGestion,
): Prisma.OrganizationWhereInput => {
  const rubro = MODULO_SOLO_DE[modulo];
  return rubro
    ? {
        OR: [{ modulosApagados: { has: modulo } }, { rubro: { not: rubro } }],
      }
    : { modulosApagados: { has: modulo } };
};

/** 403 con código: la web no lo confunde con una falta de permiso. */
export const moduloNoHabilitado = (modulo: ModuloDeGestion) =>
  new HttpException(
    {
      error: "MODULO_APAGADO",
      message: `El módulo ${NOMBRE_DEL_MODULO[modulo]} no está habilitado en esta empresa.`,
    },
    HttpStatus.FORBIDDEN,
  );

/**
 * Corta las rutas marcadas con `@RequiereModulo`. Corre después de los guards.
 * Quien no es de la empresa recibe su error de siempre.
 */
@Injectable()
export class ModuloInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ModuloInterceptor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    if (context.getType() !== "http") return next.handle();
    const modulos = this.reflector.getAllAndOverride<
      ModuloDeGestion[] | undefined
    >(MODULO_REQUERIDO, [context.getHandler(), context.getClass()]);
    if (!modulos?.[0]) return next.handle();
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const organizationId: unknown = request.params?.organizationId;
    const userId = request.auth?.sub;
    if (!userId || typeof organizationId !== "string") return next.handle();
    let apagado = false;
    try {
      apagado =
        (await this.prisma.organization.count({
          where: {
            id: organizationId,
            AND: modulos.map(sinElModulo),
            userMemberships: { some: { userId, active: true } },
          },
        })) > 0;
    } catch (cause) {
      // Como el corte por abono: un error nuestro no frena a la empresa.
      this.logger.error(
        "No se pudo comprobar el módulo; se deja pasar.",
        cause instanceof Error ? cause.stack : undefined,
      );
    }
    if (apagado) throw moduloNoHabilitado(modulos[0]);
    return next.handle();
  }
}

const QUE_ES: Record<Exclude<Rubro, "FARMACIA">, string> = {
  PANALERA:
    "una pañalera argentina (vende pañales, higiene y artículos para bebés al público; no vende medicamentos)",
  VETERINARIA:
    "una veterinaria argentina (atiende mascotas y vende alimento, accesorios y productos veterinarios al público; por este medio no se diagnostica ni se indican medicamentos o dosis para un animal: eso lo decide el veterinario en la consulta)",
  OPTICA:
    "una óptica argentina (vende anteojos, armazones, lentes de contacto y líquidos al público y hace los anteojos con la receta del médico; por este medio no se diagnostica, no se gradúa ni se indican lentes: eso lo decide el oftalmólogo)",
  COMERCIO:
    "un comercio argentino (vende sus productos al público; no vende medicamentos)",
};

/**
 * Las instrucciones de la IA están escritas para una farmacia; en otro rubro se
 * presenta como lo que es (SISTEMA-178). Una farmacia recibe el texto tal cual.
 */
export function instruccionesDelRubro(
  texto: string,
  rubro: Rubro = "FARMACIA",
) {
  if (rubro === "FARMACIA") return texto;
  return texto
    .replaceAll(
      "una farmacia argentina (vende medicamentos y productos de farmacia al público)",
      QUE_ES[rubro],
    )
    .replace(/\bde la farmacia\b/g, "del local")
    .replace(/\ba la farmacia\b/g, "al local")
    .replace(/\bla farmacia\b/g, "el local");
}

/**
 * Las respuestas fijas del chat del catálogo, en otro rubro: una pañalera no
 * busca «por la droga» ni da de ejemplo un ibuprofeno (SISTEMA-215).
 */
export function respuestaDelRubro(texto: string, rubro: Rubro = "FARMACIA") {
  if (rubro === "FARMACIA") return texto;
  return texto
    .replace(" o la droga (por ejemplo «ibuprofeno 400»)", "")
    .replace(/ o (con )?la droga\b/g, "")
    .replace(/\ben la farmacia\b/g, "en el local");
}
