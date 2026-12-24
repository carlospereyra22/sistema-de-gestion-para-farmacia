import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { CatalogModule } from "../catalog/catalog.module";
import { EntreEmpresasService } from "./entre-empresas.service";
import { TransfersController } from "./transfers.controller";
import { TransfersService } from "./transfers.service";
@Module({
  // Catálogo: al recibir de otra empresa se crea o se vincula el producto con
  // la misma transacción (SISTEMA-203).
  imports: [AuthModule, AuditModule, CatalogModule],
  controllers: [TransfersController],
  providers: [TransfersService, EntreEmpresasService],
})
export class TransfersModule {}
