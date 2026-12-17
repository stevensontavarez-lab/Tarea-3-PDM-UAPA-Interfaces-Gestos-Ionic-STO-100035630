(() => {
const plugin = window.carnestNativeConnectivity;
const panels = Array.from(document.querySelectorAll('[data-connectivity-panel]'));
const entryButtons = Array.from(document.querySelectorAll('[data-connectivity-open]'));
const wifiPassword = document.getElementById('wifi-network-password');
const wifiNetworkForm = document.querySelector('[data-wifi-network-form]');
const sourceButtons = Array.from(document.querySelectorAll('[data-connectivity-source]'));
const transferPanel = document.querySelector('[data-transfer-panel]');
const transferForm = document.getElementById('bluetooth-transfer-form');
const transferDeviceSelect = document.getElementById('bluetooth-transfer-device');
const transferRecordsCheckbox = document.getElementById('include-carnest-records');
const transferFilesInput = document.getElementById('bluetooth-transfer-files');
const transferStatus = document.querySelector('[data-transfer-status]');
const transferHistoryList = document.querySelector('[data-transfer-history]');
const transferHistoryEmpty = document.querySelector('[data-transfer-history-empty]');
const transferHistoryCount = document.querySelector('[data-transfer-history-count]');
const nfcStatus = document.querySelector('[data-nfc-status]');
const transferHistoryKey = 'carnest.bluetooth-transfer-history.v1';
const sources = {
  bluetooth: plugin ? 'phone' : 'computer',
  'wifi-networks': plugin ? 'phone' : 'computer'
};
let selectedWifiNetwork = null;
let bluetoothConnected = false;
let wifiDirectConnected = false;
let windowsBluetoothConnectedAddress = null;

sourceButtons.forEach(button => {
  button.setAttribute('aria-pressed', String(sources[button.dataset.connectivitySource] === button.dataset.source));
});
transferPanel.hidden = Boolean(plugin) || sources.bluetooth !== 'computer';
nfcStatus.textContent = plugin
  ? 'El prototipo Android no integra una comprobación nativa del estado de NFC.'
  : 'El navegador de Windows no expone el estado de NFC. CarNest no puede confirmar si el equipo tiene NFC activo.';
renderTransferHistory();

if (plugin) {
  plugin.addListener('bluetoothConnection', event => {
    bluetoothConnected = event.connected;
    setStatus('bluetooth', event.connected
      ? `Conexión establecida con ${event.name || 'el dispositivo'}.`
      : 'Dispositivo desconectado.');
    updateBluetoothDisconnectVisibility();
  });
  plugin.addListener('wifiDirectConnection', event => {
    wifiDirectConnected = event.connected;
    setStatus('wifi-direct', event.connected ? 'Conexión establecida.' : 'Conexión Wi-Fi Direct finalizada.');
    setDisconnectVisible('wifi-direct', event.connected);
    window.carnestSetWifiDirectStatus?.(event.connected);
  });
  plugin.addListener('wifiNetworkConnection', event => {
    window.carnestSetWifiNetworkStatus?.(event.connected);
    if (!event.connected) setStatus('wifi-networks', 'Conexión Wi-Fi finalizada.');
  });
}

document.addEventListener('click', event => {
  const openButton = event.target.closest('[data-connectivity-open]');
  if (openButton) {
    const type = openButton.dataset.connectivityOpen;
    openPanel(type);
    runSearch(type);
    return;
  }

  const sourceButton = event.target.closest('[data-connectivity-source]');
  if (sourceButton) {
    const type = sourceButton.dataset.connectivitySource;
    sources[type] = sourceButton.dataset.source;
    sourceButtons
      .filter(button => button.dataset.connectivitySource === type)
      .forEach(button => button.setAttribute('aria-pressed', String(button.dataset.source === sources[type])));
    clearList(type);
    if (type === 'bluetooth') {
      windowsBluetoothConnectedAddress = null;
      updateBluetoothDisconnectVisibility();
      transferPanel.hidden = Boolean(plugin) || sources.bluetooth !== 'computer';
    }
    runSearch(type);
    return;
  }

  const refreshButton = event.target.closest('[data-connectivity-refresh]');
  if (refreshButton) {
    runSearch(refreshButton.dataset.connectivityRefresh);
    return;
  }

  const disconnectButton = event.target.closest('[data-connectivity-disconnect]');
  if (disconnectButton) {
    disconnect(disconnectButton.dataset.connectivityDisconnect);
    return;
  }

  const deviceButton = event.target.closest('[data-connectivity-device]');
  if (deviceButton) {
    const type = deviceButton.dataset.connectivityType;
    if (type === 'wifi-networks') {
      selectWifiNetwork(deviceButton.dataset.ssid, deviceButton.dataset.security, deviceButton.dataset.passwordRequired === 'true');
    } else if (type === 'bluetooth' && sources.bluetooth === 'computer') {
      connectWindowsBluetooth(deviceButton.dataset.address);
    } else {
      connectDevice(type, deviceButton.dataset.address);
    }
  }
});

document.querySelector('[data-wifi-password-toggle]').addEventListener('click', event => {
  const visible = wifiPassword.type === 'password';
  wifiPassword.type = visible ? 'text' : 'password';
  event.currentTarget.setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
});

wifiNetworkForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!selectedWifiNetwork) {
    setStatus('wifi-networks', 'Selecciona una red.');
    return;
  }
  requestWifiConnection(wifiPassword.value);
});

