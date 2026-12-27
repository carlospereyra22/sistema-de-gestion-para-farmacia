# Cómo probar la facturación electrónica (ARCA)

Guía para el equipo. Explica qué es cada cosa, cómo funciona la factura C en el
sistema y cómo probarla en **homologación**, el ambiente de prueba de ARCA.
Nada de esta guía toca producción ni emite facturas con validez fiscal.

## Qué es cada cosa

- **Clave privada (`.key`)**: se genera de nuestro lado (el sistema la genera y
  la guarda cifrada). Nunca se manda a ARCA. Quien la tiene puede facturar por
  ese CUIT: no se comparte ni se sube al repositorio.
- **Certificado (`.crt` / `.pem`)**: lo entrega ARCA a partir de un pedido
  (`.csr`) que sale de la clave privada. Dice "esta clave pertenece a este
  CUIT". Clave + certificado son la "firma" con la que el sistema entra a ARCA.
- **Homologación**: ambiente de prueba de ARCA. Las facturas tienen CAE pero
  **no tienen validez fiscal**. El certificado se saca en **WSASS** y sirve sólo
  para pruebas. Cualquiera con clave fiscal puede sacar uno con su propio CUIT.
- **Producción**: facturas reales. El certificado es otro, se saca en
  "Administración de Certificados Digitales" con la clave fiscal del titular de
  la farmacia. Activarla requiere autorización explícita
  (`PRODUCTION_FISCAL_CHECKLIST.md`).
- **Punto de venta**: número que ARCA asigna a cada lugar desde donde se
  factura. La numeración de facturas es correlativa por punto y tipo.
- **CAE**: código de 14 números que ARCA devuelve al autorizar una factura, con
  fecha de vencimiento. Sin CAE no hay factura.

## Cómo funciona en el sistema

1. La venta, el stock, el cobro y el pedido de factura (**en cola**) se guardan
   juntos. Si ARCA falla, la venta igual queda registrada: nunca repetirla.
2. Después de guardar se envía a ARCA:
   - **Autorizada**: volvió el CAE. Se imprime con QR.
   - **Rechazada**: ARCA dijo que no. Se puede **volver a emitir** desde el
     diálogo de la factura, para la misma venta y con un número nuevo.
   - **Por confirmar**: no se supo la respuesta (corte de red). Traba el punto
     hasta resolverse. Si ARCA tiene el comprobante, se recupera el CAE; si
     pasados 10 minutos ARCA dice que el número no existe, se marca "No llegó a
     ARCA" y se puede volver a emitir. Nunca se libera un número que ARCA tenga.
3. **Cola fiscal automática** (SISTEMA-61): cada minuto la API revisa lo que
   quedó en cola o por confirmar y lo envía sola, del más viejo al más nuevo,
   por punto de venta. Salta ventas anuladas, espera 5 minutos entre reintentos
   y deja un minuto a la venta recién hecha para enviar su propia factura. En
   producción sólo corre con la emisión habilitada. Se apaga con
   `FISCAL_QUEUE_WORKER=off`. En la auditoría queda sin usuario y con
   `origen: AUTOMATICO`.

## Preparar la PC para probar con la ARCA de prueba

Se usa `Iniciar Gestion - Docker.cmd` (ver `DOCKER.md`). Todo lo que sigue es en
**homologación**: no tiene validez fiscal ni usa certificados reales.

Una sola vez por persona, en ARCA:

1. Entrá con tu clave fiscal: https://auth.afip.gob.ar/contribuyente_/login.xhtml
2. **Administrador de Relaciones de Clave Fiscal → Adherir Servicio → ARCA →
   Servicios Interactivos → «WSASS - Autogestión Certificados Homologación»**.
   Confirmá, salí y volvé a entrar.

Hay dos caminos, los mismos que tiene una farmacia (ver `FISCAL_BILLING.md`).

### Con la autorización (el recomendado)

**A. El certificado, en el panel de plataforma → Facturación → Mi certificado.**

1. Cargá a nombre de quién te autorizan: tu CUIT y tu nombre como figura en ARCA.
2. **Generar la solicitud** y descargarla.
3. En WSASS: **Nuevo Certificado**, el mismo nombre que muestra el panel y el
   contenido de la solicitud. Lo que devuelve se pega en el panel.
4. En WSASS: **Crear autorización a servicio**, ese certificado, el servicio
   `wsfe` y el CUIT a representar. Una vez por cada CUIT que vayas a probar.
5. En el panel: **Probar con ARCA** y **Empezar a usarlo**.

**B. La empresa, en Organización → Facturación.**

6. Completá los datos con el CUIT que autorizaste en el paso 4 y pedí la conexión.
7. En el panel → Facturación → Empresas, **Aprobar**. En la de prueba no se pide
   constancia ni motivo.
8. De vuelta en la empresa: elegí un punto de venta. La ARCA de prueba no informa
   los puntos, así que va cualquier número; por ejemplo 1.
9. Mandá la **factura de prueba**. Autorizada, queda lista para vender.

Un certificado sirve en una sola instalación: ARCA no le da dos permisos a la vez.
Tu PC y preproducción llevan cada una el suyo, con otro nombre en WSASS.

### Con un certificado propio

1. **Organización → Facturación**: completá los datos y elegí «Certificado propio».
2. Seguí la guía de «Es la primera vez»: descargar el pedido, llevarlo a WSASS,
   autorizar `wsfe` y subir el certificado.
3. **Probar la conexión**, elegir el punto y mandar la factura de prueba.

### Mismo CUIT en varias empresas o sucursales

- En ARCA se autoriza una sola vez por CUIT. La segunda empresa del mismo dueño
  ofrece copiar los datos, y el panel la aprueba en un paso.
