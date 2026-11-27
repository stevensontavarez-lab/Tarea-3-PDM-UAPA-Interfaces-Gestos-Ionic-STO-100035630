const screens = Array.from(document.querySelectorAll('.screen'));
const menu = document.querySelector('ion-menu[menu-id="main-menu"]');
const favoritesList = document.getElementById('favorites-list');
const zoomSurface = document.getElementById('zoom-surface');
const zoomImage = zoomSurface.querySelector('.zoom-image');
const cartList = document.getElementById('cart-list');
const cartEmpty = document.getElementById('cart-empty');
const cartSummary = document.getElementById('cart-summary');
const cartCountBadge = document.getElementById('cart-count');
const ordersList = document.getElementById('orders-list');
const ordersEmpty = document.getElementById('orders-empty');
const carouselTrack = document.getElementById('vehicle-carousel-track');
const carouselViewport = document.getElementById('vehicle-carousel');
const carouselSlides = Array.from(carouselTrack.querySelectorAll('.vehicle-slide'));
const carouselDots = Array.from(document.querySelectorAll('.carousel-dot'));
const carouselCounter = document.getElementById('carousel-counter');
let carouselIndex = 0;
let carouselPointerStart = null;
const vehicles = {
  m4: {
    name: 'BMW M4 Competition',
    detailName: 'BMW M4',
    subtitle: 'Competition Coupé · Azul metalizado',
    year: '2024',
    mileage: '12.500 km',
    fuel: 'Automático',
    horsepower: '510 HP',
    price: 'US$72.500',
    priceAmount: 72500,
    image: 'assets/carnest-car.svg',
    description: 'Motor 3.0 biturbo, tracción integral y caja automática. Historial de servicio verificado.'
  },
  x5: {
    name: 'Volvo XC60 Recharge',
    detailName: 'Volvo XC60',
    subtitle: 'Recharge híbrido · Azul metalizado',
    year: '2023',
    mileage: '18.200 km',
    fuel: 'Híbrido',
    horsepower: '455 HP',
    price: 'US$54.900',
    priceAmount: 54900,
    image: 'assets/carnest-suv.svg',
    description: 'SUV híbrido enchufable con interior premium, asistencia avanzada y autonomía eléctrica para el día a día.'
  },
  911: {
    name: 'Porsche 911 Carrera',
    detailName: 'Porsche 911',
    subtitle: 'Carrera Coupé · Rojo metalizado',
    year: '2022',
    mileage: '9.800 km',
    fuel: 'Automático',
    horsepower: '379 HP',
    price: 'US$98.000',
    priceAmount: 98000,
    image: 'assets/carnest-sport.svg',
    description: 'Deportivo icónico con motor bóxer, historial verificado y respuesta precisa en cada recorrido.'
  },
  audi: {
    name: 'Audi Q5 S line',
    detailName: 'Audi Q5',
    subtitle: 'S line quattro · Gris metalizado',
    year: '2024',
    mileage: '8.400 km',
    fuel: 'Híbrido',
    horsepower: '261 HP',
    price: 'US$48.900',
    priceAmount: 48900,
    image: 'assets/carnest-crossover.svg',
    description: 'SUV premium con tracción quattro, tecnología híbrida y un interior cómodo para cada viaje.'
  }
};
let selectedVehicle = vehicles.m4;
let cart = [];
let cartPurchaseVehicleId = null;
let activeToast = null;
let toastDismissTimer = null;
let orders = [];
let nextOrderNumber = 1;
let activeOrderId = null;
const favoriteNames = new Map([
  ['m4', 'BMW M4 Competition'],
  ['x5', 'Volvo XC60 Recharge'],
  ['911', 'Porsche 911 Carrera'],
  ['audi', 'Audi Q5 S line']
]);
const favoriteNotes = new Map();
const pendingRemovals = new WeakSet();

