# CarNest · Interfaces, conectividad y modo offline

Prototipo de Programación de Dispositivos Móviles (UAPA, STO-100035630). Conserva las pantallas y flujos existentes de CarNest —catálogo, favoritos, carrito, pedidos, cuenta y reserva— e integra como función destacada la conectividad solicitada:

- Indicador **En línea / Sin conexión** y barra superior con señal 5G y acceso rápido a Wi-Fi.
- Verificación de si el dispositivo está en la misma red Wi-Fi de la computadora.
- Guardado de datos local con `@ionic/storage`, con o sin conexión.
- Sincronización automática de pendientes al reconectar. Cada registro pasa a **Sincronizado** solo después de la confirmación del servidor.

## Entrega de conectividad

La carpeta [`giving up/`](./giving%20up/README.md) contiene la documentación, el diagrama, las capturas y las carpetas del detector y el modo offline. Se conserva el resto del prototipo y los ejercicios anteriores.

## Ejecutar CarNest

Requiere Node.js 24 o superior y .NET SDK 10. En la raíz del proyecto:

```powershell
npm.cmd install
dotnet run --no-launch-profile --project sync-api/CarNest.SyncApi.csproj
```

En otra terminal, inicia la app web:

```powershell
npm.cmd run dev
```

Abre la dirección que indica Vite. La sincronización requiere que la API permanezca encendida. Si cambia la IP local de la computadora, actualiza `CARNEST_SYNC_ENDPOINT` y `CARNEST_WIFI_STATUS_ENDPOINT` en [`sync-config.js`](./sync-config.js). Para Android, usa `npm.cmd run cap:add:android` (solo la primera vez) y luego `npm.cmd run android`.

Si abres `index.html` directamente en Chrome (`file://`), vuelve a cargar la pestaña con **Ctrl+Shift+R** para ver la versión actual. Para que el navegador se actualice automáticamente durante el desarrollo, inicia `npm.cmd run dev` desde la raíz y deja esa terminal abierta.

## Probar

1. Abre **Conectividad y modo offline** desde el menú o toca **Wi-Fi** en la barra superior.
2. Pulsa **Activar modo avión** y guarda un dato: queda **Pendiente** y muestra **Sin conexión**.
3. Pulsa **Activar Wi-Fi**: CarNest intenta sincronizar el registro con la API.
4. Con la API disponible, el registro aparece como **Sincronizado** solo tras su confirmación.

Los botones de modo avión y Wi-Fi simulan la conexión para la demostración y no modifican los ajustes de radio del teléfono.

El servidor HTTP y la dirección local son de demostración en una red privada; no expongas la API a internet.

## Repositorio

<https://github.com/stevensontavarez-lab/Tarea-3-PDM-UAPA-Interfaces-Gestos-Ionic-STO-100035630>
