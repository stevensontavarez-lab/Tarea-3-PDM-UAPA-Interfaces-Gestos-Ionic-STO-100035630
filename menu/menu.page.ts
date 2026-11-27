type IonicMenu = HTMLElement & { close(): Promise<boolean> };

export function bindMenuNavigation(
  menu: IonicMenu,
  navigate: (screenId: string) => void
): void {
  menu.addEventListener('click', event => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const item = target.closest<HTMLElement>('[data-go]');
    if (!item) return;
    navigate(item.dataset.go || 'catalog');
    menu.close();
  });
}
