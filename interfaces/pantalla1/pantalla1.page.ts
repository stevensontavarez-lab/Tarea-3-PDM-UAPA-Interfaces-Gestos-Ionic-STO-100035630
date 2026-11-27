type IonicRefresher = HTMLElement & { complete(): Promise<void> };
type IonicRefreshEvent = Event & { target: IonicRefresher };

export function connectCatalogRefresh(
  refresher: HTMLElement,
  notify: (message: string) => void
): void {
  refresher.addEventListener('ionRefresh', event => {
    const refreshEvent = event as IonicRefreshEvent;
    window.setTimeout(async () => {
      await refreshEvent.target.complete();
      notify('Catálogo actualizado');
    }, 1100);
  });
}
