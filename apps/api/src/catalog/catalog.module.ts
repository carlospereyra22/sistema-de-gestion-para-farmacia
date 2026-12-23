import { Module } from "@nestjs/common";
import { AlfaBetaService } from "./alfabeta.service";
import { ListasPreciosService } from "./listas-precios.service";
import { AuthModule } from "../auth/auth.module";
import { AuditModule } from "../audit/audit.module";
import { CatalogPriceRefreshService } from "./catalog-price-refresh.service";
import { CatalogController } from "./catalog.controller";
import { CatalogService } from "./catalog.service";
import { CatalogOfflineController } from "./catalogo-sin-conexion.controller";
import { CatalogOfflineService } from "./catalogo-sin-conexion.service";
import { PriceListUpdates } from "./price-list-updates";
import { AjusteMasivoPrecios } from "./ajuste-masivo-precios";
import { MedicineCatalogService } from "./medicine-catalog.service";
import { MedicineReferenceController } from "./medicine-reference.controller";
import { MedicineReferenceService } from "./medicine-reference.service";
import { ExternalCatalogService } from "./external-catalog.service";
import { AportesFarmaciaService } from "./aportes-farmacia.service";
import { MonografiasService } from "./monografias.service";
import { FotosMedicamentosService } from "./fotos-medicamentos.service";
import { ExternalCatalogController } from "./external-catalog.controller";
import { EquivalentesController } from "./equivalentes.controller";
import { EquivalentesService } from "./equivalentes.service";
import { ClavesDrogaService } from "./claves-droga.service";
import { PreciosParaRevisarController } from "./precios-para-revisar.controller";
import { PreciosParaRevisarService } from "./precios-para-revisar.service";
import { FotosProductoController } from "./fotos-producto.controller";
import { FotosProductoService } from "./fotos-producto.service";
import { ModelosController } from "./modelos.controller";
import { ModelosService } from "./modelos.service";
import { CatalogoCambiosService } from "./catalogo-cambios";
import { ReglasRedondeoController } from "./reglas-redondeo.controller";
import { ReglasRedondeoService } from "./reglas-redondeo.service";

@Module({
  imports: [AuthModule, AuditModule],
  controllers: [
    CatalogController,
    MedicineReferenceController,
    ExternalCatalogController,
    CatalogOfflineController,
    EquivalentesController,
    PreciosParaRevisarController,
    ReglasRedondeoController,
    ModelosController,
    FotosProductoController,
  ],
  providers: [
    ExternalCatalogService,
    AportesFarmaciaService,
    MonografiasService,
    FotosMedicamentosService,
    AlfaBetaService,
    ListasPreciosService,
    CatalogService,
    CatalogOfflineService,
    PriceListUpdates,
    AjusteMasivoPrecios,
    MedicineReferenceService,
    MedicineCatalogService,
    CatalogPriceRefreshService,
    EquivalentesService,
    ClavesDrogaService,
    PreciosParaRevisarService,
    ReglasRedondeoService,
    ModelosService,
    FotosProductoService,
    CatalogoCambiosService,
  ],
  // El asistente del chat del catálogo contesta el prospecto (DRO-42).
  exports: [MonografiasService, MedicineCatalogService, CatalogService],
})
export class CatalogModule {}
