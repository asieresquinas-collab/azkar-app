# Cómo se compila la APK de widgets (sin Android Studio)

Compilada en la sesión de Claude con las herramientas clásicas (el SDK de Google
no es alcanzable desde el sandbox; GitHub Actions no se puede usar porque el token
no tiene permiso `workflow`). Receta que FUNCIONA:

    sudo apt-get install -y aapt zipalign apksigner dalvik-exchange
    # android.jar (API 25, espejo en GitHub):
    git clone --depth 1 --filter=blob:none --sparse https://github.com/Sable/android-platforms /tmp/sable
    cd /tmp/sable && git sparse-checkout set android-25
    AJ=/tmp/sable/android-25/android.jar
    SRC=app/src/main; B=/tmp/apkbuild; mkdir -p $B/gen $B/classes $B/out
    aapt package -f -m -J $B/gen -M $SRC/AndroidManifest.xml -S $SRC/res -I $AJ
    javac -source 1.8 -target 1.8 -bootclasspath $AJ -classpath $B/gen -d $B/classes $B/gen/es/azkarmudanzas/widgets/R.java $SRC/java/es/azkarmudanzas/widgets/*.java
    dalvik-exchange --dex --output=$B/out/classes.dex $B/classes
    aapt package -f -M $SRC/AndroidManifest.xml -S $SRC/res -I $AJ -F $B/out/sin-firmar.apk
    cd $B/out && aapt add sin-firmar.apk classes.dex
    zipalign -f 4 sin-firmar.apk alineada.apk
    apksigner sign --ks <ruta>/firma.jks --ks-pass pass:azkar2026widgets --key-pass pass:azkar2026widgets --out azkar-widgets.apk alineada.apk

- La llave `firma.jks` está en esta carpeta: firmar SIEMPRE con ella para que las
  actualizaciones instalen encima sin desinstalar (si se pierde, toca desinstalar e instalar).
- OJO al editar los res/xml: el android.jar es API 25 → nada de atributos modernos
  (targetCellWidth etc.). El manifest lleva package= y uses-sdk DENTRO (estilo clásico).
- La APK publicada se sirve en: https://asieresquinas-collab.github.io/azkar-app/apk/azkar-widgets.apk

## En el PC de casa (Windows), desde el 20-nov-2026
Las herramientas están en `C:/Users/asier/IA/android-herramientas` (JDK 17 de Adoptium, build-tools 34 y la plataforma 25 de
Google, descomprimidas, sin instalar nada en Windows). Para compilar y firmar:

    bash /c/Users/asier/IA/android-herramientas/compilar-widgets.sh /c/azkar/app-noche-H/android-widgets

Deja la APK firmada en `IA/android-herramientas/salida/out/azkar-widgets.apk` (usa d8 en vez de dalvik-exchange).

- **v1.41 (20-nov-2026) · La llamada de Azkarin.** Suena con el tono de llamada (pantalla «Coger / Colgar», también bloqueado),
  conversación seguida, interrumpirle hablando normal (Oido.java: micro en modo llamada con cancelador de eco y detector de voz
  por volumen; el sonido limpio va al reconocedor por tubería en Android 13+), «Un momento, lo miro» si tarda, botón «Llamar a
  Azkarin». Compilada y firmada; SIN publicar todavía (se le mandó la APK a mano para probar).

## Publicar una versión nueva (v1.4+, con AUTOACTUALIZACIÓN a un toque)
1. Subir versionCode/versionName en app/build.gradle Y en el AndroidManifest.xml (van a la par).
2. Compilar y firmar (receta de arriba, SIEMPRE con firma.jks).
3. Copiar la APK a apk/azkar-widgets-vNN.apk (nombre propio por versión, SIN ?v= en enlaces:
   algunos móviles guardan el archivo con el query pegado y el instalador no lo reconoce)
   Y TAMBIÉN a apk/azkar-widgets.apk (el enlace "de siempre"): los dos deben ser el MISMO
   fichero byte a byte.
4. Actualizar apk/widgets-version.json → {"versionCode":N,"versionName":"X.Y","url":".../apk/azkar-widgets-vNN.apk"}.
5. Añadir la línea de la versión al Historial de aquí abajo (en el MISMO commit).
6. `node /tmp/t_apk_repaso.js` — 25 guardas estáticas: layout ↔ Java, versión en los dos
   sitios, la APK publicada dice de verdad esa versión, MISMA FIRMA que la anterior (si
   cambia, Asier tendría que desinstalar), y el enlace con la app. Si algo está en rojo,
   NO se sube.
7. git push. La app instalada lo ve sola (al abrirla, botón 🔄 ACTUALIZAR; el widget avisa en el panel)
   → Asier descarga e instala CON UN TOQUE, sin enlaces.

## Historial de versiones

- **v1.47 (30-nov-2026) · CONTROL DE LLEGADA (geovalla) en la tablet de la empresa.** Nuevo `GeovallaService` (servicio fijo con aviso en la barra: así Android deja mirar la ubicación con la pantalla APAGADA; la app tiene targetSdk 28, así que el permiso de ubicación normal ya vale en segundo plano). Solo hace algo en un dispositivo dado de alta con un código de un solo uso de Asier (apartado «📍 CONTROL DE LLEGADA» de la pantalla principal), con la geovalla ENCENDIDA en el servidor (`config/geovalla`, apagada por defecto) y en jornada. Cada 3 min pide `/api/geovalla/hoy` (servicios de hoy con sus puntos); GPS+red solo mientras hay servicio; apunta «llegada» al entrar en el radio y «salida» al salir y no volver en `salida_min` (cola guardada, se reenvía sin red). Si se alejan más de `aviso_previo_m` sin el parte firmado, y si salen sin firmar, `GeoAlertaActivity`: pantalla roja a pantalla completa (también bloqueada) con el tono de alarma. Ubicación apagada o sin permiso → `/api/geovalla/estado` al momento (Asier lo recibe por Telegram). Vuelve sola al encender la tablet (`GeovallaService$Arranque`, BOOT_COMPLETED). Backend **2.7.1477**. Compilada y firmada con la MISMA firma (d90d2e4a…). **Sin probar en una tablet de verdad.**

- **v1.40 (13-nov-2026) · El compañero ya no entra en bucle con «pero», y la voz no lee el consumo.** Primera prueba real de Asier: habla con la pantalla bloqueada (bien), pero al micro le llegaba «pero» una y otra vez y Azkarin contestaba en bucle; lo que él decía no llegaba (causa SIN comprobar: puede ser un ruido que el reconocedor convierte en palabra, o que corte la frase). Cambios: una palabra suelta de relleno sin «sí/no» pendiente no se manda (`esRuido`, cuenta como silencio); `EXTRA_PARTIAL_RESULTS` como la burbuja y vale el parcial más largo si el final llega recortado; medio segundo de espera tras hablar; y un chivato (`diario`: lo oído, errores y volumen máximo del micro) que viaja en `/api/widget/companero?d=` (backend **2.7.1365**) para verlo desde el buzón. `sinConsumo()` quita de la VOZ la coletilla del gasto de IA (burbuja y compañero).

- **v1.39 (12-nov-2026) · EL COMPAÑERO: Azkarin habla él solo y escucha sin tocar el móvil.** Asier: «que sea como KITT… que me hable él solo sin tocar el móvil y le pueda hablar yo… no me vale como la última vez, eso era una castaña» (la llamada continua iba en la app-web y Android le cortaba micro y sonido). Nuevo `CompaneroService` (servicio a la vista, con aviso fijo y botón APAGAR): se enciende con el botón nuevo de la pantalla principal (hace falta encenderlo desde una pantalla a la vista para que Android le deje el micro), saluda para probar, y cada medio minuto pregunta a `/api/widget/companero` (backend **2.7.1360**). Si Azkarin tiene algo, lo dice con la voz del móvil y abre el micro; lo que Asier conteste va a `Datos.chat` (el cerebro de siempre); «sí»/«no» resuelven lo que esperaba confirmación y se avisa a `/api/widget/companero/oido`; tras dos escuchas en silencio vuelve a esperar callado. Compilado con la API 25: `NotificationChannel`, `setChannelId` y `startForegroundService` van por reflexión. Permisos nuevos: FOREGROUND_SERVICE y WAKE_LOCK. **Sin probar en un móvil de verdad.** Falta (siguiente paso): llamarle por su nombre sin tocar.

- **v1.38 (2-nov-2026, noche) · Las alarmas que pide Asier las mete esta app, todas y sin repetir.** Volvió a pedir las nueve y entró una: la app de Azkarin seguía en la versión de antes (no se cambia con el chat abierto). Ahora cada alarma pedida va también a la cola del servidor con su número (`alp_…`) y sus días; el recadero (`Datos.recogerAlarmas`, que ya ponía las de las llamadas) pide `/api/widget/alarmas?v=38` y las mete con `EXTRA_DAYS`; `azkarwidget://alarma?q=recoger` las mete al momento con la pantalla invisible abierta (Android no deja abrir el reloj desde segundo plano; por eso `AlarmaActivity` ya no es `noHistory` y se cierra sola al acabar, o a los cuarenta segundos). Cada alarma puesta se apunta por su número en el móvil y en el servidor: venga por la pantalla, la burbuja o el recadero, no entra dos veces. Una sola recogida a la vez (`Datos.empezarRecogida`/`acabarRecogida`: los tres widgets, la app, la burbuja y `q=recoger` iban a por la misma lista a la vez). Desde un widget que se refresca solo (sin pantalla de la app delante) las pedidas NO se ponen —Android bloquea abrir el reloj desde segundo plano sin avisar y se darían por puestas sin estarlo—: esperan a una pantalla (abrir la app, que ahora también recoge al volver a ella en `onResume`, la burbuja o la tarjeta de Azkarin). El servidor (backend **2.7.1243**) solo da las pedidas a la app que dice `v=38` y del mismo usuario; el botón de una alarma tocado a mano lleva `f=1` y la pone aunque ya entrara (igual la quitó él).

- **v1.37 (2-nov-2026) · Varias alarmas de golpe y que se repitan.** Asier pidió nueve alarmas «para todos los días, cada una con su nombre» y solo entró la última de cada vez, para una sola vez. `AlarmaActivity` lee los días de la orden (`d=2,3,4,5,6,7,1`, domingo 1 … sábado 7) y se los pasa al reloj (`EXTRA_DAYS`); la burbuja, si Azkarin manda varias (`modo: varias`, `alarmas: […]`), las pone todas una detrás de otra y dice cuántas han entrado de verdad. La app (v746) las manda una a una con la orden de cada una.

- **v1.36 (31-oct-2026) · Fotos sueltas: primero «¿de qué cliente son?» y una sola subida.** Con la v1.35 las fotos sueltas se subían enteras, el servidor contestaba que faltaba el cliente y se volvían a subir; si en medio se salía de la pantalla, la pregunta ya no salía y no se guardaba nada (lo que pasó con las fotos de la ficha 6920: en el servidor no llegó ningún compartir esa mañana). Ahora, si son archivos sueltos, se pregunta ANTES de subir; mientras sube sale una ventana «Subiendo N foto(s)… espera a que diga que está hecho» que no se cierra sola, y al final la ventana con «Vale».

- **v1.35 (31-oct-2026) · Fotos sueltas (de Drive, la galería o WeTransfer), no solo chats.** Asier, ficha 6920: «no es un chat; copio las fotos de Drive y le doy a compartir con Azkarin», y no llegaron a la carpeta de la clienta. Esas fotos van a tamaño original (de tres a diez megas) y con los topes de siempre (seis megas cada una, treinta y dos entre todas) se quedaban fuera casi todas. Ahora `CompartirActivity` achica las grandes antes de mandarlas (lado largo de 2048 puntos, JPEG al 85, derechas según el giro de la cámara; se leen ya reducidas para no llenar la memoria). Si son archivos sueltos, la pregunta es «¿De qué cliente son estas fotos?» (número de ficha o nombre). Si el nombre casa con varias fichas, el servidor (backend **2.7.1164**) devuelve cuáles y el móvil las enseña para tocar la buena (`/api/widget/whatsapp/enganchar`: se une sin volver a subir nada y sus archivos van a su carpeta, creándola si no tiene). El final sale en una ventana con «Vale» en vez del aviso de tres segundos.

- **v1.34 (11-oct-2026) · Solo el WhatsApp BUSINESS.** Asier: «de los WhatsApp Business, no de los WhatsApp personales». `AvisosWhatsapp.APPS` ya solo tiene `com.whatsapp.w4b`: los avisos del WhatsApp normal ni se miran. Servidor **2.7.886**: tampoco guarda nada del personal.

- **v1.33 (11-oct-2026) · Azkarin lee los AVISOS de WhatsApp.** Asier: «que Azkarin leyera las notificaciones… hasta que conecte el WhatsApp… que sepa claro lo que es una notificación y lo que es un mensaje… y me avise: revisa, que es contestar a esta clienta… pero sin afirmar nada». Nuevo `AvisosWhatsapp` (NotificationListenerService): con el permiso «acceso a notificaciones» copia lo que se VE en cada aviso de WhatsApp y WhatsApp Business (quién, el trocito, la hora; los mensajes del MessagingStyle uno a uno) y lo manda a `/api/widget/avisos-whatsapp` en lotes, con cola guardada y reintento (y re-login si el pase caducó). 🛑 Los GRUPOS no salen del móvil; no contesta, no marca leído, no quita avisos. Cuando un aviso desaparece (abrió el chat o lo apartó) manda «quitado» para que Azkarin no recuerde lo ya mirado. Pantalla principal: apartado «🔔 AVISOS DE WHATSAPP» con el botón que abre el permiso y el estado (mandados, último envío, último fallo). Servidor **2.7.885**: los guarda aparte de los chats exportados, marcados como aviso.

- **v1.32 (8-oct-2026) · Los Word y Excel del chat también viajan.** Asier exportó un WhatsApp con un Word y no subió. Un .docx por dentro es un zip (empieza por «PK») y se tomaba por el zip del iPhone: no tenía .txt y se tiraba sin decir nada. Ahora `CompartirActivity` reconoce Word/Excel (.doc, .docx, .xls, .xlsx, .odt) por el nombre o por dentro, sueltos o dentro del zip, y los manda con los PDFs en `documentos`. Manifest: filtro `SEND` para esos tipos. El aviso dice «documento(s)». Servidor **2.7.881**: los guarda en la carpeta con su tipo y Azkarin lee los Word.

- **v1.31 (8-oct-2026) · Botón de LLAMAR en la burbuja.** Asier pidió a Azkarin «pásame el enlace para llamarle» y le salió el número en texto: la burbuja no pinta enlaces `tel:` ni botones. Ahora, si la respuesta trae un teléfono (un enlace `tel:` de llamar_a o un número de nueve cifras en el texto), sale un botón verde «📞 LLAMAR AL 659 82 02 25» que llama por ZOIPER como los widgets (y si no, abre el marcador con el número puesto; sin permiso nuevo). El HTML que manda el servidor ya no se ve crudo.

- **v1.30 (19-ago-2026, más noche) · El envío a chorro: la memoria ya no revienta.** Asier, tras la v1.29: «acabo de intentar compartir otra vez el chat entero con imágenes y no me ha dicho absolutamente nada». Cuando la memoria revienta DE VERDAD, muere el proceso entero y ni el aviso de la v1.29 puede salir. La raíz era el envío: `cuerpo.toString()` montaba TODO el JSON en un solo texto gigante y `HttpURLConnection` lo guardaba entero OTRA VEZ antes de enviarlo — con un export gordo, más de cien megas de golpe. Ahora el cuerpo se escribe trozo a trozo directo a la conexión (`android.util.JsonWriter` + `setChunkedStreamingMode(0)`): el texto gigante ya no existe nunca. Y el reenvío con nombre («¿de quién es esto?») también caza `Throwable`. En el servidor (backend **2.7.401**), además, cada Compartir que ENTRA manda una notificación al móvil con lo guardado — aunque el aviso de pantalla se pierda, Asier se entera siempre.

- **v1.29 (19-ago-2026, noche) · Compartir nunca muere en silencio.** Con el justificante de Adrián (ficha 6557), Asier compartió el chat dos veces y no llegó nada — y la pantalla no dijo ni mu. Tres remiendos: **(1)** el hilo de trabajo caza `Throwable`, no solo `Exception` — si el móvil se queda sin memoria (`OutOfMemoryError`, posible con un vídeo gordo tras subir el tope de lectura en la v1.28), ahora sale el aviso con el motivo en vez de morir callado. **(2)** Antes de leer un archivo se mira su PESO y su tipo (`OpenableColumns.SIZE` + mime): un vídeo de más de 12 MB o cualquier cosa de más de 40 MB se salta SIN cargarla en memoria (y CONSTA en la cuenta de «se quedaron fuera»). **(3)** Compartir SOLO un PDF (el justificante de una reserva) funcionaba de milagro: el manifest lo aceptaba desde la v1.27 pero el código lo tiraba con «No he podido leer la conversación» porque el texto de relleno solo se ponía si había fotos — ahora los PDFs sueltos también cuentan.

- **v1.28 (19-ago-2026) · Los vídeos del chat también viajan — y Azkarin los VE.** Asier: «necesito que también pueda entender los vídeos». `CompartirActivity` reconoce los vídeos por dentro (la caja `ftyp` del MP4/3GP/MOV) o por el nombre, tanto sueltos en el export CON archivos como dentro del zip del iPhone, y los manda en `videos:[{nombre,base64}]` (topes: DOS vídeos por envío y 12 MB cada uno — más gordos, el ojo de Gemini no los puede mirar). El tope total del envío sube de 24 a 32 MB, y `leerUri` ya no corta los archivos a 8 MB (un vídeo llegaría roto): ahora corta a 40. El servidor (backend **2.7.399**) los guarda en la carpeta del cliente como `WA_<nombre original>` y **mirar_fotos_whatsapp también los ve** para sacar los muebles. El aviso final dice la verdad también de los vídeos (guardados / fuera por tamaño o por ser más de dos / servidor viejo). Manifest: filtro `SEND video/*`.

- **v1.27 (19-ago-2026) · Los PDFs del chat también viajan.** Asier: «quiero que se vea lo que se ha mandado — los presupuestos y los justificantes en PDF». `CompartirActivity` reconoce los PDFs por dentro (empiezan por %PDF) o por el nombre, tanto sueltos en el export CON archivos como dentro del zip del iPhone, y los manda en `documentos:[{nombre,base64}]` (tope: diez PDFs, ocho megas cada uno, presupuesto de bytes compartido con las fotos). El servidor (backend **2.7.398**) los guarda en la carpeta del cliente como `WA_<nombre original>` — el prefijo evita pisar los documentos oficiales. El aviso final dice la verdad también de los PDFs (guardados / no guardados con motivo / servidor viejo). Manifest: filtro `SEND application/pdf`. 🛑 Y marcha atrás pedida por Asier: la conversación en PDF ya NO se genera sola («eso ya está en el WhatsApp») — solo si la pide a Azkarin.

- **v1.26 (18-ago-2026) · Compartir con Azkarin LLEVA LAS FOTOS.** Asier: «arréglamelo por favor para que se pueda hacer por el camino que yo usé». El camino que usa es Compartir → Azkarin, y por ahí solo viajaba el texto: al exportar el chat CON archivos (Android manda el .txt y cada foto como archivos sueltos, `ACTION_SEND_MULTIPLE`), Azkarin ni salía en la lista de Compartir; y del .zip del iPhone se sacaba solo el .txt. Ahora `CompartirActivity` recoge las fotos de los dos sitios (se reconocen por sus primeros bytes, no por el nombre), las manda con el texto (`fotos:[{nombre,base64,mime}]`, topes: 30 fotos / 6 MB cada / 24 MB en total) y el servidor (backend **2.7.396**) las guarda en la carpeta del cliente en Drive, apuntando en el chat cuántas venían y cuántas entraron. El aviso final dice la verdad de las fotos — incluso si el servidor fuera viejo y no supiera guardarlas, lo dice en vez de callar. Camino de envío ÚNICO (`mandar()`): el reenvío con nombre («¿de quién es esto?») lleva las mismas fotos. Espera hasta 4 min cuando van fotos (los 15 s de siempre colgarían antes de que Drive acabe). Manifest: filtros `SEND_MULTIPLE */*` y `SEND image/*`, `largeHeap` para que un export gordo no tumbe la pantalla.

- **v1.23 (14-ago-2026) · «Compartir con Azkarin».** Asier: «necesito que Azkarin pueda ver los mensajes de WhatsApp, solo mirarlos, para poner en los partes las horas y lo que se ha dicho… y no me quiero jugar que me bloqueen». Nueva `CompartirActivity`: Azkarin aparece en la lista de Compartir del móvil, así que desde un chat de WhatsApp se hace «Exportar chat» (o Compartir mensajes) y la conversación entra en la app de un toque. Aguanta texto suelto, el .txt de Android y el .zip del iPhone. 🛑 NO se conecta a WhatsApp: solo recibe lo que Asier comparte a mano, igual que copiar y pegar — cero riesgo de bloqueo. Y es solo para MIRAR: no hay forma de contestar.

### v1.22 (13-ago-2026) — LAS ALARMAS QUE PONE AZKARIN SOLO
Asier: *«que me las ponga sin preguntar… cuando en una llamada se dice que hay que
hacer algo al de una hora, o el cliente ha dicho la hora, que la pongas en ese
momento, y que avise para que no se me pase nada»*.
- **`Datos.recogerAlarmas(ctx)`** (hilo propio): pregunta a `/api/widget/alarmas`, mete
  cada una en el reloj con `AlarmaActivity.aplicar(...)` y avisa al servidor de las que
  entraron DE VERDAD (`/api/widget/alarmas/puestas`). Solo cuenta como puesta la que el
  reloj cogió — si no, se reintenta en el siguiente vistazo.
- Se llama desde **los tres widgets** (refrescan cada media hora), **la burbuja** y **la
  pantalla principal**: cada vez que el móvil se asoma, recoge lo que haya.
- El servidor apunta las alarmas al transcribir las llamadas (backend 2.7.364); aquí
  solo se recogen. 🛑 El servidor no puede meter alarmas en el móvil por su cuenta.


### v1.21 (13-ago-2026) — LA ALARMA, SOLA Y DE IDA Y VUELTA
Asier probó la v1.20 desde la burbuja y salió lo que tenía que salir mal: Azkarin dijo
*«tienes la alarma lista en el botón de abajo»*… **y la burbuja no pinta botones**. Su
recado: *«que funcione sin tener que darle al botón, y que pueda quitarlas y ponerlas»*.
- **`AlarmaActivity.aplicar(...)`** — método estático que hace el trabajo y DEVUELVE en
  cristiano lo que ha pasado. Lo usa la pantalla del enlace **y la burbuja**.
- **`VozActivity`**: cuando la respuesta trae `accion:"alarma"`, la pone/quita **sola** y
  lo dice hablando. Sin botones, sin confirmar nada.
- **QUITAR** (`ACTION_DISMISS_ALARM` buscando por hora) y **VER** (`ACTION_SHOW_ALARMS`).
  Enlaces: `azkarwidget://alarma?q=quitar&h=7&m=0` y `azkarwidget://alarma?q=ver`.
- Si el reloj no dejara quitarla de una, abre la lista y LO DICE (nunca un toque muerto).


### v1.20 (13-ago-2026) — EL DESPERTADOR DE AZKARIN
Asier, tras un «recordatorio de calendario» de Azkarin que no despierta a nadie:
*«¿puedes hacer que Azkarin me pueda activar el despertador del móvil, que yo le diga y
ponerme alarmas?»*. Una PÁGINA WEB no puede poner alarmas (Android no se lo permite a
ninguna) — **pero esta APK sí**, que es una aplicación de verdad.
- Pantalla nueva invisible **`AlarmaActivity`**, con enlace propio
  `azkarwidget://alarma?h=5&m=55&t=Salir%20a%20por%20la%20gr%C3%BAa`.
- Pone la alarma en el reloj **sola** (`AlarmClock.ACTION_SET_ALARM` con `EXTRA_SKIP_UI`)
  y avisa con un mensajito: «⏰ Alarma puesta a las 05:55 · …».
- Si un reloj de otra marca obliga a confirmar, **plan B**: abre el reloj con la alarma
  escrita y lo DICE («dale a GUARDAR»). Nunca se da por puesta una alarma que no existe.
- Permiso `com.android.alarm.permission.SET_ALARM` (normal: no pregunta nada) y el reloj
  declarado en `<queries>` (Android 11+ esconde lo que no declaras).
- El chat de Azkarin (app v456) llama a este enlace y, si la APK no estuviera instalada,
  cae solo en el intent del reloj de siempre (guardar a mano).

- v1.0–v1.1 — Primeros widgets (burbuja de Azkarin + panel del día). v1.1: login sin
  autocorrector del teclado (arreglaba el usuario a escondidas) + botón PROBAR CONEXIÓN.
- v1.2 — Burbuja = walkie-talkie: tocas y hablas directo, sin abrir navegador ni app.
- v1.3 — Modo coche: la charla se queda abierta (tocas una vez, hablas y escuchas en bucle),
  el silencio NO cierra al momento (solo tras 3 min), pantalla siempre encendida.
- v1.4 — AUTOACTUALIZACIÓN a un toque: la app mira `apk/widgets-version.json` y, si hay
  versión nueva, sale el botón 🔄 ACTUALIZAR (y el widget lo avisa en su primera raya).
- v1.5 — Voz de Azkarin a 1,5×.
- v1.6 — Reproductor de la grabación de la llamada DENTRO de la conversación del widget.
- v1.7 — Botón ACTUALIZAR a prueba de balas: abre la descarga en el navegador (el
  instalador automático fallaba mudo en algunos Samsung).
- v1.8 — La grabación de la llamada se pone SOLA (autoplay, sin darle al play) y se maneja
  POR VOZ mientras suena: "a 1,5", "a dos", "más rápido", "más lento", "pausa", "sigue",
  "repite", "cierra". Mientras suena, el micro solo hace caso a esas órdenes (la propia
  llamada no dispara nada) y el silencio nunca cierra la tarjeta.
- v1.9 — La voz de Azkarin lee la respuesta ENTERA y seguida en el widget: se quitó el
  corte a 700 caracteres y el "Te he resumido, el resto en la app". Para textos que superan
  el tope del motor TTS (~4000 car.) se trocea por frases y se encola (QUEUE_ADD): suena de
  corrido y el micro se re-arma solo al terminar el ÚLTIMO trozo (los intermedios llevan
  utteranceId "azk_mid", que el listener ignora). Petición de Asier.
- v1.10 — El micro DEJA HABLAR con calma: la tolerancia al silencio antes de dar la frase por
  terminada sube de 1,8s a 4s (COMPLETE y POSSIBLY_COMPLETE) + MINIMUM_LENGTH 8s, para que a
  Asier (que habla pausado) no le corte a mitad cuando hace una pausa. OJO: el reconocedor de
  Google puede no respetar estos tiempos en algunos móviles; si sigue cortando, plan B =
  pulsar para terminar en vez de detectar el silencio. Petición de Asier.
- v1.11 — BOTÓN DE NAVEGACIÓN en el widget: al pedir "llévame a la mudanza de hoy" / "ruta al
  cliente X", Azkarin manda un dato estructurado (accion:'navegar' con maps_url/sygic_url) y el
  widget pinta botón(es) 🗺️ Google Maps / 🚚 Sygic que abren la app de mapas con un toque (antes
  eran enlaces que el widget borraba al limpiar URLs para la voz). Requiere backend 2.7.189.
- v1.12 — Enlaces de PDF / Drive TOCABLES dentro del walkie-talkie: al pedir un presupuesto o
  un informe, la tarjeta pinta el enlace como botón en vez de tragárselo al limpiar el texto
  para la voz (sobre la v1.11 de rutas).
- v1.13 — Los archivos se DESCARGAN SOLOS al móvil: PDF de borradores/informes y DOCX bajan
  sin tener que abrir el navegador ni buscar el enlace.
- v1.14 — **TERCER WIDGET: "📋 Azkar — repaso"** (lo que quedó colgado, con nombre y teléfono).
  Doce rayas en orden de urgencia (formularios → llamadas sin devolver → promesas → correos →
  borradores esperando el OK), se puede estirar a lo alto, tiene su ↻ y se refresca solo cada
  media hora. Tocarlo abre la app DIRECTA en la pestaña Repaso (`?ir=repaso`, app v382).
  SOLO LECTURA: lo que Asier tacha en la app deja de salir aquí. Si no puede actualizar LO DICE
  y enseña la hora de lo último que trajo — nunca hace pasar por de ahora lo de antes. Pide
  `?lineas=12` al servidor para que el *"… y N más"* nunca se caiga fuera de la pantalla
  (requiere backend 2.7.235). Cache propia (`cache_rep_*`), acción `REFRESCAR_REPASO` y códigos
  de PendingIntent 4/5 — nada de lo del widget del resumen se toca.
- v1.15 — **UN BOTÓN POR COSA, Y CADA UNO A SU SITIO.** Cada raya de los dos paneles (repaso y
  resumen) lleva a su derecha un botón que hace lo suyo: 📞 llama **con Zoiper** (la centralita
  de Asier, `com.zoiper.android.app`), ✉️ abre el correo ya escrito a esa persona, 📄 abre su
  ficha. El botón solo se pinta si de verdad lleva a algún sitio (`Accion.tieneBoton()`); si no,
  no hay botón — nunca un toque muerto. A dónde va cada uno lo decide el CÓDIGO del servidor
  (`_accionDe` en `api/repaso-lunes.js`, backend 2.7.237), jamás el modelo. Si Zoiper no coge la
  llamada se prueban cuatro formas más, luego Zoiper a secas con el número copiado, y por último
  el marcador normal — y en cada caso lo DICE con un aviso. No se pide el permiso CALL_PHONE.
  Un roce en el texto sigue abriendo la app: llamar exige tocar el botón a propósito. Además el
  panel del resumen **nace alto (250dp ≈ 8 rayas) y admite hasta 16**: antes nacía con 140dp y
  Asier lo tenía estirado a pantalla completa con medio panel en blanco por debajo. La cuenta de
  cuántas rayas caben vive **una sola vez** en `Rayas.java` (la usan los dos paneles) y el aviso
  ⚠️ se mete con un mapa que mueve texto Y botón a la vez, para que un botón no pueda quedarse
  nunca con la persona equivocada. Códigos de PendingIntent 100..111 (repaso) y 200..215
  (resumen), cada raya con su propia dirección `azkarwidget://<panel>/<widget>/<raya>`.
- v1.16 — **CUARTO WIDGET: "👷 Azkar — trabajo de hoy (equipo)"**, el panel GRANDE de la tablet
  de los chicos. Lo pidió Asier así: *«que tenga un widget grande, por lo menos que ocupe toda
  la pantalla, para que lo vean bien claro DÓNDE ESTÁ»*. Nace a 320x460dp (≈13 rayas) y admite
  hasta **20**; las rayas van clavadas a 30dp y la cabecera a 54dp para que la cuenta de
  "cuántas caben" sea EXACTA y el *"… y N más"* no se salga nunca de la pantalla. Las
  **direcciones salen a 20sp, en negrita y en azul oscuro** (el resto, 16sp): es lo que un chico
  busca de un vistazo desde la furgoneta. Cada raya lleva su botón: 📍 mapa, 📄 el parte de
  trabajo, 📋 el plan entero. Cómo se pinta cada raya (`estilo`: dia | direccion | titulo |
  aviso | normal) viaja **DENTRO de la misma casilla que el botón**, no en una lista aparte, para
  que el texto de una raya no pueda quedarse nunca con el botón ni con el tamaño de otra — que
  es justo el fallo que mandaría a un chico a la dirección de otro cliente.
  **La tablet NUNCA lleva el usuario y la clave de Asier**: se instala desde el botón de la
  página de operarios y el enlace del portal viaja dentro de la propia dirección de instalación
  (`intent://equipo?u=…#Intent;scheme=azkarwidget;…;S.browser_fallback_url=<APK>;end`), así que
  nadie tiene que teclear un token de 40 letras. Si un botón fallara, la vuelta atrás es **el
  plan de trabajo de ellos**, jamás la pantalla de Asier (`AccionActivity.deReserva`). Cache
  propia (`cache_eq_*`), acción `REFRESCAR_EQUIPO`, códigos de PendingIntent 6/7 + 300..319, y
  se refresca solo cada media hora. Requiere backend 2.7.248 (`/api/equipo/<token>/hoy.json`).
- v1.17 — **AZKARIN YA SABE DÓNDE ESTÁS: LA UBICACIÓN EN LA PROPIA APK.** Asier: *«no me
  sale para activar la ubicación en la APK, yo uso la APK, no la app de Chrome»*. Y tenía
  razón: el walkie-talkie hablaba con Azkarin **sin decirle nunca desde dónde**, y la APK ni
  siquiera pedía el permiso (`AndroidManifest` solo tenía internet, micro e instalar), así que
  el aviso no salía jamás. Ahora la APK pide `ACCESS_FINE_LOCATION`/`ACCESS_COARSE_LOCATION`,
  y al abrir la burbuja te sale el permiso de Android de toda la vida. Con eso, `Datos.chat()`
  manda `ubicacion` (lat/lon/precisión/momento) con cada frase y Azkarin te dice **los
  kilómetros y los minutos** hasta donde sea (backend 2.7.300/2.7.301).
  - **NI RASTREO NI BATERÍA:** la posición se lee **solo mientras la tarjeta está abierta**
    (`Ubic.arranca` al abrir, `Ubic.para` en `onDestroy`). En cuanto se cierra, se suelta el
    GPS: aquí no se sigue a nadie en segundo plano ni se guarda por dónde has ido.
  - **RED + GPS A LA VEZ**, quedándose con la lectura más nueva (dentro de un edificio la red
    contesta en segundos y el GPS puede no contestar nunca), con el `LocationManager` de
    siempre — sin Google Play Services, que el android.jar es API 25.
  - **UNA POSICIÓN VIEJA NO SE MANDA** (caduca a los 5 min): calcular la ruta desde donde ya
    no estás es peor que no calcularla. Si no hay posición, se manda el MOTIVO
    (`ubicacion_error`: denegado / sin señal) y Azkarin lo explica en vez de callarse.
  - **EL PERMISO DE UBICACIÓN NO PUEDE DEJARTE SIN HABLAR:** va aparte del micro (código 8);
    si dices que no, el walkie-talkie sigue funcionando exactamente igual, solo que sin tiempos.
  - Firmada con la MISMA `firma.jks` (SHA-256 d90d2e4a…): se instala **encima**, sin desinstalar.
- v1.18 — **EL PERMISO DE UBICACIÓN YA SALE DE VERDAD (arreglo del fallo de la v1.17).**
  Asier, con la 1.17 instalada: *«no sale permiso de ubicación para aceptar»*, y en Ajustes
  la app seguía enseñando solo Micrófono. El permiso ESTABA bien puesto en el manifest; lo
  que fallaba era **cuándo se pedía**. Dos cosas, y la segunda es la gorda:
  1. Con el micro YA concedido, se pedía la ubicación **y a la vez se empezaba a escuchar**.
  2. **`onPause()` cerraba la tarjeta** (`cierraYa()`) — y abrir un aviso de permiso provoca
     un `onPause`. O sea: el aviso salía y **se cerraba solo en el mismo instante**, sin dar
     tiempo a darle a Permitir. Por eso parecía que no salía nada.
  Ahora hay una marca `pidiendoPermiso`: mientras hay un aviso de permiso en pantalla, la
  tarjeta **NO se cierra** (`onPause` se salta el cierre), y **no se escucha nada** hasta que
  Asier contesta. Un aviso cada vez: primero la ubicación, y al contestar sigue el camino de
  siempre del micro. Si dice que NO, el walkie-talkie funciona igual: solo se queda sin tiempos.
  Además, **la versión sale a la vista** en la primera pantalla ("Widgets de Azkar · v1.18"),
  para saber de un vistazo si la actualización entró de verdad.
- v1.19 — **EL PERMISO SE PIDE EN LA PANTALLA DE LA APP, NO EN LA BURBUJA (así SÍ sale).**
  Con la v1.18 seguía sin poder aceptarse. La razón de fondo estaba en el manifest: la
  tarjeta del walkie-talkie (`VozActivity`) es **`android:noHistory="true"`** y con tema de
  **diálogo** — es decir, **Android la destruye en cuanto le sale cualquier ventana encima**.
  El aviso del permiso es una ventana encima: la tarjeta moría, el aviso se iba con ella y
  `onRequestPermissionsResult` no llegaba NUNCA. Ninguna marca interna puede evitar eso: lo
  hace el sistema, no nuestro código. Por eso en la pantalla normal de la app el permiso sí
  salía y en la burbuja no.
  Ahora el permiso de ubicación se pide en **`MainActivity`** (la primera pantalla de la app,
  una pantalla normal donde los avisos se pueden contestar con calma) al abrirla, y se dice
  en claro si quedó permitido o no. La burbuja **ya no intenta** sacar el aviso: si hay
  permiso, usa la posición; y si no, sigue hablando igual, solo que sin decir tiempos.
  Se mantiene la marca `pidiendoPermiso` de la v1.18 para el permiso del micro.
