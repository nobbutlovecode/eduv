import { escape, icon, money } from './ui.js';

const osm = '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>';
const osmTiles = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const stadiaTiles = 'https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}.png';
const stadiaCredits = '<a href="https://stadiamaps.com/">© Stadia Maps</a> · <a href="https://openmaptiles.org/">© OpenMapTiles</a> · ' + osm;

function baseMap(element, tileUrl, center, options = {}) {
  if (!window.L) { element.textContent = 'Không thể tải bản đồ Leaflet.'; return null; }
  const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const map = L.map(element, { zoomAnimation: animate, fadeAnimation: animate, markerZoomAnimation: animate, zoomControl: false, scrollWheelZoom: false, attributionControl: true, ...options }).setView([center.lat, center.lng], center.zoom);
  map.attributionControl.setPrefix('Leaflet');
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Phóng to', zoomOutTitle: 'Thu nhỏ' }).addTo(map);
  const primary = L.tileLayer(tileUrl, { maxZoom: 19, attribution: osm });
  const localFallback = tileUrl === osmTiles && ['localhost', '127.0.0.1'].includes(location.hostname);
  let active = primary;
  const failed = new Set();
  const status = L.control({ position: 'bottomleft' });
  status.onAdd = () => {
    const label = L.DomUtil.create('div', 'tile-status');
    label.hidden = true;
    const message = document.createElement('span');
    message.setAttribute('role', 'status');
    message.textContent = 'Chưa tải đủ nền bản đồ.';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'text-button';
    retry.textContent = 'Thử lại';
    retry.addEventListener('click', () => {
      element.focus({ preventScroll: true });
      for (const tile of failed) tile.src = tile.src;
    });
    label.append(message, retry);
    L.DomEvent.disableClickPropagation(label);
    return label;
  };
  status.addTo(map);
  function watch(layer) {
    layer.on('tileerror', ({ tile }) => {
      if (layer !== active) return;
      if (localFallback && layer === primary) {
        active = L.tileLayer(stadiaTiles, { maxZoom: 19, attribution: stadiaCredits, zIndex: 2 });
        watch(active);
        active.addTo(map);
        return;
      }
      failed.add(tile);
      status.getContainer().hidden = false;
    }).on('tileload tileunload', ({ tile }) => {
      if (layer !== active) return;
      failed.delete(tile);
      status.getContainer().hidden = !failed.size;
    }).on('load', () => {
      if (layer === active && layer !== primary && !failed.size && map.hasLayer(primary)) {
        map.removeLayer(primary);
      }
    });
  }
  watch(primary);
  primary.addTo(map);
  return map;
}

export function createMap(element, tileUrl, center) {
  const map = baseMap(element, tileUrl, center, { zoomSnap: .25 });
  if (!map) return null;
  const markers = L.layerGroup().addTo(map);
  const me = L.layerGroup().addTo(map);
  let previous = '';
  let needsFit = true;

  function showTutors(tutors, area) {
    const fingerprint = JSON.stringify([area?.kind, area?.lat, area?.lng, tutors.map(tutor => [tutor.id, tutor.lat, tutor.lng, tutor.name, tutor.rate])]);
    if (fingerprint === previous) return;
    previous = fingerprint;
    markers.clearLayers();
    me.clearLayers();
    for (const tutor of tutors) {
      const pin = L.divIcon({ className: '', html: `<span class="map-pin">${icon('cap')}</span>`, iconSize: [34, 38], iconAnchor: [16, 31], popupAnchor: [0, -23] });
      const marker = L.marker([tutor.lat, tutor.lng], { icon: pin, title: tutor.name, alt: tutor.name, riseOnHover: true }).addTo(markers);
      marker.bindPopup(`<strong>${escape(tutor.name)}</strong><p>${escape(tutor.district)} · ${money(tutor.rate)}/giờ</p><button type="button" class="text-button" data-action="detail" data-id="${escape(tutor.id)}">Xem hồ sơ</button>`);
    }
    if (area?.kind === 'gps') L.circleMarker([area.lat, area.lng], { radius: 8, color: '#fff', fillColor: '#357be5', fillOpacity: 1, weight: 3 }).bindTooltip('Vị trí của bạn').addTo(me);
    if (needsFit && area && tutors.length) {
      const bounds = L.latLngBounds([[area.lat, area.lng], ...tutors.map(tutor => [tutor.lat, tutor.lng])]);
      map.fitBounds(bounds, { maxZoom: area.zoom, padding: [29, 30], animate: false });
      needsFit = false;
    }
  }

  return { showTutors, setArea: area => {
    needsFit = true;
    previous = '';
    map.setView([area.lat, area.lng], area.zoom, { animate: false });
  } };
}

export function createLocationPicker(element, tileUrl, city, location, change) {
  const hasCoordinates = Number.isFinite(location.lat) && Number.isFinite(location.lng);
  const start = hasCoordinates ? { ...location, zoom: 15 } : city;
  const map = baseMap(element, tileUrl, start);
  if (!map) return null;
  let selected;
  function pin(lat, lng) {
    if (selected) selected.setLatLng([lat, lng]);
    else selected = L.circleMarker([lat, lng], { radius: 8, color: '#fff', fillColor: '#087e64', fillOpacity: 1, weight: 3 }).bindTooltip('Vị trí dạy').addTo(map);
  }
  if (hasCoordinates) pin(location.lat, location.lng);
  map.on('click', event => { pin(event.latlng.lat, event.latlng.lng); change(event.latlng); });
  requestAnimationFrame(() => { if (element.isConnected) map.invalidateSize(); });
  return {
    remove: () => map.remove(),
    center: next => {
      if (selected) { selected.remove(); selected = null; }
      map.setView([next.lat, next.lng], next.zoom, { animate: false });
    },
    pin: (lat, lng) => { pin(lat, lng); map.panTo([lat, lng], { animate: false }); },
  };
}
