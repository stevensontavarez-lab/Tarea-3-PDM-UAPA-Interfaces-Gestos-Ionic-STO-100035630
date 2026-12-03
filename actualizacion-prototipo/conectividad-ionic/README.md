# Actualización del prototipo: conectividad con Ionic

Entrega organizada de la función de conectividad de CarNest: detector de red,
almacenamiento local con `@ionic/storage` y sincronización automática con la
API cuando se recupera internet.

> El código ejecutado por la aplicación principal se mantiene en la raíz del
> repositorio. Esta carpeta organiza una copia de los módulos de conectividad,
> la documentación y las capturas para revisar y presentar esta actualización.

## Contenido

- `detector_red/`: detector web y nativo con Capacitor Network.
- `modo_offline/`: persistencia de registros pendientes y sincronización.
- `sync-api/`: API ASP.NET Core que valida y confirma registros.
- `integracion/`: inicialización de Ionic Storage y configuración de endpoints.
- `diagramas/`: flujo de guardado y sincronización.
- `capturas/prototipo/`: pantallas del prototipo sin conexión y en línea.
- `capturas/codigo/`: capturas ilustrativas de los fragmentos de conexión.

## Mapa del código ejecutado

| Responsabilidad | Código organizado aquí | Código ejecutado en el proyecto |
| --- | --- | --- |
| Detector de red | [`detector_red/network.service.js`](./detector_red/network.service.js) | [`detector_red/network.service.js`](../../detector_red/network.service.js) |
| Guardar, editar y borrar datos locales | [`modo_offline/offline-storage.service.js`](./modo_offline/offline-storage.service.js) | [`modo_offline/offline-storage.service.js`](../../modo_offline/offline-storage.service.js) |
| Sincronización automática | [`modo_offline/sync.service.js`](./modo_offline/sync.service.js) | [`modo_offline/sync.service.js`](../../modo_offline/sync.service.js) |
| Inicializar `@ionic/storage` | [`integracion/native-entry.js`](./integracion/native-entry.js) | [`native-entry.js`](../../native-entry.js) |
| Configurar endpoints | [`integracion/sync-config.js`](./integracion/sync-config.js) | [`sync-config.js`](../../sync-config.js) |
| Envío HTTP desde la interfaz | — | [`app.js`](../../app.js) |
| API de recepción y confirmación | [`sync-api/Program.cs`](./sync-api/Program.cs) | [`sync-api/Program.cs`](../../sync-api/Program.cs) |
| Dependencias y comandos npm | — | [`package.json`](../../package.json) |

## Flujo

1. CarNest escucha el estado de conexión. En web usa los eventos del navegador;
   en una plataforma nativa utiliza `@capacitor/network`.
2. Al guardar, el registro se almacena primero con estado `pending` mediante
   `@ionic/storage`, aunque no haya conexión.
3. Al recuperar internet, `SyncService` envía los registros pendientes a
   `POST /api/records/sync`.
4. El servidor valida y persiste el dato. El cliente lo cambia a `synced`
   solamente cuando la respuesta confirma tanto `accepted` como el mismo ID.
5. Si el envío falla, el dato queda pendiente y se puede volver a intentar.

Los controles de modo avión y Wi-Fi de la demostración simulan cambios de red
dentro del prototipo; no controlan las radios reales del teléfono.

## Diagrama y capturas

![Diagrama del flujo offline y la sincronización](./diagramas/flujo-conectividad.svg)

Capturas del prototipo:

| Sin conexión | En línea |
| --- | --- |
| ![CarNest sin conexión con datos pendientes](./capturas/prototipo/modo-offline.png) | ![CarNest en línea con datos sincronizados](./capturas/prototipo/modo-online.png) |

Capturas de los códigos principales:

| Captura | Abrir directamente el código fuente del proyecto |
| --- | --- |
| [01 · Detector de red](./capturas/codigo/01-detector-de-red.svg) | [detector_red/network.service.js, línea 34](../../detector_red/network.service.js#L34) |
| [02 · Instalación de Ionic Storage](./capturas/codigo/02-instalacion-de-storage.svg) | [package.json, dependencias, línea 15](../../package.json#L15) · [native-entry.js, inicialización, línea 16](../../native-entry.js#L16) |
| [03 · Guardado local](./capturas/codigo/03-guardado-local.svg) | [modo_offline/offline-storage.service.js, línea 68](../../modo_offline/offline-storage.service.js#L68) |
| [04 · Sincronización automática](./capturas/codigo/04-sincronizacion-automatica.svg) | [modo_offline/sync.service.js, reconexión, línea 13](../../modo_offline/sync.service.js#L13) · [inicio de sincronización, línea 91](../../modo_offline/sync.service.js#L91) |
| [05 · Envío HTTP](./capturas/codigo/05-envio-http.svg) | [app.js, envío HTTP, línea 1182](../../app.js#L1182) · [sync-config.js, endpoint, línea 2](../../sync-config.js#L2) |
| [06 · Confirmación de la API](./capturas/codigo/06-api-confirmacion.svg) | [sync-api/Program.cs, endpoint, línea 51](../../sync-api/Program.cs#L51) |
| [07 · Instalación y ejecución](./capturas/codigo/07-instalacion-y-ejecucion.svg) | [package.json, comandos, línea 8](../../package.json#L8) · [README.md, instrucciones](../../README.md#L17) |

Las capturas son fragmentos resumidos; los enlaces abren los archivos fuente
completos usados por la aplicación principal.

## Instalar y ejecutar

Requisitos: Node.js 24 o superior y .NET SDK 10. Ejecuta los comandos desde la
raíz del repositorio (dos terminales):

```powershell
npm.cmd install
dotnet run --no-launch-profile --project sync-api/CarNest.SyncApi.csproj
```

En la segunda terminal:

```powershell
npm.cmd run dev
```

Abre la URL local que imprime Vite. La sincronización necesita que la API siga
ejecutándose. Para generar el build web:

```powershell
npm.cmd run build
```

La dirección de la API está en `sync-config.js`; actualízala si cambia la IP
local de la computadora. La API y el HTTP local son para demostración en una
red privada; no expongas el servidor a internet.

## Prueba rápida

1. Inicia la API y Vite.
2. En la pantalla de conectividad, activa modo avión y guarda un registro:
   debe quedar pendiente y guardado localmente.
3. Reactiva Wi-Fi: CarNest inicia el envío automático.
4. Confirma que el registro aparezca sincronizado solamente después de la
   respuesta de la API.

## Repositorio

GitHub: <https://github.com/stevensontavarez-lab/Tarea-3-PDM-UAPA-Interfaces-Gestos-Ionic-STO-100035630>
