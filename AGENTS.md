# Project

Sistema de gestion comercial multi-organizacion y multi-sucursal para farmacias
(Argentina): catalogo de medicamentos y productos, stock por lote/vencimiento,
ventas POS, caja, cuentas corrientes, compras, proveedores, facturacion electronica
ARCA (facturas A, B y C) y tickets termicos de 80 mm.

Equipo: dos desarrolladores; uno usa Claude Code y otro Codex. Este archivo y las
skills de `.agents/skills/` son compartidos por ambas herramientas.

## Stack y estructura

Monorepo pnpm (Node 24, pnpm 11), monolito modular:

- `apps/api`: NestJS 11 REST bajo `/api/v1`, Prisma 6 + PostgreSQL 18, Jest.
  Un modulo por dominio en `src/` (accounts, auth, audit, cash, catalog, fiscal,
  catalogo-online, inventory, mascotas, mercado-pago, offers, optica, organizations, parties, pedidos, preventa, printing, purchases, reports, roles, sales,
  supplier-payables, transfers, users). Esquema en `prisma/schema.prisma`,
  migraciones en `prisma/migrations/`, integracion en `test/`.
  OpenAPI en `/api/docs`.
- `apps/web`: React 19 + Vite 7 + Tailwind 4 + React Router, Vitest. Componentes
  planos en `src/`, logica pura en `src/lib/`, cliente HTTP en `src/lib/api.ts`,
  shell principal `src/workspace-shell.tsx`, Productos en `src/productos-workspace.tsx`.
- `apps/landing`: sitio comercial publico (React + Vite + Tailwind), sitio de
  Netlify propio. Ver `docs/LANDING.md`.
- `apps/catalogo`: catalogo online publico de cada farmacia (React + Vite +
  Tailwind), sitio aparte de la gestion. Ver `docs/CATALOGO_ONLINE.md`.
- `packages/contracts`: solo tipos compartidos, sin logica.
- `packages/fiscal`: que factura sale, IVA y leyendas. La API lo carga sin compilar: un
  solo archivo, sin `enum`. Ver `docs/FISCAL_BILLING.md`.
- `packages/documentos`: diseño unico de los documentos impresos (remito, factura,
  comprobantes) que usan la gestion y el catalogo. Ver `docs/DOCUMENTOS.md`.
- `packages/tema`: paleta de 10 colores de cada farmacia y como se aplica a la
  gestion y al catalogo. Ver `docs/COLORES.md`.
- `scripts/`: agente de impresion termica (Node, ESC/POS), lanzadores PowerShell,
  herramientas Python del catalogo externo.
- `deploy/oracle/`: despliegue del backend en VPS Oracle (Docker + nginx). La web
  de produccion se sube manualmente a Netlify; las de test las sube el publicador
  (`deploy/netlify/`).
- `deploy/ambientes/`: comprueba que cada funcion ande en test y en produccion.
- `deploy/docker/` y `apps/api/Dockerfile`: la API en contenedores, una imagen y
  varios roles (API x2, worker de tareas programadas, migraciones). Ver
  `docs/DOCKER.md`.

Desarrollo local (desde el 22/11/2026, SISTEMA-111): **siempre con la API en
Docker** dentro de WSL. `Iniciar Gestion - Docker.cmd` / `Detener Gestion -
Docker.cmd` (`scripts/docker-local.ps1`) levantan la API (`localhost:3000` y
`3002`), el worker, las migraciones y **su propia base** dentro de Docker, y abren
la web (`localhost:5173`). Los datos de la PC son los de esa base, no los de
`gestion_dev`.

- La API en Docker no recarga sola: despues de tocar `apps/api` o de un `git pull`
  con cambios de API, correr `scripts/docker-local.ps1 iniciar -Reconstruir`. Con
  una imagen vieja la API rechaza campos nuevos (paso con el logo en SISTEMA-110).
- Para mirar datos locales, consultar la base de Docker (`gestion-local-db-1`), no
  `gestion_dev`.
- No correr `docker-local.ps1 copiar-datos` sin que el usuario lo pida: reemplaza
  los datos de Docker con los de `gestion_dev`.
- `Iniciar Gestion - Pruebas.cmd` / `pnpm dev` (API nativa con `gestion_dev`)
  quedan sin uso diario. PostgreSQL nativo `gestion_dev` se sigue usando para los
  tests de integracion (`apps/api/test/`).

## Indice de documentacion (`docs/`)

