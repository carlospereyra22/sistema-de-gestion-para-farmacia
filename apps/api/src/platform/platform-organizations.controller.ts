import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  MODULOS_DE_GESTION,
  RUBROS,
  type ModuloDeGestion,
  type Rubro,
} from "@gestion/contracts";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { PlatformAdminGuard } from "./platform-admin.guard";
import {
  PlatformBillingService,
  type OrganizationStatusAction,
} from "./platform-billing.service";
import { PlatformOrganizationsService } from "./platform-organizations.service";

const CODIGOS_DE_RUBRO = RUBROS.map(({ codigo }) => codigo);
const MINOR = /^\d{1,14}$/;
const CIVIL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Usuario que se crea junto con la farmacia (SISTEMA-152). */
class AltaUserDto {
  @IsEmail() @MaxLength(200) email!: string;
  @IsOptional() @IsString() @MaxLength(120) displayName?: string;
  @IsIn(["ADMIN", "EMPLEADO"]) roleCode!: string;
}

class NewOrganizationDto {
  @IsString() @MinLength(2) @MaxLength(200) organizationName!: string;
  @IsString() @MinLength(2) @MaxLength(200) branchName!: string;
  @IsEmail() @MaxLength(200) ownerEmail!: string;
  @Type(() => Number) @IsInt() @Min(0) @Max(90) trialDays!: number;
  @IsOptional() @IsString() @MaxLength(120) contactName?: string;
  @IsOptional() @IsString() @MaxLength(60) contactPhone?: string;
  /** Alta paso a paso (SISTEMA-152): plan, sucursales, usuarios y promoción. */
  @IsOptional() @IsUUID() planId?: string;
  @IsOptional() @IsString() @MaxLength(120) ownerName?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MinLength(2, { each: true })
  @MaxLength(120, { each: true })
  extraBranchNames?: string[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => AltaUserDto)
  users?: AltaUserDto[];
  /** Usuarios contratados de más; el dueño los crea después desde Administración. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  extraUsers?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  discountPercent?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(12)
  discountedCharges?: number;
  /** Rubro (SISTEMA-178); sin indicar, farmacia como siempre. */
  @IsOptional() @IsIn(CODIGOS_DE_RUBRO) rubro?: Rubro;
  /** El dueño ya tiene cuenta y suma esta empresa (SISTEMA-178). */
  @IsOptional() @IsBoolean() usarCuentaExistente?: boolean;
}

class CuentaQuery {
  @IsEmail() @MaxLength(200) correo!: string;
}

/** Rubro y módulos de la gestión (SISTEMA-178); un módulo por vez. */
class GestionDto {
  @IsOptional() @IsIn(CODIGOS_DE_RUBRO) rubro?: Rubro;
  @IsOptional() @IsIn(MODULOS_DE_GESTION) modulo?: ModuloDeGestion;
  @IsOptional() @IsBoolean() prendido?: boolean;
}

class NewUserDto {
  @IsEmail() @MaxLength(200) email!: string;
  @IsOptional() @IsString() @MaxLength(120) displayName?: string;
  @IsString() @MaxLength(32) roleCode!: string;
  /** Con el cupo lleno, contrata un usuario extra (SISTEMA-152). */
  @IsOptional() @IsBoolean() expandQuota?: boolean;
  /** Sucursales a las que entra; sin indicar, todas (SISTEMA-152). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID("all", { each: true })
  branchIds?: string[];
  /** El correo ya tiene cuenta: suma esta empresa (SISTEMA-178). */
  @IsOptional() @IsBoolean() usarCuentaExistente?: boolean;
}

class NewBranchDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  /** Con el cupo lleno, contrata una sucursal más (SISTEMA-152). */
  @IsOptional() @IsBoolean() expandQuota?: boolean;
}

class SubscriptionDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(1000) extraUsers!: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(1000) extraBranches!: number;
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Matches(MINOR)
  agreedPriceMinor!: string | null;
  /** Cambio de plan (SISTEMA-152). */
  @IsOptional() @IsUUID() planId?: string;
  @IsOptional() @IsString() @MaxLength(120) contactName?: string;
  @IsOptional() @IsString() @MaxLength(60) contactPhone?: string;
  @IsOptional() @IsString() @MaxLength(200) contactEmail?: string;
}

class PaymentDto {
  @IsUUID() operationId!: string;
  @IsString() @Matches(MINOR) amountMinor!: string;
  @Matches(CIVIL_DATE) @IsDateString({ strict: true }) paidOn!: string;
  @IsIn(["TRANSFER", "CASH", "CHECK", "OTHER"]) method!: string;
  @IsOptional() @IsString() @MaxLength(160) reference?: string;
}

class ReasonDto {
  @IsString() @MinLength(3) @MaxLength(300) @Matches(/\S/) reason!: string;
}

class ExtensionDto extends ReasonDto {
  @ValidateIf((_, value) => value !== null)
  @Matches(CIVIL_DATE)
  @IsDateString({ strict: true })
  until!: string | null;
}

class StatusDto extends ReasonDto {
  @IsIn(["SUSPEND", "CANCEL", "REACTIVATE"])
  action!: OrganizationStatusAction;
}

class PlanPricesDto {
  @IsString() @Matches(MINOR) baseMinor!: string;
  @IsString() @Matches(MINOR) extraUserMinor!: string;
  @IsString() @Matches(MINOR) extraBranchMinor!: string;
  /** Planes Farmatec (SISTEMA-152): 2ª sucursal (null = igual que las demás). */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Matches(MINOR)
  secondBranchMinor?: string | null;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  includedUsers?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  usersPerExtraBranch?: number;
}

/** Promoción de alta (SISTEMA-152). */
class PromocionDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(90) trialDays!: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(100) discountPercent!: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(12) discountedCharges!: number;
}

