import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';

let watchId = null;
let map = null;
let userMarker = null;
let userCoordinates = null;
let vehicleMarker = null;
let vehicleCoordinates = null;
let selectedVehicleName = null;
let sensorSimulationRunning = false;
let sensorSimulationTimer = null;
let shakeTimer = null;
let trackingStartedAt = null;
let trackingClockTimer = null;
let accuracyCircle = null;
let searchRadiusCircle = null;
let trackLine = null;
let mapResizeObserver = null;
let shakeMotionTimer = null;
let shakeCooldownUntil = 0;
let demoPlacesEnabled = false;
let selectedPoiCategories = new Set();
const poiLayers = new Map();
let nearbyPlaces = [];
const POI_SEARCH_RADIUS_METERS = 1500;
const POI_CATEGORIES = {
  health: {
    label: 'Hospital',
    marker: 'H',
    tags: ['amenity="hospital"']
  },
  education: {
    label: 'Educación',
    marker: 'U',
    tags: ['amenity~"^(school|college|university)$"']
  },
  food: {
    label: 'Restaurante',
    marker: 'R',
    tags: ['amenity~"^(restaurant|cafe|fast_food)$"']
  },
  park: {
    label: 'Parque',
    marker: 'P',
    tags: ['leisure~"^(park|garden)$"']
  },
  shop: {
    label: 'Tienda',
    marker: 'T',
    tags: ['shop~"^(supermarket|convenience|mall|department_store)$"']
  }
};
const DEMO_PLACES = [
  { category: 'health', name: 'Hospital Dr. Darío Contreras', address: 'Calle Club Rotario, Santo Domingo Este', openingHours: '24 horas', latitude: 0.0012, longitude: 0.0008 },
  { category: 'health', name: 'Hospital Materno Infantil San Lorenzo de Los Mina', address: 'Av. San Vicente de Paúl', openingHours: '24 horas', latitude: 0.0045, longitude: -0.0021 },
  { category: 'health', name: 'Hospital Municipal El Almirante', address: 'Av. La Pista, El Almirante', openingHours: '24 horas', latitude: -0.0038, longitude: 0.0052 },
  { category: 'health', name: 'Hospital Municipal Ciudad Juan Bosch', address: 'Autopista Las Américas, Ciudad Juan Bosch', openingHours: '24 horas', latitude: -0.0061, longitude: -0.0044 },
  { category: 'education', name: 'UTESA – Coral Mall', address: 'Autopista de San Isidro', openingHours: '5:00 p. m.', latitude: 0.0024, longitude: -0.0012 },
  { category: 'education', name: 'ITSC', address: 'Carretera Mella, km 14, San Luis', openingHours: '5:00 p. m.', latitude: 0.0062, longitude: 0.0019 },
  { category: 'education', name: 'UASD – Centro Santo Domingo Este', address: 'Villa Carmen', openingHours: '5:00 p. m.', latitude: -0.0028, longitude: -0.0048 },
  { category: 'education', name: 'UAPA', address: 'Urbanización Lucerna', openingHours: '6:00 p. m.', latitude: -0.0052, longitude: 0.0037 },
  { category: 'food', name: "Applebee's Coral Mall", address: 'Autopista de San Isidro, Coral Mall', openingHours: '11:00 p. m.', latitude: 0.0018, longitude: 0.0025 },
  { category: 'food', name: 'Antojitos Premium', address: 'Calle Rosa Blanca No. 47, Alma Rosa', openingHours: '10:00 p. m.', latitude: 0.0038, longitude: -0.0043 },
  { category: 'food', name: 'El Gran Encuentro', address: 'Avenida Charles de Gaulle', openingHours: 'Abierto 24 horas', latitude: -0.0042, longitude: 0.0013 },
  { category: 'food', name: 'Asadero Doña Pula', address: 'Avenida Marginal, Las Américas', openingHours: '11:00 p. m.', latitude: -0.0071, longitude: -0.0024 },
  { category: 'park', name: 'Parque Mirador del Este', address: 'Zona de Los Mameyes', openingHours: '6:00 p. m.', latitude: 0.0028, longitude: 0.0051 },
  { category: 'park', name: 'Parque Italia', address: 'Calle Pompeya No. 2', openingHours: '12:00 a. m. aproximadamente', latitude: 0.0072, longitude: -0.0015 },
  { category: 'park', name: 'Malecón de la Avenida España', address: 'Avenida España', openingHours: 'Abierto 24 horas', latitude: -0.0033, longitude: 0.0064 },
  { category: 'park', name: 'Parque de Los Mina Viejo', address: 'Sector Los Mina', openingHours: 'No confirmado', latitude: -0.0068, longitude: -0.0052 },
  { category: 'shop', name: 'La Sirena San Isidro', address: 'Av. Ecológica Prof. Juan Bosch, Santo Domingo Este', openingHours: '12:00 a. m.', latitude: 0.0031, longitude: -0.0027 },
  { category: 'shop', name: 'Hipermercados Olé San Isidro', address: 'Autopista de San Isidro, próximo a la Base Aérea', openingHours: '12:00 a. m.', latitude: 0.0055, longitude: 0.0042 },
  { category: 'shop', name: 'Jumbo San Isidro', address: 'Autopista San Isidro No. 22, Urb. Los Ángeles', openingHours: '10:00 p. m.', latitude: -0.0077, longitude: 0.0022 }
];