- Reglas y decisiones: `BUSINESS_RULES.md`, `DECISIONS.md`, `ARCHITECTURE.md`,
  `DATA_MODEL.md`, `ROADMAP.md`, `IMPLEMENTATION_STATUS.md`.
- Ventas: `SALE_UNIT_PRICE.md`, `SALE_MANUAL_CONCEPTS.md`, `NOTAS_CREDITO.md` (notas de crédito y devoluciones), `NOTAS_DEBITO.md`,
  `SALES_*.md`.
- Caja: `CASH_SIMPLE_IMPLEMENTATION.md`, `CASH_WORKSPACE.md`, `CASH_IMPROVEMENTS_PLAN.md`.
- Cuentas corrientes: `ACCOUNT_*.md`, `CUSTOMERS.md`, `CUSTOMER_BILLING.md`.
- Catalogo: `PRODUCTS.md`, `MEDICINE_CATALOG.md`, `BRANCH_PRODUCT_LIFECYCLE.md`, `INVENTORY_SEARCH.md`,
  `EXTERNAL_PRODUCT_CATALOG.md`, `DASHBOARD_MEDICINE_SEARCH.md`, `BOX_SPLIT.md` (abrir cajas x100 en blísteres).
- Compras y proveedores: `PURCHASES_V2.md`, `SUPPLIERS.md`, `SUPPLIER_PAYABLES.md`,
  `DISTRIBUTION.md`.
- Redondeo de precios (reglas por categoría, laboratorio, producto o todo el catálogo): `REDONDEO.md`.
- Talles y colores (ropa en pañaleras y comercios: modelo, combinaciones, grilla en Ventas): `TALLES_Y_COLORES.md`.
- Fiscal: `FISCAL_BILLING.md`, `PRODUCTION_FISCAL_CHECKLIST.md`, `FISCAL_*.md`.
- Impresion: `DOCUMENTOS.md` (diseño unico de factura y comprobantes A4), `THERMAL_TICKETS.md`, `LOCAL_PRINT_AGENT.md`, `PRODUCTION_PRINTING.md`.
- Reportes: `REPORTS_PLAN.md`, `REPORTS_INTERACTIVE_SPEC.md`.
- Ofertas y promociones: `OFFERS.md`.
- Mercado Pago (cobro con QR en Ventas, cuenta de cada farmacia, devoluciones): `MERCADO_PAGO.md`.
- Pagos online del catálogo (tarjeta, billetera, cuotas, convenios, matriz por proveedor): `PAGOS_ONLINE.md`.
- Finanzas (Tesorería: cuentas, movimientos, cierres de caja; Contabilidad: diario, sumas y saldos, estados, plan, ejercicios): `FINANZAS.md`.
- Catálogo online (página pública, pedidos de clientes y diseño propio de cada farmacia): `CATALOGO_ONLINE.md`.
- Preventa (preventistas, reparto, cobros y comisiones): `PREVENTA.md`.
- Puntos de clientes (suma, canje, vencimiento, catálogo y POS): `PUNTOS.md`.
- Juegos del catálogo online (ruleta, raspadita, cajas; tickets por compra, premios y canje): `JUEGOS.md`.
- Chat del catálogo con asistente e IA de la gestión (herramientas por módulo y permiso, venta ≠ preventa): `ASISTENTE_GESTION.md` y `CATALOGO_ONLINE.md`.
- Pedidos del catálogo y de preventa en una sola pantalla (opcional): `PEDIDOS.md`.
- Landing comercial: `LANDING.md`.
- Empresas de cualquier rubro (módulos por empresa, varias por persona, transferencias entre ellas y sus reportes): `EMPRESAS.md`.
- Mascotas de una veterinaria (ficha, historia clínica, vacunas y avisos): `MASCOTAS.md`.
- Recetas y trabajos de una óptica (graduación, laboratorio, obras sociales, cobro con seña y libro recetario): `OPTICA.md`.
- Plataforma y cobro a farmacias: `PLATFORM.md`.
- Interfaz: `COLORES.md` (paleta de cada farmacia), `WORKSPACE.md`, `DASHBOARD_OVERVIEW.md`, `NOTIFICATIONS.md`,
  `MODO_OSCURO.md` (colores por tokens; nada de hex sueltos).
- Modo sin internet: `OFFLINE.md`.
- Rendimiento y volumen (catálogo por partes, mediciones): `RENDIMIENTO.md`.
- Escalabilidad, Docker e instalacion: `ESCALABILIDAD.md` (diagnostico y etapas),
  `DOCKER.md` (API en contenedores), `INSTALACION.md` (que instalar en cada ambiente).
