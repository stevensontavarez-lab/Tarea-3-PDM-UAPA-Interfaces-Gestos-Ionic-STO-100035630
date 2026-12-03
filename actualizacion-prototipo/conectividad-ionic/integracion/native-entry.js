if (window.location.protocol !== 'file:') {
  const [capacitor, networkPlugin, storageModule, ionicLoader, iconLoader] = await Promise.all([
    import('@capacitor/core'),
    import('@capacitor/network'),
    import('@ionic/storage'),
    import('@ionic/core/loader'),
    import('ionicons/dist/esm/loader.js')
  ]);
  await Promise.all([
    ionicLoader.defineCustomElements(window),
    iconLoader.defineCustomElements(window)
  ]);
  await import('@ionic/core/css/ionic.bundle.css');
  document.documentElement.classList.add('ionic-ready');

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
}
