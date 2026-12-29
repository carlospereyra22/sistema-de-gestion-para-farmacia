import {
  Controller,
  BadRequestException,
  Body,
  Get,
  Header,
  Param,
  Put,
  Query,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  MinLength,
  MaxLength,
} from "class-validator";
import { AlfaBetaService } from "./alfabeta.service";

class AlfaBetaQueryDto {
  @IsString() @MinLength(2) @MaxLength(120) q!: string;
}

import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { RequiereModulo } from "../organizations/modulos";
import { CatalogService } from "./catalog.service";
import { ListasPreciosService } from "./listas-precios.service";
import { MedicineCatalogService } from "./medicine-catalog.service";
import { MedicineReferenceService } from "./medicine-reference.service";
import { ExternalCatalogService } from "./external-catalog.service";
import { canonicalGtin } from "./external-gtin";
import { elegirFoto } from "./fotos-medicamentos";
import { viaDeFicha } from "./monografias";
import { MonografiasService } from "./monografias.service";

class BaseLocalQueryDto {
  @IsOptional() @IsString() @MaxLength(120) version?: string;
}

class MedicinePackQueryDto {
  @IsOptional()
  @IsString()
  @Matches(/^\d{8,14}(,\d{8,14}){0,99}$/)
  codes?: string;
}

class FichaTerapeuticaQueryDto {
  @IsString() @MinLength(2) @MaxLength(120) q!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{8,14}(,\d{8,14}){0,19}$/)
  codigos?: string;

  @IsOptional() @IsString() @MaxLength(200) principioActivo?: string;

  // Forma y presentación del producto: la dosis que se muestra es la de esa
  // forma (la ampolla no lleva la dosis de los comprimidos).
  @IsOptional() @IsString() @MaxLength(120) forma?: string;

  @IsOptional() @IsString() @MaxLength(120) presentacion?: string;
}

class PorNombreQueryDto {
  @IsString() @MinLength(2) @MaxLength(200) q!: string;
  /** Producto que se está editando. */
  @IsOptional() @IsUUID() productoId?: string;
}

class MedicinePackDto {
  @IsString() @Matches(/^\d{8,14}$/) baseBarcode!: string;
  @IsInt() @Min(2) @Max(1000) factor!: number;
}

class MedicineReferenceQueryDto {
  @IsString()
  @MinLength(2)
  q!: string;

  @IsOptional()
  // "preciosderemedios" ya no se ofrece: la puede pedir una web anterior.
  @IsIn(["official", "preciosderemedios", "feb"])
  source?: "official" | "preciosderemedios" | "feb";
}