- Operacion: `INICIAR_PRUEBAS.md`, `PUBLICAR_PRODUCCION.md`,
  `LOCAL_PRODUCTION_PARITY.md`, `NETLIFY.md`, `PRODUCTION_BOOTSTRAP.md`.

## Skills compartidas (`.agents/skills/`)

Unica carpeta de skills del proyecto, para Codex y Claude Code. No crear copias en
`.claude/skills/` ni en otro lugar. Antes de empezar una tarea, leer completo el
`SKILL.md` que corresponda:

| Tarea                                                               | Leer                                                      |
| ------------------------------------------------------------------- | --------------------------------------------------------- |
| Cambiar backend: endpoints, servicios, reglas de negocio            | `.agents/skills/nueva-funcionalidad-api/SKILL.md`         |
| Cambiar frontend: pantallas, componentes, `lib/`                    | `.agents/skills/nueva-funcionalidad-web/SKILL.md`         |
| Arreglar una vista con selectores o agregar uno                     | `.agents/skills/selectores-web/SKILL.md`                  |
| Crear o retocar pantallas, botones, fechas, tarjetas (diseño)       | `.agents/skills/diseno-sistema/SKILL.md`                  |
| Cambiar `schema.prisma` o crear migraciones                         | `.agents/skills/migracion-prisma/SKILL.md`                |
| Terminar cualquier cambio de codigo                                 | `.agents/skills/cerrar-tarea/SKILL.md`                    |
| Ramas, commits, pull requests, merge o conflictos de git            | `.agents/skills/git-equipo/SKILL.md`                      |
| Publicar en test/produccion, versiones (tags), hotfix               | `.agents/skills/publicar-ambientes/SKILL.md`              |
| Crear o cargar tareas en Trello                                     | `.agents/skills/crear-tareas-trello/SKILL.md`             |
| Docker, roles de la API, tareas programadas, integraciones externas | `.agents/skills/docker-api/SKILL.md`                      |
| Instalar o reparar un ambiente (PC, Docker, servidor)               | `.agents/skills/instalar-ambiente/SKILL.md`               |
| Que todo ande en test y produccion; sumar variables o cuentas       | `.agents/skills/funciona-en-todos-los-ambientes/SKILL.md` |

Una skill nueva va en `.agents/skills/<nombre>/SKILL.md` (frontmatter `name` y
`description`) y se agrega a esta tabla.

## Working rules

- Idioma: todo lo nuevo se escribe en español (comentarios, nombres de tests, commits,
  PR, docs, tarjetas). Lo que ya esta en ingles se deja; no se traduce masivamente.
- Leer `docs/BUSINESS_RULES.md` antes de modificar logica de negocio.
- Leer `docs/ARCHITECTURE.md` antes de introducir infraestructura.
- No cambiar tecnologias fundamentales sin autorizacion.
- No introducir Firebase, bases NoSQL ni microservicios.
- Mantener TypeScript estricto y evitar `any`.
- No guardar secretos ni editar migraciones ya ejecutadas.
- No eliminar registros comerciales historicos.
- Mantener modulos separados y no colocar reglas criticas solo en React.
- Toda operacion futura de base compleja debe considerar transacciones.
- Nada puede llenar el disco: todo lo que se acumula al compilar o publicar
  (imagenes, cache de Docker, versiones, respaldos, logs) se limpia solo en el
  mismo script que lo crea (ver `docker-api`, "Disco: nada crece sin limite").
- Todo codigo nuevo debe compilar, tener tests cuando agregue comportamiento y actualizar documentacion si cambia una decision.
- El backend es la autoridad de precios, permisos, totales y stock. Importes en centavos `BigInt`, nunca float.
- Trabajar en ramas `feature/SISTEMA-<N>` (numero correlativo, ver `git-equipo`) y entrar a `main` por Pull Request; nunca push directo a `main`.
- No ejecutar `Publicar Produccion.cmd`, migraciones contra produccion, ni habilitar emision fiscal productiva sin autorizacion explicita del usuario.

## Before finishing a task

Ejecutar, cuando corresponda: Prettier solo sobre los archivos modificados (ver
`cerrar-tarea`; no usar `pnpm format`, que reescribe todo el repo), `pnpm lint`,
`pnpm typecheck`, `pnpm test` y `pnpm build`.
Informar siempre lo que no haya podido verificarse.
