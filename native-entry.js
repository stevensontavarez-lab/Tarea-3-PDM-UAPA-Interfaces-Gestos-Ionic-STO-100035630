if (window.location.protocol !== 'file:') {
  const [capacitor, networkPlugin, storageModule] = await Promise.all([
    import('@capacitor/core'),
    import('@capacitor/network'),
    import('@ionic/storage')
  ]);
  await import('./register-icons.js');
  if (import.meta.env.DEV) {
    await loadIonicDevElements();
  } else {
    const ionicLoader = await import('@ionic/core/loader');
    await ionicLoader.defineCustomElements(window);
  }
  await import('@ionic/core/css/ionic.bundle.css');
  document.documentElement.classList.add('ionic-ready');
  window.carnestNativeConnectivity = capacitor.Capacitor.isNativePlatform()
    ? capacitor.registerPlugin('CarNestConnectivity')
    : null;

  const storage = new storageModule.Storage();
  await storage.create();
  window.carnestIonicStorage = storage;

  await import('./detector_red/network.service.js');
  if (capacitor.Capacitor.isNativePlatform()) {
    window.carnestNetworkService.setNativeNetwork(networkPlugin.Network);
  }
  await import('./sync-config.js');
  await import('./modo_offline/offline-storage.service.js');
  await import('./modo_offline/sync.service.js');
  await import('./app.js');
  await import('./location-sensors.js');
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'connectivity-feature.js';
    script.onload = resolve;
    script.onerror = () => reject(new Error('No se pudo cargar el módulo de conectividad.'));
    document.body.append(script);
  });

  if (new URLSearchParams(window.location.search).get('screen') === 'location') {
    const locationLink = document.querySelector('.menu-link[data-go="location"]');
    if (!locationLink) throw new Error('No se encontró el acceso a Geolocalización y Sensores.');
    locationLink.click();
  }
}

function loadIonicDevElements() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.type = 'module';
    script.src = 'https://cdn.jsdelivr.net/npm/@ionic/core@8.7.6/dist/ionic/ionic.esm.js';
    script.onload = resolve;
    script.onerror = () => reject(new Error('No se pudieron cargar los componentes de Ionic para desarrollo.'));
    document.head.append(script);
  });
}
