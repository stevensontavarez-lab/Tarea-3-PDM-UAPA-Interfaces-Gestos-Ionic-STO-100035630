# CarNest · Interfaces, conectividad y modo offline

Prototipo de Programación de Dispositivos Móviles (UAPA, STO-100035630). Conserva las pantallas y flujos existentes de CarNest —catálogo, favoritos, carrito, pedidos, cuenta y reserva— e integra como función destacada la conectividad solicitada:

- Indicador **En línea / Sin conexión** y barra superior con señal 5G, icono Wi-Fi no interactivo e indicador Bluetooth cuando el sistema confirma que está activo o conectado.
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

Abre la dirección que indica Vite. Para abrir directamente la pantalla de geolocalización en Google Chrome en Windows, ejecuta [`abrir-carnest-chrome.cmd`](./abrir-carnest-chrome.cmd) desde el Explorador de archivos. El script inicia Vite en `localhost:5173` y abre Chrome en `http://localhost:5173/?screen=location`; deja abierta la terminal del servidor mientras uses la app. También puedes iniciar Vite manualmente con `npm.cmd run dev` y abrir esa misma dirección en Chrome. La API y Vite deben permanecer encendidos mientras uses el escaneo y la sincronización. En el navegador de esta misma computadora, CarNest usa `localhost`; Android se conecta a la dirección LAN configurada como `computerHostIp` en [`sync-config.js`](./sync-config.js), que debe coincidir con la IP Wi-Fi del PC. El proyecto Android ya está incluido; compílalo con `npm.cmd run android` después de configurar Android Studio y el SDK.

No abras `index.html` directamente (`file://`): Chrome bloquea la carga local de los módulos que activan el mapa, GPS y sensores. La página mostrará un aviso y te indicará que uses el script de Chrome o Vite.

## Probar

1. Abre **Conectividad y modo offline** desde el menú. El icono Wi-Fi de la barra superior es solo un indicador visual.
2. Pulsa **Activar modo avión** y guarda un dato: queda **Pendiente** y muestra **Sin conexión**.
3. Pulsa **Activar Wi-Fi**: CarNest intenta sincronizar el registro con la API.
4. Con la API disponible, el registro aparece como **Sincronizado** solo tras su confirmación.

Los botones de modo avión y Wi-Fi simulan la conexión para la demostración y no modifican los ajustes de radio del teléfono.

## Ubicación, sitios y sensores

La pantalla **Geolocalización y Sensores** obtiene las coordenadas del dispositivo con GPS y muestra latitud, longitud, precisión y velocidad en recuadros. El botón azul centra el mapa en la posición actual y despliega marcadores de demostración alrededor de esa coordenada; los botones de categoría filtran hospitales, centros educativos, comida, parques o tiendas simulados. Estos pines son ejemplos para la presentación, no resultados de una búsqueda de establecimientos reales. Al iniciar el rastreo, el teléfono vibra si el entorno lo admite. **Activar sensores** inicia la animación de los ejes y la brújula; sus valores son simulados.

## Conectividad inalámbrica nativa

La sección **Conexiones cercanas** de la pantalla existente permite elegir entre las radios de **Este teléfono** y las de la **Computadora**. Los resultados provienen del equipo elegido; no se generan dispositivos ni redes de prueba.

