# Clientes

El directorio ocupa todo el ancho disponible. Seleccionar una fila abre la ficha del cliente en una pantalla propia (ver abajo); "Clientes" o Esc vuelven al listado.

## Ficha del cliente (17/12/2026, SISTEMA-163)

Reemplaza a la ficha lateral. Sirve para hacer seguimiento a cualquier cliente, tenga o no cuenta corriente:

- Arriba, los datos del cliente a la vista (documento, condición frente al IVA, domicilio, teléfono, correo y lista de precios; lo que falta dice "Sin cargar"), las observaciones y un botón de WhatsApp si el teléfono tiene código de país.
- Indicadores: comprado en total, últimos 12 meses contra los 12 anteriores, ticket promedio y última compra con cada cuántos días compra.
- "Últimas compras" ocupa el alto de la pantalla y muestra las 8 más recientes, si vinieron del catálogo online y si tuvieron devolución. Un click abre el detalle de la compra en una ventana: fecha y hora, total, sucursal, comprobante, forma de pago y cada producto con su foto, cantidad, precio unitario y subtotal. "Ver historial completo" abre todas, paginadas de a 20.
- El gráfico de compras por mes va ancho, arriba de las últimas compras. A la derecha, juntos: cuenta corriente, pedidos del catálogo online y puntos.
- "Lo que más lleva": los productos que repite, contados por días distintos (dos ventas el mismo día son una compra), con cada cuántos días los lleva. Sólo con 3 días distintos o más estima la próxima compra y, si pasó más de 1,5 veces su intervalo, lo marca "Le tocaba el …: ofrecéselo": con 2 puede ser casualidad. "Seguir" lo pasa a seguimiento.
- Una línea "N seguimientos · N para avisar" lleva a la pestaña Seguimientos filtrada por el cliente (ver abajo).

La cuenta la hace la API (`GET /organizations/:id/customers/:customerId/ficha?pagina=`, `apps/api/src/parties/fichas.service.ts`, reglas en `ficha-cliente.ts`). Pide PARTY_READ; las compras sólo con SALE_READ y sólo de las ventas completadas en las sucursales del usuario (las anuladas no cuentan). Las fechas son las de Argentina. No agrega tablas ni migraciones.

## Pestaña Seguimientos (17/12/2026, SISTEMA-163)

Clientes tiene dos pestañas: "Clientes" (el directorio) y "Seguimientos". No es una sección aparte del menú.

- **Seguimiento:** un producto que el cliente toma cada tantos días (un tratamiento): cada cuántos días, cuánto lleva por vez, desde cuándo y hasta cuándo (opcional), notas, un mensaje propio (si no, el de la farmacia) y si aceptó que le escribamos solos por WhatsApp. Le toca la última compra más el intervalo, nunca antes de que empiece; sin compras, el día que empieza. "Pronto" en los 3 días anteriores, "se le pasó" después. Muestra el stock en las sucursales del usuario (sin stock o que no alcanza, resaltado) y el último aviso.
- **Pestañas internas:** "Para avisar" (le toca pronto o se le pasó y todavía no se le avisó por esa fecha), "Todos" y "Sugeridos". Arriba: para avisar, atrasados, en seguimiento y falta de stock.
- **Sugeridos:** lo que cada cliente compró en 3 días distintos o más en el último año (en las sucursales del usuario, con SALE_READ), que nadie sigue y no se descartó. No aparece si le tocaba hace más de 90 días (ya lo dejó). "Seguir" abre el alta con el intervalo calculado; la cruz lo descarta para siempre (`CustomerFollowUpDismissal`).
- **Avisar:** muestra el mensaje armado para retocarlo esa vez. "Abrir WhatsApp" lo abre listo (wa.me) y lo anota; "Enviar ahora" lo manda por WhatsApp Business si la cuenta está cargada. Cada aviso queda en `CustomerFollowUpNotice` (a mano, directo o automático).
- **WhatsApp y mensaje:** el mensaje general con variables `{cliente}` (primer nombre), `{producto}`, `{farmacia}` (nombre del catálogo o de la organización) y `{fecha}` (dd/mm que le toca), con vista previa; cuántos días antes avisar (0 a 7); y el envío automático.
- **Envío automático:** con la cuenta de WhatsApp Business de la farmacia (Cloud API de Meta): identificador del número, token permanente (cifrado con `CredentialVault`, contexto `whatsapp:v1:token:<org>`, nunca vuelve a la web) y una plantilla aprobada de categoría Utilidad con una variable, el mensaje (sugerida: `aviso_seguimiento`, "Te escribimos por tu tratamiento: {{1}} Respondé este mensaje si querés que te lo separemos."). Fuera de la ventana de 24 h Meta sólo acepta plantillas y cobra cada mensaje. El worker revisa cada 10 minutos, desde la hora elegida y hasta las 21 h, y le escribe una vez por fecha a los clientes que aceptaron, con teléfono con código de país, cuando falta `diasAntes` o menos o se le pasó hasta 30 días; si ya se le avisó a mano por esa fecha, no repite. Con dos copias, el índice único parcial (seguimiento, fecha) para automáticos hace que salga uno solo. Si Meta no responde, queda "sin confirmar" y no se repite; si contesta límite o caída, reintenta hasta 3 veces; un rechazo queda anotado y se ve en la configuración. Variable `SEGUIMIENTOS_WORKER=off` (ver DOCKER.md).
- **Permisos:** ver, PARTY_READ (y anotar un aviso a mano); cargar, cambiar, terminar, descartar y "Enviar ahora", PARTY_MANAGE; configurar WhatsApp, ORGANIZATION_MANAGE.
- **API:** `GET /organizations/:id/seguimientos[?cliente=]`, `GET …/seguimientos/sugeridos`, `POST …/seguimientos/sugeridos/descartar`, `POST …/seguimientos/:id/avisado`, `POST …/seguimientos/:id/enviar`, `GET|PUT /organizations/:id/whatsapp`, `POST …/whatsapp/probar`, y el alta y cambios por cliente: `POST/PATCH /organizations/:id/customers/:customerId/seguimientos[/:id]`, `POST …/seguimientos/:id/terminar`. Código en `apps/api/src/seguimientos/`; web en `seguimientos-workspace.tsx`, `seguimientos-cliente.tsx` y `seguimientos-whatsapp.tsx`.