const elements = {};

function cacheElements() {
  [
    'location-status', 'latitude-value', 'longitude-value', 'accuracy-value',
    'speed-value', 'vehicle-distance', 'get-location-button',
    'start-tracking-button', 'stop-tracking-button', 'location-map', 'map-status',
    'map-network-status', 'start-sensors-button', 'stop-sensors-button',
    'sensor-status',
    'accel-x', 'accel-y', 'accel-z', 'orientation-alpha',
    'orientation-beta', 'orientation-gamma', 'shake-notification',
    'tracking-clock', 'compass-needle', 'compass-reading', 'map-hud-label',
    'map-hud-status', 'map-hud-dot', 'get-location-label', 'toggle-demo-places',
    'nearby-places-list', 'map-latitude-value', 'map-longitude-value',
    'map-accuracy-value', 'map-speed-value', 'map-position-status',
    'simulate-shake-button', 'shake-message'
  ].forEach(id => {
    elements[id] = document.getElementById(id);
  });
  ['x', 'y', 'z'].forEach(axis => {
    elements[`accel-meter-${axis}`] = document.getElementById(`accel-meter-${axis}`);
  });
}

function setStatus(message, isError = false) {
  if (!elements['location-status']) return;
  elements['location-status'].textContent = message;
  elements['location-status'].classList.toggle('is-error', isError);
}

async function obtenerPermisosUbicacion() {
  const permisos = await Geolocation.checkPermissions();
  if (permisos.location === 'granted') return true;

  const solicitud = await Geolocation.requestPermissions();
  return solicitud.location === 'granted';
}

async function obtenerPosicionActual() {
  try {
    let posicion = null;

    if (Capacitor.isNativePlatform()) {
      const permitido = await obtenerPermisosUbicacion();
      if (!permitido) {
        throw new Error('Permiso de ubicación denegado');
      }
      posicion = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      });
    } else if (navigator.geolocation) {
      posicion = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0
        });
      });
    } else {
      throw new Error('Geolocalización no disponible');
    }
    mostrarPosicion(posicion);
    setStatus('Ubicación GPS actualizada correctamente.');
    return posicion.coords;
  } catch (error) {
    const message = getLocationErrorMessage(error);
    elements['map-position-status'].textContent = message;
    setStatus(message, true);
    showLocationToast(message);
    console.error('Error obteniendo ubicación:', error);
    return null;
  }
}

function mostrarPosicion(posicion) {
  const { latitude, longitude, accuracy, speed, heading } = posicion.coords;
  userCoordinates = { latitude, longitude };

  elements['latitude-value'].textContent = latitude.toFixed(6);
  elements['longitude-value'].textContent = longitude.toFixed(6);
  elements['accuracy-value'].textContent = typeof accuracy === 'number'
    ? `±${accuracy.toFixed(1)} m`
    : '--';
  elements['speed-value'].textContent = typeof speed === 'number' && speed >= 0
    ? `${(speed * 3.6).toFixed(1)} km/h`
    : 'No disponible';
  elements['speed-value'].classList.remove('value-updated');
  void elements['speed-value'].offsetWidth;
  elements['speed-value'].classList.add('value-updated');
  elements['map-hud-label'].textContent = 'Posición actual';
  elements['map-hud-status'].textContent = watchId ? 'GPS EN VIVO' : 'GPS FIJO';
  elements['map-hud-dot'].classList.toggle('is-live', Boolean(watchId));
  elements['get-location-label'].textContent = 'Actualizar GPS';
  elements['get-location-button'].classList.add('is-located');
  elements['map-latitude-value'].textContent = latitude.toFixed(6);
  elements['map-longitude-value'].textContent = longitude.toFixed(6);
  elements['map-accuracy-value'].textContent = Number.isFinite(accuracy)
    ? `±${accuracy.toFixed(1)} m`
    : 'No disponible';
  elements['map-speed-value'].textContent = typeof speed === 'number' && speed >= 0
    ? `${(speed * 3.6).toFixed(1)} km/h`
    : 'No disponible';
  elements['map-position-status'].textContent = 'Ubicación actualizada correctamente.';
  document.querySelectorAll('[data-poi-filter]').forEach(button => { button.disabled = false; });

  actualizarMapa(latitude, longitude, accuracy);
  actualizarDistancia();
  if (demoPlacesEnabled && selectedPoiCategories.size) {
    mostrarLugaresDemo([...selectedPoiCategories], false, false);
  }

  if (typeof heading === 'number' && !Number.isNaN(heading)) {
    actualizarBrujula(heading);
  }
}

