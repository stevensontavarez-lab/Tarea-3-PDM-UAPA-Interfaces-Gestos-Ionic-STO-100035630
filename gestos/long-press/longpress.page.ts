type IonicActionSheet = HTMLElement & {
  header: string;
  buttons: Array<{ text: string; icon?: string; role?: string; handler?: () => void }>;
  present(): Promise<void>;
};

export type FavoriteActions = {
  viewDetails: (row: HTMLElement) => void;
  addToCart: (row: HTMLElement) => void;
  newPurchase: (row: HTMLElement) => void;
  editNote: (row: HTMLElement) => void;
  remove: (row: HTMLElement) => void;
};

export function bindLongPressMenu(
  list: HTMLElement,
  actions: FavoriteActions
): void {
  let timer = 0;
  let triggered = false;

  list.addEventListener('pointerdown', event => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const row = target.closest<HTMLElement>('ion-item-sliding, [data-long-press]');
    if (!row || event.button > 0) return;
    triggered = false;
    timer = window.setTimeout(() => {
      triggered = true;
      const sheet = document.createElement('ion-action-sheet') as IonicActionSheet;
      sheet.header = row.querySelector('ion-label h2')?.textContent?.trim() || 'Vehículo';
      sheet.buttons = [
        { text: 'Ver detalles', icon: 'eye-outline', handler: () => actions.viewDetails(row) },
        { text: 'Agregar al carrito', icon: 'cart-outline', handler: () => actions.addToCart(row) },
        { text: 'Nueva compra', icon: 'bag-add-outline', handler: () => actions.newPurchase(row) },
        { text: 'Editar nota', icon: 'create-outline', handler: () => actions.editNote(row) },
        { text: 'Quitar de favoritos', icon: 'trash-outline', role: 'destructive', handler: () => actions.remove(row) },
        { text: 'Cancelar', role: 'cancel' }
      ];
      document.body.append(sheet);
      sheet.present();
    }, 550);
  });

  const cancel = (): void => window.clearTimeout(timer);
  list.addEventListener('pointerup', cancel);
  list.addEventListener('pointercancel', cancel);
  list.addEventListener('pointermove', cancel);
  list.addEventListener('click', event => {
    if (!triggered) return;
    event.preventDefault();
    event.stopPropagation();
    triggered = false;
  }, true);
}