function selectCarouselSlide(index) {
  carouselIndex = (index + carouselSlides.length) % carouselSlides.length;
  carouselTrack.style.transform = `translateX(-${carouselIndex * 100}%)`;
  carouselSlides.forEach((slide, slideIndex) => {
    const active = slideIndex === carouselIndex;
    slide.setAttribute('aria-hidden', String(!active));
    slide.inert = !active;
  });
  carouselDots.forEach((dot, dotIndex) => {
    const active = dotIndex === carouselIndex;
    dot.classList.toggle('active', active);
    dot.setAttribute('aria-current', String(active));
  });
  carouselCounter.textContent = `${String(carouselIndex + 1).padStart(2, '0')} / ${String(carouselSlides.length).padStart(2, '0')}`;
}

document.querySelector('[data-carousel-prev]').addEventListener('click', () => selectCarouselSlide(carouselIndex - 1));
document.querySelector('[data-carousel-next]').addEventListener('click', () => selectCarouselSlide(carouselIndex + 1));
carouselDots.forEach((dot, index) => {
  dot.addEventListener('click', () => selectCarouselSlide(index));
});
carouselViewport.addEventListener('pointerdown', event => {
  if (event.target.closest('button')) return;
  carouselPointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
carouselViewport.addEventListener('pointerup', event => {
  if (!carouselPointerStart || event.pointerId !== carouselPointerStart.id) return;
  const deltaX = event.clientX - carouselPointerStart.x;
  const deltaY = event.clientY - carouselPointerStart.y;
  if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY)) {
    selectCarouselSlide(carouselIndex + (deltaX < 0 ? 1 : -1));
  }
  carouselPointerStart = null;
});
carouselViewport.addEventListener('pointercancel', () => { carouselPointerStart = null; });
selectCarouselSlide(0);

function goTo(id, notificationMessage = null) {
  const screen = document.getElementById(id);
  if (!screen || !screen.classList.contains('screen')) {
    console.error(`No se encontró la pantalla "${id}".`);
    return;
  }

  const previousScreen = screens.find(item => item.classList.contains('active'));
  screens.forEach(item => item.classList.toggle('active', item === screen));
  const menuScreen = id === 'new-order'
    ? (cartPurchaseVehicleId ? 'cart' : 'orders')
    : id === 'order-confirmation' ? 'orders' : id;
  document.querySelectorAll('.menu-link').forEach(item => {
    item.classList.toggle('selected', item.dataset.go === menuScreen);
  });
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('selected', item.dataset.go === id);
  });

  if (screen.tagName.toLowerCase() === 'ion-content') {
    screen.scrollToTop(0);
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (menu) menu.close();

  const entryMessages = {
    catalog: 'Estás accediendo a Explorar',
    favorites: 'Estás accediendo a favoritos',
    profile: 'Estás accediendo a Mi cuenta',
    cart: 'Estás accediendo a tu carrito'
  };
  if (previousScreen !== screen && (notificationMessage || entryMessages[id])) {
    showToast(notificationMessage || entryMessages[id]);
  }
}

document.addEventListener('click', event => {
  const purchaseButton = event.target.closest('[data-order-vehicle], [data-new-order]');
  if (purchaseButton) {
    startOrder(purchaseButton.dataset.orderVehicle || purchaseButton.dataset.newOrder);
    return;
  }

  const addButton = event.target.closest('[data-add-to-cart]');
  if (addButton) {
    addToCart(addButton.dataset.addToCart);
    return;
  }

  const target = event.target.closest('[data-go]');
  if (target) {
    event.preventDefault();
    const favoriteRow = target.closest('[data-vehicle-id]');
    if (favoriteRow && vehicles[favoriteRow.dataset.vehicleId]) {
      selectedVehicle = vehicles[favoriteRow.dataset.vehicleId];
      updateVehicleDetails();
    }
    if (target.dataset.go === 'detail') updateVehicleDetails();
    goTo(target.dataset.go, target.dataset.fabMessage || null);
    return;
  }

  const viewButton = event.target.closest('[data-view-vehicle]');
  if (viewButton) {
    const vehicle = vehicles[viewButton.dataset.viewVehicle];
    if (!vehicle) {
      console.error(`No se encontró el vehículo "${viewButton.dataset.viewVehicle}".`);
      return;
    }
    selectedVehicle = vehicle;
    updateVehicleDetails();
    goTo('detail');
  }
});