function getLocationErrorMessage(error) {
  const message = String(error?.message || '').toLowerCase();
  const code = error?.code;
  if (code === 1 || /denied|permission|permiso/.test(message)) {
    return 'Permiso de ubicación denegado. Actívalo en los ajustes del dispositivo.';
  }
  if (code === 2 || /location services|location unavailable|gps.*disabled|ubicación.*desactivad/.test(message)) {
    return 'El GPS o los servicios de ubicación están desactivados. Actívalos y vuelve a intentarlo.';
  }
  if (code === 3 || /timeout|timed out/.test(message)) {
    return 'El GPS tardó demasiado en responder. Comprueba la señal y vuelve a intentarlo.';
  }
  return 'No se pudo obtener la ubicación. Comprueba que el GPS esté activado y vuelve a intentarlo.';
}

async function iniciarRastreo() {
  try {
    if (watchId) return;
    if (Capacitor.isNativePlatform()) {
      const permitido = await obtenerPermisosUbicacion();
      if (!permitido) {
        setStatus('Permiso de ubicación denegado. Actívalo en los ajustes del dispositivo.', true);
        return;
      }

      watchId = await Geolocation.watchPosition(
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 },
        (posicion, error) => {
          if (error) {
            const message = 'Error durante el rastreo GPS. Comprueba la señal y el GPS.';
            setStatus(message, true);
            showLocationToast(message);
            console.error('Error en rastreo:', error);
            return;
          }
          if (!posicion) return;
          mostrarPosicion(posicion);
          setStatus('Rastreo GPS activo.');
        }
      );
    } else if (navigator.geolocation) {
      watchId = navigator.geolocation.watchPosition(
        posicion => {
          mostrarPosicion(posicion);
          setStatus('Rastreo GPS activo.');
        },
        error => {
          const message = 'Error durante el rastreo GPS. Comprueba la señal y los permisos.';
          setStatus(message, true);
          showLocationToast(message);
          console.error('Error en rastreo:', error);
        },
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
      );
    } else {
      setStatus('El navegador no ofrece geolocalización.', true);
      return;
    }
    elements['start-tracking-button'].disabled = true;
    elements['stop-tracking-button'].disabled = false;
    trackingStartedAt = Date.now();
    actualizarCronometro();
    trackingClockTimer = window.setInterval(actualizarCronometro, 1000);
    vibrarDispositivo();
    elements['map-hud-status'].textContent = 'BUSCANDO GPS';
    elements['map-hud-label'].textContent = 'Esperando señal';
    elements['map-hud-dot'].classList.remove('is-live');
    setStatus('Rastreo iniciado. Esperando la primera lectura GPS…');
  } catch (error) {
    setStatus('No se pudo iniciar el rastreo. Comprueba el GPS y los permisos.', true);
    showLocationToast('No se pudo iniciar el rastreo GPS.');
    console.error('Error iniciando rastreo:', error);
  }
}

async function detenerRastreo() {
  if (watchId) {
    if (Capacitor.isNativePlatform()) {
      await Geolocation.clearWatch({ id: watchId });
    } else if (navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
    }
    watchId = null;
  }
  elements['start-tracking-button'].disabled = false;
  elements['stop-tracking-button'].disabled = true;
  if (trackingClockTimer) {
    window.clearInterval(trackingClockTimer);
    trackingClockTimer = null;
  }
  trackingStartedAt = null;
  elements['map-hud-status'].textContent = 'GPS DETENIDO';
  elements['map-hud-dot'].classList.remove('is-live');
  setStatus('Rastreo GPS detenido.');
}