- **Bluetooth** usa Bluetooth clásico RFCOMM. Ambos teléfonos deben ejecutar CarNest, aceptar la solicitud del sistema para hacerse visibles y permitir los permisos de Bluetooth. Solo se confirma la conexión al abrirse el socket RFCOMM del servicio CarNest. WhatsApp no se conecta por Bluetooth genérico; sus funciones necesitan Internet.
- El indicador Bluetooth verde refleja el estado que el sistema confirma: Android puede informar si la radio está encendida; en Windows desde el navegador solo se muestra al confirmar un dispositivo conectado, porque esta integración no consulta el estado de encendido de la radio.
- **Wi-Fi Direct** usa la API Wi-Fi P2P de Android y confirma la conexión cuando el sistema informa que el grupo está formado. Ambos teléfonos deben admitir Wi-Fi Direct. El escaneo de dispositivos cercanos solo está disponible en la app Android instalada; el navegador y la API actual de Windows no exponen un escaneo Wi-Fi Direct.
- **Redes Wi-Fi** solicita el permiso de ubicación requerido para escanear (Android también puede limitar la frecuencia de escaneo). En Android 10 o superior, la conexión se solicita con `WifiNetworkSpecifier` y el diálogo del sistema; la app confirma el resultado al recibir `onAvailable`. Android no permite a la app cambiar silenciosamente la red global desde esta API. WEP, WPA1 y redes empresariales EAP no se admiten en este formulario.
- Para consultar la **Computadora** en Windows, ejecuta `dotnet run --project sync-api` en esa misma computadora y abre CarNest en `http://localhost:5173` para solicitar conexiones Wi-Fi desde Windows. El escaneo Wi-Fi usa `netsh`; Bluetooth usa la búsqueda clásica de Windows y puede incluir dispositivos guardados que no estén cerca. Bluetooth LE no se enumera con esa API. Al elegir un dispositivo Bluetooth de Windows, CarNest abre los ajustes oficiales; conectar o desconectar requiere confirmación allí, y el estado solo cambia cuando Windows lo confirma.
- **Transferir datos por Bluetooth en Windows** prepara un ZIP con los registros locales seleccionados y los archivos/fotos elegidos en `Descargas\CarNest-Transfers`, y abre el asistente oficial de Windows. Allí el usuario debe seleccionar el ZIP, el dispositivo emparejado y aceptar el envío. El historial de CarNest registra el paquete y deja su estado pendiente: el asistente no proporciona a esta aplicación una confirmación fiable de que el dispositivo receptor lo haya aceptado. El receptor debe admitir transferencia de archivos Bluetooth (OBEX).
- El navegador Windows no expone una API compatible para consultar el estado del NFC del equipo; por eso CarNest lo muestra como **No verificable**, no como activo.
- Si CarNest está abierto en Windows, seleccionar una red de la computadora permite solicitar la conexión desde ese equipo. La contraseña se envía únicamente por `localhost` y pasa en memoria a la API Wi-Fi nativa; Windows cifra la clave antes de guardarla en el perfil del usuario. CarNest no escribe la contraseña en un archivo. Si se selecciona una red detectada por Windows desde Android, la conexión se solicita desde el teléfono, no desde la computadora. No se envían contraseñas a través de la API local.

Las contraseñas Wi-Fi se mantienen solo durante la solicitud y no se guardan en CarNest. Las capacidades y los permisos dependen del fabricante y de la versión de Android; el usuario puede tener que activar la ubicación para escanear redes. Para compilar la implementación nativa, ejecuta `npm.cmd run cap:sync` y después `npm.cmd run android`.

El servidor HTTP y la dirección local son de demostración en una red privada; no expongas la API a internet.

## Repositorio

<https://github.com/stevensontavarez-lab/Tarea-3-PDM-UAPA-Interfaces-Gestos-Ionic-STO-100035630>

## Catálogo: fotos y referencias locales

Los precios en el catálogo son referencias publicadas en República Dominicana, consultadas el 9 de diciembre de 2026; no son ofertas propias de CarNest y pueden cambiar. El anuncio del Porsche figura como vendido. Las fotos son ilustrativas del modelo y no corresponden a las unidades de esos anuncios.

| Vehículo | Precio de referencia | Anuncio local |
| --- | ---: | --- |
| BMW M4 Competition xDrive 2022 | US$99,500 | [SuperCarros, anuncio 1651299](https://www.supercarros.com/bmw-m/1651299/) |
| Volvo XC60 B5 Momentum 2023 | US$28,900 | [MercadoCarros, referencia 4790](https://mercadocarros.do/vehiculos/volvo-xc60-2023-4790) |
| Porsche 911 Carrera S 2022 | US$230,000 | [CarrosRD, anuncio vendido](https://carrosrd.com/carros/Porsche/911/Carrera%20S/l-41345) |
| Audi Q5 Sportback S line 2024 | US$63,900 | [SuperCarros, anuncio 1636010](https://www.supercarros.com/audi-q5/1636010/) |

Las imágenes locales de `assets/` tienen estas licencias y atribuciones:

- `car-bmw-m4.jpg`: Alexander Migl, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:BMW_M4_(G82)_Competition_1X7A0305.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- `car-volvo-xc60.jpg`: LuvsMG481, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:2023_Volvo_XC60_T8_R-Line_rear.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- `car-porsche-911.jpg`: Alexander Migl, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Porsche_992_Carrera_S_coupe_IMG_5838.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- `car-audi-q5.jpg`: Charles, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Audi_Q5_Sportback_45_TFSI_(2024)_(54721710305).jpg), [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
