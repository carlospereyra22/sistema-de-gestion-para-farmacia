import { BadRequestException } from "@nestjs/common";

interface PedidoConClaves {
  secure: boolean;
  socket: { remoteAddress?: string | undefined };
  headers: {
    host?: string | undefined;
    "x-forwarded-proto"?: string | string[] | undefined;
  };
}

/** El navegador entró por «localhost», con o sin puerto. */
const porLocalhost = (host = "") =>
  /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);

/**
 * Las claves y los certificados no viajan por HTTP común. Fuera de producción
 * alcanza con entrar por localhost: con la API en Docker el pedido llega desde
 * la red interna de Docker, no desde la propia PC.
 */
export function assertCredentialTransport(
  req: PedidoConClaves,
  production = process.env.NODE_ENV === "production",
) {
  const loopback = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
    req.socket.remoteAddress ?? "",
  );
  if (req.secure) return;
  // Only trust the TLS indication from the local reverse proxy, never an arbitrary client.
  if (loopback && req.headers["x-forwarded-proto"] === "https") return;
  if (!production && (loopback || porLocalhost(req.headers.host))) return;
  throw new BadRequestException(
    "La carga de claves requiere HTTPS. Para pruebas locales usá localhost.",
  );
}