function actualizarCronometro() {
  if (!trackingStartedAt) return;
  const totalSeconds = Math.floor((Date.now() - trackingStartedAt) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  elements['tracking-clock'].textContent =
    `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function calcularDistancia(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) *
    Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function actualizarDistancia() {
  if (!vehicleCoordinates || !userCoordinates) {
    elements['vehicle-distance'].textContent = vehicleCoordinates
      ? 'Obtén tu ubicación para calcular la distancia al vehículo seleccionado.'
      : 'Selecciona un vehículo con coordenadas reales registradas para calcular la distancia.';
    return;
  }

  const distancia = calcularDistancia(
    userCoordinates.latitude,
    userCoordinates.longitude,
    vehicleCoordinates.latitude,
    vehicleCoordinates.longitude
  );
  const nombre = selectedVehicleName ? `${selectedVehicleName}: ` : '';
  elements['vehicle-distance'].textContent =
    `${nombre}${distancia < 1 ? `${(distancia * 1000).toFixed(0)} m` : `${distancia.toFixed(2)} km`} desde tu ubicación actual.`;
}

function initMap() {
  if (map) {
    window.requestAnimationFrame(() => map.invalidateSize());
    return;
  }
  map = L.map('location-map', {
    zoomControl: true,
    attributionControl: true
  }).setView(
    userCoordinates
      ? [userCoordinates.latitude, userCoordinates.longitude]
      : [0, 0],
    userCoordinates ? 16 : 2
  );
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
  trackLine = L.polyline([], {
    className: 'track-line',
    color: '#41f3c5',
    weight: 4,
    opacity: 0.88
  }).addTo(map);

  if (typeof ResizeObserver === 'function') {
    mapResizeObserver = new ResizeObserver(() => {
      if (map) map.invalidateSize({ pan: false });
    });
    mapResizeObserver.observe(elements['location-map']);
  }
  window.setTimeout(() => {
    if (map) map.invalidateSize({ pan: false });
  }, 300);
  actualizarEstadoMapa();
}

function actualizarEstadoMapa() {
  const connected = navigator.onLine !== false;
  elements['map-network-status'].textContent = connected ? 'Conexión disponible' : 'Sin conexión';
  elements['map-status'].textContent = connected
    ? userCoordinates
      ? nearbyPlaces.length
        ? `${nearbyPlaces.length} lugares simulados en el mapa; toca un marcador para ver detalles.`
        : 'Tu GPS está en el mapa. Pulsa el botón azul para mostrar todas las categorías.'
      : 'Pulsa el botón azul para enfocar tu ubicación GPS.'
    : 'Sin conexión a Internet: el mapa no puede cargar nuevas imágenes.';
  elements['map-network-status'].classList.toggle('is-error', !connected);
}

function actualizarMapa(latitude, longitude, accuracy) {
  if (!map) initMap();
  const firstPositionFix = !userMarker;
  const latlng = [latitude, longitude];
  if (!userMarker) {
    userMarker = L.marker(latlng, {
      icon: L.divIcon({
        className: 'user-location-marker',
        html: '<span class="user-location-pulse"><i></i></span>',
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      }),
      title: 'Tu posición GPS',
      riseOnHover: true
    }).addTo(map).bindPopup('Tu posición GPS en tiempo real');
  } else {
    userMarker.setLatLng(latlng);
  }

  if (!searchRadiusCircle) {
    searchRadiusCircle = L.circle(latlng, {
      radius: POI_SEARCH_RADIUS_METERS,
      className: 'search-radius',
      color: '#16aeff',
      fillColor: '#16aeff',
      fillOpacity: 0.035,
      weight: 2,
      dashArray: '7 8'
    }).addTo(map);
  } else {
    searchRadiusCircle.setLatLng(latlng);
  }

  if (Number.isFinite(accuracy)) {
    if (!accuracyCircle) {
      accuracyCircle = L.circle(latlng, {
        radius: accuracy,
        className: 'accuracy-radius',
        color: '#77d9ae',
        fillColor: '#77d9ae',
        fillOpacity: 0.025,
        opacity: 0.42,
        weight: 1,
        dashArray: '2 6'
      }).addTo(map);
    } else {
      accuracyCircle.setLatLng(latlng).setRadius(accuracy);
    }
  } else if (accuracyCircle) {
    map.removeLayer(accuracyCircle);
    accuracyCircle = null;
  }

  if (watchId && trackLine) {
    const previous = trackLine.getLatLngs();
    const last = previous[previous.length - 1];
    if (!last || calcularDistancia(last.lat, last.lng, latitude, longitude) > 0.003) {
      previous.push(L.latLng(latitude, longitude));
      if (previous.length > 250) previous.shift();
      trackLine.setLatLngs(previous);
    }
  }
  map.invalidateSize({ pan: false });
  const mapSize = map.getSize();
  if (!mapSize.x || !mapSize.y) {
    map.setView(latlng, 16);
  } else if (firstPositionFix) {
    map.flyTo(latlng, 16, { duration: 0.8 });
  } else {
    map.panTo(latlng, { animate: true, duration: 0.6 });
  }
  elements['map-hud-label'].textContent = 'Posición actual';
  actualizarEstadoMapa();
}

function classifyPoi(tags) {
  const amenity = tags.amenity || '';
  const leisure = tags.leisure || '';
  const shop = tags.shop || '';
  if (amenity === 'hospital') return 'health';
  if (/^(school|college|university)$/.test(amenity)) return 'education';
  if (/^(restaurant|cafe|fast_food)$/.test(amenity)) return 'food';
  if (/^(park|garden)$/.test(leisure)) return 'park';
  if (/^(supermarket|convenience|mall|department_store)$/.test(shop)) return 'shop';
  return null;
}

function createDemoPoiElements(center = userCoordinates) {
  const demoAmenity = {
    health: 'hospital',
    education: 'school',
    food: 'restaurant'
  };
  return DEMO_PLACES.map((place, index) => {
    const category = place.category;
    const tags = {
      name: place.name,
      ...(place.address ? { address: place.address } : {}),
      ...(place.openingHours ? { opening_hours: place.openingHours } : {}),
      ...(category === 'park'
        ? { leisure: 'park' }
        : category === 'shop'
          ? { shop: 'supermarket' }
          : { amenity: demoAmenity[category] })
    };
    return {
      type: 'node',
      id: `demo-${index}`,
      lat: center.latitude + place.latitude,
      lon: center.longitude + place.longitude,
      tags,
      simulated: true
    };
  });
}

function renderPoiPopup(place) {
  const popup = document.createElement('div');
  popup.className = 'poi-popup';
  const name = document.createElement('strong');
  name.textContent = place.name;
  const distance = document.createElement('small');
  distance.textContent = formatDistanceFromUser(place.coordinates);
  popup.append(name);
  if (place.address) {
    const address = document.createElement('span');
    address.className = 'poi-address';
    address.textContent = place.address;
    popup.append(address);
  }
  if (place.openingHours) {
    const hours = document.createElement('span');
    hours.className = 'poi-hours';
    hours.textContent = `Horario: ${place.openingHours}`;
    popup.append(hours);
  }
  popup.append(distance);
  return popup;
}

function formatDistanceFromUser(coordinates) {
  if (!userCoordinates) return 'Distancia disponible al activar el GPS';
  const distance = calcularDistancia(
    userCoordinates.latitude,
    userCoordinates.longitude,
    coordinates.latitude,
    coordinates.longitude
  );
  return distance < 1
    ? `${Math.round(distance * 1000)} m de ti`
    : `${distance.toFixed(2)} km de ti`;
}

function showNearbyPlaces(simulatedElements, categories) {
  for (const layer of poiLayers.values()) {
    layer.clearLayers();
    if (map.hasLayer(layer)) map.removeLayer(layer);
  }
  nearbyPlaces = [];
  let nearestPlace = null;
  let nearestMarker = null;
  const placesByCategory = new Map(categories.map(category => [category, new Map()]));

  for (const element of simulatedElements) {
    const category = classifyPoi(element.tags || {});
    if (!category || !placesByCategory.has(category)) continue;
    const coordinates = Number.isFinite(element.lat) && Number.isFinite(element.lon)
      ? { latitude: element.lat, longitude: element.lon }
      : Number.isFinite(element.center?.lat) && Number.isFinite(element.center?.lon)
        ? { latitude: element.center.lat, longitude: element.center.lon }
        : null;
    if (!coordinates) continue;
    const tags = element.tags || {};
    const place = {
      id: `${element.type}/${element.id}`,
      name: tags['name:es'] || tags.name || POI_CATEGORIES[category].label,
      category,
      coordinates,
      address: tags.address || [
        tags['addr:housenumber'],
        tags['addr:street'],
        tags['addr:city']
      ].filter(Boolean).join(', '),
      openingHours: tags.opening_hours || '',
      simulated: element.simulated === true
    };
    placesByCategory.get(category).set(place.id, place);
  }

  for (const category of categories) {
    const places = [...placesByCategory.get(category).values()]
      .sort((left, right) => calcularDistancia(
        userCoordinates.latitude,
        userCoordinates.longitude,
        left.coordinates.latitude,
        left.coordinates.longitude
      ) - calcularDistancia(
        userCoordinates.latitude,
        userCoordinates.longitude,
        right.coordinates.latitude,
        right.coordinates.longitude
      ));
    if (!poiLayers.has(category)) poiLayers.set(category, L.layerGroup());
    const layer = poiLayers.get(category);
    places.forEach((place, index) => {
      place.isNearest = index === 0;
      nearbyPlaces.push(place);
      const icon = L.divIcon({
        className: '',
        html: `<span class="poi-map-marker ${category}${place.isNearest ? ' is-nearest' : ''}${place.simulated ? ' is-simulated' : ''}">${POI_CATEGORIES[category].marker}</span>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
      });
      const marker = L.marker(
        [place.coordinates.latitude, place.coordinates.longitude],
        { icon, title: place.name, riseOnHover: true }
      );
      place.marker = marker;
      marker.bindPopup(renderPoiPopup(place));
      marker.on('popupopen', event => {
        const distance = event.popup.getElement()?.querySelector('small');
        if (distance) distance.textContent = formatDistanceFromUser(place.coordinates);
      });
      layer.addLayer(marker);
      if (!nearestPlace && place.isNearest) {
        nearestPlace = place;
        nearestMarker = marker;
      }
    });
  }
  nearbyPlaces.sort((left, right) => calcularDistancia(
    userCoordinates.latitude,
    userCoordinates.longitude,
    left.coordinates.latitude,
    left.coordinates.longitude
  ) - calcularDistancia(
    userCoordinates.latitude,
    userCoordinates.longitude,
    right.coordinates.latitude,
    right.coordinates.longitude
  ));
  nearestPlace = nearbyPlaces[0] || null;
  nearestMarker = nearestPlace?.marker || null;
  updatePoiLayerVisibility();
  renderPlacesList(nearbyPlaces);
  return { count: nearbyPlaces.length, nearestPlace, nearestMarker };
}

