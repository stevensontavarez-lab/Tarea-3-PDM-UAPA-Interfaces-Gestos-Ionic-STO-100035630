(function () {
  if (window.location.protocol !== 'file:') return;

  const projectHeading = document.querySelector('.project-heading');
  if (projectHeading) {
    const notice = document.createElement('p');
    notice.className = 'project-meta';
    notice.textContent =
      'Para ver el mapa, el GPS y los sensores, abre abrir-carnest-chrome.cmd; no abras index.html directamente.';
    projectHeading.append(notice);
  }

  const assetVersion = '20261216-2257';
  const ionicLoader = 'https://cdn.jsdelivr.net/npm/@ionic/core@8.7.6/dist/ionic/ionic.esm.js';
  const storageLoader = 'https://cdn.jsdelivr.net/npm/@ionic/storage@4.0.0/+esm';
  const stylesheets = [
    'https://cdn.jsdelivr.net/npm/@ionic/core@8.7.6/css/ionic.bundle.css',
    'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap'
  ];
  const scripts = [
    'sync-config.js',
    'detector_red/network.service.js',
    'modo_offline/offline-storage.service.js',
    'modo_offline/sync.service.js',
    'app.js',
    'connectivity-feature.js'
  ];

  Promise.all(stylesheets.map(loadStylesheet))
    .then(() => loadModule(ionicLoader))
    .then(async () => {
      const [ionicons, icons] = await Promise.all([
        import('https://cdn.jsdelivr.net/npm/ionicons@8.1.1/dist/esm/index.js'),
        import('https://cdn.jsdelivr.net/npm/ionicons@8.1.1/icons/index.mjs')
      ]);
      const names = [
        'addOutline', 'airplaneOutline', 'appsOutline', 'bagAddOutline', 'bluetoothOutline',
        'carSportOutline', 'cartOutline',
        'checkmarkDoneOutline', 'checkmarkOutline', 'chevronBackOutline',
        'chevronForwardOutline', 'cloudOfflineOutline', 'createOutline',
        'documentTextOutline', 'eyeOutline', 'heart', 'heartOutline',
        'informationCircleOutline', 'personCircleOutline', 'personOutline',
        'pulseOutline', 'radioOutline', 'receiptOutline', 'refreshOutline',
        'scanOutline', 'searchOutline', 'shieldCheckmarkOutline', 'syncOutline',
        'trashOutline', 'wifiOutline'
      ];
      ionicons.addIcons(Object.fromEntries(names.map(name => [name, icons[name]])));
    })
    .then(async () => {
      const { Storage } = await import(storageLoader);
      const storage = new Storage();
      await storage.create();
      window.carnestIonicStorage = storage;
      document.documentElement.classList.add('ionic-ready');
      return scripts.reduce(
        (chain, source) => chain.then(() => loadClassicScript(source)),
        Promise.resolve()
      );
    })
    .catch(error => {
      console.error('No se pudo iniciar la vista web de CarNest.', error);
      const heading = document.querySelector('.project-heading');
      if (heading) {
        const message = document.createElement('p');
        message.className = 'project-meta';
        message.textContent = 'No se pudieron cargar los recursos web. Comprueba tu conexión a internet y recarga la página.';
        heading.append(message);
      }
    });

  function loadModule(source) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.type = 'module';
      script.src = source;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`No se pudo cargar el módulo ${source}.`));
      document.head.append(script);
    });
  }

  function loadStylesheet(source) {
    return new Promise((resolve, reject) => {
      const stylesheet = document.createElement('link');
      stylesheet.rel = 'stylesheet';
      stylesheet.href = source;
      stylesheet.onload = resolve;
      stylesheet.onerror = () => reject(new Error(`No se pudo cargar la hoja de estilos ${source}.`));
      document.head.append(stylesheet);
    });
  }

  function loadClassicScript(source) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `${source}?v=${assetVersion}`;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`No se pudo cargar el archivo ${source}.`));
      document.body.append(script);
    });
  }
})();