function startOrder(vehicleId, fromCart = false) {
  const vehicle = vehicles[vehicleId];
  if (!vehicle) {
    console.error(`No se encontró el vehículo "${vehicleId}".`);
    return;
  }
  selectedVehicle = vehicle;
  cartPurchaseVehicleId = fromCart ? vehicleId : null;
  updateVehicleDetails();
  prepareOrderForm();
  goTo('new-order');
}

function updateVehicleDetails() {
  zoomLevel = 1;
  zoomImage.style.transform = 'scale(1)';
  document.getElementById('detail-title').textContent = selectedVehicle.detailName;
  document.querySelector('.detail-subtitle').textContent = selectedVehicle.subtitle;
  document.querySelector('.detail-photo').setAttribute('aria-label', `Imagen ampliable del ${selectedVehicle.detailName}`);
  zoomImage.src = selectedVehicle.image;
  zoomImage.alt = `Imagen del ${selectedVehicle.detailName}, pellizca para ampliar`;
  document.querySelectorAll('.spec-grid strong').forEach((value, index) => {
    value.textContent = [selectedVehicle.year, selectedVehicle.mileage, selectedVehicle.horsepower][index];
  });
  document.querySelector('.description').textContent = selectedVehicle.description;
  document.querySelector('.price-dock > div > strong').textContent = selectedVehicle.price;
  document.querySelector('.selected-vehicle h3').textContent = selectedVehicle.name;
  document.querySelector('.selected-vehicle .muted').textContent = `${selectedVehicle.year} · ${selectedVehicle.subtitle.split(' · ').pop()}`;
  document.querySelector('.selected-vehicle strong').textContent = selectedVehicle.price;
  document.querySelector('.mini-photo').style.backgroundImage = `url("${selectedVehicle.image}")`;
  document.querySelector('.mini-photo').setAttribute('aria-label', `Imagen del ${selectedVehicle.name}`);
  document.querySelector('.order-vehicle-card > img').src = selectedVehicle.image;
  document.querySelector('.order-vehicle-card > img').alt = `Imagen del ${selectedVehicle.name}`;
  const reservationPrice = document.querySelector('.breakdown > div > strong');
  if (reservationPrice) reservationPrice.textContent = selectedVehicle.price;
}

function prepareOrderForm() {
  document.getElementById('order-vehicle-name').textContent = selectedVehicle.name;
  document.getElementById('order-vehicle-price').textContent = selectedVehicle.price;
  document.getElementById('order-customer-name').value = document.getElementById('profile-name').textContent.trim();
  document.getElementById('order-customer-email').value = document.getElementById('profile-email').textContent.trim();
}

function renderOrders() {
  ordersList.replaceChildren();
  ordersEmpty.hidden = orders.length > 0;
  orders.forEach(order => {
    const sliding = document.createElement('ion-item-sliding');
    sliding.className = 'order-row';
    sliding.dataset.orderId = order.id;

    const item = document.createElement('ion-item');
    item.setAttribute('button', '');
    item.setAttribute('detail', 'false');
    const icon = document.createElement('ion-icon');
    icon.setAttribute('slot', 'start');
    icon.setAttribute('name', 'car-sport-outline');
    item.append(icon);

    const label = document.createElement('ion-label');
    const name = document.createElement('h2');
    name.textContent = order.vehicleName;
    const details = document.createElement('p');
    details.textContent = `${order.id} · ${order.price}`;
    label.append(name, details);
    item.append(label);

    const badge = document.createElement('ion-badge');
    badge.setAttribute('slot', 'end');
    badge.setAttribute('color', order.status === 'Pedido completado' ? 'success' : 'primary');
    badge.textContent = order.status;
    item.append(badge);
    sliding.append(item);

    const options = document.createElement('ion-item-options');
    options.setAttribute('side', 'end');
    const deleteButton = document.createElement('ion-item-option');
    deleteButton.setAttribute('color', 'danger');
    deleteButton.dataset.deleteOrder = order.id;
    deleteButton.textContent = 'Eliminar';
    options.append(deleteButton);
    sliding.append(options);
    ordersList.append(sliding);
  });
}

