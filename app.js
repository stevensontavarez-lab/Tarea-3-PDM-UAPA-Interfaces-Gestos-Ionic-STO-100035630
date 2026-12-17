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
const networkState = document.getElementById('network-state');
const networkStateLabel = document.getElementById('network-state-label');
const networkTypeLabel = document.getElementById('network-type-label');
const networkDetail = document.getElementById('network-detail');
const wifiStatusLabel = document.getElementById('computer-wifi-status');
const offlinePendingCount = document.getElementById('offline-pending-count');
const offlineRecordCount = document.getElementById('offline-record-count');
const offlineRecordsList = document.getElementById('offline-records');
const offlineRecordsEmpty = document.getElementById('offline-records-empty');
const offlineEntryForm = document.getElementById('offline-entry-form');
const offlineEntryInput = document.getElementById('offline-entry');
const saveOfflineButton = document.getElementById('save-offline-button');
const syncFeedback = document.getElementById('sync-feedback');
const airplaneToggleButton = document.getElementById('airplane-toggle-button');
const wifiToggleButton = document.getElementById('wifi-toggle-button');
const syncingRecordIds = new Set();
let carouselIndex = 0;
let carouselPointerStart = null;
let bluetoothStatusConnected = false;
let bluetoothRadioEnabled = false;
let wifiDirectStatusConnected = false;
let wifiNetworkStatusConnected = false;
const vehicles = {
  m4: {
    name: 'BMW M4 Competition xDrive',
    detailName: 'BMW M4 Competition xDrive',
    subtitle: 'Competition xDrive · Coupé deportivo',
    year: '2022',
    mileage: 'N/D',
    fuel: 'Gasolina',
    horsepower: 'N/D',
    price: 'US$99.500',
    priceAmount: 99500,
    image: 'assets/car-bmw-m4.jpg',
    description: 'Coupé con motor 3.0L de seis cilindros biturbo y transmisión automática de 8 velocidades. El anuncio local indica modificaciones, pero no especifica la potencia resultante ni el kilometraje.'
  },
  x5: {
    name: 'Volvo XC60 B5 Momentum',
    detailName: 'Volvo XC60',
    subtitle: 'B5 mild hybrid · SUV premium',
    year: '2023',
    mileage: 'N/D',
    fuel: 'Híbrido ligero',
    horsepower: '247 HP',
    price: 'US$28.900',
    priceAmount: 28900,
    image: 'assets/car-volvo-xc60.jpg',
    description: 'XC60 B5 con motor 2.0L turbo mild-hybrid de 48 V, 247 HP y transmisión automática de 8 velocidades. Precio de referencia de un anuncio dominicano; kilometraje no informado.'
  },
  911: {
    name: 'Porsche 911 Carrera S',
    detailName: 'Porsche 911',
    subtitle: 'Carrera S · Coupé deportivo',
    year: '2022',
    mileage: 'N/D',
    fuel: 'Gasolina',
    horsepower: '443 HP',
    price: 'US$230.000',
    priceAmount: 230000,
    image: 'assets/car-porsche-911.jpg',
    description: '911 Carrera S con motor bóxer turbo de seis cilindros. Precio de referencia de un anuncio dominicano que figura como vendido; kilometraje no informado.'
  },
  audi: {
    name: 'Audi Q5 Sportback S line',
    detailName: 'Audi Q5',
    subtitle: 'Sportback S line · SUV premium',
    year: '2024',
    mileage: 'N/D',
    fuel: 'Gasolina',
    horsepower: 'N/D',
    price: 'US$63.900',
    priceAmount: 63900,
    image: 'assets/car-audi-q5.jpg',
    description: 'Q5 Sportback S line 2024 con motor 2.0L turbo y transmisión automática. Precio de referencia publicado en República Dominicana; kilometraje no informado.'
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
  ['m4', 'BMW M4 Competition xDrive'],
  ['x5', 'Volvo XC60 B5 Momentum'],
  ['911', 'Porsche 911 Carrera S'],
  ['audi', 'Audi Q5 Sportback S line']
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
  document.dispatchEvent(new CustomEvent('carnest:screenchange', { detail: id }));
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
    requestAnimationFrame(() => {
      screen.componentOnReady()
        .then(() => screen.getScrollElement())
        .then(scrollElement => {
          if (scrollElement) scrollElement.scrollTop = 0;
        })
        .catch(error => {
          console.error(`No se pudo restablecer el desplazamiento de la pantalla "${id}".`, error);
        });
    });
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (menu) menu.close();

  const entryMessages = {
    catalog: 'Estás accediendo a Explorar',
    favorites: 'Estás accediendo a favoritos',
    profile: 'Estás accediendo a Mi cuenta',
    cart: 'Estás accediendo a tu carrito',
    offline: 'Detector de conexión y modo offline',
    location: 'Ubicación y Sensores'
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
  if (window.carnestLocationSensors) {
    const coordinates = selectedVehicle.coordinates;
    window.carnestLocationSensors.setVehicleCoordinates(
      coordinates?.latitude,
      coordinates?.longitude,
      selectedVehicle.name
    );
  }
  document.getElementById('detail-title').textContent = selectedVehicle.detailName;
  document.querySelector('.detail-subtitle').textContent = selectedVehicle.subtitle;
  document.querySelector('.detail-photo').setAttribute('aria-label', `Imagen ampliable del ${selectedVehicle.detailName}`);
  zoomImage.src = selectedVehicle.image;
  zoomImage.alt = `Imagen de referencia del ${selectedVehicle.detailName}, pellizca para ampliar`;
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
  document.querySelector('.order-vehicle-card > img').alt = `Imagen de referencia del ${selectedVehicle.name}`;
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

function formatNetworkType(type) {
  const labels = {
    wifi: 'Wi-Fi',
    cellular: 'Datos móviles',
    ethernet: 'Ethernet',
    bluetooth: 'Bluetooth',
    none: 'Sin conexión',
    unknown: 'No disponible'
  };
  return labels[type] || 'No disponible';
}

function renderNetworkStatus(status) {
  if (!manualControlsActive) {
    airplaneModeEnabled = !status.connected;
    wifiEnabled = status.connected && status.connectionType !== 'cellular';
    renderConnectivityControls();
  }
  networkState.classList.toggle('is-online', status.connected);
  networkState.classList.toggle('is-offline', !status.connected);
  networkStateLabel.textContent = status.connected ? 'En línea' : 'Sin conexión';
  networkTypeLabel.textContent = formatNetworkType(status.connectionType);
  networkDetail.textContent = status.connected
    ? 'La conexión está activa. Los datos pendientes se envían automáticamente.'
    : 'Sin internet. Guarda tus datos aquí; se sincronizarán cuando vuelva la conexión.';
  if (!status.connected) {
    wifiStatusLabel.textContent = 'Sin conexión con la red Wi-Fi de la computadora.';
  } else if (wifiStatusLabel.textContent.startsWith('Sin conexión con')) {
    wifiStatusLabel.textContent = 'Pulsa Comprobar para verificar la red local.';
  }

  document.querySelectorAll('.status > span:nth-child(2)').forEach(statusSlot => {
    const networkLabel = document.createElement('span');
    networkLabel.className = 'status-network-label';
    networkLabel.textContent = '5G · ▰';
    const wifiIndicator = document.createElement('span');
    wifiIndicator.className = 'status-wifi-indicator';
    wifiIndicator.setAttribute('role', 'img');
    wifiIndicator.setAttribute('aria-label', wifiNetworkStatusConnected ? 'Wi-Fi conectado' : 'Indicador de Wi-Fi');
    const icon = document.createElement('ion-icon');
    icon.className = 'connection-icon';
    icon.name = 'wifi-outline';
    icon.setAttribute('aria-hidden', 'true');
    wifiIndicator.append(icon);
    statusSlot.replaceChildren(networkLabel, wifiIndicator);
    if (bluetoothStatusConnected || bluetoothRadioEnabled) statusSlot.append(createBluetoothStatusIndicator());
    if (wifiDirectStatusConnected) statusSlot.append(createWifiDirectStatusIndicator());
  });
}

window.carnestSetBluetoothStatus = connected => {
  bluetoothStatusConnected = connected === true;
  if (bluetoothStatusConnected) bluetoothRadioEnabled = true;
  document.querySelectorAll('.status > span:nth-child(2)').forEach(statusSlot => {
    statusSlot.querySelector('.status-bluetooth-indicator')?.remove();
    if (bluetoothStatusConnected || bluetoothRadioEnabled) statusSlot.append(createBluetoothStatusIndicator());
  });
};

window.carnestSetBluetoothEnabled = enabled => {
  bluetoothRadioEnabled = enabled === true;
  if (!bluetoothRadioEnabled) bluetoothStatusConnected = false;
  document.querySelectorAll('.status > span:nth-child(2)').forEach(statusSlot => {
    statusSlot.querySelector('.status-bluetooth-indicator')?.remove();
    if (bluetoothStatusConnected || bluetoothRadioEnabled) statusSlot.append(createBluetoothStatusIndicator());
  });
};

function createBluetoothStatusIndicator() {
  const indicator = document.createElement('span');
  indicator.className = 'status-bluetooth-indicator';
  indicator.setAttribute('role', 'img');
  indicator.setAttribute('aria-label', bluetoothStatusConnected ? 'Bluetooth conectado' : 'Bluetooth activado');
  const icon = document.createElement('ion-icon');
  icon.className = 'connection-icon bluetooth-icon';
  icon.name = 'bluetooth-outline';
  icon.setAttribute('aria-hidden', 'true');
  indicator.append(icon);
  return indicator;
}

window.carnestSetWifiDirectStatus = connected => {
  wifiDirectStatusConnected = connected === true;
  document.querySelectorAll('.status > span:nth-child(2)').forEach(statusSlot => {
    statusSlot.querySelector('.status-wifi-direct-indicator')?.remove();
    if (wifiDirectStatusConnected) statusSlot.append(createWifiDirectStatusIndicator());
  });
};

function createWifiDirectStatusIndicator() {
  const indicator = document.createElement('span');
  indicator.className = 'status-wifi-direct-indicator';
  indicator.setAttribute('role', 'img');
  indicator.setAttribute('aria-label', 'Wi-Fi Direct conectado');
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('class', 'connection-icon wifi-direct-icon');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const waves = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  waves.setAttribute('d', 'M5 8a11 11 0 0 1 14 0M8 11a6.5 6.5 0 0 1 8 0');
  const link = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  link.setAttribute('d', 'M8 18h8');
  const leftNode = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  leftNode.setAttribute('cx', '5');
  leftNode.setAttribute('cy', '18');
  leftNode.setAttribute('r', '2');
  const rightNode = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  rightNode.setAttribute('cx', '19');
  rightNode.setAttribute('cy', '18');
  rightNode.setAttribute('r', '2');
  icon.append(waves, link, leftNode, rightNode);
  indicator.append(icon);
  return indicator;
}

window.carnestSetWifiNetworkStatus = connected => {
  wifiNetworkStatusConnected = connected === true;
  document.querySelectorAll('.status-wifi-indicator').forEach(indicator => {
    indicator.setAttribute('aria-label', wifiNetworkStatusConnected ? 'Wi-Fi conectado' : 'Indicador de Wi-Fi');
  });
};

async function checkComputerWifi() {
  const endpoint = window.CARNEST_WIFI_STATUS_ENDPOINT;
  if (!endpoint) {
    wifiStatusLabel.textContent = 'No se configuró la verificación de la red Wi-Fi.';
    return;
  }
  if (!networkService.getStatus().connected) {
    wifiStatusLabel.textContent = 'Sin conexión con la red Wi-Fi de la computadora.';
    return;
  }

  const button = document.getElementById('check-wifi-button');
  button.disabled = true;
  wifiStatusLabel.textContent = 'Comprobando conexión con la computadora…';
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(endpoint, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error(`La verificación respondió HTTP ${response.status}.`);
    const result = await response.json();
    if (!result.wifiInterfaceAvailable) {
      wifiStatusLabel.textContent = 'La computadora no reporta una conexión Wi-Fi activa.';
    } else if (result.sameWifiNetwork === true) {
      const interfaceName = typeof result.interfaceName === 'string' && result.interfaceName
        ? result.interfaceName
        : 'Wi-Fi';
      wifiStatusLabel.textContent = `Conectado a la red local de la computadora por Wi-Fi (${interfaceName}, ${result.serverIp}).`;
    } else {
      wifiStatusLabel.textContent = `No está en la misma red Wi-Fi. Conecta el dispositivo a la red de la computadora (${result.serverIp}).`;
    }
  } catch (error) {
    console.error('No se pudo comprobar la red Wi-Fi de la computadora.', error);
    wifiStatusLabel.textContent = 'No se pudo verificar. Comprueba que la API de CarNest esté encendida.';
  } finally {
    window.clearTimeout(timeoutId);
    button.disabled = false;
  }
}

async function renderOfflineRecords() {
  const records = await offlineStorage.getRecords();
  const pending = records.filter(record => record.status === 'pending').length;
  offlinePendingCount.textContent = String(pending);
  offlineRecordCount.textContent = `${records.length} ${records.length === 1 ? 'registro' : 'registros'}`;
  offlineRecordsEmpty.hidden = records.length > 0;
  offlineRecordsList.replaceChildren(...records.map(record => {
    const item = document.createElement('li');
    item.className = 'offline-record';
    item.dataset.recordId = record.id;
    item.tabIndex = 0;
    item.setAttribute('aria-label', `${record.content}. Desliza a la derecha para eliminar o a la izquierda para editar.`);
    const card = document.createElement('div');
    card.className = 'offline-record-card';
    const content = document.createElement('p');
    content.className = 'offline-record-content';
    content.textContent = record.content;
    const details = document.createElement('div');
    details.className = 'offline-record-metadata';
    const created = document.createElement('time');
    created.dateTime = record.createdAt;
    created.textContent = new Date(record.createdAt).toLocaleString('es');
    const status = document.createElement('span');
    const isSyncing = syncingRecordIds.has(record.id);
    status.className = `offline-record-status ${isSyncing ? 'is-syncing' : record.status === 'synced' ? 'is-synced' : 'is-pending'}`;
    status.textContent = isSyncing ? 'Sincronizando…' : record.status === 'synced' ? 'Sincronizado' : 'Pendiente';
    details.append(created, status);
    card.append(content, details);
    const editForm = document.createElement('form');
    editForm.className = 'offline-record-edit-form';
    const editInput = document.createElement('textarea');
    editInput.className = 'offline-record-edit-input';
    editInput.value = record.content;
    editInput.maxLength = 1000;
    editInput.rows = 2;
    editInput.required = true;
    editInput.setAttribute('aria-label', 'Editar información guardada');
    const updateButton = document.createElement('button');
    updateButton.className = 'offline-record-update';
    updateButton.type = 'submit';
    updateButton.innerHTML = '<ion-icon name="sync-outline" aria-hidden="true"></ion-icon><span>Actualizar datos</span>';
    const cancelButton = document.createElement('button');
    cancelButton.className = 'offline-record-cancel';
    cancelButton.type = 'button';
    cancelButton.textContent = 'Cancelar';
    editForm.append(editInput, updateButton, cancelButton);
    card.append(editForm);
    const deleteButton = document.createElement('button');
    deleteButton.className = 'offline-record-delete';
    deleteButton.type = 'button';
    deleteButton.tabIndex = -1;
    deleteButton.setAttribute('aria-label', `Eliminar datos: ${record.content}`);
    deleteButton.innerHTML = '<ion-icon name="trash-outline" aria-hidden="true"></ion-icon><span>Eliminar datos</span>';
    const editButton = document.createElement('button');
    editButton.className = 'offline-record-edit';
    editButton.type = 'button';
    editButton.tabIndex = -1;
    editButton.setAttribute('aria-label', `Editar datos: ${record.content}`);
    editButton.innerHTML = '<ion-icon name="create-outline" aria-hidden="true"></ion-icon><span class="swipe-edit-label">Editar datos</span><span class="swipe-update-label">Actualizar datos</span>';
    item.append(deleteButton, editButton, card);

    editButton.addEventListener('click', () => {
      item.classList.remove('is-delete-revealed', 'is-edit-revealed', 'is-manage-revealed');
      item.classList.add('is-editing');
      editInput.focus();
    });
    cancelButton.addEventListener('click', () => renderOfflineRecords().catch(error => {
      console.error('No se pudo cerrar la edición del dato.', error);
    }));
    editForm.addEventListener('submit', async event => {
      event.preventDefault();
      updateButton.disabled = true;
      try {
        const updated = await offlineStorage.updateRecord(record.id, editInput.value);
        const connected = networkService.getStatus().connected;
        syncFeedback.classList.remove('is-syncing');
        syncFeedback.textContent = updated.status !== 'pending'
          ? 'El dato no tenía cambios.'
          : connected
            ? 'Cambios guardados en este dispositivo. Datos guardándose…'
            : 'Estás sin conexión, tus datos se guardarán localmente';
        await renderOfflineRecords();
        if (updated.status === 'pending' && connected) syncService.startAutomaticSync();
      } catch (error) {
        console.error('No se pudo actualizar el dato guardado.', error);
        syncFeedback.textContent = error instanceof Error ? error.message : 'No se pudo actualizar el dato.';
        updateButton.disabled = false;
      }
    });
    return item;
  }));
}

function setRecordAction(item, action) {
  const deleting = action === 'delete';
  const managing = action === 'manage';
  const editing = action === 'edit';
  const recordContent = item.querySelector('.offline-record-content').textContent;
  item.classList.toggle('is-delete-revealed', deleting);
  item.classList.toggle('is-edit-revealed', editing);
  item.classList.toggle('is-manage-revealed', managing);
  item.querySelector('.offline-record-delete').tabIndex = deleting || managing ? 0 : -1;
  const editButton = item.querySelector('.offline-record-edit');
  editButton.tabIndex = managing || editing ? 0 : -1;
  editButton.setAttribute('aria-label', `${managing ? 'Actualizar' : 'Editar'} datos: ${recordContent}`);
}

let recordSwipeStart = null;
offlineRecordsList.addEventListener('pointerdown', event => {
  const item = event.target.closest('.offline-record');
  if (!item || event.target.closest('.offline-record-delete, .offline-record-edit, .offline-record-edit-form')) return;
  recordSwipeStart = { item, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  item.setPointerCapture(event.pointerId);
});
offlineRecordsList.addEventListener('pointerup', event => {
  if (!recordSwipeStart || recordSwipeStart.pointerId !== event.pointerId) return;
  const { item, x, y } = recordSwipeStart;
  recordSwipeStart = null;
  const deltaX = event.clientX - x;
  const deltaY = event.clientY - y;
  if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY)) return;
  setRecordAction(item, deltaX > 0 ? 'delete' : 'manage');
});
offlineRecordsList.addEventListener('pointercancel', () => {
  recordSwipeStart = null;
});
offlineRecordsList.addEventListener('keydown', event => {
  const item = event.target.closest('.offline-record');
  if (!item || event.target.closest('.offline-record-delete, .offline-record-edit, .offline-record-edit-form')) return;
  if (event.key === 'ArrowRight') {
    event.preventDefault();
    setRecordAction(item, 'delete');
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault();
    setRecordAction(item, 'manage');
  } else if (event.key === 'Escape') {
    setRecordAction(item, null);
  }
});
offlineRecordsList.addEventListener('click', async event => {
  const deleteButton = event.target.closest('.offline-record-delete');
  if (!deleteButton) return;
  const item = deleteButton.closest('.offline-record');
  deleteButton.disabled = true;
  try {
    await offlineStorage.deleteRecord(item.dataset.recordId);
    syncFeedback.textContent = 'Dato eliminado de este dispositivo.';
    await renderOfflineRecords();
  } catch (error) {
    console.error('No se pudo eliminar el dato guardado.', error);
    syncFeedback.textContent = error instanceof Error ? error.message : 'No se pudo eliminar el dato.';
    deleteButton.disabled = false;
  }
});
offlineRecordsList.addEventListener('click', event => {
  if (event.target.closest('.offline-record-edit')) return;
  const item = event.target.closest('.offline-record');
  if (item && !event.target.closest('.offline-record-delete, .offline-record-edit-form')) {
    setRecordAction(item, null);
  }
});

const networkService = window.carnestNetworkService;
let airplaneModeEnabled = false;
let manualControlsActive = false;
let wifiEnabled = networkService.getStatus().connected &&
  networkService.getStatus().connectionType !== 'cellular';
const offlineStorage = window.carnestOfflineStorage;
const syncService = new window.carnestSyncService(
  networkService,
  offlineStorage,
  (message, detail) => {
    if (detail && detail.type === 'record-sync-start') {
      syncingRecordIds.add(detail.id);
      syncFeedback.classList.add('is-syncing');
      syncFeedback.textContent = 'Datos guardándose…';
    }
    if (detail && (detail.type === 'record-sync-complete' || detail.type === 'record-sync-fail')) {
      syncingRecordIds.delete(detail.id);
      syncFeedback.classList.remove('is-syncing');
      syncFeedback.textContent = message;
    } else if (!detail || detail.type !== 'record-sync-start') {
      syncFeedback.classList.remove('is-syncing');
      syncFeedback.textContent = message;
    }
    renderOfflineRecords().catch(error => {
      console.error('No se pudo actualizar la lista de datos guardados.', error);
    });
  }
);

syncService.setSender(async record => {
  const endpoint = window.CARNEST_SYNC_ENDPOINT;
  if (!endpoint) throw new Error('No se configuró la dirección de la API de sincronización.');
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: record.id,
        content: record.content,
        createdAt: record.createdAt
      }),
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`La API respondió con el estado HTTP ${response.status}.`);
    const confirmation = await response.json();
    return confirmation.accepted === true && confirmation.id === record.id;
  } finally {
    window.clearTimeout(timeoutId);
  }
});

