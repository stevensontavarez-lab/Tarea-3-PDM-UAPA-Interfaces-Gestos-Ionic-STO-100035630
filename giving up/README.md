# CarNest · Detector de red y modo offline

## Alcance

Se conservan las pantallas anteriores de CarNest (catálogo, favoritos, carrito, cuenta, pedidos y reserva) y se destaca la función de conectividad solicitada:

1. Detecta la red y muestra **En línea** o **Sin conexión**.
2. Permite guardar datos en el dispositivo usando `@ionic/storage`.
3. Envía los registros pendientes automáticamente al recuperar internet y los marca **Sincronizado** únicamente después de la confirmación del servidor.

El acceso a conectividad aparece en el menú, en Mi cuenta y como botón **Wi-Fi** junto al indicador **5G** de la barra superior.

La aplicación completa actualizada está en [`index.html`](../index.html), con su lógica en [`app.js`](../app.js) y sus estilos en [`styles.css`](../styles.css).

En esta pantalla, el control **Modo avión** deja los datos pendientes y cambia el icono superior de Wi-Fi por el avión, sin cambiar el texto fijo **5G**. **Wi-Fi** restablece la conexión simulada e inicia la sincronización. El formulario tiene el botón **Sincronizar**: guarda primero en el dispositivo; si no hay conexión, muestra **«Estás sin conexión, tus datos se guardarán localmente»**. Al reconectar, aparece **Datos guardándose…** con un indicador animado. Durante el envío, cada registro también muestra **Sincronizando…**; al fallar, vuelve a **Pendiente**.

Desliza un registro hacia la izquierda para mostrar a la vez **Eliminar datos** y **Actualizar datos**. Actualizar abre la edición; confirma con **Actualizar datos** para guardar la versión local y sincronizarla cuando haya conexión. Deslizar hacia la derecha también revela **Eliminar datos**. Las flechas izquierda/derecha revelan las acciones correspondientes con el teclado.

Los controles **Modo avión** y **Wi-Fi** simulan los cambios dentro del prototipo; no modifican las radios reales del teléfono, cuyo control pertenece al sistema operativo. Al verificar la computadora, se muestra el nombre de la interfaz Wi-Fi que reporta la API y su dirección IP. Ese valor identifica la interfaz de red, no necesariamente el SSID de la red inalámbrica.

## Carpetas de la entrega

- [`detector_red/`](./detector_red/): código del detector de red, con estado y eventos de conexión del navegador y Capacitor Network.
- [`modo_offline/`](./modo_offline/): almacenamiento con `@ionic/storage`, migración de datos previos y sincronización automática.
- [`sync-api/Program.cs`](../sync-api/Program.cs): API ASP.NET Core de demostración que recibe y conserva registros.

## Diagrama de funcionamiento

![Diagrama del guardado y la sincronización](./diagramas/flujo-offline.svg)

El detector actualiza el indicador de red. Al guardar, el registro se conserva primero en el almacenamiento local con estado **Pendiente**. Si no hay internet, permanece en cola. Cuando vuelve la conexión, el servicio de sincronización envía cada registro a la API; solo tras recibir una respuesta válida lo cambia a **Sincronizado**. Si el envío falla, no se elimina ni se marca como completado y podrá intentarse otra vez.

## Capturas

Estas capturas muestran el modo sin conexión, el modo en línea y el estado de sincronización:

| Sin conexión: el dato queda pendiente | En línea: el dato aparece sincronizado |
|---|---|
| ![Vista offline de CarNest](./capturas/modo-offline.png) | ![Vista en línea de CarNest](./capturas/modo-online.png) |

## Ejecutar y probar

Requisitos: Node.js 24 o superior y .NET SDK 10. Desde la raíz del repositorio:

```powershell
npm.cmd install
dotnet run --no-launch-profile --project sync-api/CarNest.SyncApi.csproj
```

En otra terminal, inicia la aplicación:

```powershell
npm.cmd run dev
```

Abre la URL que muestra Vite. La sincronización requiere que la API esté encendida. Si cambió la IP local del computador, ajusta `CARNEST_SYNC_ENDPOINT` en [`sync-config.js`](../sync-config.js). Para probar el modo offline:

1. Inicia la API y abre **Conectividad y modo offline**.
2. Pulsa **Activar modo avión** y guarda un dato. Debe quedar **Pendiente** y mostrar **Sin conexión**.
3. Pulsa **Activar Wi-Fi**. CarNest intenta enviar los datos pendientes automáticamente.
4. Comprueba la red local. En una coincidencia, se indica que el dispositivo está conectado a la red local de la computadora.
5. Comprueba que los registros aparezcan **Sincronizado** con el contador de pendientes en cero.
6. Desliza una tarjeta sincronizada a la izquierda, edita el texto y pulsa **Actualizar datos**; verifica que muestra **Sincronizando…** y después **Sincronizado**.
7. Desliza la tarjeta a la derecha y pulsa **Eliminar datos**; desaparece del almacenamiento local.

En Android, `@capacitor/network` notifica cambios de red. Para guardar datos localmente, `@ionic/storage` usa el almacenamiento disponible del dispositivo. La API local usa HTTP solamente para la demostración y no debe exponerse a internet.

## Repositorio

<https://github.com/stevensontavarez-lab/Tarea-3-PDM-UAPA-Interfaces-Gestos-Ionic-STO-100035630>
