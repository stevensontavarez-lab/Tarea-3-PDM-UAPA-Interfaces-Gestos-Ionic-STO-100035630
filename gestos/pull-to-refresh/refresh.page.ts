type IonicRefresher = HTMLElement & { complete(): Promise<void> };
type IonicRefreshEvent = Event & { target: IonicRefresher };

export function bindPullToRefresh(
  refresher: HTMLElement,
  update: () => Promise<void>
): void {
  refresher.addEventListener('ionRefresh', async event => {
    const source = (event as IonicRefreshEvent).target;
    try {
      await update();
    } finally {
      await source.complete();
    }
  });
}
