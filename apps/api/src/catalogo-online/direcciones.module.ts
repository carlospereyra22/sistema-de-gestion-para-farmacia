import { Module } from "@nestjs/common";

import { BuscadorDeDirecciones } from "./direcciones";

/**
 * Un solo buscador para toda la API (SISTEMA-218): el catálogo y el alta de
 * locales de Mercado Pago comparten la cola, que respeta el pedido por segundo.
 */
@Module({
  providers: [BuscadorDeDirecciones],
  exports: [BuscadorDeDirecciones],
})
export class DireccionesModule {}
