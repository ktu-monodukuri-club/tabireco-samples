import { prepareRoute, indexAt, positionAt, advanceTime, formatTime } from './playback.mjs';

const $ = id => document.getElementById(id);
const modes = { walk: '徒歩', train: '電車', stay: '滞在' };
const colors = { walk: '#1f4d3a', train: '#426e94', stay: '#a58249' };

async function readJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('旅のデータを取得できませんでした');
  return response.json();
}

async function init() {
  const id = new URLSearchParams(location.search).get('id');
  const trips = await readJson('trips/index.json');
  const trip = trips.find(item => item.id === id);
  if (!trip) throw new Error('指定された旅が見つかりませんでした。');
  const route = await readJson(trip.path);
  const data = prepareRoute(route);
  if (!window.L) throw new Error('地図を読み込めませんでした。通信環境を確認してください。');
  $('title').textContent = trip.title;
  document.title = trip.title + ' | 旅レコ';
  $('metadata').textContent = trip.date.replaceAll('-', '.') + ' / ' + trip.author;
  $('notice').textContent = [trip.notice, route.notice].filter(Boolean).join('。');
  $('notice').hidden = !$('notice').textContent;
  $('status').hidden = true;
  $('content').hidden = false;
  setupPlayer(data, new URL(trip.path, document.baseURI));
}

