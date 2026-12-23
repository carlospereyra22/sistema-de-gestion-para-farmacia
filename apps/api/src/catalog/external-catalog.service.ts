import {
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma, PrismaClient } from "@prisma/client";
import { CONECTADAS_A_LA_BASE } from "../organizations/modulos";
import { PrismaService } from "../prisma/prisma.service";
import { canonicalGtin } from "./external-gtin";
import type { CategoryEvidence } from "./category-classification";
import {
  externalCatalogUrl,
  hostCatalogoPermitido,
} from "./external-catalog-url";
import {
  ambienteAportes,
  fichaDeAporte,
  type FilaAporte,
} from "./aportes-farmacia";
import {
  retailerMedicineMatches,
  type RetailMedicineRow,
} from "./retail-medicine-fallback";
import type { FotoMedicamento } from "./fotos-medicamentos";
type Candidate = {
  code: string;
  gtin14: string;
  name: string;
  brand: string;
  category: string;
  presentation: string;
  source: string;
  source_ref: string;
  license: string;
  verification: string;
  scope_group: string;
  subcategory?: string;
  category_path?: string[];
  source_category_paths?: string[][];
  source_subcategory?: string;
  isMedication?: boolean | null;
  type_review_reason?: string;
  attribute_sources?: Record<string, { source: string; source_ref: string }>;
  argentina_evidence: string;
  fingerprint: string;
  review_reason?: string;
  source_review_reason?: string;
  evidence_count: number;
  sources: string[];
  image?: {
    data_url: string;
    url: string;
    source: string;
    source_ref: string;
    license: string;
    sha256: string;
  };
};

/**
 * Empresas sumadas a mano, separadas por coma: además de las farmacias y
 * pañaleras, que se conectan solas (SISTEMA-194).
 */
export const catalogAuthorized = (organizationId: string, configured = "") =>
  !!organizationId &&
  configured
    .split(",")
    .map((id) => id.trim())
    .includes(organizationId);

@Injectable()
export class ExternalCatalogService implements OnModuleDestroy {
  private client?: PrismaClient;
  constructor(private readonly prisma: PrismaService) {}

  /** Si este ambiente tiene prendida la base externa. */
  habilitado(): boolean {
    return process.env.NODE_ENV === "production"
      ? process.env.EXTERNAL_CATALOG_ENABLED === "true"
      : process.env.EXTERNAL_CATALOG_PREVIEW === "true";
  }

  private async autorizada(organizationId: string): Promise<boolean> {
    if (!organizationId) return false;
    if (
      catalogAuthorized(
        organizationId,
        process.env.EXTERNAL_CATALOG_ORGANIZATION_ID,
      )
    )
      return true;
    return (
      (await this.prisma.organization.count({
        where: { id: organizationId, ...CONECTADAS_A_LA_BASE },
      })) > 0
    );
  }

