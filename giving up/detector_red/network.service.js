(function (global) {
  class NetworkService {
    constructor() {
      this.connected = Boolean(global.navigator && global.navigator.onLine);
      this.simulatedStatus = null;
      this.nativeConnectionType = 'unknown';
      this.nativeNetwork = null;
      this.isNative = false;
      this.connection = global.navigator && (
        global.navigator.connection ||
        global.navigator.mozConnection ||
        global.navigator.webkitConnection
      );
      this.listeners = new Set();
      this.initialized = false;
      this.nativeListener = null;
      this.nativeStatusEvents = 0;
      this.handleOnline = () => this.updateStatus(true);
      this.handleOffline = () => this.updateStatus(false);
      this.handleConnectionChange = () => this.notifyStatusChange();
    }

    setNativeNetwork(network) {
      if (this.initialized) {
        throw new Error('Configura el detector nativo antes de inicializar el servicio.');
      }
      if (!network || typeof network.getStatus !== 'function' || typeof network.addListener !== 'function') {
        throw new TypeError('El plugin de conectividad nativo no es válido.');
      }
      this.nativeNetwork = network;
      this.isNative = true;
    }

    initialize() {
      if (this.initialized) return;
      if (this.isNative) {
        this.initializeNativeNetwork();
      } else {
        global.addEventListener('online', this.handleOnline);
        global.addEventListener('offline', this.handleOffline);
        if (this.connection && typeof this.connection.addEventListener === 'function') {
          this.connection.addEventListener('change', this.handleConnectionChange);
        }
      }
      this.initialized = true;
    }

    initializeNativeNetwork() {
      this.nativeNetwork.addListener('networkStatusChange', status => {
        this.nativeStatusEvents += 1;
        this.updateStatus(status.connected, status.connectionType);
      }).then(listener => {
        if (!this.initialized) {
          listener.remove().catch(error => {
            console.error('No se pudo liberar el listener de conectividad.', error);
          });
          return;
        }
        this.nativeListener = listener;
        const eventCount = this.nativeStatusEvents;
        return this.nativeNetwork.getStatus().then(status => {
          if (eventCount === this.nativeStatusEvents) {
            this.updateStatus(status.connected, status.connectionType);
          }
        });
      }).catch(error => {
        console.error('No se pudo inicializar el estado de red nativo.', error);
      });
    }

    getStatus() {
      const connected = this.simulatedStatus
        ? this.simulatedStatus.connected
        : this.connected;
      return {
        connected,
        connectionType: !connected
          ? 'none'
          : this.simulatedStatus
            ? this.simulatedStatus.connectionType
            : this.getConnectionType(),
        radioGeneration: connected ? this.getRadioGeneration() : 'unknown'
      };
    }

    addListener(listener) {
      if (typeof listener !== 'function') {
        throw new TypeError('El listener de red debe ser una función.');
      }
      this.listeners.add(listener);
      listener(this.getStatus());
      return () => this.listeners.delete(listener);
    }

    updateStatus(connected, connectionType) {
      const previousStatus = this.getStatus();
      this.connected = connected;
      if (typeof connectionType === 'string') {
        this.nativeConnectionType = connectionType;
      }
      if (this.simulatedStatus) return;
      const currentStatus = this.getStatus();
      if (
        previousStatus.connected === currentStatus.connected &&
        previousStatus.connectionType === currentStatus.connectionType &&
        previousStatus.radioGeneration === currentStatus.radioGeneration
      ) return;
      this.notifyStatusChange();
    }

    setSimulatedStatus(connected, connectionType) {
      this.simulatedStatus = { connected, connectionType };
      this.notifyStatusChange();
    }

    notifyStatusChange() {
      if (!this.isNative && this.connection && !this.simulatedStatus) {
        this.connected = Boolean(global.navigator && global.navigator.onLine);
      }
      const status = this.getStatus();
      this.listeners.forEach(listener => listener(status));
    }

    getConnectionType() {
      if (!this.connected) return 'none';
      if (this.isNative) return this.nativeConnectionType;
      if (!this.connection || typeof this.connection.type !== 'string') return 'unknown';
      return this.connection.type === '5g' ? 'cellular' : this.connection.type;
    }

    getRadioGeneration() {
      if (!this.connected || !this.connection) return 'unknown';
      const reportedGeneration = this.connection.radioGeneration ||
        this.connection.cellularGeneration ||
        this.connection.generation ||
      (this.connection.type === '5g' ? '5g' : this.connection.effectiveType);
      return String(reportedGeneration).toLowerCase() === '5g' ? '5g' : 'unknown';
    }

    destroy() {
      if (!this.initialized) return;
      if (this.isNative) {
        if (this.nativeListener) {
          this.nativeListener.remove().catch(error => {
            console.error('No se pudo liberar el listener de conectividad.', error);
          });
          this.nativeListener = null;
        }
      } else {
        global.removeEventListener('online', this.handleOnline);
        global.removeEventListener('offline', this.handleOffline);
        if (this.connection && typeof this.connection.removeEventListener === 'function') {
          this.connection.removeEventListener('change', this.handleConnectionChange);
        }
      }
      this.listeners.clear();
      this.initialized = false;
    }
  }

  global.carnestNetworkService = new NetworkService();
})(window);