function renderPlacesList(places) {
  const list = elements['nearby-places-list'];
  list.replaceChildren();
  places.forEach(place => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'nearby-place-row';
    button.style.setProperty('--poi-color', ({
      health: '#ff626d',
      education: '#20c9e8',
      food: '#ffb638',
      park: '#37cd82',
      shop: '#be72fa'
    })[place.category]);
    const name = document.createElement('strong');
    name.textContent = place.name;
    const distance = document.createElement('small');
    distance.className = 'place-distance';
    distance.textContent = formatDistanceFromUser(place.coordinates);
    button.append(name, distance);
    if (place.address) {
      const address = document.createElement('small');
      address.className = 'place-address';
      address.textContent = `Dirección: ${place.address}`;
      button.append(address);
    }
    if (place.openingHours) {
      const hours = document.createElement('small');
      hours.className = 'place-hours';
      hours.textContent = `Horario: ${place.openingHours}`;
      button.append(hours);
    }
    button.addEventListener('click', () => {
      if (!place.marker) return;
      map.panTo([place.coordinates.latitude, place.coordinates.longitude], { animate: true });
      map.setZoom(Math.max(map.getZoom(), 16));
      place.marker.openPopup();
    });
    item.append(button);
    list.append(item);
  });
}

function selectPoiCategories(categories) {
  selectedPoiCategories = new Set(categories);
  document.querySelectorAll('[data-poi-filter]').forEach(button => {
    button.setAttribute('aria-pressed', String(selectedPoiCategories.has(button.dataset.poiFilter)));
  });
  updatePoiLayerVisibility();
}

