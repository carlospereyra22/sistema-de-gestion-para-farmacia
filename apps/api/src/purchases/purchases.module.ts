import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { PurchasesController } from "./purchases.controller";
import { PurchasesService } from "./purchases.service";
import { ReconocerProductosService } from "./reconocer-productos.service";
import { FotoFacturaService } from "./foto-factura.service";
import { SupplierPayablesModule } from "../supplier-payables/supplier-payables.module";

@Module({
  imports: [AuthModule, AuditModule, SupplierPayablesModule],
  controllers: [PurchasesController],
  providers: [PurchasesService, ReconocerProductosService, FotoFacturaService],
  exports: [PurchasesService],
})
export class PurchasesModule {}
