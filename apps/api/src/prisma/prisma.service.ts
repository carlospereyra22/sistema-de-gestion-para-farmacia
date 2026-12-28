import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Prisma, PrismaClient } from "@prisma/client";

import { EnvironmentService } from "../config/environment.service";
import { repetirSiChoca } from "./choque-de-transacciones";
import { urlConLimiteDeConexiones } from "./limite-conexiones";

type OpcionesDeTransaccion = {
  maxWait?: number;
  timeout?: number;
  isolationLevel?: Prisma.TransactionIsolationLevel;
  /**
   * No repetirla si choca con otra: la función cambia algo de afuera y no se
   * puede correr dos veces (lo que se sincroniza de una PC sin conexión).
   */
  unaSolaVez?: boolean;
};

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(environment: EnvironmentService) {
    // Tope de conexiones por proceso (API, worker), SISTEMA-106.
    const url = urlConLimiteDeConexiones(
      environment.databaseUrl,
      process.env.DATABASE_CONNECTION_LIMIT,
      process.env.DATABASE_POOL_TIMEOUT,
    );
    super(url ? { datasources: { db: { url } } } : undefined);
  }

  /**
   * Las que piden aislamiento estricto se repiten solas si chocan con otra
   * (SISTEMA-216): con dos cajas cobrando a la vez, una recibía «Otra
   * operación modificó estos datos». La función no puede tocar nada de afuera;
   * si lo hace, va con `unaSolaVez`.
   */
  override $transaction<P extends Prisma.PrismaPromise<unknown>[]>(
    operaciones: [...P],
    opciones?: { isolationLevel?: Prisma.TransactionIsolationLevel },
  ): Promise<{ [K in keyof P]: Awaited<P[K]> }>;
  override $transaction<R>(
    funcion: (tx: Prisma.TransactionClient) => Promise<R>,
    opciones?: OpcionesDeTransaccion,
  ): Promise<R>;
  override $transaction(
    trabajo: unknown,
    { unaSolaVez, ...opciones }: OpcionesDeTransaccion = {},
  ): Promise<unknown> {
    const correr = () =>
      super.$transaction(
        trabajo as (tx: Prisma.TransactionClient) => Promise<unknown>,
        opciones,
      );
    return typeof trabajo === "function" &&
      opciones.isolationLevel &&
      !unaSolaVez
      ? repetirSiChoca(correr)
      : correr();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