function renderConnectivityControls() {
  airplaneToggleButton.setAttribute('aria-pressed', String(airplaneModeEnabled));
  airplaneToggleButton.querySelector('span').textContent = airplaneModeEnabled
    ? 'Desactivar modo avión'
    : 'Activar modo avión';
  wifiToggleButton.setAttribute('aria-pressed', String(wifiEnabled));
  wifiToggleButton.querySelector('span').textContent = wifiEnabled
    ? 'Desactivar Wi-Fi'
    : 'Activar Wi-Fi';
}

function applySimulatedConnectivity() {
  const connected = !airplaneModeEnabled && wifiEnabled;
  manualControlsActive = true;
  networkService.setSimulatedStatus(connected, connected ? 'wifi' : 'none');
  renderConnectivityControls();
  if (!connected) {
    wifiStatusLabel.textContent = 'Sin conexión con la red Wi-Fi de la computadora.';
    syncFeedback.textContent = airplaneModeEnabled
      ? 'Modo avión simulado. Los datos se guardan y quedan pendientes.'
      : 'Wi-Fi desactivado. Los datos se guardan y quedan pendientes.';
  }
}

function toggleWifiMode() {
  wifiEnabled = !wifiEnabled;
  if (wifiEnabled) airplaneModeEnabled = false;
  applySimulatedConnectivity();
  if (wifiEnabled) {
    syncFeedback.textContent = 'Wi-Fi activado. Sincronizando datos pendientes…';
    checkComputerWifi();
  }
}

