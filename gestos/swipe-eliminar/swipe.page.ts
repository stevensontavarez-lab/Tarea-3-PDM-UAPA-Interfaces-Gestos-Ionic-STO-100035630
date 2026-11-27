type IonicAlert = HTMLElement & {
  header: string;
  message: string;
  buttons: Array<{ text: string; role?: string; handler?: () => void }>;
  present(): Promise<void>;
};

export function bindSwipeToDelete(
  list: HTMLElement,
  remove: (row: HTMLElement) => void
): void {
  list.addEventListener('click', event => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const option = target.closest<HTMLElement>('[data-remove-vehicle]');
    const row = option?.closest<HTMLElement>('ion-item-sliding');
    if (!row) return;

    const alert = document.createElement('ion-alert') as IonicAlert;
    alert.header = 'Eliminar favorito';
    alert.message = '¿Quieres quitar este vehículo de tu selección?';
    alert.buttons = [
      { text: 'Cancelar', role: 'cancel' },
      { text: 'Eliminar', role: 'destructive', handler: () => remove(row) }
    ];
    document.body.append(alert);
    alert.present();
  });
}
