import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { InventoryController } from "./inventory.controller";
import { InventoryService } from "./inventory.service";
import { DistributionService } from "./distribution.service";
import { DistributionController } from "./distribution.controller";
import { StockMinimosController } from "./stock-minimos.controller";
import { StockMinimosService } from "./stock-minimos.service";

@Module({
  imports: [AuthModule, AuditModule],
  controllers: [
    InventoryController,
    DistributionController,
    StockMinimosController,
  ],
  providers: [InventoryService, DistributionService, StockMinimosService],
  // El asistente de la gestión (SISTEMA-135) consulta vencimientos con éste.
  exports: [InventoryService],
})
export class InventoryModule {}