/** Paleta de 10 colores (SISTEMA-124); null vuelve a los colores de siempre. */
class PaletaDto {
  @IsOptional() @IsObject() paleta!: Record<string, string> | null;
}

class ModulesDto {
  @IsOptional() @IsBoolean() catalogEnabled?: boolean;
  @IsOptional() @IsBoolean() preventaEnabled?: boolean;
  /** Puntos de clientes (SISTEMA-129). */
  @IsOptional() @IsBoolean() pointsEnabled?: boolean;
  /** Juegos del catálogo (SISTEMA-133). */
  @IsOptional() @IsBoolean() juegosEnabled?: boolean;
  /** IA del chat del catálogo y del asistente de la gestión (DRO-46). */
  @IsOptional() @IsBoolean() iaCatalogoEnabled?: boolean;
  @IsOptional() @IsBoolean() iaGestionEnabled?: boolean;
  /** Cobro con Mercado Pago en Ventas (SISTEMA-136). */
  @IsOptional() @IsBoolean() mercadoPagoEnabled?: boolean;
  /** Cobro con MODO y con Payway en la tienda online (SISTEMA-225). */
  @IsOptional() @IsBoolean() modoEnabled?: boolean;
  @IsOptional() @IsBoolean() paywayEnabled?: boolean;
}

@Controller("platform")
@UseGuards(PlatformAdminGuard)
export class PlatformOrganizationsController {
  constructor(
    private readonly organizations: PlatformOrganizationsService,
    private readonly billing: PlatformBillingService,
  ) {}

  @Get("organizations")
  list() {
    return this.organizations.list();
  }

  @Post("organizations")
  create(
    @Req() request: AuthenticatedRequest,
    @Body() body: NewOrganizationDto,
  ) {
    return this.organizations.create(request.auth!.sub, body);
  }

  @Get("organizations/:id")
  detail(@Param("id", ParseUUIDPipe) id: string) {
    return this.organizations.detail(id);
  }

  @Post("organizations/:id/users")
  addUser(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: NewUserDto,
  ) {
    return this.organizations.addUser(request.auth!.sub, id, body);
  }

  @Post("organizations/:id/branches")
  addBranch(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: NewBranchDto,
  ) {
    return this.organizations.addBranch(request.auth!.sub, id, body);
  }

  @Post("organizations/:id/users/:userId/reset-password")
  @HttpCode(200)
  resetPassword(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("userId", ParseUUIDPipe) userId: string,
  ) {
    return this.organizations.resetPassword(request.auth!.sub, id, userId);
  }

  @Patch("organizations/:id/subscription")
  updateSubscription(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: SubscriptionDto,
  ) {
    return this.organizations.updateSubscription(request.auth!.sub, id, body);
  }

  /** Módulos aparte del abono: catálogo online (SISTEMA-107) y preventa (SISTEMA-108). */
  @Patch("organizations/:id/modules")
  updateModules(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: ModulesDto,
  ) {
    return this.organizations.updateModules(request.auth!.sub, id, body);
  }

  /** De quién es un correo, para sumarle una empresa (SISTEMA-178). */
  @Get("cuentas")
  cuenta(@Query() query: CuentaQuery) {
    return this.organizations.cuenta(query.correo);
  }

  @Patch("organizations/:id/gestion")
  updateGestion(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: GestionDto,
  ) {
    return this.organizations.updateGestion(request.auth!.sub, id, body);
  }

  /** Colores de la farmacia (SISTEMA-124): gestión, catálogo, celular y documentos. */
  @Put("organizations/:id/paleta")
  updatePaleta(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: PaletaDto,
  ) {
    return this.organizations.updatePaleta(
      request.auth!.sub,
      id,
      body.paleta ?? null,
    );
  }

  @Get("payments")
  recentPayments() {
    return this.billing.recentPayments();
  }

  @Post("organizations/:id/payments")
  registerPayment(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: PaymentDto,
  ) {
    return this.billing.registerPayment(request.auth!.sub, id, body);
  }

  @Post("organizations/:id/payments/:paymentId/void")
  @HttpCode(200)
  voidPayment(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("paymentId", ParseUUIDPipe) paymentId: string,
    @Body() body: ReasonDto,
  ) {
    return this.billing.voidPayment(
      request.auth!.sub,
      id,
      paymentId,
      body.reason,
    );
  }

  @Post("organizations/:id/charges/:chargeId/waive")
  @HttpCode(200)
  waiveCharge(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("chargeId", ParseUUIDPipe) chargeId: string,
    @Body() body: ReasonDto,
  ) {
    return this.billing.waiveCharge(
      request.auth!.sub,
      id,
      chargeId,
      body.reason,
    );
  }

  @Post("organizations/:id/extension")
  @HttpCode(200)
  extend(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: ExtensionDto,
  ) {
    return this.billing.extend(request.auth!.sub, id, body);
  }

  /** Suspender, dar de baja o reactivar una farmacia, con motivo (SISTEMA-89). */
  @Post("organizations/:id/status")
  @HttpCode(200)
  changeStatus(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: StatusDto,
  ) {
    return this.billing.changeStatus(request.auth!.sub, id, body);
  }

  @Get("plans")
  plans() {
    return this.organizations.plans();
  }

  @Get("promocion")
  promocion() {
    return this.organizations.promocion();
  }

  @Put("promocion")
  updatePromocion(
    @Req() request: AuthenticatedRequest,
    @Body() body: PromocionDto,
  ) {
    return this.organizations.updatePromocion(request.auth!.sub, body);
  }

  @Patch("plans/:id")
  updatePlan(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: PlanPricesDto,
  ) {
    return this.organizations.updatePlan(request.auth!.sub, id, body);
  }
}