- Cada sucursal usa su punto, también en la de prueba: no se puede elegir uno que
  ya usa otra sucursal u otra empresa con ese CUIT.

## Probar desde la pantalla

- **Factura de prueba** (Organización → Facturación): no mueve stock ni caja.
- **Venta con factura** en Ventas: mueve stock y caja de la base local. El
  comprobante dice SIN VALIDEZ FISCAL. Se reimprime desde Ventas → Historial.

## Probar sin ARCA: la ARCA simulada

Para recorrer todo sin certificados ni internet, incluida la **factura real**, que
en la PC no se puede probar de otra manera:

```powershell
node scripts/fluidez/entorno.mjs                  # como en la PC: ARCA de prueba
node scripts/fluidez/entorno.mjs --factura-real   # como en producción
```

Levanta la gestión (`http://127.0.0.1:4180`) con una base propia que se borra al
cerrar. La ARCA simulada escucha en `http://127.0.0.1:3012` y se maneja con
`curl`: firmar un certificado, autorizar o revocar un CUIT, crear puntos, decir por
qué número va otro programa, rechazar una factura o dejar de contestar. Los
comandos están al principio de `scripts/fluidez/arca-simulada.cjs`. Nada sale hacia
la ARCA de verdad.

## Probar desde la consola

Para comprobar ARCA de punta a punta sin la pantalla. Usa la credencial de
homologación de la base local y se niega a correr contra otra base:

```powershell
pnpm --filter @gestion/api build
pnpm --filter @gestion/api fiscal-prueba conexion
pnpm --filter @gestion/api fiscal-prueba emitir
```

- `conexion`: certificado, puntos y último número autorizado. No emite nada.
- `emitir`: una factura C de $1 a consumidor final y la consulta de vuelta.
- Si hay varias organizaciones con certificado: `--organizacion <id o nombre>`.
  Otro punto: `--punto <número>`.

Resultado esperado de `emitir`:

```
1. Certificado aceptado por ARCA homologación (WSAA).
2. Puntos informados por ARCA: ninguno (normal en homologación). Se usa el 1.
3. Último comprobante C autorizado en el punto 1: 3.
4. Factura 00001-00000004 autorizada. CAE 86451064025662, vence 20261117.
5. Consulta en ARCA: el comprobante existe y coincide. Todo OK.
```

Estas facturas no se guardan en el sistema: sólo prueban la conexión.

## Qué mirar

- **CAE**: 14 números. **Vencimiento**: fecha posterior a la factura.
- **Número**: `punto-número`, correlativo. Si ARCA ya tiene el 3, el próximo es el 4.
- **QR**: apunta a `https://www.arca.gob.ar/fe/qr/?p=...`, que redirige a la
  verificación oficial `serviciosweb.afip.gob.ar/genericos/comprobantes/cae.aspx`
  (comprobado el 07/11/2026; `afip.gob.ar/fe/qr/` redirige igual). Falta
  escanear uno impreso con el celular. En homologación no se imprime QR.
- **Nota de crédito** (producción): referencia a la factura original.

## Simular un corte (sólo base local)

Para ver "No llegó a ARCA" y "Volver a emitir" sin cortar la red: tomar la
última factura de prueba de una venta y dejarla por confirmar, con un número
que ARCA no tiene y como si hubieran pasado 11 minutos:

```sql
WITH ultima AS (
  UPDATE "FiscalDocument" SET status = 'UNCERTAIN', number = COALESCE(number, 0) + 500,
    cae = NULL, "caeExpires" = NULL, "updatedAt" = now() - interval '11 minutes'
  WHERE id = (SELECT id FROM "FiscalDocument"
              WHERE environment = 'HOMOLOGATION' AND kind = 'INVOICE'
              ORDER BY "createdAt" DESC LIMIT 1)
  RETURNING id, number, "attemptCount")
UPDATE "FiscalAttempt" a
SET number = u.number, "sentAt" = now() - interval '11 minutes'
FROM ultima u WHERE a."documentId" = u.id AND a.sequence = u."attemptCount";
```

Después abrir esa venta y tocar **Consultar resultado** (o esperar a la cola).
Nunca correr esto fuera de `gestion_dev`.

## Problemas frecuentes

- **«Falta autorizar la factura electrónica»**: en WSASS falta «Crear autorización
  a servicio» para ese certificado, ese CUIT y `wsfe`.
- **«ARCA no acepta este certificado»**: se subió uno de producción en la de
  prueba, o al revés.
- **«ARCA todavía no muestra la autorización»**: se autorizó recién. En la de
  prueba hay que esperar hasta 10 minutos; la pantalla dice desde qué hora probar.
- **"ARCA ya emitió un acceso vigente"** (`alreadyAuthenticated`): otra
  instalación pidió acceso con el mismo certificado. Esperar a que venza
  (hasta 12 horas) o usar la misma base.
- **«Cambió el CUIT de la empresa»**: el de Datos de la empresa no es el que se
  aprobó o el del certificado.
- **"Hay un comprobante sin confirmar en este punto"**: esperar a la cola o
  tocar Consultar resultado; a los 10 minutos se resuelve.
- **"Hay una diferencia de numeración"**: ARCA tiene ese número con otros datos,
  o va por un número menor que el nuestro. Otro programa puede estar usando el
  mismo punto de venta. Lo resuelve quien configura la facturación.

## Producción

- No se prueba en producción. Un CAE de producción es una factura real.
- Para ver el estado sin emitir: Organización → Facturación → Conexión con ARCA →
  «Verificar con ARCA» o «Probar la conexión» (consultan los puntos; no emiten).
- El servidor sólo emite con `FISCAL_PRODUCTION_ISSUANCE=enabled`; el entorno
  local fuerza `FISCAL_LOCAL_TESTING=true`, que bloquea toda llamada a
  producción.
