import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { DatosDeAtencion, TipoDeAtencion } from "@gestion/contracts";

import type { EnvironmentService } from "../src/config/environment.service";
import { MascotasService } from "../src/mascotas/mascotas.service";
import { comoDia, comoFecha, sumarDias } from "../src/mascotas/reglas";
import { TurnosService } from "../src/mascotas/turnos.service";
import { fechaArgentina } from "../src/parties/ficha-cliente";
import { PrismaService } from "../src/prisma/prisma.service";

const HOY = fechaArgentina(new Date());
const dentroDe = (dias: number) => sumarDias(HOY, dias);

// SISTEMA-202: mascotas, historia clínica y próximas fechas contra la base real.
describe("mascotas de una veterinaria (esquema aislado)", () => {
  let db: PrismaService, mascotas: MascotasService, turnos: TurnosService;
  const schema = `mascotas_${randomUUID().replaceAll("-", "")}`;

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL!);
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) ||
      url.pathname !== "/gestion_dev"
    )
      throw new Error("Local test DB only");
    url.searchParams.set("schema", schema);
    const result = spawnSync(
      process.execPath,
      [require.resolve("prisma/build/index.js"), "migrate", "deploy"],
      {
        env: { ...process.env, DATABASE_URL: url.toString() },
        timeout: 90_000,
        stdio: "pipe",
      },
    );
    if (result.status !== 0) throw new Error("No se pudo preparar el esquema");
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
    mascotas = new MascotasService(db);
    turnos = new TurnosService(db);
  }, 100_000);

  afterAll(async () => {
    if (db && /^mascotas_[a-f0-9]{32}$/.test(schema))
      await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await db?.$disconnect();
  });

  async function usuario(organizationId: string, permisos: string[]) {
    const user = await db.user.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "x" },
    });
    // Los permisos base los crea el seed, no las migraciones.
    for (const code of permisos)
      await db.permission.upsert({
        where: { code },
        update: {},
        create: { code, description: code },
      });
    const role = await db.role.create({
      data: {
        organizationId,
        name: randomUUID(),
        code: randomUUID(),
        permissions: {
          create: (
            await db.permission.findMany({ where: { code: { in: permisos } } })
          ).map((p) => ({ permissionId: p.id })),
        },
      },
    });
    await db.userOrganization.create({
      data: {
        userId: user.id,
        organizationId,
        displayName: "Dra. Gómez",
        roles: { create: { roleId: role.id } },
      },
    });
    return user.id;
  }

  async function veterinaria() {
    const org = await db.organization.create({
      data: { name: "Vet Sur", rubro: "VETERINARIA" },
    });
    const vet = await usuario(org.id, ["PARTY_READ", "PARTY_MANAGE"]);
    const cliente = await db.customer.create({
      data: {
        organizationId: org.id,
        name: "Pérez, Rosa",
        billingPhone: "+54 9 376 4123456",
      },
    });
    return { org: org.id, vet, cliente: cliente.id };
  }
  type Vet = Awaited<ReturnType<typeof veterinaria>>;

  const crear = async (v: Vet, name = "Luna", id: string = randomUUID()) =>
    (
      await mascotas.crear(v.vet, v.org, {
        id,
        customerId: v.cliente,
        name,
        especie: "PERRO",
        raza: "Caniche",
      })
    ).id;

  const datos = (
    tipo: TipoDeAtencion,
    titulo: string,
    fecha: string,
    proximaFecha: string | null = null,
  ): DatosDeAtencion => ({
    tipo,
    titulo,
    fecha,
    proximaFecha,
    detalle: null,
    indicaciones: null,
    pesoGramos: null,
    temperaturaDecimas: null,
    lote: null,
    profesional: null,
  });
  const atender = async (
    v: Vet,
    mascota: string,
    ...que: Parameters<typeof datos>
  ) =>
    (
      await mascotas.atender(v.vet, v.org, mascota, {
        id: randomUUID(),
        ...datos(...que),
      })
    ).id;

  it("carga, busca sin acentos y no repite al reintentar", async () => {
    const v = await veterinaria();
    const id = randomUUID();
    // Dos envíos a la vez (doble clic o reintento): queda una sola.
    await Promise.all([crear(v, "Simón", id), crear(v, "Simón", id)]);
    await crear(v, "Luna");
    const buscar = async (buscarTexto: string) =>
      (await mascotas.lista(v.vet, v.org, { buscar: buscarTexto })).items.map(
        (m) => m.name,
      );
    expect(await buscar("")).toEqual(["Luna", "Simón"]);
    expect(await buscar("simon perez")).toEqual(["Simón"]);
    expect(await buscar("caniche")).toHaveLength(2);
    expect(await buscar("%")).toEqual([]);
    expect(
      await db.auditLog.count({
        where: { organizationId: v.org, action: "MASCOTA_CREATED" },
      }),
    ).toBe(2);
  });

  it("nadie ve ni toca las mascotas de otra empresa", async () => {
    const una = await veterinaria();
    const otra = await veterinaria();
    const luna = await crear(una);
    const vacuna = await atender(una, luna, "VACUNA", "Antirrábica", HOY);
    await expect(mascotas.ficha(otra.vet, otra.org, luna)).rejects.toThrow(
      "no está",
    );
    await expect(mascotas.ficha(otra.vet, una.org, luna)).rejects.toThrow(
      "No tenés acceso",
    );
    await expect(
      atender(otra, luna, "VACUNA", "Antirrábica", HOY),
    ).rejects.toThrow("no está");
    await expect(
      mascotas.anular(otra.vet, otra.org, luna, vacuna, "error"),
    ).rejects.toThrow("no está");
    // Tampoco con un cliente ajeno, ni reusando un id que ya es de otra.
    await expect(
      crear({ ...una, cliente: otra.cliente }, "Intrusa"),
    ).rejects.toThrow("Cliente no disponible");
    await expect(crear(otra, "Luna", luna)).rejects.toThrow();
    expect((await mascotas.lista(otra.vet, otra.org, {})).total).toBe(0);
    // La base tampoco lo deja.
    await expect(
      db.mascotaAtencion.update({
        where: { id: vacuna },
        data: { organizationId: otra.org },
      }),
    ).rejects.toThrow();
  });

  it("sin permiso de cambiar se mira pero no se carga", async () => {
    const v = await veterinaria();
    const luna = await crear(v);
    const mostrador = await usuario(v.org, ["PARTY_READ"]);
    const nadie = await usuario(v.org, ["SALE_READ"]);
    expect((await mascotas.ficha(mostrador, v.org, luna)).puedeCambiar).toBe(
      false,
    );
    await expect(
      atender({ ...v, vet: mostrador }, luna, "CONSULTA", "Control", HOY),
    ).rejects.toThrow("No tenés permiso");
    await expect(mascotas.lista(nadie, v.org, {})).rejects.toThrow(
      "No tenés permiso para ver las mascotas",
    );
  });

  it("la próxima fecha se cumple con la misma vacuna, en cualquier orden de carga", async () => {
    const v = await veterinaria();
    const luna = await crear(v);
    const proximo = async () =>
      (await mascotas.ficha(v.vet, v.org, luna)).mascota.proximo;
    await atender(v, luna, "VACUNA", "Séxtuple", dentroDe(-10), dentroDe(355));
    // De la libreta: ya se cumplió con la de arriba.
    await atender(v, luna, "VACUNA", "sextuple", dentroDe(-375), dentroDe(-10));
    expect(await proximo()).toMatchObject({ fecha: dentroDe(355), dias: 355 });
    // Otra vacuna no la reemplaza.
    const rabia = await atender(
      v,
      luna,
      "VACUNA",
      "Antirrábica",
      dentroDe(-370),
      dentroDe(-5),
    );
    expect(await proximo()).toMatchObject({ atencionId: rabia, dias: -5 });
    // Se la dan hoy; si se anula esa carga, vuelve a estar pendiente.
    const nueva = await atender(v, luna, "VACUNA", "Antirrabica", HOY);
    expect((await proximo())?.atencionId).not.toBe(rabia);
    await mascotas.anular(v.vet, v.org, luna, nueva, "Era de otra mascota");
    expect((await proximo())?.atencionId).toBe(rabia);
    const { atenciones } = await mascotas.ficha(v.vet, v.org, luna);
    expect(atenciones).toHaveLength(4);
    expect(atenciones[0]).toMatchObject({
      id: nueva,
      anulada: { motivo: "Era de otra mascota" },
    });
    await expect(
      mascotas.anular(v.vet, v.org, luna, nueva, "otra vez"),
    ).rejects.toThrow("ya está anulada");
  });

  it("corregir otra fecha la vuelve a dejar pendiente y frena lo desactualizado", async () => {
    const v = await veterinaria();
    const luna = await crear(v);
    const id = await atender(
      v,
      luna,
      "CONSULTA",
      "Otitis",
      dentroDe(-7),
      dentroDe(-1),
    );
    const leer = async () =>
      (await mascotas.ficha(v.vet, v.org, luna)).atenciones[0]!;
    const primera = await leer();
    await mascotas.marcarProxima(
      v.vet,
      v.org,
      luna,
      id,
      dentroDe(-1),
      "DESCARTADA",
    );
    expect((await leer()).proximaPendiente).toBe(false);
    await expect(
      mascotas.corregir(v.vet, v.org, luna, id, {
        ...datos("CONSULTA", "Otitis", dentroDe(-7), dentroDe(3)),
        expectedUpdatedAt: primera.updatedAt,
      }),
    ).rejects.toThrow("Otra persona lo cambió");
    await mascotas.corregir(v.vet, v.org, luna, id, {
      ...datos("CONSULTA", "Otitis", dentroDe(-7), dentroDe(3)),
      expectedUpdatedAt: (await leer()).updatedAt,
    });
    expect(await leer()).toMatchObject({
      proximaFecha: dentroDe(3),
      proximaPendiente: true,
    });
    await expect(
      mascotas.marcarProxima(v.vet, v.org, luna, id, dentroDe(-1), "AVISADA"),
    ).rejects.toThrow("Le cambiaron la próxima fecha");
  });

  it("a quién avisar: nunca por una mascota que murió, archivada o de un cliente eliminado", async () => {
    const v = await veterinaria();
    const conFecha = async (nombre: string, dias: number) => {
      const id = await crear(v, nombre);
      await atender(
        v,
        id,
        "VACUNA",
        "Antirrábica",
        dentroDe(-60),
        dentroDe(dias),
      );
      return id;
    };
    await conFecha("Atrasada", -2);
    await conFecha("Hoy", 0);
    await conFecha("Semana", 7);
    await conFecha("Mes", 30);
    await conFecha("Lejos", 31);
    const murio = await conFecha("Murió", 1);
    const archivada = await conFecha("Archivada", 1);
    const nombres = async (filtro: "ATRASADOS" | "SEMANA" | "MES") =>
      (await mascotas.proximos(v.vet, v.org, filtro)).items.map(
        (r) => r.mascota.name,
      );
    expect(await nombres("SEMANA")).toHaveLength(4);

    const { mascota } = await mascotas.ficha(v.vet, v.org, murio);
    await mascotas.cambiar(v.vet, v.org, murio, {
      name: mascota.name,
      especie: mascota.especie,
      fallecidaOn: HOY,
      expectedUpdatedAt: mascota.updatedAt,
    });
    await mascotas.cambiarEstado(v.vet, v.org, archivada, false);
    expect(await nombres("ATRASADOS")).toEqual(["Atrasada"]);
    expect(await nombres("SEMANA")).toEqual(["Hoy", "Semana"]);
    expect(await nombres("MES")).toEqual(["Hoy", "Semana", "Mes"]);
    expect(
      (await mascotas.ficha(v.vet, v.org, murio)).mascota.proximo,
    ).toBeNull();
    const pagina = await mascotas.proximos(v.vet, v.org, "ATRASADOS");
    expect(pagina.cuenta).toEqual({ ATRASADOS: 1, SEMANA: 2, MES: 3 });
    expect(pagina.items[0]!.mensaje).toContain(
      "Hola Rosa! Te escribimos de Vet Sur. A Atrasada le tocaba",
    );

    // Son todos del mismo cliente: un solo mensaje por los que falta avisar.
    const todos = (r: (typeof pagina.items)[number]) =>
      r.tambien.map((t) => t.mascota.name);
    expect(todos(pagina.items[0]!)).toEqual(["Hoy", "Semana", "Mes"]);
    for (const nombre of ["Atrasada", "Hoy", "Semana", "Mes"])
      expect(pagina.items[0]!.mensajeDeTodo).toContain(`- A ${nombre} `);
    const hoy = pagina.items[0]!.tambien[0]!;
    await mascotas.marcarProxima(
      v.vet,
      v.org,
      hoy.mascota.id,
      hoy.proximo.atencionId,
      hoy.proximo.fecha,
      "AVISADA",
    );
    expect(
      todos((await mascotas.proximos(v.vet, v.org, "ATRASADOS")).items[0]!),
    ).toEqual(["Semana", "Mes"]);
    // En la ficha, los otros del dueño: ni el archivado ni el que murió.
    expect(
      (await mascotas.ficha(v.vet, v.org, hoy.mascota.id)).otras.map(
        (o) => o.name,
      ),
    ).toEqual(["Atrasada", "Lejos", "Mes", "Semana"]);

    await db.customer.update({
      where: { id: v.cliente },
      data: { active: false },
    });
    expect(await nombres("MES")).toEqual([]);
  });

  it("turnos: no se pisan, se atienden una vez y quedan en su sucursal", async () => {
    const v = await veterinaria();
    const luna = await crear(v, "Luna");
    const milo = await crear(v, "Milo");
    const sucursal = async () =>
      (
        await db.branch.create({
          data: {
            organizationId: v.org,
            name: randomUUID(),
            code: randomUUID().slice(0, 8),
          },
        })
      ).id;
    const [centro, ajena] = [await sucursal(), await sucursal()];
    await db.userBranch.create({ data: { userId: v.vet, branchId: centro } });
    const turno = (mascotaId: string, hora: string, mas = {}) => ({
      id: randomUUID() as string,
      branchId: centro,
      mascotaId,
      fecha: dentroDe(1),
      hora,
      minutos: 30,
      tipo: "VACUNA" as const,
      motivo: "Antirrábica",
      ...mas,
    });
    const agenda = async () =>
      (
        await turnos.agenda(v.vet, v.org, {
          branchId: centro,
          desde: HOY,
          hasta: dentroDe(7),
        })
      ).items;

    // Dos personas dan la misma hora a la vez: entra uno solo.
    const primero = turno(luna, "10:00");
    const resultados = await Promise.allSettled([
      turnos.dar(v.vet, v.org, primero),
      turnos.dar(v.vet, v.org, turno(milo, "10:15")),
    ]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const dado = (await agenda())[0]!;
    // El reintento devuelve el mismo.
    await turnos.dar(v.vet, v.org, {
      ...turno(dado.mascota.id, dado.hora),
      id: dado.id,
    });
    expect(await agenda()).toHaveLength(1);
    // Con otro profesional, o a propósito, sí.
    await turnos.dar(
      v.vet,
      v.org,
      turno(milo, "10:00", { profesional: "Dr. Sosa" }),
    );
    await turnos.dar(v.vet, v.org, turno(milo, "10:00", { igual: true }));
    expect(await agenda()).toHaveLength(3);
    expect(dado.mensaje).toContain("Te recordamos el turno de");

    await expect(
      turnos.dar(v.vet, v.org, turno(luna, "12:00", { branchId: ajena })),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      turnos.dar(v.vet, v.org, turno(luna, "12:00", { fecha: dentroDe(-1) })),
    ).rejects.toMatchObject({ status: 400 });
    const otra = await veterinaria();
    await expect(
      turnos.cambiarEstado(otra.vet, otra.org, dado.id, "CANCELADO"),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      turnos.dar(v.vet, v.org, turno(await crear(otra), "12:00")),
    ).rejects.toMatchObject({ status: 404 });

    // Lo confirmado era para la otra hora: al moverlo vuelve a confirmar.
    await turnos.cambiarEstado(v.vet, v.org, dado.id, "CONFIRMADO");
    const confirmado = (await agenda()).find((t) => t.id === dado.id)!;
    await turnos.cambiar(v.vet, v.org, dado.id, {
      ...turno(dado.mascota.id, "16:00"),
      expectedUpdatedAt: confirmado.updatedAt,
    });
    expect((await agenda()).find((t) => t.id === dado.id)).toMatchObject({
      hora: "16:00",
      estado: "PENDIENTE",
    });
    expect(
      (await mascotas.ficha(v.vet, v.org, dado.mascota.id)).turnos.map(
        (t) => t.hora,
      ),
    ).toContain("16:00");

    // Atenderlo lo carga en la historia; una segunda vez no entra nada.
    const atenderlo = () =>
      mascotas.atender(v.vet, v.org, dado.mascota.id, {
        id: randomUUID(),
        ...datos("VACUNA", "Antirrábica", HOY),
        turnoId: dado.id,
      });
    await atenderlo();
    await expect(atenderlo()).rejects.toMatchObject({ status: 409 });
    expect(
      (await mascotas.ficha(v.vet, v.org, dado.mascota.id)).atenciones,
    ).toHaveLength(1);
    expect((await agenda()).find((t) => t.id === dado.id)!.estado).toBe(
      "ATENDIDO",
    );
    await expect(
      turnos.cambiarEstado(v.vet, v.org, dado.id, "PENDIENTE"),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("no acepta fechas imposibles", async () => {
    const v = await veterinaria();
    const luna = await crear(v);
    await expect(
      atender(v, luna, "VACUNA", "Antirrábica", dentroDe(1)),
    ).rejects.toThrow("no puede ser posterior a hoy");
    await expect(
      atender(v, luna, "VACUNA", "Antirrábica", HOY, HOY),
    ).rejects.toThrow("posterior a la de la atención");
    await expect(
      mascotas.crear(v.vet, v.org, {
        id: randomUUID(),
        customerId: v.cliente,
        name: "Nube",
        especie: "GATO",
        nacimiento: "2026-02-30",
      }),
    ).rejects.toThrow("nacimiento no es válida");
    expect(comoDia(comoFecha(HOY))).toBe(HOY);
  });
});