transferForm.addEventListener('submit', event => {
  event.preventDefault();
  prepareBluetoothTransfer();
});

function openPanel(type) {
  panels.forEach(panel => {
    const active = panel.dataset.connectivityPanel === type;
    panel.hidden = !active;
    if (active) panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  entryButtons.forEach(button => {
    const active = button.dataset.connectivityOpen === type;
    button.setAttribute('aria-expanded', String(active));
    button.setAttribute('aria-pressed', String(active));
  });
}

async function runSearch(type) {
  clearList(type);
  setLoading(type, true);
  const source = sources[type] || 'phone';
  const sourceLabel = source === 'computer' ? ' en la computadora...' : '...';
  const label = (type === 'wifi-networks' ? 'Buscando redes Wi-Fi' : 'Buscando dispositivos') + sourceLabel;
  setStatus(type, label);

  try {
    let result;
    if (source === 'computer' && type === 'bluetooth') {
      result = await requestHost('bluetooth/devices');
      renderDevices(type, result.devices || [], 'computer');
    } else if (source === 'computer' && type === 'wifi-networks') {
      result = await requestHost('wifi/networks');
      renderWifiNetworks(result.networks || []);
      if (result.networks?.some(network => network.connected)) {
        window.carnestSetWifiNetworkStatus?.(true);
      }
    } else if (!plugin && type === 'wifi-direct') {
      setStatus(type, 'Para buscar dispositivos Wi-Fi Direct cercanos, abre CarNest instalada en Android, activa Wi-Fi y concede el permiso de dispositivos cercanos. El navegador de Windows no puede escanear Wi-Fi Direct.');
      return;
    } else if (!plugin) {
      setStatus(type, 'Esta búsqueda requiere la aplicación Android o el servicio local de Windows.');
      return;
    } else if (type === 'bluetooth') {
      const permissions = await plugin.requestBluetoothPermissions();
      if (!permissions.granted) {
        setStatus(type, 'No se concedieron los permisos.');
        return;
      }
      result = await plugin.startBluetoothScan();
      window.carnestSetBluetoothEnabled?.(result.enabled);
      if (!result.available) {
        setStatus(type, 'Bluetooth no está disponible en este dispositivo.');
        return;
      }
      if (!result.enabled) {
        setStatus(type, 'Bluetooth está desactivado.');
        return;
      }
      renderDevices(type, result.devices || [], 'phone');
    } else if (type === 'wifi-direct') {
      const permissions = await plugin.requestWifiDirectPermissions();
      if (!permissions.granted) {
        setStatus(type, 'No se concedieron los permisos.');
        return;
      }
      result = await plugin.scanWifiDirect();
      if (!result.available) {
        setStatus(type, 'Wi-Fi Direct no está disponible en este dispositivo.');
        return;
      }
      if (!result.enabled) {
        setStatus(type, 'Wi-Fi está desactivado.');
        return;
      }
      renderDevices(type, result.devices || []);
    } else {
      const permissions = await plugin.requestWifiScanPermissions();
      if (!permissions.granted) {
        setStatus(type, 'No se concedieron los permisos.');
        return;
      }
      result = await plugin.scanWifiNetworks();
      if (!result.available) {
        setStatus(type, 'Wi-Fi no está disponible en este dispositivo.');
        return;
      }
      if (!result.enabled) {
        setStatus(type, 'Wi-Fi está desactivado.');
        return;
      }
      renderWifiNetworks(result.networks || []);
    }

    const count = type === 'wifi-networks' ? (result.networks || []).length : (result.devices || []).length;
    setStatus(type, count > 0
      ? type === 'wifi-networks'
        ? `Redes encontradas${source === 'computer' ? ' en la computadora' : ''}: ${count}. Selecciona una red.`
        : source === 'computer'
          ? `Resultados Bluetooth en Windows: ${count}. Los dispositivos guardados pueden no estar cerca.`
          : `Dispositivos encontrados: ${count}.`
      : type === 'wifi-networks' ? 'No se encontraron redes.' : 'No se encontraron dispositivos.');
  } catch (error) {
    setStatus(type, errorMessage(error, type));
  } finally {
    setLoading(type, false);
  }
}

function renderDevices(type, devices, source) {
  const list = getList(type);
  if (type === 'bluetooth' && source === 'computer') {
    windowsBluetoothConnectedAddress = devices.find(device => device.connected)?.address || null;
    updateBluetoothDisconnectVisibility();
    populateTransferDevices(devices);
  }
  devices.forEach(device => {
    const detail = device.address || device.deviceAddress;
    if (!detail) return;
    const name = device.name || device.deviceName || 'Dispositivo sin nombre';
    const state = source === 'computer'
      ? device.connected ? 'Conectado a Windows'
        : device.remembered ? 'Guardado en Windows'
          : 'Detectado ahora'
      : detail;
    const actionLabel = type === 'bluetooth'
      ? source === 'computer'
        ? device.connected ? 'Conectado' : device.remembered ? 'Ajustes' : 'Emparejar'
        : 'Conectar'
      : 'Conectar';
    appendListItem(list, name, source === 'computer' ? `${state} · ${detail}` : state, () => {
      const button = list.lastElementChild.querySelector('button');
      button.dataset.connectivityDevice = '';
      button.dataset.connectivityType = type;
      button.dataset.address = detail;
    }, type === 'bluetooth' ? 'bluetooth-outline' : 'radio-outline', actionLabel);
  });
}

function populateTransferDevices(devices) {
  const pairedDevices = devices.filter(device => device.remembered || device.connected);
  transferDeviceSelect.replaceChildren();
  if (!pairedDevices.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No hay dispositivos emparejados en Windows';
    transferDeviceSelect.append(option);
    transferDeviceSelect.disabled = true;
    return;
  }

  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Selecciona un dispositivo emparejado';
  transferDeviceSelect.append(placeholder);
  pairedDevices.forEach(device => {
    const option = document.createElement('option');
    option.value = device.address;
    option.textContent = device.name || device.address;
    option.dataset.deviceName = device.name || device.address;
    transferDeviceSelect.append(option);
  });
  transferDeviceSelect.disabled = false;
}

async function prepareBluetoothTransfer() {
  const address = transferDeviceSelect.value;
  const files = Array.from(transferFilesInput.files || []);
  const submitButton = transferForm.querySelector('[data-transfer-submit]');
  if (!address) {
    setTransferStatus('Selecciona un dispositivo Bluetooth emparejado.');
    return;
  }
  if (!transferRecordsCheckbox.checked && files.length === 0) {
    setTransferStatus('Selecciona los datos de CarNest o agrega archivos/fotos.');
    return;
  }

  submitButton.disabled = true;
  setTransferStatus('Preparando el paquete local para Bluetooth...');
  try {
    const formData = new FormData();
    formData.append('deviceAddress', address);
    let records = [];
    if (transferRecordsCheckbox.checked) {
      if (!window.carnestOfflineStorage) throw new Error('OFFLINE_STORAGE_UNAVAILABLE');
      records = await window.carnestOfflineStorage.getRecords();
      formData.append('records', JSON.stringify(records));
    }
    files.forEach(file => formData.append('files', file, file.name));

    const endpoint = window.CARNEST_HOST_RADIO_ENDPOINT;
    if (!endpoint) throw new Error('WINDOWS_RADIO_UNAVAILABLE');
    const response = await fetch(`${endpoint}/bluetooth/transfer`, {
      method: 'POST',
      body: formData
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error || result.code || `HOST_HTTP_${response.status}`);
    }
    if (result.assistantOpened !== true || !result.packageName) {
      throw new Error('TRANSFER_ASSISTANT_NOT_OPENED');
    }

    const selectedOption = transferDeviceSelect.selectedOptions[0];
    const historyEntry = {
      packageName: result.packageName,
      deviceName: selectedOption.dataset.deviceName || selectedOption.textContent,
      recordCount: records.length,
      fileNames: files.map(file => file.name),
      createdAt: new Date().toISOString(),
      state: 'Asistente abierto; envío pendiente de confirmación en Windows'
    };
    saveTransferHistory(historyEntry);
    renderTransferHistory();
    setTransferStatus(`Paquete listo en Descargas\\CarNest-Transfers. Completa el envío a ${historyEntry.deviceName} en el asistente de Windows; CarNest no puede confirmar su resultado.`);
  } catch (error) {
    console.error('No se pudo preparar la transferencia Bluetooth.', error);
    setTransferStatus(transferErrorMessage(error));
  } finally {
    submitButton.disabled = false;
  }
}

function renderTransferHistory() {
  const entries = readTransferHistory();
  transferHistoryList.replaceChildren(...entries.map(entry => {
    const item = document.createElement('li');
    const heading = document.createElement('strong');
    heading.textContent = entry.packageName;
    const details = document.createElement('span');
    const contents = [
      entry.deviceName,
      entry.recordCount ? `${entry.recordCount} registros` : '',
      entry.fileNames.length ? `${entry.fileNames.length} archivo(s)` : '',
      new Date(entry.createdAt).toLocaleString()
    ].filter(Boolean);
    details.textContent = contents.join(' · ');
    const state = document.createElement('span');
    state.className = 'transfer-history-state';
    state.textContent = entry.state;
    item.append(heading, details, state);
    return item;
  }));
  transferHistoryCount.textContent = String(entries.length);
  transferHistoryEmpty.hidden = entries.length > 0;
}

function readTransferHistory() {
  const saved = localStorage.getItem(transferHistoryKey);
  if (!saved) return [];
  try {
    const entries = JSON.parse(saved);
    if (!Array.isArray(entries) || entries.some(entry =>
      !entry ||
      typeof entry.packageName !== 'string' ||
      typeof entry.deviceName !== 'string' ||
      !Array.isArray(entry.fileNames) ||
      typeof entry.createdAt !== 'string' ||
      Number.isNaN(Date.parse(entry.createdAt)) ||
      typeof entry.state !== 'string'
    )) {
      throw new Error('El historial local de transferencias tiene un formato inválido.');
    }
    return entries.slice(0, 20);
  } catch (error) {
    console.error('No se pudo leer el historial de transferencias.', error);
    setTransferStatus('No se pudo leer el historial de transferencias guardado en este navegador.');
    return [];
  }
}

function saveTransferHistory(entry) {
  const entries = [entry, ...readTransferHistory()].slice(0, 20);
  localStorage.setItem(transferHistoryKey, JSON.stringify(entries));
}

function setTransferStatus(message) {
  transferStatus.textContent = message;
}

function transferErrorMessage(error) {
  const message = String(error?.message || error || '');
  if (message.includes('WINDOWS_RADIO_UNAVAILABLE') || message.includes('Failed to fetch')) {
    return 'No se pudo acceder al servicio local de Windows. Inicia sync-api y vuelve a intentarlo.';
  }
  if (message.includes('BLUETOOTH_DEVICE_NOT_PAIRED')) {
    return 'Empareja el dispositivo desde los ajustes Bluetooth de Windows y actualiza la búsqueda.';
  }
  if (message.includes('TRANSFER_ASSISTANT_NOT_OPENED') || message.includes('BLUETOOTH_TRANSFER_ASSISTANT_FAILED')) {
    return 'No se pudo abrir el asistente Bluetooth de Windows.';
  }
  if (message.includes('OFFLINE_STORAGE_UNAVAILABLE')) {
    return 'No se pudieron leer los datos guardados de CarNest.';
  }
  if (message.includes('HOST_HTTP_413')) {
   return 'El paquete supera el límite de tamaño aceptado por el servicio local de Windows.';
  }
  return message || 'No se pudo preparar el paquete de transferencia.';
}

function renderWifiNetworks(networks) {
  const list = getList('wifi-networks');
  networks.forEach(network => {
    if (!network.ssid) return;
    const protection = network.security === 'unsupported'
      ? 'Seguridad no compatible'
      : network.requiresPassword ? 'Protegida' : 'Abierta';
    const signal = Number.isFinite(network.signalPercent)
      ? `Señal ${network.signalPercent}%`
      : Number.isFinite(network.signalLevel) ? `Señal ${network.signalLevel}/4` : 'Señal no disponible';
    const connected = network.connected ? ' · Conectada en Windows' : '';
    appendListItem(list, network.ssid, `${signal} · ${protection}${connected}`, () => {
      const button = list.lastElementChild.querySelector('button');
      button.dataset.connectivityDevice = '';
      button.dataset.connectivityType = 'wifi-networks';
      button.dataset.ssid = network.ssid;
      button.dataset.security = network.security || 'open';
      button.dataset.passwordRequired = String(network.requiresPassword);
    }, 'wifi-outline', 'Seleccionar');
  });
}

function appendListItem(list, title, detail, configureButton, iconName, actionLabel) {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  const iconContainer = document.createElement('span');
  iconContainer.className = 'connectivity-device-icon';
  const icon = document.createElement('ion-icon');
  icon.name = iconName;
  icon.setAttribute('aria-hidden', 'true');
  iconContainer.append(icon);
  const content = document.createElement('span');
  content.className = 'native-device-info';
  const titleLabel = document.createElement('span');
  titleLabel.className = 'native-device-name';
  titleLabel.textContent = title;
  const detailLabel = document.createElement('span');
  detailLabel.className = 'native-device-detail';
  detailLabel.textContent = detail;
  content.append(titleLabel, detailLabel);
  const action = document.createElement('span');
  action.className = 'native-device-action';
  action.textContent = actionLabel;
  button.append(iconContainer, content, action);
  item.append(button);
  list.append(item);
  configureButton();
}

function selectWifiNetwork(ssid, security, requiresPassword) {
  selectedWifiNetwork = { ssid, security, requiresPassword, source: sources['wifi-networks'] || 'phone' };
  if (security === 'unsupported') {
    wifiNetworkForm.hidden = true;
    setStatus('wifi-networks', 'Este tipo de seguridad Wi-Fi no admite conexión desde CarNest.');
    return;
  }
  wifiNetworkForm.hidden = !requiresPassword;
  wifiPassword.value = '';
  if (requiresPassword) {
    setStatus('wifi-networks', 'Introduce la contraseña.');
    wifiPassword.focus();
    return;
  }
  requestWifiConnection('');
}

async function requestWifiConnection(password) {
  const { ssid, security, requiresPassword, source } = selectedWifiNetwork;
  if (requiresPassword && !password) {
    setStatus('wifi-networks', 'Introduce la contraseña.');
    wifiPassword.focus();
    return;
  }
  const submitButton = wifiNetworkForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  setLoading('wifi-networks', true);
  setStatus('wifi-networks', 'Solicitando conexión...');
  try {
    const request = { ssid, security, password };
    const result = source === 'computer' && !plugin
      ? await requestHost('wifi/connect', { method: 'POST', body: JSON.stringify(request) })
      : await plugin.connectWifiNetwork(request);
    if (!result.connected) throw new Error('CONNECTION_FAILED');
    window.carnestSetWifiNetworkStatus?.(true);
    const connectedOn = source === 'computer' && plugin ? ' en este teléfono' : '';
    setStatus('wifi-networks', `Conexión aceptada. Conexión establecida${connectedOn}.`);
    window.carnestShowToast?.(`Conexión establecida${connectedOn}.`);
  } catch (error) {
    setStatus('wifi-networks', errorMessage(error, 'wifi-networks'));
  } finally {
    wifiPassword.value = '';
    submitButton.disabled = false;
    setLoading('wifi-networks', false);
  }
}

async function connectWindowsBluetooth(address) {
  setLoading('bluetooth', true);
  setStatus('bluetooth', 'Solicitando conexión en Windows...');
  try {
    const result = await requestHost('bluetooth/connect', {
      method: 'POST',
      body: JSON.stringify({ address })
    });
    if (!result.settingsOpened) throw new Error('WINDOWS_SETTINGS_NOT_OPENED');
    setStatus('bluetooth', 'Confirma la conexión en los ajustes Bluetooth de la computadora...');

    for (let attempt = 0; attempt < 20; attempt++) {
      const state = await requestHost(`bluetooth/devices/${encodeURIComponent(address)}`);
      if (state.device?.connected) {
        windowsBluetoothConnectedAddress = address;
        updateBluetoothDisconnectVisibility();
        setStatus('bluetooth', `Conexión establecida con ${state.device.name}.`);
        window.carnestShowToast?.('Conexión Bluetooth establecida en Windows.');
        return;
      }
      await new Promise(resolve => window.setTimeout(resolve, 1500));
    }

    setStatus('bluetooth', 'Completa la conexión en los ajustes de Windows; el sistema aún no la confirma.');
  } catch (error) {
    setStatus('bluetooth', errorMessage(error, 'bluetooth'));
  } finally {
    setLoading('bluetooth', false);
  }
}

async function connectDevice(type, address) {
  setLoading(type, true);
  setStatus(type, 'Conectando con el dispositivo...');
  if (type === 'wifi-direct') setDisconnectVisible(type, true);
  try {
    if (type === 'bluetooth') {
      const result = await plugin.connectBluetooth({ address });
      bluetoothConnected = result.connected === true;
      updateBluetoothDisconnectVisibility();
    } else {
      const result = await plugin.connectWifiDirect({ address });
      wifiDirectConnected = result.connected === true;
      window.carnestSetWifiDirectStatus?.(wifiDirectConnected);
    }
    if (type === 'bluetooth' && !bluetoothConnected || type === 'wifi-direct' && !wifiDirectConnected) {
      throw new Error('CONNECTION_FAILED');
    }
    setStatus(type, 'Conexión establecida.');
    if (type === 'wifi-direct') setDisconnectVisible(type, true);
    window.carnestShowToast?.('Conexión establecida.');
  } catch (error) {
    setStatus(type, errorMessage(error, type));
    if (type === 'wifi-direct' && !wifiDirectConnected) setDisconnectVisible(type, false);
  } finally {
    setLoading(type, false);
  }
}

async function disconnect(type) {
  try {
    if (type === 'bluetooth' && sources.bluetooth === 'computer') {
      await disconnectWindowsBluetooth();
      return;
    }
    if (!plugin) {
      setStatus(type, 'La desconexión está disponible desde la aplicación Android.');
      return;
    }
    if (type === 'bluetooth') {
      await plugin.disconnectBluetooth();
      bluetoothConnected = false;
      updateBluetoothDisconnectVisibility();
    } else {
      await plugin.disconnectWifiDirect();
      wifiDirectConnected = false;
      window.carnestSetWifiDirectStatus?.(false);
    }
    setDisconnectVisible(type, false);
    setStatus(type, 'Desconectado.');
  } catch (error) {
    setStatus(type, errorMessage(error, type));
  }
}

async function disconnectWindowsBluetooth() {
  const address = windowsBluetoothConnectedAddress;
  if (!address) {
    setStatus('bluetooth', 'Windows no informa un dispositivo Bluetooth conectado.');
    setDisconnectVisible('bluetooth', false);
    return;
  }

  setLoading('bluetooth', true);
  setStatus('bluetooth', 'Solicitando desconexión en Windows...');
  try {
    const result = await requestHost('bluetooth/disconnect', {
      method: 'POST',
      body: JSON.stringify({ address })
    });
    if (!result.settingsOpened) throw new Error('WINDOWS_SETTINGS_NOT_OPENED');
    setStatus('bluetooth', 'Confirma la desconexión en los ajustes Bluetooth de la computadora...');

    for (let attempt = 0; attempt < 20; attempt++) {
      const state = await requestHost(`bluetooth/devices/${encodeURIComponent(address)}`);
      if (!state.device?.connected) {
        windowsBluetoothConnectedAddress = null;
        updateBluetoothDisconnectVisibility();
        setStatus('bluetooth', 'Windows confirmó la desconexión.');
        return;
      }
      await new Promise(resolve => window.setTimeout(resolve, 1500));
    }

    setStatus('bluetooth', 'Completa la desconexión en los ajustes de Windows; el sistema aún informa que está conectado.');
  } catch (error) {
    setStatus('bluetooth', errorMessage(error, 'bluetooth'));
  } finally {
    setLoading('bluetooth', false);
  }
}

async function requestHost(path, options = {}) {
  const endpoint = window.CARNEST_HOST_RADIO_ENDPOINT;
  if (!endpoint) throw new Error('WINDOWS_RADIO_UNAVAILABLE');
  const response = await fetch(`${endpoint}/${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers
    }
  });
  const payload = response.headers.get('content-type')?.includes('json')
    ? await response.json()
    : {};
  if (!response.ok) {
    const message = [payload.code, payload.error, payload.detail].filter(Boolean).join(': ');
    throw new Error(message || `HOST_HTTP_${response.status}`);
  }
  return payload;
}

function getList(type) {
  return document.querySelector(`[data-connectivity-list="${type}"]`);
}

function clearList(type) {
  getList(type).replaceChildren();
  if (type === 'wifi-networks') {
    selectedWifiNetwork = null;
    wifiNetworkForm.hidden = true;
    wifiPassword.value = '';
  }
}

function setLoading(type, loading) {
  const status = document.querySelector(`[data-connectivity-status="${type}"]`);
  status.classList.toggle('is-loading', loading);
  status.setAttribute('aria-busy', String(loading));
  document.querySelector(`[data-connectivity-refresh="${type}"]`).disabled = loading;
  const disconnectButton = document.querySelector(`[data-connectivity-disconnect="${type}"]`);
  if (disconnectButton) disconnectButton.disabled = loading;
  sourceButtons
    .filter(button => button.dataset.connectivitySource === type)
    .forEach(button => { button.disabled = loading; });
}

function setStatus(type, message) {
  const status = document.querySelector(`[data-connectivity-status="${type}"]`);
  status.textContent = message;
  status.setAttribute('aria-busy', String(status.classList.contains('is-loading')));
}

function setDisconnectVisible(type, visible) {
  document.querySelector(`[data-connectivity-disconnect="${type}"]`).hidden = !visible;
}

function updateBluetoothDisconnectVisibility() {
  const connected = sources.bluetooth === 'computer'
    ? Boolean(windowsBluetoothConnectedAddress)
    : bluetoothConnected;
  setDisconnectVisible('bluetooth', connected);
  window.carnestSetBluetoothStatus?.(bluetoothConnected || Boolean(windowsBluetoothConnectedAddress));
}

function errorMessage(error, type) {
  const message = String(error?.message || error || '').toLowerCase();
  if (message.includes('host_http_403')) return 'La computadora rechazó la operación. Las conexiones Wi-Fi de Windows solo se solicitan desde esa misma computadora.';
  if (message.includes('failed to fetch') || message.includes('windows_radio_unavailable')) return 'No se pudo acceder al servicio local de Windows. Inicia sync-api en la computadora.';
  if (message.includes('unsupported_wifi_security')) return 'Este tipo de seguridad Wi-Fi no admite conexión desde CarNest.';
  if (message.includes('invalid_wifi_password')) return 'La contraseña debe tener entre 8 y 63 caracteres.';
  if (message.includes('windows_wifi_unavailable')) return 'Wi-Fi no está disponible o está desactivado en Windows.';
  if (message.includes('windows_profile_failed') || message.includes('windows_connection_failed')) return 'Windows rechazó la conexión. Verifica la contraseña y vuelve a intentarlo.';
  if (message.includes('windows_command_failed')) return 'Windows rechazó la solicitud de conexión.';
  if (message.includes('bluetooth_scan_failed')) return 'Bluetooth está desactivado o Windows no pudo completar la búsqueda.';
  if (message.includes('cancel')) return 'Solicitud de conexión cancelada.';
  if (message.includes('permission') || message.includes('denied')) return 'No se concedieron los permisos.';
  if (message.includes('location_disabled')) {
    return type === 'bluetooth'
      ? 'Activa la ubicación para descubrir dispositivos Bluetooth en esta versión de Android.'
      : 'Activa la ubicación para buscar redes Wi-Fi.';
  }
  if (message.includes('wifi_scan_unavailable')) return 'Android no permitió iniciar el escaneo de redes.';
  if (message.includes('wifi_scan_timeout')) return 'Android no devolvió resultados del escaneo.';
  if (message.includes('wifi_network_request_unsupported')) return 'Esta versión de Android no permite solicitar la conexión desde CarNest.';
  if (message.includes('wifi_unavailable')) return 'Wi-Fi no está disponible en este dispositivo.';
  if (message.includes('wifi_direct_scan_failed')) return 'No se pudo buscar dispositivos Wi-Fi Direct.';
  if (message.includes('bluetooth_scan_unavailable')) return 'No fue posible buscar dispositivos Bluetooth.';
  if (message.includes('bluetooth_server_unavailable')) return 'No fue posible iniciar la conexión Bluetooth.';
  if (message.includes('discoverability_declined')) return 'No se autorizó que este teléfono sea visible para otros dispositivos.';
  if (message.includes('unsupported_wifi_security')) return 'Este tipo de seguridad Wi-Fi no admite conexión desde Android.';
  if (type === 'bluetooth') return 'No fue posible establecer la conexión.';
  if (type === 'wifi-networks' && message.includes('unavailable')) return 'Conexión rechazada o no disponible. Verifica la contraseña y acepta la solicitud del sistema.';
  if (type === 'wifi-networks') return 'No se pudo establecer la conexión.';
  return 'No fue posible establecer la conexión.';
}
})();