Incluye búsqueda por nombre, documento, teléfono, correo o referencia de ficha, filtro de lista de precios, clientes eliminados y paginación. La ficha es una referencia abreviada del identificador existente, no una numeración comercial nueva.

Alta y edición comparten un modal con datos principales, facturación, datos adicionales, contacto y observaciones opcionales de hasta 1000 caracteres. Las observaciones se validan en servidor y se guardan mediante las transacciones y auditoría existentes; vacío las elimina y omitir el campo las conserva. Requiere la migración `20261022010000_customer_notes`. El alta también está disponible desde Cuentas corrientes con el mismo modal; ver `ACCOUNT_DUE_DATES.md`.

El teléfono se carga con un selector de país (+54 por defecto, con "Otro país" para cualquier otro código) y el número aparte; se guarda en un solo campo con el código, por ejemplo `+54 9 376 412-3456`, que es lo que necesita el enlace de WhatsApp. Un número pegado con `+` elige el país solo. Los teléfonos cargados sin código se muestran como Argentina y se guardan con +54 al guardar la ficha. Lo mismo vale para Proveedores. La lógica está en `apps/web/src/lib/phone-number.ts`; no cambia la API ni la base.

Se conservan los permisos PARTY_READ/PARTY_MANAGE, la prevención de documentos duplicados, la confirmación de homónimos y la baja lógica/restauración. No modifica saldos, condiciones de crédito ni datos fiscales históricos. Las notificaciones de éxito usan el aviso temporal inferior derecho.

## CUIT primero y búsqueda en ARCA (09/11/2026, SISTEMA-70)

> **Estado: oculto, pendiente de terminar.** El código está subido pero la pantalla no lo muestra: se prende con `BUSQUEDA_ARCA` en `apps/web/src/lib/funciones-ocultas.ts` (botón “Buscar en ARCA” en el alta de clientes y pestaña “ARCA” del panel de plataforma). Falta probarlo de punta a punta: en homologación ARCA respondió `coe.notAuthorized` porque el certificado no tenía autorizado `ws_sr_constancia_inscripcion`.
>
> **Decisión del usuario (09/11/2026): la consulta se hace con un certificado de Farmatec (CUIT 20247237837)**, no con el de cada farmacia, para que ande en todas sin que configuren nada. Se carga desde el panel de plataforma (pestaña ARCA: generar solicitud, subirla a ARCA, cargar el certificado), tabla `PlatformPadronCredential` (migración `20261109150000_padron_plataforma`), servicio `platform/platform-padron.service.ts`. Si no hay certificado de Farmatec, usa el de la farmacia (`fiscal/padron.service.ts`). Para terminar: generar la solicitud en homologación desde el panel, crear el certificado en WSASS, autorizarlo para `ws_sr_constancia_inscripcion`, cargarlo, prender el interruptor y probar; agregar un test de integración del panel y de la consulta (con ARCA simulado).

- El modal arranca por el CUIT/CUIL/DNI. **Buscar en ARCA** (o Enter) completa nombre o razón social, condición frente al IVA y domicilio fiscal desde el padrón oficial de ARCA (servicio `ws_sr_constancia_inscripcion`, `getPersona_v2`). Los datos se revisan antes de guardar; nada se guarda solo.
- API: `GET organizations/:org/fiscal/padron/:cuit` (PARTY_MANAGE). Sólo CUIT/CUIL de 11 dígitos con dígito verificador válido; con un DNI no se puede buscar. Usa el certificado de la farmacia: el de producción si está cargado (nunca en el entorno local de pruebas) y si no el de homologación. Sólo consulta: no emite nada.
- Cada farmacia tiene que asociar el servicio `ws_sr_constancia_inscripcion` a su certificado en ARCA (Administrador de Relaciones). Si falta, el mensaje lo indica. El acceso de ARCA para ese servicio se guarda cifrado aparte del de facturación (`FiscalCredential.encryptedPadronTicket`, migración `20261109140000_padron_arca`): ARCA no repite el acceso hasta que vence.
- Condición frente al IVA: monotributo → Monotributista; impuesto 30 (IVA) → Responsable inscripto; 32 (IVA exento) → Exento; sin ninguno → Consumidor final.
- Sin conexión el botón queda deshabilitado y los datos se cargan a mano.
- **El CUIT/DNI identifica al cliente**: uno repetido no deja guardar (también eliminados, con o sin puntos y guiones). Un nombre repetido con distinto CUIT sólo se informa; sin CUIT para comparar se pide confirmar que es otra persona.
