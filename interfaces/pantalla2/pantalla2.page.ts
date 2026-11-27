import { bindSwipeToDelete } from '../../gestos/swipe-eliminar/swipe.page';
import { bindLongPressMenu } from '../../gestos/long-press/longpress.page';
import type { FavoriteActions } from '../../gestos/long-press/longpress.page';

export function initializeFavorites(list: HTMLElement, actions: FavoriteActions): void {
  bindSwipeToDelete(list, actions.remove);
  bindLongPressMenu(list, actions);
}
