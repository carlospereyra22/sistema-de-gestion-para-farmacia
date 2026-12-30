import { generateKeyPairSync, randomUUID, sign } from "node:crypto";

import { FallaDeCobros } from "../../src/cobros-online/http";
import {
  ModoCliente,
  type AccesoModo,
} from "../../src/cobros-online/modo-cliente";
import type { PagoModo } from "../../src/cobros-online/modo-reglas";
import { PaywayCliente } from "../../src/cobros-online/payway-cliente";

type PagoGuardado = {
  cuenta: string;
  importe: number;
  pago: PagoModo | null;
};

const tres = (importe: number) => importe.toFixed(3);

/**
 * MODO en memoria (SISTEMA-225), según su documentación del 28/12/2026: el
 * permiso dura 7 días, un pago sólo se puede consultar cuando terminó y las
 * devoluciones no tienen clave para repetirlas sin riesgo.
 */
export class ModoSimulado extends ModoCliente {
  /** Usuario → contraseña y código de procesador. */
  readonly cuentas = new Map([
    ["comercio-1", { clave: "secreta-1", procesador: "P-1" }],
    ["comercio-2", { clave: "secreta-2", procesador: "P-2" }],
  ]);
  private readonly permisos = new Map<string, string>();
  readonly pagos = new Map<string, PagoGuardado>();
  /** Lo que recibió MODO al abrir cada pago. */
  readonly abiertos: Parameters<ModoCliente["crearPago"]>[1][] = [];
  readonly devoluciones: (bigint | undefined)[] = [];
  permisosPedidos = 0;
  /** La próxima llamada que escribe no contesta: antes o después de hacerla. */
  falla: "ANTES" | "DESPUES" | undefined;

  private readonly llaves = generateKeyPairSync("rsa", { modulusLength: 2048 });

  /** Deja sin valor todos los permisos dados. */
  vencerPermisos() {
    this.permisos.clear();
  }

  private cuentaDe({ token }: AccesoModo) {
    const cuenta = this.permisos.get(token);
    if (!cuenta)
      throw new FallaDeCobros(401, "UNAUTHORIZED", "Permiso vencido.", false);
    return cuenta;
  }

  private escribir<T>(hacer: () => T): T {
    const falla = this.falla;
    this.falla = undefined;
    const corte = () =>
      new FallaDeCobros(0, "sin_respuesta", "No respondió.", true);
    if (falla === "ANTES") throw corte();
    const hecho = hacer();
    if (falla === "DESPUES") throw corte();
    return hecho;
  }

  override acceso: ModoCliente["acceso"] = async (
    _destino,
    { usuario, clave },
  ) => {
    this.permisosPedidos += 1;
    if (this.cuentas.get(usuario)?.clave !== clave)
      throw new FallaDeCobros(401, "UNAUTHORIZED", "Credenciales.", false);
    const token = `permiso-${randomUUID()}`;
    this.permisos.set(token, usuario);
    return { access_token: token, expires_in: 7 * 86_400 };
  };

  override crearPago: ModoCliente["crearPago"] = async (acceso, pedido) => {
    const cuenta = this.cuentaDe(acceso);
    if (this.cuentas.get(cuenta)?.procesador !== pedido.procesador)
      throw new FallaDeCobros(400, "BAD_REQUEST", "processor_code", false);
    return this.escribir(() => {
      this.abiertos.push(pedido);
      const id = randomUUID();
      this.pagos.set(id, {
        cuenta,
        importe: Number(pedido.amountMinor) / 100,
        pago: null,
      });
      return {
        id,
        expiration_date: new Date(Date.now() + 10 * 60_000).toISOString(),
      };
    });
  };

  override pago: ModoCliente["pago"] = async (acceso, id) => {
    const cuenta = this.cuentaDe(acceso);
    const guardado = this.pagos.get(id);
    return guardado?.cuenta === cuenta && guardado.pago
      ? structuredClone(guardado.pago)
      : null;
  };

  override devolver: ModoCliente["devolver"] = async (
    acceso,
    id,
    amountMinor,
  ) => {
    this.cuentaDe(acceso);
    return this.escribir(() => {
      const { pago, importe } = this.pagos.get(id)!;
      const movimientos = pago!.transactions!;
      const devuelto = movimientos
        .slice(1)
        .reduce((total, m) => total + Number(m.amount), 0);
      const ahora =
        amountMinor === undefined
          ? importe - devuelto
          : Number(amountMinor) / 100;
      if (ahora <= 0 || devuelto + ahora > importe)
        throw new FallaDeCobros(400, "INVALID_AMOUNT", "Importe.", false);
      this.devoluciones.push(amountMinor);
      const completa = devuelto + ahora === importe;
      pago!.status = completa ? "REFUNDED" : "PARTIAL_REFUND";
      movimientos.push({ status: pago!.status, amount: tres(ahora) });
      return { status: pago!.status };
    });
  };

  override claves: ModoCliente["claves"] = async () => [
    { ...this.llaves.publicKey.export({ format: "jwk" }), kid: "modo-1" },
  ];

  /** El cliente paga con la app; «id» es el del último pago abierto. */
  terminar(
    id: string,
    estado: "ACCEPTED" | "REJECTED" = "ACCEPTED",
    cambios: Partial<NonNullable<PagoModo["transaction_data"]>> = {},
  ) {
    const guardado = this.pagos.get(id)!;
    const movimiento = {
      id: `mov-${id.slice(0, 8)}`,
      status: estado,
      amount: tres(guardado.importe),
      gateway_transaction_id: String(
        Number.parseInt(id.replaceAll("-", "").slice(0, 8), 16),
      ),
      payment_method: "CARD",
      payment_method_detail: {
        type: "CREDIT",
        bank_name: "Banco de prueba",
        issuer_name: "VISA",
      },
      installments: { quantity: 1, real_quantity: 1 },
      ...cambios,
    };
    guardado.pago = {
      id,
      status: estado,
      transaction_data: movimiento,
      transactions: [movimiento],
    };
  }

  /** El aviso firmado que manda MODO. */
  aviso(id: string, status: string) {
    const parte = (valor: unknown) =>
      Buffer.from(JSON.stringify(valor)).toString("base64url");
    const protegido = parte({ alg: "RS256", kid: "modo-1" });
    const payload = parte({ id, status });
    return {
      id,
      status,
      signature: {
        protected: protegido,
        payload,
        signature: sign(
          "RSA-SHA256",
          Buffer.from(`${protegido}.${payload}`),
          this.llaves.privateKey,
        ).toString("base64url"),
      },
    };
  }
}

/** Payway en memoria: por ahora sólo dice si reconoce las claves. */
export class PaywaySimulado extends PaywayCliente {
  readonly buenas = { publica: "publica-buena", privada: "privada-buena" };
  override claveRechazada: PaywayCliente["claveRechazada"] = async (
    _entorno,
    claves,
  ) =>
    claves.privada !== this.buenas.privada
      ? "privada"
      : claves.publica !== this.buenas.publica
        ? "publica"
        : null;
}
