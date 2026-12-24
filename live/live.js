// Viewer of HikePRO live positions. The secret of the link stays after "#", so it is not sent to this site.
const API = 'https://qgiqkhhmxvzitjjjdhwe.supabase.co/functions/v1/live';
const italian = (navigator.language || '').toLowerCase().startsWith('it');
document.documentElement.lang = italian ? 'it' : 'en';
const TEXT = italian
  ? { loading: 'Caricamento…', live: 'in diretta', ago: m => `${m} min fa`, hours: h => `${h} h fa`, ended: 'Condivisione terminata o non ancora iniziata', bad: 'Link non valido', offline: 'Connessione assente, riprovo…' }
  : { loading: 'Loading…', live: 'live', ago: m => `${m} min ago`, hours: h => `${h} h ago`, ended: 'Sharing has ended or has not started yet', bad: 'Invalid link', offline: 'No connection, retrying…' };
const COLORS = ['#2E7D32', '#1565C0', '#E65100', '#7B1FA2', '#C62828', '#00838F', '#8D6E00', '#4E342E'];
const token = location.hash.slice(1);
const map = L.map('map').setView([46, 11], 8);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(map);
const shown = new Map();
let centred = false;

// Names are typed by whoever joins the link: always text, never HTML
function status(lines) {
  document.getElementById('status').replaceChildren(...lines.map(line => {
    const item = document.createElement('li');
    item.textContent = line;
    return item;
  }));
}

function colour(id) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

function age(iso) {
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  if (seconds < 90) return TEXT.live;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? TEXT.ago(minutes) : TEXT.hours(Math.round(minutes / 60));
}

function clear(id) {
  const old = shown.get(id);
  old.marker.remove();
  old.line.remove();
  shown.delete(id);
}

async function poll() {
  try {
    const response = await fetch(`${API}?token=${token}&format=json`);
    if (response.status === 404) {
      [...shown.keys()].forEach(clear);
      return status([TEXT.ended]);
    }
    if (!response.ok) return status([TEXT.offline]);
    const members = await response.json();
    [...shown.keys()].filter(id => !members.some(m => m.member_id === id)).forEach(clear);
    for (const m of members) {
      const at = [m.lat, m.lon];
      if (!shown.has(m.member_id)) {
        const color = colour(m.member_id);
        const label = document.createElement('span');
        label.textContent = m.name;
        shown.set(m.member_id, {
          line: L.polyline([], { color, weight: 4 }).addTo(map),
          marker: L.circleMarker(at, { radius: 9, color: '#fff', weight: 2, fillColor: color, fillOpacity: 1 })
            .addTo(map).bindTooltip(label, { permanent: true, direction: 'top', offset: [0, -10] })
        });
      }
      const item = shown.get(m.member_id);
      item.marker.setLatLng(at);
      item.line.setLatLngs(Array.isArray(m.path) ? m.path : []);
    }
    status(members.map(m => `${m.name}: ${age(m.updated_at)}${m.alt == null ? '' : ` · ${Math.round(m.alt)} m`}`));
    if (!centred && members.length) {
      centred = true;
      if (members.length === 1) map.setView([members[0].lat, members[0].lon], 14);
      else map.fitBounds(members.map(m => [m.lat, m.lon]), { padding: [50, 50], maxZoom: 14 });
    }
  } catch (e) {
    status([TEXT.offline]);
  }
}

if (/^[a-f0-9]{32,64}$/i.test(token)) {
  status([TEXT.loading]);
  poll();
  setInterval(poll, 15000);
} else status([TEXT.bad]);
