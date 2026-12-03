(function (global) {
  class SyncService {
    constructor(network, storage, notify) {
      this.network = network;
      this.storage = storage;
      this.notify = notify;
      this.sender = null;
      this.inFlight = null;
      this.lastConnected = network.getStatus().connected;
      this.unsubscribe = null;
    }

    initialize() {
      if (this.unsubscribe) return;
      this.unsubscribe = this.network.addListener(status => {
        const reconnected = !this.lastConnected && status.connected;
        this.lastConnected = status.connected;
        if (reconnected) this.startAutomaticSync();
      });

      if (this.lastConnected) this.startAutomaticSync();
    }

    setSender(sender) {
      if (typeof sender !== 'function') {
        throw new TypeError('El emisor de sincronización debe ser una función.');
      }
      this.sender = sender;
    }

    syncPending() {
      if (this.inFlight) return this.inFlight;
      this.inFlight = this.performSync().finally(() => {
        this.inFlight = null;
      });
      return this.inFlight;
    }

    async performSync() {
      if (!this.network.getStatus().connected) {
        this.notify('Sin conexión. Los datos se mantienen guardados en este dispositivo.');
        return { synced: 0, pending: (await this.storage.getPendingRecords()).length };
      }

      const pending = await this.storage.getPendingRecords();
      if (pending.length === 0) return { synced: 0, pending: 0 };
      if (!this.sender) {
        this.notify('No hay un servidor configurado. Los datos permanecen pendientes.');
        return { synced: 0, pending: pending.length, serverAvailable: false };
      }

      let synced = 0;
      let failed = 0;
      for (const record of pending) {
        if (!this.network.getStatus().connected) break;
        this.notify('Datos guardándose…', { type: 'record-sync-start', id: record.id });
        try {
          const accepted = await this.sender(record);
          if (accepted !== true) {
            throw new Error('El servidor no confirmó la recepción del registro.');
          }
          const updated = await this.storage.markSynced(record.id, record.content);
          if (updated.status === 'synced') {
            synced += 1;
            this.notify('Dato sincronizado.', { type: 'record-sync-complete', id: record.id });
          } else {
            this.notify('El dato cambió durante el envío y permanece pendiente.', {
              type: 'record-sync-fail',
              id: record.id
            });
          }
        } catch (error) {
          failed += 1;
          this.notify('El dato sigue pendiente; se volverá a intentar al recuperar la conexión.', {
            type: 'record-sync-fail',
            id: record.id
          });
          console.error(`No se pudo sincronizar el registro "${record.id}".`, error);
        }
      }

      if (synced > 0) await this.storage.recordSuccessfulSync();
      const remaining = (await this.storage.getPendingRecords()).length;
      const message = failed
        ? `Sincronización terminada: ${synced} sincronizado(s), ${remaining} pendiente(s).`
        : `Sincronización terminada: ${synced} registro(s) sincronizado(s).`;
      this.notify(message);
      return { synced, pending: remaining, failed };
    }

    startAutomaticSync() {
      this.syncPending().catch(error => {
        console.error('Falló la sincronización automática.', error);
        this.notify('No se pudo completar la sincronización. Los datos siguen pendientes.');
      });
    }

    destroy() {
      if (this.unsubscribe) this.unsubscribe();
      this.unsubscribe = null;
    }
  }

  global.carnestSyncService = SyncService;
})(window);