function setupPlayer({ points, postcards, segments, start, end }, routeUrl) {
  const map = L.map('map', { scrollWheelZoom: false });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);
  const coordinates = points.map(point => [point.lat, point.lng]);
  const bounds = L.latLngBounds(coordinates);
  // The full point list is retained for interpolation; Leaflet simplifies drawing.
  L.polyline(coordinates, { color: '#1f4d3a', weight: 4, opacity: .8 }).addTo(map);
  for (const segment of segments) {
    if (segment.geometry?.length > 1) {
      L.polyline(segment.geometry, { color: colors[segment.mode] || colors.walk,
        weight: 5, opacity: .9 }).addTo(map);
    }
  }
  const traveler = L.marker(coordinates[0], {
    icon: L.divIcon({ className: 'traveler', html: '●', iconSize: [30, 30], iconAnchor: [15, 15] }),
    zIndexOffset: 1000, interactive: false
  }).addTo(map);
  const seek = $('seek');
  seek.max = (end - start) / 1000;
  $('end-time').textContent = '終了 ' + formatTime(end);
  let current = start;
  let speed = 600;
  let playing = false;
  let frame = 0;
  let lastFrame = 0;
  let holdUntil = 0;
  let activeCard = -2;
  let activeSegment = -2;
  let overview = false;
  const pins = [];
  const timelineButtons = [];

  for (const [index, card] of postcards.entries()) {
    const pin = L.circleMarker([card.lat, card.lng], {
      radius: 7, color: '#fffdf7', weight: 2, fillColor: '#a75b35', fillOpacity: 1
    }).addTo(map);
    const label = document.createElement('span');
    label.textContent = formatTime(card.ms) + ' ' + card.place;
    pin.bindTooltip(label);
    pin.on('click', () => jumpToCard(index, false));
    pins.push(pin);
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    const time = document.createElement('time');
    time.className = 'meta';
    time.textContent = formatTime(card.ms);
    const place = document.createElement('strong');
    place.textContent = card.place;
    const text = document.createElement('span');
    text.textContent = card.text;
    button.append(time, place, text);
    button.addEventListener('click', () => jumpToCard(index, true));
    li.append(button);
    $('timeline').append(li);
    timelineButtons.push(button);
  }
  if (!postcards.length) $('timeline').textContent = 'ポストカードはありません。';

  function showCard(index) {
    if (index === activeCard) return;
    if (activeCard >= 0) {
      timelineButtons[activeCard].removeAttribute('aria-current');
      pins[activeCard].setStyle({ radius: 7, fillColor: '#a75b35' });
      pins[activeCard].closeTooltip();
    }
    activeCard = index;
    const card = postcards[index];
    $('card-time').textContent = card ? formatTime(card.ms) : '';
    $('card-place').textContent = card ? card.place : '旅のはじまり';
    $('card-text').textContent = card ? card.text : 'ポストカードがある地点まで進むと、記録が表示されます。';
    const photo = $('card-photo');
    photo.textContent = card?.photo || '';
    photo.hidden = !card?.photo;
    if (card?.photo && /\.(?:jpe?g|png|webp|gif|avif)$/i.test(card.photo)) {
      const image = document.createElement('img');
      image.src = new URL(card.photo, routeUrl).href;
      image.alt = card.text || '写真';
      image.style.maxWidth = '100%';
      image.style.height = 'auto';
      photo.replaceChildren(image);
    }
    if (card) {
      timelineButtons[index].setAttribute('aria-current', 'true');
      pins[index].setStyle({ radius: 10, fillColor: '#d48c4e' });
      pins[index].bringToFront();
      pins[index].openTooltip();
    }
  }

  function fitSegment(position, segment) {
    if (overview) return;
    const geometry = segment?.geometry;
    if (geometry?.length > 1) {
      map.fitBounds(L.latLngBounds(geometry).extend(position), {
        padding: [32, 32], maxZoom: 16, animate: false
      });
    } else {
      map.setView(position, 15, { animate: false });
    }
  }

  function render(forceView = false) {
    const position = positionAt(points, current);
    traveler.setLatLng(position);
    $('clock').textContent = formatTime(current);
    seek.value = (current - start) / 1000;
    seek.setAttribute('aria-valuetext', formatTime(current));
    let segmentIndex = segments.findIndex(segment => current >= segment.from && current < segment.to);
    if (current === end && segments.at(-1)?.to === end) segmentIndex = segments.length - 1;
    const segment = segments[segmentIndex];
    if (segmentIndex !== activeSegment || forceView) {
      activeSegment = segmentIndex;
      const mode = segment?.mode || points[Math.max(0, indexAt(points, current))].mode;
      $('segment').textContent = [modes[mode] || mode || '移動中', segment?.name].filter(Boolean).join(' · ');
      fitSegment(position, segment);
    } else if (!overview && !map.getBounds().pad(-.15).contains(position)) {
      map.panTo(position, { animate: false });
    }
    showCard(indexAt(postcards, current));
  }

  function setPlaying(value) {
    playing = value;
    cancelAnimationFrame(frame);
    $('play').textContent = value ? 'Ⅱ 一時停止' : (current === end ? '↻ もう一度' : '▶ 再生');
    if (value) {
      lastFrame = 0;
      activeSegment = -2;
      holdUntil = performance.now() + (postcards[activeCard]?.ms === current ? 2500 : 0);
      frame = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    if (!playing) return;
    const elapsed = lastFrame ? Math.min(now - lastFrame, 100) : 0;
    lastFrame = now;
    if (now >= holdUntil) {
      const next = advanceTime(current, elapsed, speed, end, postcards);
      current = next.time;
      render();
      if (next.postcard) holdUntil = now + 2500;
      if (current >= end) {
        setPlaying(false);
        return;
      }
    }
    frame = requestAnimationFrame(tick);
  }

  function seekTo(time) {
    current = Math.max(start, Math.min(end, time));
    holdUntil = 0;
    lastFrame = 0;
    render(true);
    if (!playing || current === end) setPlaying(false);
  }

  function jumpToCard(index, scroll) {
    setPlaying(false);
    overview = false;
    updateOverview();
    const card = postcards[index];
    seekTo(card.ms);
    map.setView([card.lat, card.lng], 16, { animate: false });
    if (scroll) $('map').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function updateOverview() {
    $('overview').textContent = overview ? '旅人を追う' : '全ルート';
    $('overview').setAttribute('aria-pressed', String(overview));
  }

  $('overview').addEventListener('click', () => {
    overview = !overview;
    updateOverview();
    if (overview) map.fitBounds(bounds, { padding: [24, 24], maxZoom: 16 });
    else render(true);
  });
  $('play').addEventListener('click', () => {
    if (playing) return setPlaying(false);
    if (current >= end) seekTo(start);
    setPlaying(true);
  });
  seek.addEventListener('input', () => seekTo(start + Number(seek.value) * 1000));
  document.querySelectorAll('[data-speed]').forEach(button => {
    button.addEventListener('click', () => {
      speed = Number(button.dataset.speed);
      document.querySelectorAll('[data-speed]').forEach(option =>
        option.setAttribute('aria-pressed', String(option === button)));
    });
  });
  render(true);
}

init().catch(error => {
  $('content').hidden = true;
  $('status').hidden = false;
  $('status').textContent = error.message || '旅を読み込めませんでした。';
});
