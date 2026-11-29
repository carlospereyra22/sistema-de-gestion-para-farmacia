import { ServiceUnavailableException } from "@nestjs/common";

import type { CredentialVault } from "../fiscal/credential-vault";
import type { PrismaService } from "../prisma/prisma.service";
import {
  PlatformIdentityService,
  SIN_BOVEDA,
} from "./platform-identity.service";
import type { PlatformTokenService } from "./platform-token.service";

describe("código del superadmin sin bóveda (SISTEMA-124)", () => {
  it("avisa qué falta en lugar de un error genérico, y no guarda nada", async () => {
    const update = jest.fn();
    const prisma = {
      platformAdmin: {
        findUniqueOrThrow: jest
          .fn()
          .mockResolvedValue({ totpConfirmedAt: null }),
        update,
      },
    } as unknown as PrismaService;
    const vault = {
      provider: () => "UNAVAILABLE",
      seal: jest.fn(),
    } as unknown as CredentialVault;
    const servicio = new PlatformIdentityService(
      prisma,
      vault,
      {} as PlatformTokenService,
    );
    await expect(servicio.enroll("u1", "a@b.c")).rejects.toThrow(
      new ServiceUnavailableException(SIN_BOVEDA),
    );
    expect(update).not.toHaveBeenCalled();
  });
});