function updatePoiLayerVisibility() {
  for (const [category, layer] of poiLayers) {
    const enabled = selectedPoiCategories.has(category);
    if (enabled && !map.hasLayer(layer)) layer.addTo(map);
    if (!enabled && map.hasLayer(layer)) map.removeLayer(layer);
  }
}

function fitMapToPoiRadius(center) {
  map.invalidateSize({ pan: false });
  const mapSize = map.getSize();
  if (!mapSize.x || !mapSize.y) {
    map.setView([center.latitude, center.longitude], 14);
    return;
  }
  const latitudeOffset = POI_SEARCH_RADIUS_METERS / 6371000 * (180 / Math.PI);
  const longitudeOffset = latitudeOffset
    / Math.max(0.01, Math.cos(center.latitude * Math.PI / 180));
  map.fitBounds(
    L.latLngBounds(
      [center.latitude - latitudeOffset, center.longitude - longitudeOffset],
      [center.latitude + latitudeOffset, center.longitude + longitudeOffset]
    ),
    { padding: [16, 16], maxZoom: 15, animate: true, duration: 0.6 }
  );
}

function nearestLabel(category) {
  return {
    health: 'Hospital más cercano',
    education: 'Centro educativo más cercano',
    food: 'Restaurante más cercano',
    park: 'Parque más cercano',
    shop: 'Tienda más cercana'
  }[category] || 'Lugar más cercano';
}