@Controller("organizations/:organizationId/catalog/medicine-references")
@UseGuards(JwtAccessGuard)
@RequiereModulo("BASE_PVP")
export class MedicineReferenceController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly references: MedicineReferenceService,
    private readonly alfabeta: AlfaBetaService,
    private readonly externalCatalog: ExternalCatalogService,
    private readonly medicineCatalog: MedicineCatalogService,
    private readonly monografias: MonografiasService,
    private readonly listas: ListasPreciosService,
  ) {}

  @Get("barcode/:code")
  @Header("Cache-Control", "no-store")
  async barcode(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId") organizationId: string,
    @Param("code") code: string,
  ) {
    await this.catalog.assertPermission(
      request.auth!.sub,
      organizationId,
      "CATALOG_MANAGE",
    );
    // Primero la base propia. Una coincidencia única se vincula sola.
    const catalogMatches = await this.medicineCatalog.byBarcode(code);
    if (catalogMatches.length === 1) {
      // Foto de una tienda para el alta (SISTEMA-122); sin ella sigue igual.
      const foto = await this.fotoDeTienda(
        organizationId,
        catalogMatches[0]!.barcode,
      );
      if (foto) catalogMatches[0] = { ...catalogMatches[0]!, foto };
    }
    if (catalogMatches.length)
      return {
        matches: catalogMatches,
        retailMatches: [],
        automaticSelection: catalogMatches.length === 1,
        officialUnavailable: false,
      };
    let matches: Awaited<ReturnType<MedicineReferenceService["byBarcode"]>> =
      [];
    let officialUnavailable = false;
    try {
      matches = await this.references.byBarcode(code);
    } catch {
      officialUnavailable = true;
    }
    if (matches.length)
      return {
        matches,
        retailMatches: [],
        automaticSelection: matches.length === 1,
        officialUnavailable,
      };
    let retailMatches: Awaited<
      ReturnType<ExternalCatalogService["medicineFallback"]>
    > = [];
    try {
      retailMatches = await this.externalCatalog.medicineFallback(
        code,
        organizationId,
      );
    } catch {
      if (officialUnavailable)
        throw new ServiceUnavailableException(
          "No se pudo consultar ninguna fuente de medicamentos.",
        );
    }
    return {
      matches,
      retailMatches,
      automaticSelection: false,
      officialUnavailable,
    };
  }

  private async fotoDeTienda(
    organizationId: string,
    barcode: string,
  ): Promise<string | undefined> {
    try {
      const gtin14 = canonicalGtin(barcode);
      const elegida = elegirFoto(
        { id: "", organizationId, gtins: [gtin14] },
        await this.externalCatalog.fotosDeMedicamentos(organizationId, [
          gtin14,
        ]),
      );
      return elegida
        ? `data:image/jpeg;base64,${elegida.content.toString("base64")}`
        : undefined;
    } catch {
      return undefined;
    }
  }

  // Toda la base para buscar sin conexión en la PC (SISTEMA-69).
  @Get("base-local")
  @Header("Cache-Control", "no-store")
  async baseLocal(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId") organizationId: string,
    @Query() query: BaseLocalQueryDto,
  ) {
    await this.catalog.assertPermission(
      request.auth!.sub,
      organizationId,
      "CATALOG_READ",
    );
    return this.medicineCatalog.baseLocal(query.version);
  }

  @Get("packs")
  async packs(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId") organizationId: string,
    @Query() query: MedicinePackQueryDto,
  ) {
    await this.catalog.assertPermission(
      request.auth!.sub,
      organizationId,
      "CATALOG_READ",
    );
    return this.medicineCatalog.packs(query.codes?.split(","));
  }

  @Put("packs/:barcode")
  async savePack(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId") organizationId: string,
    @Param("barcode") barcode: string,
    @Body() body: MedicinePackDto,
  ) {
    await this.catalog.assertPermission(
      request.auth!.sub,
      organizationId,
      "CATALOG_MANAGE",
    );
    if (!/^\d{8,14}$/.test(barcode))
      throw new BadRequestException("Revisá el código del exhibidor.");
    return this.medicineCatalog.savePack(request.auth!.sub, organizationId, {
      barcode,
      baseBarcode: body.baseBarcode,
      factor: body.factor,
    });
  }

  /** Si el nombre dice que es un medicamento, qué droga, dosis y forma (SISTEMA-221). */
  @Get("por-nombre")
  async porNombre(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId") organizationId: string,
    @Query() query: PorNombreQueryDto,
  ) {
    return {
      medicamento: await this.catalog.medicamentoPorNombre(
        request.auth!.sub,
        organizationId,
        query.q,
        query.productoId,
      ),
    };
  }

  // Acción terapéutica y vía del padrón oficial (SISTEMA-108).
  @Get("ficha")
  async ficha(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId") organizationId: string,
    @Query() query: FichaTerapeuticaQueryDto,
  ) {
    await this.catalog.assertPermission(
      request.auth!.sub,
      organizationId,
      "CATALOG_READ",
    );
    const codigos = query.codigos ? query.codigos.split(",") : [];
    // La ficha publicada de la marca (SISTEMA-123) manda sobre la guía por
    // principio activo, que queda para lo que no tiene ficha.
    const publicada = await this.monografias.deProducto(codigos, query.q);
    const monografia = publicada
      ? { ...publicada, via: viaDeFicha(publicada.dosage) ?? "" }
      : null;
    // Primero la guía guardada por principio activo; el padrón en vivo queda
    // para lo que no se pudo vincular.
    const producto = { forma: query.forma, presentacion: query.presentacion };
    const guia = await this.medicineCatalog.guiaDe(
      query.principioActivo,
      codigos,
      query.q,
      producto,
    );
    if (guia || monografia) return { guia, ficha: null, monografia };
    // Cargado sólo con el nombre, desde una factura (SISTEMA-221).
    const leido = query.principioActivo?.trim()
      ? null
      : await this.catalog.leerNombre(query.q);
    if (leido?.activeIngredient) {
      const guiaDelNombre = await this.medicineCatalog.guiaDe(
        leido.activeIngredient,
        [],
        query.q,
        {
          forma: query.forma || leido.pharmaceuticalForm || undefined,
          presentacion: query.presentacion,
        },
      );
      if (guiaDelNombre)
        return { guia: guiaDelNombre, ficha: null, monografia: null };
    }
    const ficha = await this.references.fichaTerapeutica(query.q, codigos);
    const guiaPadron = ficha
      ? await this.medicineCatalog.guiaDe(ficha.principioActivo, [], "", {
          forma: ficha.formaFarmaceutica || query.forma,
          presentacion: ficha.presentacion || query.presentacion,
        })
      : null;
    return { guia: guiaPadron, ficha, monografia: null };
  }

  @Get("alfabeta")
  async searchAlfaBeta(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId") organizationId: string,
    @Query() query: AlfaBetaQueryDto,
  ) {
    await this.catalog.assertPermission(
      request.auth!.sub,
      organizationId,
      "CATALOG_READ",
    );
    return this.alfabeta.search(query.q);
  }

  @Get("alfabeta/:id")
  async alfaBetaDetail(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId") organizationId: string,
    @Param("id") id: string,
  ) {
    await this.catalog.assertPermission(
      request.auth!.sub,
      organizationId,
      "CATALOG_READ",
    );
    return this.medicineCatalog.conFichaDeLaBase(
      await this.alfabeta.detail(id),
    );
  }

  @Get()
  async search(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId") organizationId: string,
    @Query() query: MedicineReferenceQueryDto,
  ) {
    await this.catalog.assertPermission(
      request.auth!.sub,
      organizationId,
      "CATALOG_MANAGE",
    );
    const source = query.source ?? "official";
    if (source === "feb")
      return this.medicineCatalog.buscarEnFeb(
        query.q,
        await this.listas.paraBuscarEnFeb(),
      );
    // La base propia incluye fichas de ambas fuentes y se actualiza con el cron.
    // La consulta externa queda para nombres que todavía no ingresaron.
    if (source === "official" || source === "preciosderemedios") {
      const found = await this.medicineCatalog.search(query.q);
      if (found.length) return found;
    }
    return this.references.search(query.q, source);
  }
}