function formatPrice(amount) {
  return `US$${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

function renderCart() {
  cartList.replaceChildren();
  const quantity = cart.reduce((total, item) => total + item.quantity, 0);
  const subtotal = cart.reduce((total, item) => total + vehicles[item.vehicleId].priceAmount * item.quantity, 0);
  cartCountBadge.hidden = quantity === 0;
  cartCountBadge.textContent = String(quantity);
  document.querySelector('.header-cart').setAttribute('aria-label', `Abrir carrito, ${quantity} productos`);
  cartEmpty.hidden = cart.length > 0;
  cartSummary.hidden = cart.length === 0;
  document.getElementById('cart-item-count').textContent = String(quantity);
  document.getElementById('cart-subtotal').textContent = formatPrice(subtotal);
  cart.forEach(entry => {
    const vehicle = vehicles[entry.vehicleId];
    if (!vehicle) {
      console.error(`No se encontró el producto "${entry.vehicleId}" del carrito.`);
      return;
    }

    const sliding = document.createElement('ion-item-sliding');
    sliding.className = 'cart-row';
    sliding.dataset.cartVehicleId = entry.vehicleId;

    const item = document.createElement('ion-item');
    item.setAttribute('detail', 'false');
    const icon = document.createElement('ion-icon');
    icon.setAttribute('slot', 'start');
    icon.setAttribute('name', 'car-sport-outline');
    item.append(icon);

    const label = document.createElement('ion-label');
    const name = document.createElement('h2');
    name.textContent = vehicle.name;
    const details = document.createElement('p');
    details.textContent = `${vehicle.price} · Cantidad: ${entry.quantity}`;
    label.append(name, details);
    item.append(label);

    const buyButton = document.createElement('ion-button');
    buyButton.setAttribute('slot', 'end');
    buyButton.setAttribute('fill', 'clear');
    buyButton.dataset.buyCartItem = entry.vehicleId;
    buyButton.setAttribute('aria-label', `Comprar ${vehicle.name}`);
    const buyIcon = document.createElement('ion-icon');
    buyIcon.setAttribute('slot', 'icon-only');
    buyIcon.setAttribute('name', 'bag-add-outline');
    buyButton.append(buyIcon);
    item.append(buyButton);

    const quantityBadge = document.createElement('ion-badge');
    quantityBadge.setAttribute('slot', 'end');
    quantityBadge.setAttribute('color', 'primary');
    quantityBadge.textContent = `×${entry.quantity}`;
    item.append(quantityBadge);
    sliding.append(item);

    const options = document.createElement('ion-item-options');
    options.setAttribute('side', 'end');
    const removeButton = document.createElement('ion-item-option');
    removeButton.setAttribute('color', 'danger');
    removeButton.dataset.removeCart = entry.vehicleId;
    removeButton.textContent = 'Quitar';
    options.append(removeButton);
    sliding.append(options);
    cartList.append(sliding);
  });
}

function addToCart(vehicleId) {
  const vehicle = vehicles[vehicleId];
  if (!vehicle) {
    console.error(`No se encontró el vehículo "${vehicleId}" para agregar al carrito.`);
    return;
  }
  const existingItem = cart.find(item => item.vehicleId === vehicleId);
  if (existingItem) {
    existingItem.quantity += 1;
  } else {
    cart.unshift({ vehicleId, quantity: 1 });
  }
  renderCart();
  showToast(`${vehicle.name} agregado al carrito`);
}

cartList.addEventListener('click', event => {
  const path = event.composedPath();
  const buyButton = path.find(target =>
    target instanceof Element && target.matches('[data-buy-cart-item]')
  );
  if (buyButton) {
    startOrder(buyButton.dataset.buyCartItem, true);
    return;
  }
  const removeButton = path.find(target =>
    target instanceof Element && target.matches('[data-remove-cart]')
  );
  if (!removeButton) return;
  const row = removeButton.closest('ion-item-sliding');
  if (row) confirmCartRemoval(row);
});

document.getElementById('checkout-cart').addEventListener('click', () => {
  if (cart.length > 0) startOrder(cart[0].vehicleId, true);
});

document.getElementById('clear-cart').addEventListener('click', confirmClearCart);

async function confirmCartRemoval(row) {
  if (pendingRemovals.has(row)) return;
  pendingRemovals.add(row);
  const vehicle = vehicles[row.dataset.cartVehicleId];
  const alert = document.createElement('ion-alert');
  alert.header = 'Quitar del carrito';
  alert.message = `¿Quieres quitar ${vehicle?.name || 'este producto'} del carrito?`;
  alert.buttons = [
    { text: 'Cancelar', role: 'cancel' },
    {
      text: 'Quitar',
      role: 'destructive',
      handler: () => removeCartItem(row)
    }
  ];
  applyOverlayTheme(alert);
  alert.onDidDismiss().then(() => {
    pendingRemovals.delete(row);
    alert.remove();
  });
  document.body.append(alert);
  await alert.present();
}

function removeCartItem(row) {
  const vehicleId = row.dataset.cartVehicleId;
  row.animate(
    [
      { opacity: 1, transform: 'translateX(0)' },
      { opacity: 0, transform: 'translateX(32px)' }
    ],
    { duration: 220, easing: 'ease-out' }
  ).onfinish = () => {
    cart = cart.filter(item => item.vehicleId !== vehicleId);
    renderCart();
    showToast('Producto quitado del carrito');
  };
}

async function confirmClearCart() {
  if (cart.length === 0) return;
  const alert = document.createElement('ion-alert');
  alert.header = 'Vaciar carrito';
  alert.message = '¿Quieres quitar todos los productos del carrito?';
  alert.buttons = [
    { text: 'Cancelar', role: 'cancel' },
    {
      text: 'Vaciar',
      role: 'destructive',
      handler: () => {
        cart = [];
        renderCart();
        showToast('Carrito vaciado');
      }
    }
  ];
  applyOverlayTheme(alert);
  alert.onDidDismiss().then(() => alert.remove());
  document.body.append(alert);
  await alert.present();
}

renderCart();

ordersList.addEventListener('click', event => {
  const deleteButton = event.composedPath().find(target =>
    target instanceof Element && target.matches('[data-delete-order]')
  );
  if (!deleteButton) return;
  const row = deleteButton.closest('ion-item-sliding');
  if (row) confirmOrderRemoval(row);
});

async function confirmOrderRemoval(row) {
  if (pendingRemovals.has(row)) return;
  pendingRemovals.add(row);
  const order = orders.find(item => item.id === row.dataset.orderId);
  const alert = document.createElement('ion-alert');
  alert.header = 'Eliminar pedido';
  alert.message = `¿Quieres eliminar el pedido de ${order?.vehicleName || 'este vehículo'}?`;
  alert.buttons = [
    { text: 'Cancelar', role: 'cancel' },
    {
      text: 'Eliminar',
      role: 'destructive',
      handler: () => removeOrder(row)
    }
  ];
  applyOverlayTheme(alert);
  alert.onDidDismiss().then(() => {
    pendingRemovals.delete(row);
    alert.remove();
  });
  document.body.append(alert);
  await alert.present();
}

function removeOrder(row) {
  const orderId = row.dataset.orderId;
  row.animate(
    [
      { opacity: 1, transform: 'translateX(0)' },
      { opacity: 0, transform: 'translateX(32px)' }
    ],
    { duration: 220, easing: 'ease-out' }
  ).onfinish = () => {
    orders = orders.filter(order => order.id !== orderId);
    row.remove();
    ordersEmpty.hidden = orders.length > 0;
    if (activeOrderId === orderId) activeOrderId = null;
    showToast('Pedido eliminado');
  };
}

document.getElementById('signup-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;

  const data = new FormData(event.currentTarget);
  const name = String(data.get('name'));
  const email = String(data.get('email'));
  document.getElementById('review-name').textContent = name;
  document.getElementById('review-email').textContent = email;
  document.getElementById('profile-name').textContent = name;
  document.getElementById('profile-email').textContent = email;
  goTo('catalog');
});

document.getElementById('toggle-password').addEventListener('click', () => {
  const input = document.getElementById('password');
  const visible = input.type === 'password';
  input.type = visible ? 'text' : 'password';
  document.getElementById('toggle-password').setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
});

document.getElementById('confirm-booking').addEventListener('click', () => {
  document.querySelector('.receipt h2').textContent = selectedVehicle.name;
  document.querySelector('.receipt p.muted').textContent = `${selectedVehicle.price} · Sin pago realizado`;
  goTo('confirmation');
});

document.getElementById('new-order-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;

  const formData = new FormData(event.currentTarget);
  const order = {
    id: `CN-${String(nextOrderNumber).padStart(4, '0')}`,
    vehicleName: selectedVehicle.name,
    price: selectedVehicle.price,
    customerName: String(formData.get('name')).trim(),
    customerEmail: String(formData.get('email')).trim(),
    status: 'Pedido realizado'
  };
  nextOrderNumber += 1;
  orders.unshift(order);
  if (cartPurchaseVehicleId) {
    const cartItem = cart.find(item => item.vehicleId === cartPurchaseVehicleId);
    if (cartItem) {
      cartItem.quantity -= 1;
      cart = cart.filter(item => item.quantity > 0);
      renderCart();
    }
    cartPurchaseVehicleId = null;
  }
  activeOrderId = order.id;
  document.getElementById('order-confirmation-id').textContent = order.id;
  document.getElementById('order-confirmation-vehicle').textContent = order.vehicleName;
  document.getElementById('order-confirmation-price').textContent = order.price;
  document.getElementById('order-confirmation-status').textContent = order.status;
  renderOrders();
  goTo('order-confirmation');
});

document.getElementById('complete-order').addEventListener('click', () => {
  const order = orders.find(item => item.id === activeOrderId);
  if (!order) {
    showToast('No se encontró el pedido para actualizar');
    return;
  }
  order.status = 'Pedido completado';
  document.getElementById('order-confirmation-status').textContent = order.status;
  renderOrders();
  showToast('Pedido completado');
  goTo('orders');
});

document.getElementById('catalog-refresher').addEventListener('ionRefresh', async event => {
  await new Promise(resolve => window.setTimeout(resolve, 1100));
  await event.target.complete();
  showToast('Catálogo actualizado');
});

async function showToast(message) {
  if (toastDismissTimer !== null) {
    window.clearTimeout(toastDismissTimer);
    toastDismissTimer = null;
  }
  activeToast?.remove();

  const toast = document.createElement('div');
  toast.className = 'app-toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');

  const icon = document.createElement('ion-icon');
  icon.setAttribute('name', toastIconFor(message));
  icon.setAttribute('aria-hidden', 'true');

  const text = document.createElement('span');
  text.textContent = message;
  toast.append(icon, text);
  document.getElementById('phone-content').append(toast);
  activeToast = toast;

  toastDismissTimer = window.setTimeout(() => {
    if (activeToast !== toast) return;
    toast.classList.add('app-toast-hiding');
    toastDismissTimer = window.setTimeout(() => {
      if (activeToast === toast) activeToast = null;
      toast.remove();
      toastDismissTimer = null;
    }, 180);
  }, 2200);
}

function toastIconFor(message) {
  const text = message.toLowerCase();
  if (text.includes('completado')) return 'checkmark-done-outline';
  if (text.includes('eliminad') || text.includes('quitad') || text.includes('vaciado')) return 'trash-outline';
  if (text.includes('favorit')) return 'heart-outline';
  if (text.includes('carrito') || text.includes('producto')) return 'cart-outline';
  if (text.includes('pedido')) return 'receipt-outline';
  if (text.includes('actualiz')) return 'refresh-outline';
  if (text.includes('cuenta') || text.includes('perfil')) return 'person-circle-outline';
  if (text.includes('explor')) return 'car-sport-outline';
  if (text.includes('vehículo') || text.includes('catálogo')) return 'car-sport-outline';
  if (text.includes('nota')) return 'create-outline';
  return 'information-circle-outline';
}

function applyOverlayTheme(overlay) {
  overlay.style.setProperty('--background', 'var(--panel)');
  overlay.style.setProperty('--color', 'var(--white)');
  overlay.style.setProperty('--button-color', 'var(--white)');
}

async function confirmFavoriteRemoval(row) {
  if (pendingRemovals.has(row)) return;
  pendingRemovals.add(row);
  const vehicleName = favoriteNames.get(row.dataset.vehicleId) || 'este vehículo';
  const alert = document.createElement('ion-alert');
  alert.header = 'Quitar de favoritos';
  alert.message = `¿Quieres quitar ${vehicleName} de tu selección?`;
  alert.buttons = [
    { text: 'Cancelar', role: 'cancel' },
    {
      text: 'Quitar',
      role: 'destructive',
      handler: () => removeFavorite(row)
    }
  ];
  applyOverlayTheme(alert);
  alert.onDidDismiss().then(() => {
    pendingRemovals.delete(row);
    alert.remove();
  });
  document.body.append(alert);
  await alert.present();
}

function removeFavorite(row) {
  const id = row.dataset.vehicleId;
  row.animate(
    [
      { opacity: 1, transform: 'translateX(0)' },
      { opacity: 0, transform: 'translateX(32px)' }
    ],
    { duration: 220, easing: 'ease-out' }
  ).onfinish = () => {
    favoriteNames.delete(id);
    row.remove();
    if (!favoritesList.querySelector('ion-item-sliding')) {
      favoritesList.innerHTML = '<div class="empty-favorites"><ion-icon name="heart-outline"></ion-icon><p>Tu lista está vacía.<br>Explora y guarda tus próximos favoritos.</p></div>';
    }
    showToast('Vehículo quitado de favoritos');
  };
}

favoritesList.addEventListener('click', event => {
  const removeButton = event.composedPath().find(target =>
    target instanceof Element && target.matches('[data-remove-vehicle]')
  );
  if (!removeButton) return;

  const row = removeButton.closest('ion-item-sliding');
  if (row) confirmFavoriteRemoval(row);
});

let pressTimer;
let longPressTriggered = false;
let pressedFavorite;

favoritesList.addEventListener('pointerdown', event => {
  const item = event.target.closest('.favorite-item');
  if (!item || event.button > 0) return;

  pressedFavorite = item.closest('ion-item-sliding');
  longPressTriggered = false;
  pressTimer = window.setTimeout(() => {
    longPressTriggered = true;
    openFavoriteActions(pressedFavorite);
  }, 550);
});

function cancelLongPress() {
  window.clearTimeout(pressTimer);
}

favoritesList.addEventListener('pointerup', cancelLongPress);
favoritesList.addEventListener('pointercancel', cancelLongPress);
favoritesList.addEventListener('pointermove', cancelLongPress);
favoritesList.addEventListener('click', event => {
  if (!longPressTriggered) return;
  event.preventDefault();
  event.stopPropagation();
  longPressTriggered = false;
}, true);

async function openFavoriteActions(row) {
  if (!row?.isConnected) return;
  const id = row.dataset.vehicleId;
  const name = favoriteNames.get(id) || 'Vehículo';
  if (vehicles[id]) {
    selectedVehicle = vehicles[id];
    updateVehicleDetails();
  }
  const actionSheet = document.createElement('ion-action-sheet');
  actionSheet.header = name;
  actionSheet.buttons = [
    {
      text: 'Agregar al carrito',
      icon: 'cart-outline',
      handler: () => {
        window.setTimeout(() => {
          actionSheet.dismiss().then(() => addToCart(id));
        }, 0);
        return false;
      }
    },
    {
      text: 'Nueva compra',
      icon: 'bag-add-outline',
      handler: () => {
        window.setTimeout(() => {
          actionSheet.dismiss().then(() => startOrder(id));
        }, 0);
        return false;
      }
    },
    {
      text: 'Ver detalles',
      icon: 'eye-outline',
      handler: () => {
        window.setTimeout(() => {
          actionSheet.dismiss().then(() => goTo('detail'));
        }, 0);
        return false;
      }
    },
    {
      text: 'Editar nota',
      icon: 'create-outline',
      handler: () => {
        window.setTimeout(() => {
          actionSheet.dismiss().then(() => editFavoriteNote(row));
        }, 0);
        return false;
      }
    },
    {
      text: 'Eliminar de favoritos',
      role: 'destructive',
      icon: 'trash-outline',
      handler: () => {
        window.setTimeout(() => {
          actionSheet.dismiss().then(() => confirmFavoriteRemoval(row));
        }, 0);
        return false;
      }
    },
    { text: 'Cancelar', role: 'cancel' }
  ];
  applyOverlayTheme(actionSheet);
  actionSheet.onDidDismiss().then(() => actionSheet.remove());
  document.body.append(actionSheet);
  await actionSheet.present();
}

async function editFavoriteNote(row) {
  const alert = document.createElement('ion-alert');
  alert.header = 'Editar nota';
  alert.message = `Añade un recordatorio para ${favoriteNames.get(row.dataset.vehicleId)}.`;
  alert.inputs = [{
    name: 'note',
    type: 'text',
    value: favoriteNotes.get(row.dataset.vehicleId) || '',
    placeholder: 'Ej.: Consultar disponibilidad'
  }];
  alert.buttons = [
    { text: 'Cancelar', role: 'cancel' },
    {
      text: 'Guardar',
      handler: values => {
        const note = String(values.note || '').trim();
        const id = row.dataset.vehicleId;
        const noteElement = row.querySelector('.favorite-note');
        if (note) {
          favoriteNotes.set(id, note);
          noteElement.textContent = `Nota: ${note}`;
          noteElement.hidden = false;
        } else {
          favoriteNotes.delete(id);
          noteElement.textContent = '';
          noteElement.hidden = true;
        }
        showToast(note ? 'Nota guardada' : 'Nota eliminada');
      }
    }
  ];
  applyOverlayTheme(alert);
  alert.onDidDismiss().then(() => alert.remove());
  document.body.append(alert);
  await alert.present();
}

const pointers = new Map();
let initialPinchDistance = 0;
let initialZoom = 1;
let zoomLevel = 1;

zoomSurface.addEventListener('pointerdown', event => {
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (event.isTrusted) zoomSurface.setPointerCapture(event.pointerId);
  if (pointers.size === 2) {
    initialPinchDistance = getPointerDistance();
    initialZoom = zoomLevel;
  }
});

zoomSurface.addEventListener('pointermove', event => {
  if (!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size < 2 || initialPinchDistance === 0) return;

  event.preventDefault();
  zoomLevel = Math.min(3.2, Math.max(1, initialZoom * getPointerDistance() / initialPinchDistance));
  zoomImage.style.transform = `scale(${zoomLevel})`;
});

function getPointerDistance() {
  const [first, second] = Array.from(pointers.values());
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function releasePointer(event) {
  pointers.delete(event.pointerId);
  if (pointers.size < 2) initialPinchDistance = 0;
}

zoomSurface.addEventListener('pointerup', releasePointer);
zoomSurface.addEventListener('pointercancel', releasePointer);
zoomSurface.addEventListener('lostpointercapture', releasePointer);
zoomSurface.addEventListener('dblclick', () => {
  zoomLevel = 1;
  zoomImage.style.transform = 'scale(1)';
});