airplaneToggleButton.addEventListener('click', () => {
  airplaneModeEnabled = !airplaneModeEnabled;
  if (airplaneModeEnabled) wifiEnabled = false;
  applySimulatedConnectivity();
  if (!airplaneModeEnabled) {
    syncFeedback.textContent = 'Modo avión desactivado. Activa Wi-Fi para sincronizar los datos.';
  }
});
wifiToggleButton.addEventListener('click', toggleWifiMode);
document.getElementById('check-wifi-button').addEventListener('click', checkComputerWifi);
renderConnectivityControls();
offlineEntryForm.addEventListener('submit', async event => {
  event.preventDefault();
  saveOfflineButton.disabled = true;
  try {
    await offlineStorage.saveRecord(offlineEntryInput.value);
    offlineEntryInput.value = '';
    const connected = networkService.getStatus().connected;
    syncFeedback.classList.remove('is-syncing');
    syncFeedback.textContent = connected
      ? 'Dato guardado en este dispositivo. Datos guardándose…'
      : 'Estás sin conexión, tus datos se guardarán localmente';
    await renderOfflineRecords();
    if (connected) syncService.startAutomaticSync();
  } catch (error) {
    console.error('No se pudo guardar la información localmente.', error);
    syncFeedback.textContent = error instanceof Error ? error.message : 'No se pudo guardar el dato.';
  } finally {
    saveOfflineButton.disabled = false;
  }
});

networkService.initialize();
networkService.addListener(renderNetworkStatus);
offlineStorage.initialize()
  .then(async () => {
    await renderOfflineRecords();
    syncService.initialize();
  })
  .catch(error => {
    console.error('No se pudo inicializar el modo offline.', error);
    syncFeedback.textContent = 'No se pudo inicializar el almacenamiento local.';
    saveOfflineButton.disabled = true;
  });