function updatePoiResultsMessage(result, categories, openNearest = true) {
  const categoryLabels = categories.map(category => POI_CATEGORIES[category].label).join(', ');
  if (!result.nearestPlace) {
    elements['map-status'].textContent = `SIMULACIÓN: no hay ejemplos de ${categoryLabels}.`;
    return;
  }
  elements['map-status'].textContent =
    `SIMULACIÓN · ${nearestLabel(result.nearestPlace.category)}: ${result.nearestPlace.name}, ${formatDistanceFromUser(result.nearestPlace.coordinates)}.`;
  if (openNearest && result.nearestMarker) {
    window.setTimeout(() => result.nearestMarker.openPopup(), 500);
  }
}

function mostrarLugaresDemo(categories, fitBounds = true, openNearest = true) {
  if (!userCoordinates) {
    elements['map-status'].textContent = 'Pulsa el botón azul para obtener el GPS antes de mostrar lugares.';
    return null;
  }
  demoPlacesEnabled = true;
  selectPoiCategories(categories);
  const result = showNearbyPlaces(createDemoPoiElements(), categories);
  if (fitBounds) fitMapToPoiRadius(userCoordinates);
  updatePoiResultsMessage(result, categories, openNearest);
  return result;
}

async function buscarLugaresCercanos(categories) {
  const requestedCategories = [...new Set(categories)]
    .filter(category => Object.prototype.hasOwnProperty.call(POI_CATEGORIES, category));
  if (!requestedCategories.length) return;
  if (!map) initMap();
  if (!userCoordinates) {
    const position = await obtenerPosicionActual();
    if (!position) return;
  }
  mostrarLugaresDemo(requestedCategories);
}

async function mostrarTodasLasCategorias() {
  if (!map) initMap();
  if (!userCoordinates) {
    const position = await obtenerPosicionActual();
    if (!position) return;
  }
  const categories = Object.keys(POI_CATEGORIES);
  selectedPoiCategories = new Set(categories);
  mostrarLugaresDemo(categories);
}

function actualizarBrujula(degrees) {
  if (!Number.isFinite(degrees)) return;
  const normalized = ((degrees % 360) + 360) % 360;
  elements['compass-needle'].style.transform = `rotate(${normalized}deg)`;
  elements['compass-reading'].textContent = `${normalized.toFixed(1)}°`;
}

function showLocationToast(message) {
  if (typeof window.customElements !== 'undefined') {
    window.dispatchEvent(new CustomEvent('carnest-location-toast', { detail: message }));
  }
}

function showShakeNotification(simulated = false) {
  const notification = elements['shake-notification'];
  if (notification) {
    notification.hidden = false;
    elements['shake-message'].textContent = simulated
      ? 'Prueba visual de agitación'
      : 'Agitación detectada por el sensor';
    if (shakeTimer) clearTimeout(shakeTimer);
    shakeTimer = setTimeout(() => { notification.hidden = true; }, 2500);
  }
  const phoneFrame = document.querySelector('.phone-frame');
  if (phoneFrame) {
    phoneFrame.classList.remove('is-shaking');
    void phoneFrame.offsetWidth;
    phoneFrame.classList.add('is-shaking');
    if (shakeMotionTimer) clearTimeout(shakeMotionTimer);
    shakeMotionTimer = window.setTimeout(
      () => phoneFrame.classList.remove('is-shaking'),
      500
    );
  }
  showLocationToast(simulated ? 'Prueba visual de agitación.' : '¡Dispositivo agitado!');
  vibrarDispositivo();
}

function vibrarDispositivo() {
  if (typeof navigator.vibrate === 'function') navigator.vibrate([100, 60, 100]);
}

function procesarAceleracion(x, y, z) {
  const values = { x, y, z };
  for (const [axis, value] of Object.entries(values)) {
    elements[`accel-${axis}`].textContent = Number.isFinite(value) ? value.toFixed(2) : '--';
    const magnitude = Number.isFinite(value) ? Math.min(Math.abs(value) / 20 * 50, 50) : 0;
    elements[`accel-meter-${axis}`].style.left = `${value < 0 ? 50 - magnitude : 50}%`;
    elements[`accel-meter-${axis}`].style.width = `${magnitude}%`;
  }

  if (![x, y, z].every(Number.isFinite)) return;
  const magnitud = Math.sqrt(x * x + y * y + z * z);
  if (magnitud > 25 && Date.now() >= shakeCooldownUntil) {
    shakeCooldownUntil = Date.now() + 2500;
    showShakeNotification();
  }
}

function procesarOrientacion(alpha, beta, gamma, heading = alpha) {
  elements['orientation-alpha'].textContent = Number.isFinite(alpha) ? `${alpha.toFixed(1)}°` : '--';
  elements['orientation-beta'].textContent = Number.isFinite(beta) ? `${beta.toFixed(1)}°` : '--';
  elements['orientation-gamma'].textContent = Number.isFinite(gamma) ? `${gamma.toFixed(1)}°` : '--';
  actualizarBrujula(heading);
}

