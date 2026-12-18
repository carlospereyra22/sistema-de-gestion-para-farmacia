import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SupplierPayablesModule } from "../supplier-payables/supplier-payables.module";
import {
  PartiesController,
  PartiesOfflineController,
  SuppliersOfflineController,
} from "./parties.controller";
import { PartiesService } from "./parties.service";
import { FichasController } from "./fichas.controller";
import { FichasService } from "./fichas.service";
import { SeguimientosModule } from "../seguimientos/seguimientos.module";

@Module({
  imports: [AuthModule, SupplierPayablesModule, SeguimientosModule],
  controllers: [
    PartiesController,
    PartiesOfflineController,
    SuppliersOfflineController,
    FichasController,
  ],
  providers: [PartiesService, FichasService],
})
export class PartiesModule {}
