import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Type } from "class-transformer";
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from "class-validator";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { RequiereModulo } from "../organizations/modulos";
import {
  ACCESOS_CONTADOR,
  CODIGO_VALIDO,
  type AccesoContador,
} from "./contador-reglas";
import { ContadorService } from "./contador.service";

export class InvitarContadorDto {
  @IsIn(ACCESOS_CONTADOR) acceso!: AccesoContador;
  /** Si además de Contabilidad ve Tesorería (SISTEMA-160); sin decir, sí. */
  @IsOptional() @IsBoolean() conTesoreria?: boolean;
}

/** null le quita el acceso. */
export class AccesoContadorDto {
  @ValidateIf((dto: AccesoContadorDto) => dto.acceso !== null)
  @IsIn(ACCESOS_CONTADOR)
  acceso!: AccesoContador | null;
  /** Sin decir, queda como estaba (SISTEMA-160). */
  @IsOptional() @IsBoolean() conTesoreria?: boolean;
}

export class AceptarInvitacionDto {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(1) @MaxLength(200) password!: string;
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Matches(/^[^\p{Cc}]*$/u)
  @Type(() => String)
  nombre?: string;
}

const codigoValido = (codigo: string) => {
  if (!CODIGO_VALIDO.test(codigo))
    throw new BadRequestException(
      "El link está incompleto. Copialo entero o pedile uno nuevo a la empresa.",
    );
  return codigo;
};

/** El dueño invita al contador y decide si sólo ve o también modifica. */
@UseGuards(JwtAccessGuard)
@Controller("organizations/:organizationId/finanzas/contadores")
export class ContadorController {
  constructor(private readonly contador: ContadorService) {}

  @Get() listar(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.contador.listar(req.auth!.sub, org);
  }

  @RequiereModulo("FINANZAS")
  @Post("invitaciones")
  invitar(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: InvitarContadorDto,
  ) {
    return this.contador.invitar(
      req.auth!.sub,
      org,
      body.acceso,
      body.conTesoreria,
    );
  }

  @Post("invitaciones/:invitacionId/anular") anular(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("invitacionId", ParseUUIDPipe) invitacionId: string,
  ) {
    return this.contador.anularInvitacion(req.auth!.sub, org, invitacionId);
  }

  @Patch(":userId") cambiarAcceso(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body() body: AccesoContadorDto,
  ) {
    return this.contador.cambiarAcceso(
      req.auth!.sub,
      org,
      userId,
      body.acceso,
      body.conTesoreria,
    );
  }

  /** Lo saca de la lista: borra su acceso a la farmacia, no su historial. */
  @Delete(":userId") quitar(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("userId", ParseUUIDPipe) userId: string,
  ) {
    return this.contador.quitar(req.auth!.sub, org, userId);
  }
}

/** Lo que abre el contador con el link: sin sesión. */
@Controller("invitaciones-contador")
export class InvitacionContadorController {
  constructor(private readonly contador: ContadorService) {}

  @Get(":codigo") ver(@Param("codigo") codigo: string) {
    return this.contador.verInvitacion(codigoValido(codigo));
  }

  @Post(":codigo/aceptar") aceptar(
    @Param("codigo") codigo: string,
    @Body() body: AceptarInvitacionDto,
  ) {
    return this.contador.aceptar(codigoValido(codigo), body);
  }
}