function iniciarSimulacionSensores() {
  if (sensorSimulationRunning) return;
  sensorSimulationRunning = true;
  setSensorControls(true);
  elements['sensor-status'].classList.remove('is-error');
  elements['sensor-status'].textContent =
    'SIMULACIÓN: valores animados; no son lecturas del dispositivo.';
  const startedAt = Date.now();
  sensorSimulationTimer = window.setInterval(() => {
    const elapsed = (Date.now() - startedAt) / 1000;
    procesarAceleracion(
      3.2 * Math.sin(elapsed * 1.7),
      2.6 * Math.cos(elapsed * 1.3),
      9.81 + 1.4 * Math.sin(elapsed * 1.9)
    );
    const heading = (elapsed * 24) % 360;
    procesarOrientacion(
      heading,
      12 * Math.sin(elapsed),
      8 * Math.cos(elapsed),
      heading
    );
  }, 100);
}

function iniciarSensores() {
  iniciarSimulacionSensores();
}

function detenerSensores() {
  if (!sensorSimulationRunning) return;
  if (sensorSimulationTimer) {
    window.clearInterval(sensorSimulationTimer);
    sensorSimulationTimer = null;
  }
  sensorSimulationRunning = false;
  setSensorControls(false);
  elements['sensor-status'].textContent = 'Sensores detenidos.';
  elements['sensor-status'].classList.remove('is-error');
  elements['shake-notification'].hidden = true;
}

function setSensorControls(running) {
  elements['start-sensors-button'].disabled = running;
  elements['stop-sensors-button'].disabled = !running;
}

function setVehicleCoordinates(latitude, longitude, name) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    vehicleCoordinates = null;
  } else {
    vehicleCoordinates = { latitude, longitude };
  }
  selectedVehicleName = name || null;

  if (vehicleMarker && map) map.removeLayer(vehicleMarker);
  vehicleMarker = null;
  if (vehicleCoordinates) {
    if (!map) initMap();
    vehicleMarker = L.circleMarker(
      [vehicleCoordinates.latitude, vehicleCoordinates.longitude],
      { radius: 7, color: '#71e1ba', fillColor: '#71e1ba', fillOpacity: 0.9, weight: 3 }
    ).addTo(map);
    vehicleMarker.bindPopup(selectedVehicleName || 'Vehículo seleccionado');
  }
  actualizarDistancia();
}

async function updateLocationFromButton() {
  elements['get-location-button'].disabled = true;
  elements['get-location-label'].textContent = 'Buscando GPS…';
  try {
    if (!map) initMap();
    const position = await obtenerPosicionActual();
    if (position) await mostrarTodasLasCategorias();
  } finally {
    elements['get-location-button'].disabled = false;
    elements['get-location-label'].textContent = userCoordinates ? 'Actualizar GPS' : 'Obtener GPS';
  }
}

window.carnestLocationSensors = {
  obtenerPosicionActual,
  iniciarRastreo,
  detenerRastreo,
  iniciarSensores,
  detenerSensores,
  calcularDistancia,
  setVehicleCoordinates
};

cacheElements();

elements['get-location-button'].addEventListener('click', updateLocationFromButton);
elements['start-tracking-button'].addEventListener('click', iniciarRastreo);
elements['stop-tracking-button'].addEventListener('click', detenerRastreo);
elements['start-sensors-button'].addEventListener('click', iniciarSensores);
elements['stop-sensors-button'].addEventListener('click', detenerSensores);
elements['simulate-shake-button'].addEventListener('click', () => showShakeNotification(true));

document.querySelectorAll('[data-poi-filter]').forEach(button => {
  button.addEventListener('click', () => {
    const category = button.dataset.poiFilter;
    selectPoiCategories([category]);
    buscarLugaresCercanos([category]);
  });
});

elements['location-status'].textContent = 'GPS detenido · solicita tu ubicación para centrar el mapa.';
elements['map-position-status'].textContent = 'Esperando una lectura GPS.';
actualizarEstadoMapa();

document.addEventListener('carnest:screenchange', event => {
  if (event.detail === 'location') {
    window.setTimeout(() => {
      initMap();
      void obtenerPosicionActual();
    }, 80);
  } else if (watchId) {
    detenerRastreo();
  }
  if (event.detail !== 'location' && sensorSimulationRunning) {
    detenerSensores();
  }
});

window.addEventListener('online', actualizarEstadoMapa);
window.addEventListener('offline', actualizarEstadoMapa);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    detenerRastreo();
  }
});
window.addEventListener('beforeunload', () => {
  detenerRastreo();
  detenerSensores();
  if (mapResizeObserver) mapResizeObserver.disconnect();
});