  private async connection(organizationId: string): Promise<PrismaClient> {
    if (!this.habilitado() || !(await this.autorizada(organizationId)))
      throw new NotFoundException("Catálogo externo desactivado.");
    const raw = externalCatalogUrl(
      process.env.EXTERNAL_CATALOG_DATABASE_URL,
      process.env.DATABASE_URL,
    );
    if (!raw)
      throw new ServiceUnavailableException("Catálogo externo no configurado.");
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      throw new ServiceUnavailableException(
        "Configuración de catálogo externo inválida.",
      );
    }
    if (
      !["postgresql:", "postgres:"].includes(url.protocol) ||
      !hostCatalogoPermitido(url.hostname) ||
      url.pathname !== "/catalogo_juncos_external"
    )
      throw new ServiceUnavailableException(
        "La vista previa requiere la base independiente local.",
      );
    this.client ??= new PrismaClient({ datasources: { db: { url: raw } } });
    return this.client;
  }

  async lookup(code: string, organizationId = "") {
    const gtin14 = canonicalGtin(code);
    const client = await this.connection(organizationId);
    try {
      const groups = await client.$transaction(
        async (tx) => {
          await tx.$executeRaw`SET TRANSACTION READ ONLY`;
          await tx.$executeRaw`SET LOCAL statement_timeout = '3000ms'`;
          const reference = await tx.$queryRaw<{ payload: Candidate }[]>(
            Prisma.sql`SELECT payload FROM reference_catalog.product WHERE eligible AND gtin14=CAST(${gtin14} AS char(14))`,
          );
          const beauty = await tx.$queryRaw<{ payload: Candidate }[]>(
            Prisma.sql`SELECT payload FROM beauty_odbl.product WHERE eligible AND gtin14=CAST(${gtin14} AS char(14))`,
          );
          return { reference, beauty };
        },
        { timeout: 5000 },
      );
      // Las tiendas tienen prioridad: un aporte de farmacia sólo se ofrece
      // cuando ninguna fuente publicada tiene el código (SISTEMA-112).
      const aportes =
        groups.reference.length + groups.beauty.length
          ? []
          : await this.aportes(client, gtin14, organizationId);
      return {
        code,
        gtin14,
        matched:
          groups.reference.length + groups.beauty.length + aportes.length > 0,
        requiresReview: true,
        automaticSelection: false,
        physicallyVerified: false,
        reference: [
          ...groups.reference.map((r) => r.payload),
          ...(aportes as Candidate[]),
        ],
        openBeauty: {
          attribution: "Open Beauty Facts contributors",
          license: "ODbL-1.0",
          licenseUrl: "https://opendatacommons.org/licenses/odbl/1-0/",
          candidates: groups.beauty.map((r) => r.payload),
        },
        truncated: false,
        notice:
          "Candidatos por código exacto. Cotejar nombre, marca y presentación contra el envase. No modifica productos, precios ni stock.",
      };
    } catch {
      throw new ServiceUnavailableException(
        "No se pudo consultar el catálogo externo. La carga manual sigue disponible.",
      );
    }
  }

  /**
   * Aportes de otras farmacias del mismo ambiente. Si la tabla no existe o no
   * hay permiso, se sigue sin aportes: nunca deja sin catálogo a la farmacia.
   */
  private async aportes(
    client: PrismaClient,
    gtin14: string,
    organizationId: string,
  ) {
    const ambiente = ambienteAportes(process.env.CATALOG_APORTES_AMBIENTE);
    if (!ambiente) return [];
    try {
      const filas = await client.$transaction(
        async (tx) => {
          await tx.$executeRaw`SET TRANSACTION READ ONLY`;
          await tx.$executeRaw`SET LOCAL statement_timeout = '2000ms'`;
          return tx.$queryRaw<FilaAporte[]>(
            Prisma.sql`SELECT gtin14, nombre, marca, presentacion, categoria_ruta, foto, foto_sha256, actualizado
              FROM aporte_farmacia.producto
              WHERE ambiente=${ambiente} AND gtin14=CAST(${gtin14} AS char(14)) AND vigente
                AND organization_id <> CAST(${organizationId} AS uuid)
              ORDER BY actualizado DESC LIMIT 3`,
          );
        },
        { timeout: 4000 },
      );
      return filas.map(fichaDeAporte);
    } catch {
      return [];
    }
  }

  async medicineFallback(code: string, organizationId: string) {
    const gtin14 = canonicalGtin(code);
    const rows = await (
      await this.connection(organizationId)
    ).$transaction(
      async (tx) => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        await tx.$executeRaw`SET LOCAL statement_timeout = '3000ms'`;
        return tx.$queryRaw<RetailMedicineRow[]>(
          Prisma.sql`SELECT source, payload FROM reference_catalog.medicine_fallback WHERE gtin14=CAST(${gtin14} AS char(14)) ORDER BY observed_at DESC LIMIT 30`,
        );
      },
      { timeout: 5000 },
    );
    return retailerMedicineMatches(code, rows);
  }

  /**
   * Fotos de tiendas argentinas por código exacto, para medicamentos de la base
   * (SISTEMA-122). Sólo lee la vista `medicine_photo`.
   */
  async fotosDeMedicamentos(
    organizationId: string,
    gtins: string[],
  ): Promise<FotoMedicamento[]> {
    const codigos = [...new Set(gtins.map((gtin) => canonicalGtin(gtin)))];
    if (!codigos.length) return [];
    return (await this.connection(organizationId)).$transaction(
      async (tx) => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        await tx.$executeRaw`SET LOCAL statement_timeout = '5000ms'`;
        return tx.$queryRaw<FotoMedicamento[]>(
          Prisma.sql`SELECT gtin14::text AS gtin14, source, source_ref AS "sourceRef", sha256::text AS sha256, foto, prioridad
            FROM reference_catalog.medicine_photo WHERE gtin14 = ANY(CAST(${codigos} AS char(14)[]))`,
        );
      },
      { timeout: 10_000 },
    );
  }

  async categoryEvidence(
    code: string,
    organizationId: string,
    source: string,
    fingerprint: string,
  ): Promise<CategoryEvidence[]> {
    const gtin = canonicalGtin(code);
    const table =
      source === "openbeauty"
        ? Prisma.raw("beauty_odbl.product")
        : Prisma.raw("reference_catalog.product");
    return (await this.connection(organizationId)).$transaction(
      async (tx) => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`;
        await tx.$executeRaw`SET LOCAL statement_timeout = '3000ms'`;
        const rows = await tx.$queryRaw<
          {
            evidence: (CategoryEvidence & { gtin14: string; source: string })[];
          }[]
        >(
          Prisma.sql`SELECT evidence FROM ${table} WHERE eligible AND gtin14=CAST(${gtin} AS char(14)) AND payload->>'source'=${source} AND payload->>'fingerprint'=${fingerprint}`,
        );
        return (rows[0]?.evidence ?? []).filter(
          (row) =>
            row.gtin14 === gtin &&
            (row.source === "openbeauty") === (source === "openbeauty"),
        );
      },
      { timeout: 5000 },
    );
  }

  async onModuleDestroy() {
    await this.client?.$disconnect();
  }
}
