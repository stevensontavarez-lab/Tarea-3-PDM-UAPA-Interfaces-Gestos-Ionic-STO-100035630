(function (global) {
  const STORAGE_KEY = 'carnest.offline-records.v1';
  const LAST_SYNC_KEY = 'carnest.last-successful-sync.v1';
  const VALID_STATUSES = new Set(['pending', 'synced']);

  class OfflineStorageService {
    constructor(storage) {
      if (!storage || typeof storage.get !== 'function' || typeof storage.set !== 'function') {
        throw new TypeError('Se requiere una instancia inicializada de @ionic/storage.');
      }
      this.storage = storage;
      this.records = [];
      this.lastSuccessfulSync = null;
      this.initialized = false;
    }

    async initialize() {
      if (this.initialized) return;
      const savedRecords = await this.readValue(STORAGE_KEY, true);
      if (savedRecords !== null) {
        if (!Array.isArray(savedRecords) || savedRecords.some(record =>
          !record ||
          typeof record.id !== 'string' ||
          typeof record.content !== 'string' ||
          typeof record.createdAt !== 'string' ||
          !VALID_STATUSES.has(record.status)
        )) {
          throw new Error('Los datos locales guardados tienen un formato inválido.');
        }
        this.records = savedRecords;
      }

      const lastSync = await this.readValue(LAST_SYNC_KEY, false);
      if (lastSync !== null) {
        if (typeof lastSync !== 'string' || Number.isNaN(Date.parse(lastSync))) {
          throw new Error('La fecha de sincronización guardada tiene un formato inválido.');
        }
        this.lastSuccessfulSync = lastSync;
      }
      this.initialized = true;
    }

    async getRecords() {
      this.ensureInitialized();
      return this.records.map(record => ({ ...record }));
    }

    async getPendingRecords() {
      this.ensureInitialized();
      return this.records
        .filter(record => record.status === 'pending')
        .map(record => ({ ...record }));
    }

    async getLastSuccessfulSync() {
      this.ensureInitialized();
      return this.lastSuccessfulSync;
    }

    async recordSuccessfulSync() {
      this.ensureInitialized();
      const timestamp = new Date().toISOString();
      await this.storage.set(LAST_SYNC_KEY, timestamp);
      this.lastSuccessfulSync = timestamp;
      return timestamp;
    }

    async saveRecord(content) {
      this.ensureInitialized();
      const text = String(content).trim();
      if (!text) throw new TypeError('Escribe información antes de guardarla.');

      const record = {
        id: this.createId(),
        content: text,
        createdAt: new Date().toISOString(),
        status: 'pending'
      };
      const updated = [record, ...this.records];
      await this.persist(updated);
      this.records = updated;
      return { ...record };
    }

    async markSynced(id, sentContent) {
      this.ensureInitialized();
      const index = this.records.findIndex(record => record.id === id);
      if (index === -1) throw new Error(`No se encontró el registro "${id}".`);
      if (sentContent !== undefined && this.records[index].content !== sentContent) {
        return { ...this.records[index] };
      }
      if (this.records[index].status === 'synced') return { ...this.records[index] };

      const updated = this.records.map(record =>
        record.id === id ? { ...record, status: 'synced' } : record
      );
      await this.persist(updated);
      this.records = updated;
      return { ...this.records[index] };
    }

    async updateRecord(id, content) {
      this.ensureInitialized();
      const text = String(content).trim();
      if (!text) throw new TypeError('Escribe información antes de actualizarla.');
      const index = this.records.findIndex(record => record.id === id);
      if (index === -1) throw new Error(`No se encontró el registro "${id}".`);
      if (this.records[index].content === text) return { ...this.records[index] };

      const updated = this.records.map(record =>
        record.id === id ? { ...record, content: text, status: 'pending' } : record
      );
      await this.persist(updated);
      this.records = updated;
      return { ...this.records[index] };
    }

    async deleteRecord(id) {
      this.ensureInitialized();
      const updated = this.records.filter(record => record.id !== id);
      if (updated.length === this.records.length) {
        throw new Error(`No se encontró el registro "${id}".`);
      }
      await this.persist(updated);
      this.records = updated;
    }

    async readValue(key, parseLegacyJson) {
      const saved = await this.storage.get(key);
      if (saved !== null && saved !== undefined) return saved;

      const legacy = global.localStorage && global.localStorage.getItem(key);
      if (legacy === null || legacy === undefined) return null;
      const value = parseLegacyJson ? JSON.parse(legacy) : legacy;
      await this.storage.set(key, value);
      global.localStorage.removeItem(key);
      return value;
    }

    ensureInitialized() {
      if (!this.initialized) {
        throw new Error('El almacenamiento offline no se ha inicializado.');
      }
    }

    createId() {
      if (global.crypto && typeof global.crypto.randomUUID === 'function') {
        return global.crypto.randomUUID();
      }
      return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }

    async persist(records) {
      await this.storage.set(STORAGE_KEY, records);
    }
  }

  global.carnestOfflineStorage = new OfflineStorageService(global.carnestIonicStorage);
})(window);
