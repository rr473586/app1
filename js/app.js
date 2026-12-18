const LANG_STORAGE_KEY = 'view1_lang';

function storageGet(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
function storageSet(k, v){ try { localStorage.setItem(k, v); return true; } catch(e){ return false; } }

let currentLang = Object.hasOwn(LANG, storageGet(LANG_STORAGE_KEY)) ? storageGet(LANG_STORAGE_KEY) : 'ja';

function t(key){ return LANG[currentLang][key] || LANG.ja[key] || key; }

function loadJSON(key, isValid, fallback){
  try {
    const raw = storageGet(key);
    if(raw){ const v = JSON.parse(raw); if(isValid(v)) return v; }
  } catch(e) { /* ignore */ }
  return fallback;
}
function saveJSON(key, value){ return storageSet(key, JSON.stringify(value)); }

function escapeHtml(str){
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}

const safeColor = c => /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#adb5bd';

function applyLang(){
  document.documentElement.lang = currentLang;
  // static data-i18n elements
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
  // placeholder
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  // settings modal language selector indicators
  const langJa = document.getElementById('lang-option-ja');
  const langEn = document.getElementById('lang-option-en');
  const langVal = document.getElementById('settings-lang-value');
  if(langVal) langVal.textContent = currentLang === 'ja' ? '日本語' : 'English';
  if(langJa) langJa.classList.toggle('selected', currentLang === 'ja');
  if(langEn) langEn.classList.toggle('selected', currentLang === 'en');
  renderTtPalette();
  renderTtGrid();
  dlRender();
  updateClocks();
  // re-render weather if already loaded
  if(weatherCache.tokyo){    renderWeatherCard('weather-tokyo', weatherCache.tokyo);       renderWeatherCard('home-weather-tokyo', weatherCache.tokyo); }
  if(weatherCache.tsuruoka){ renderWeatherCard('weather-tsuruoka', weatherCache.tsuruoka); renderWeatherCard('home-weather-tsuruoka', weatherCache.tsuruoka); }
  if(weatherCache.search && weatherSearchLabel) {
    renderWeatherCard('weather-search-result', weatherCache.search, weatherSearchLabel);
  }
}

function setLang(lang){
  if(!Object.hasOwn(LANG, lang)) return;
  currentLang = lang;
  storageSet(LANG_STORAGE_KEY, lang);
  applyLang();
}

let settingsLastFocus = null, settingsCloseTimer = null;

function settingsShowPage(name){
  const modal = document.querySelector('.settings-modal');
  const main = document.getElementById('set-page-main');
  const lang = document.getElementById('set-page-lang');
  const pushed = name !== 'main';
  modal.classList.toggle('pushed', pushed);
  main.inert = pushed;  main.setAttribute('aria-hidden', String(pushed));
  lang.inert = !pushed; lang.setAttribute('aria-hidden', String(!pushed));
  document.getElementById('set-back').hidden = !pushed;
  document.getElementById('set-done').hidden = pushed;
  const focusEl = pushed ? document.getElementById('set-back') : document.getElementById('set-done');
  if(focusEl) focusEl.focus({ preventScroll: true });
}

function openSettingsModal(){
  clearTimeout(settingsCloseTimer);
  settingsLastFocus = document.activeElement;
  const ov = document.getElementById('settings-modal-overlay');
  ov.classList.remove('closing');
  ov.classList.add('open');
  settingsShowPage('main');
  applyLang();
}

function closeSettingsModal(){
  const ov = document.getElementById('settings-modal-overlay');
  if(!ov.classList.contains('open') || ov.classList.contains('closing')) return;
  ov.classList.add('closing');
  settingsCloseTimer = setTimeout(() => {
    ov.classList.remove('open', 'closing');
    if(settingsLastFocus && settingsLastFocus.focus) settingsLastFocus.focus({ preventScroll: true });
  }, prefersReducedMotion() ? 0 : 260);
}

function handleSettingsOverlayClick(e){
  if(e.target === document.getElementById('settings-modal-overlay')) closeSettingsModal();
}

// ===== TAB =====
let currentTab = 'home';
let tabTimer = null, staggerTimer = null;
const TAB_LEAVE_MS = 180;
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function tabOrder() {
  return Array.from(document.querySelectorAll('.sidebar .tab-btn')).map(b => b.dataset.tab);
}

function movePill(name, instant) {
  const nav = document.querySelector('.sidebar nav');
  if (!nav) return;
  let pill = nav.querySelector('.nav-pill');
  if (!pill) {
    pill = document.createElement('span');
    pill.className = 'nav-pill';
    nav.prepend(pill);
  }
  const target = nav.querySelector('.tab-btn[data-tab="' + name + '"]');
  if (!target) return;
  if (instant) pill.classList.add('no-anim');
  pill.style.width = target.offsetWidth + 'px';
  pill.style.transform = 'translateX(' + target.offsetLeft + 'px)';
  pill.classList.add('ready');
  if (instant) { void pill.offsetWidth; pill.classList.remove('no-anim'); }
  target.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: instant ? 'auto' : 'smooth' });
}

function clearTabClasses(el) {
  el.classList.remove('tab-leave', 'tab-enter', 'tab-stagger');
}

function switchTab(name, btn) {
  const next = document.getElementById('tab-' + name);
  if (!next) return;

  document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
  if (btn && btn.classList && btn.classList.contains('tab-btn')) {
    btn.classList.add('active');
  } else {
    const sideBtn = document.querySelector('.sidebar .tab-btn[data-tab="' + name + '"]');
    if (sideBtn) sideBtn.classList.add('active');
  }
  movePill(name, false);

  if (name === currentTab && next.classList.contains('active')) return;

  clearTimeout(tabTimer);
  clearTimeout(staggerTimer);
  document.querySelectorAll('.tab-content').forEach(el => {
    clearTabClasses(el);
    if (el !== next) el.classList.remove('active');
  });

  const order = tabOrder();
  const dir = order.indexOf(name) >= order.indexOf(currentTab) ? 1 : -1;
  const prev = document.getElementById('tab-' + currentTab);
  currentTab = name;

  const reveal = () => {
    if (prev && prev !== next) prev.classList.remove('active');
    if (prev) clearTabClasses(prev);
    next.classList.add('active');
    document.body.classList.toggle('home-active', name === 'home');

    const main = document.querySelector('.main');
    if (main) main.scrollTop = 0;
    window.scrollTo(0, 0);

    if (prefersReducedMotion()) return;

    const kids = Array.from(next.children);
    kids.forEach((el, i) => el.style.setProperty('--i', Math.min(i, 8)));
    kids.forEach((grid, gi) => {
      if (!grid.classList.contains('grid-2')) return;
      Array.from(grid.children).forEach((el, j) => {
        el.style.setProperty('--i', Math.min(gi + j, 10));
      });
    });

    next.style.setProperty('--dir', dir);
    next.classList.add('tab-enter', 'tab-stagger');
    staggerTimer = setTimeout(() => clearTabClasses(next), 1100);
  };

  if (prefersReducedMotion() || !prev || prev === next || !prev.classList.contains('active')) {
    reveal();
  } else {
    prev.style.setProperty('--dir', dir);
    prev.classList.add('tab-leave');
    tabTimer = setTimeout(reveal, TAB_LEAVE_MS);
  }
}

window.addEventListener('load', () => movePill(currentTab, true));
window.addEventListener('resize', () => movePill(currentTab, true));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => movePill(currentTab, true));
(function () {
  const nav = document.querySelector('.sidebar nav');
  if (nav && 'ResizeObserver' in window) {
    const ro = new ResizeObserver(() => movePill(currentTab, true));
    nav.querySelectorAll('.tab-btn').forEach(b => ro.observe(b));
  }
})();

function pad(n){ return String(n).padStart(2,'0'); }

function dayNames(){
  return currentLang === 'ja'
    ? ['日','月','火','水','木','金','土']
    : ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
}

const homeDateFmt = { lang: '', week: null, date: null };
function updateHomeHero(now){
  const timeEl = document.getElementById('home-time');
  if(!timeEl) return;
  if(homeDateFmt.lang !== currentLang){
    const loc = currentLang === 'ja' ? 'ja-JP' : 'en-US';
    homeDateFmt.lang = currentLang;
    homeDateFmt.week = new Intl.DateTimeFormat(loc, { weekday: 'long' });
    homeDateFmt.date = new Intl.DateTimeFormat(loc, { year: 'numeric', month: 'long', day: 'numeric' });
  }
  timeEl.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const wEl = document.getElementById('home-weekday'), dEl = document.getElementById('home-date');
  if(wEl) wEl.textContent = homeDateFmt.week.format(now);
  if(dEl) dEl.textContent = homeDateFmt.date.format(now);
}

function updateClocks(){
  const now = new Date();
  document.getElementById('live-time').textContent =
    `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  updateHomeHero(now);
}

setInterval(updateClocks, 1000);
updateClocks();

// ===== WEATHER =====
const weatherEmoji = {
  0:'☀️', 1:'🌤', 2:'⛅', 3:'☁️',
  45:'🌫', 48:'🌫', 51:'🌦', 53:'🌦', 55:'🌧',
  56:'🌧', 57:'🌧', 61:'🌧', 63:'🌧', 65:'🌧', 66:'🌧', 67:'🌧', 71:'🌨', 73:'🌨', 75:'❄️', 77:'🌨', 85:'🌨', 86:'❄️',
  80:'🌦', 81:'🌧', 82:'⛈', 95:'⛈', 96:'⛈', 99:'⛈'
};

const weatherCache = {};
const weatherReq = {};

async function fetchJSON(url){
  const res = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined });
  if(!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

function weatherFail(id){
  const el = document.getElementById(id);
  const l = el && el.querySelector('.loading-text');
  if(l){ l.className = 'error-text'; l.textContent = t('weather_error'); }
}

// Map WMO weather code → CSS class
function weatherBgClass(code){
  if(code === 0 || code === 1)              return 'wx-sunny';
  if(code === 2)                             return 'wx-partly';
  if(code === 3)                             return 'wx-cloudy';
  if(code === 45 || code === 48)             return 'wx-fog';
  if(code >= 51 && code <= 55)              return 'wx-drizzle';
  if(code >= 61 && code <= 67)              return 'wx-rain';
  if(code >= 71 && code <= 77)              return 'wx-snow';
  if(code >= 80 && code <= 82)              return 'wx-rain';
  if(code === 85 || code === 86)             return 'wx-snow';
  if(code >= 95 && code <= 99)              return 'wx-thunder';
  return 'wx-cloudy';
}

const WX_CLASSES = ['wx-sunny','wx-partly','wx-cloudy','wx-fog','wx-drizzle','wx-rain','wx-snow','wx-thunder'];

const WEATHER_FIXED_LABELS = {
  'weather-tokyo':    { ja: '東京 · Tokyo', en: 'Tokyo · 東京' },
  'weather-tsuruoka': { ja: '鶴岡 · Tsuruoka', en: 'Tsuruoka · 鶴岡' },
  'home-weather-tokyo':    { ja: '東京 · Tokyo', en: 'Tokyo · 東京' },
  'home-weather-tsuruoka': { ja: '鶴岡 · Tsuruoka', en: 'Tsuruoka · 鶴岡' },
};
const HOME_WX = { tokyo: 'home-weather-tokyo', tsuruoka: 'home-weather-tsuruoka' };

let weatherSearchLabel = '';

function weatherCardLabel(elementId, labelOverride){
  if(labelOverride) return labelOverride;
  const fixed = WEATHER_FIXED_LABELS[elementId];
  if(!fixed) return '';
  return currentLang === 'ja' ? fixed.ja : fixed.en;
}

const wxOpen = new Set();
const WX_CACHE_KEY = { 'weather-tokyo': 'tokyo', 'weather-tsuruoka': 'tsuruoka', 'weather-search-result': 'search' };

const WIND_DIRS = {
  ja: ['北','北北東','北東','東北東','東','東南東','南東','南南東','南','南南西','南西','西南西','西','西北西','北西','北北西'],
  en: ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'],
};
function windDirLabel(deg){
  if(deg === null || deg === undefined || Number.isNaN(Number(deg))) return '–';
  const d = ((Number(deg) % 360) + 360) % 360;
  return `${WIND_DIRS[currentLang][Math.round(d / 22.5) % 16]} (${Math.round(d)}°)`;
}
function fmtNum(v, digits = 0){
  return (v === null || v === undefined || Number.isNaN(Number(v))) ? '–' : Number(v).toFixed(digits);
}
function fmtPct(v){ return (v === null || v === undefined) ? '–' : Math.round(Number(v)) + '%'; }
function fmtTemp(v){ return (v === null || v === undefined) ? '–' : Math.round(Number(v)) + '°'; }

function wxDetailHtml(data){
  const { c, d, h, meta = {} } = data;
  const metric = (label, value) => `<div class="wx-metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
  const hhmm = v => (typeof v === 'string' && v.length >= 16) ? v.slice(11, 16) : '–';

  const metrics = [
    metric(t('wx_feels'),    fmtNum(c.apparent_temperature) + '°C'),
    metric(t('wx_pop'),      fmtPct(d.precipitation_probability_max?.[0])),
    metric(t('wx_precip'),   fmtNum(d.precipitation_sum?.[0], 1) + ' mm'),
    metric(t('wx_winddir'),  windDirLabel(c.wind_direction_10m)),
    metric(t('wx_gust'),     fmtNum(c.wind_gusts_10m, 1) + ' m/s'),
    metric(t('wx_windmax'),  fmtNum(d.wind_speed_10m_max?.[0], 1) + ' m/s'),
    metric(t('wx_pressure'), fmtNum(c.pressure_msl) + ' hPa'),
    metric(t('wx_cloud'),    fmtPct(c.cloud_cover)),
    metric(t('wx_uv'),       fmtNum(d.uv_index_max?.[0], 1)),
    metric(t('wx_sunrise'),  hhmm(d.sunrise?.[0])),
    metric(t('wx_sunset'),   hhmm(d.sunset?.[0])),
  ].join('');

  let hourly = '';
  if(h && Array.isArray(h.time)){
    let start = h.time.findIndex(x => x.slice(0, 13) === String(c.time || '').slice(0, 13));
    if(start < 0) start = 0;
    const cells = [];
    for(let i = start; i < Math.min(start + 12, h.time.length); i++){
      const hr = h.time[i].slice(11, 13);
      const label = i === start ? t('wx_now') : (currentLang === 'ja' ? `${+hr}時` : `${hr}:00`);
      cells.push(`<div class="wx-hour"><span class="wx-hour-t">${escapeHtml(label)}</span><span class="wx-hour-i">${weatherEmoji[h.weather_code?.[i]] || '🌡'}</span><strong>${fmtTemp(h.temperature_2m?.[i])}</strong><span class="wx-hour-p">${fmtPct(h.precipitation_probability?.[i])}</span></div>`);
    }
    hourly = `<div class="wx-sec"><div class="wx-sec-title">${escapeHtml(t('wx_hourly'))}</div><div class="wx-hourly">${cells.join('')}</div></div>`;
  }

  let daily = '';
  if(Array.isArray(d.time)){
    const days = dayNames();
    const rows = d.time.map((ds, i) => {
      const dt = dlParseDate(ds);
      const label = i === 0 ? t('dl_today') : `${dt.getMonth() + 1}/${dt.getDate()} (${days[dt.getDay()]})`;
      const code = d.weather_code?.[i];
      return `<div class="wx-day"><span class="wx-day-d">${escapeHtml(label)}</span><span class="wx-day-i">${weatherEmoji[code] || '🌡'}</span><span class="wx-day-p">${fmtPct(d.precipitation_probability_max?.[i])}</span><span class="wx-day-t"><strong>${fmtTemp(d.temperature_2m_max?.[i])}</strong> / ${fmtTemp(d.temperature_2m_min?.[i])}</span></div>`;
    }).join('');
    daily = `<div class="wx-sec"><div class="wx-sec-title">${escapeHtml(t('wx_daily'))}</div><div class="wx-daily">${rows}</div></div>`;
  }

  const place = [];
  if(meta.lat != null && meta.lon != null) place.push(metric(t('wx_coords'), `${Number(meta.lat).toFixed(2)}°, ${Number(meta.lon).toFixed(2)}°`));
  if(meta.elevation != null) place.push(metric(t('wx_elev'), Math.round(meta.elevation) + ' m'));
  if(meta.tz) place.push(metric(t('wx_tz'), meta.tz));
  if(meta.population) place.push(metric(t('wx_pop_people'), Number(meta.population).toLocaleString(currentLang === 'ja' ? 'ja-JP' : 'en-US')));

  return `
    <div class="wx-detail">
      <div class="wx-sec"><div class="wx-sec-title">${escapeHtml(t('wx_today_detail'))}</div><div class="wx-metrics">${metrics}</div></div>
      ${hourly}
      ${daily}
      ${place.length ? `<div class="wx-sec"><div class="wx-sec-title">${escapeHtml(t('wx_place'))}</div><div class="wx-metrics">${place.join('')}</div></div>` : ''}
    </div>`;
}

function renderWeatherCard(elementId, data, labelOverride){
  const el = document.getElementById(elementId);
  if(!el) return;

  const { c, d, code } = data;
  const icon = weatherEmoji[code] || '🌡';
  const desc = (weatherDescMap[currentLang][code]) || t('weather_unk');
  const tmax = Math.round(d.temperature_2m_max[0]);
  const tmin = Math.round(d.temperature_2m_min[0]);
  const label = weatherCardLabel(elementId, labelOverride);
  const wind = Number(c.wind_speed_10m ?? c.windspeed_10m);
  const expandable = !elementId.startsWith('home-');
  const open = expandable && wxOpen.has(elementId);

  el.classList.remove(...WX_CLASSES);
  el.classList.add(weatherBgClass(code));
  el.classList.toggle('wx-open', open);

  el.innerHTML = `
    <div class="card-title">${escapeHtml(label)}</div>
    <div class="weather-main">
      <div class="weather-icon">${icon}</div>
      <div class="weather-temp">${Math.round(c.temperature_2m)}°</div>
    </div>
    <div class="weather-desc">${desc}</div>
    <div class="weather-detail">
      <span><label>${t('weather_max')}</label><strong>${tmax}°C</strong></span>
      <span><label>${t('weather_min')}</label><strong>${tmin}°C</strong></span>
      <span><label>${t('weather_hum')}</label><strong>${Math.round(Number(c.relative_humidity_2m))}%</strong></span>
      <span><label>${t('weather_wind')}</label><strong>${fmtNum(wind, 1)} m/s</strong></span>
    </div>
    ${expandable ? `<button type="button" class="wx-toggle" data-act="wx-toggle" data-id="${escapeHtml(elementId)}" aria-expanded="${open}">
      <span>${escapeHtml(open ? t('wx_less') : t('wx_more'))}</span><span class="material-icons">${open ? 'expand_less' : 'expand_more'}</span>
    </button>` : ''}
    ${open ? wxDetailHtml(data) : ''}`;
}

function wxToggle(elementId){
  const key = WX_CACHE_KEY[elementId];
  if(!key || !weatherCache[key]) return;
  if(wxOpen.has(elementId)) wxOpen.delete(elementId); else wxOpen.add(elementId);
  renderWeatherCard(elementId, weatherCache[key], key === 'search' ? weatherSearchLabel : undefined);
}

async function fetchWeather(lat, lon, cacheKey, elementId, timezone = 'Asia/Tokyo', labelOverride, extra = {}){
  const tz = encodeURIComponent(timezone);
  const token = weatherReq[cacheKey] = (weatherReq[cacheKey] || 0) + 1;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${Number(lat)}&longitude=${Number(lon)}`
    + `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,relative_humidity_2m,precipitation,pressure_msl,cloud_cover`
    + `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max`
    + `&hourly=temperature_2m,weather_code,precipitation_probability`
    + `&wind_speed_unit=ms&timezone=${tz}&forecast_days=7`;
  const data = await fetchJSON(url);
  if(!data.current || !data.daily) throw new Error('No weather data');
  if(token !== weatherReq[cacheKey]) return null;
  const payload = {
    c: data.current, d: data.daily, h: data.hourly,
    code: data.current.weather_code ?? data.current.weathercode,
    meta: { lat: data.latitude, lon: data.longitude, elevation: data.elevation, tz: data.timezone, ...extra },
  };
  weatherCache[cacheKey] = payload;
  renderWeatherCard(elementId, payload, labelOverride);
  if(HOME_WX[cacheKey]) renderWeatherCard(HOME_WX[cacheKey], payload);
  return payload;
}

async function geocodeCity(query){
  const lang = currentLang === 'ja' ? 'ja' : 'en';
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.slice(0, 100))}&count=5&language=${lang}&format=json`;
  const data = await fetchJSON(url);
  return data.results?.[0] || null;
}

function formatGeocodeLabel(place){
  const parts = [place.name];
  if(place.admin1 && place.admin1 !== place.name) parts.push(place.admin1);
  if(place.country) parts.push(place.country);
  return parts.join(' · ');
}

async function searchWeatherCity(){
  const input = document.getElementById('weather-search-input');
  const errEl = document.getElementById('weather-search-error');
  const wrap = document.getElementById('weather-search-wrap');
  const card = document.getElementById('weather-search-result');
  const query = input.value.trim();

  errEl.textContent = '';
  if(!query){
    errEl.textContent = t('weather_city_empty');
    wrap.hidden = true;
    return;
  }

  wrap.hidden = false;
  card.innerHTML = `<div class="loading-text">${t('weather_searching')}</div>`;
  card.classList.remove(...WX_CLASSES);

  try {
    const place = await geocodeCity(query);
    if(!place) throw new Error('not found');

    weatherSearchLabel = formatGeocodeLabel(place);
    await fetchWeather(
      place.latitude,
      place.longitude,
      'search',
      'weather-search-result',
      place.timezone || 'auto',
      weatherSearchLabel,
      { population: place.population }
    );
  } catch(e) {
    weatherSearchLabel = '';
    delete weatherCache.search;
    wrap.hidden = true;
    errEl.textContent = t('weather_city_notfound');
  }
}

document.getElementById('weather-search-input').addEventListener('keydown', e => {
  if(e.key === 'Enter') searchWeatherCity();
});

fetchWeather(35.6762, 139.6503, 'tokyo',    'weather-tokyo').catch(() => { weatherFail('weather-tokyo'); weatherFail('home-weather-tokyo'); });
fetchWeather(38.7243, 139.8235, 'tsuruoka', 'weather-tsuruoka').catch(() => { weatherFail('weather-tsuruoka'); weatherFail('home-weather-tsuruoka'); });

const TT_CUSTOM_KEY = 'view1_tt_custom';
const TT_DATA_KEY = 'view1_tt_data';
const TT_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const TT_PERIOD_COUNT = 6;
const TT_MAX_CUSTOM = 20;

const TT_DEFAULT_SUBJECTS = [
  { id: 'kokugo',   name: '国語',     color: '#ff6b6b' },
  { id: 'sugaku',   name: '数学',     color: '#4dabf7' },
  { id: 'eigo',     name: '英語',     color: '#51cf66' },
  { id: 'rika',     name: '理科',     color: '#ffa94d' },
  { id: 'shakai',   name: '社会',     color: '#cc5de8' },
  { id: 'taiiku',   name: '体育',     color: '#22b8cf' },
  { id: 'hoken',    name: '保健',     color: '#63e6be' },
  { id: 'geijutsu', name: '芸術',     color: '#ffd43b' },
  { id: 'katei',    name: '家庭',     color: '#f783ac' },
  { id: 'joho',     name: '情報',     color: '#748ffc' },
  { id: 'sogo',     name: '総合探究',  color: '#94d82d' },
  { id: 'hr',       name: 'HR',      color: '#adb5bd' },
];
 

const TT_CUSTOM_COLOR_CYCLE = [
  '#ff8787', '#74c0fc', '#69db7c', '#ffd43b', '#b197fc',
  '#ff9f43', '#3bc9db', '#f06595', '#a9e34b', '#fab005',
];

let ttCustomSubjects = [];
let ttScheduleData = {};
let ttSelected = null;
let ttDragId = null;

function ttLoadCustom(){
  return loadJSON(TT_CUSTOM_KEY, Array.isArray, [])
    .filter(s => s && typeof s.id === 'string' && /^[\w-]{1,40}$/.test(s.id) && typeof s.name === 'string' && s.name.trim())
    .slice(0, TT_MAX_CUSTOM)
    .map(s => ({ id: s.id, name: s.name.slice(0, 12), color: safeColor(s.color), custom: true }));
}
function ttSaveCustom(){ saveJSON(TT_CUSTOM_KEY, ttCustomSubjects); }

function ttLoadData(){
  const raw = loadJSON(TT_DATA_KEY, v => v && typeof v === 'object' && !Array.isArray(v), {});
  const out = {};
  TT_DAYS.forEach(d => {
    for(let p = 1; p <= TT_PERIOD_COUNT; p++){
      const v = raw[d + '-' + p];
      if(v && typeof v.name === 'string') out[d + '-' + p] = { name: v.name.slice(0, 12), color: safeColor(v.color) };
    }
  });
  return out;
}
function ttSaveData(){ saveJSON(TT_DATA_KEY, ttScheduleData); }

function ttAllSubjects(){ return TT_DEFAULT_SUBJECTS.concat(ttCustomSubjects); }

function ttAddCustomSubject(){
  const input = document.getElementById('tt-custom-input');
  const errEl = document.getElementById('tt-add-error');
  errEl.textContent = '';
  const name = input.value.trim();

  if(!name){ errEl.textContent = t('tt_err_empty'); return; }
  if(ttAllSubjects().some(s => s.name === name)){ errEl.textContent = t('tt_err_dup'); return; }
  if(ttCustomSubjects.length >= TT_MAX_CUSTOM){ errEl.textContent = t('tt_err_max'); return; }

  const color = TT_CUSTOM_COLOR_CYCLE[ttCustomSubjects.length % TT_CUSTOM_COLOR_CYCLE.length];
  const newSub = {
    id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2),
    name, color, custom: true,
  };
  ttCustomSubjects.push(newSub);
  ttSaveCustom();
  input.value = '';
  renderTtPalette();
}

function ttRemoveCustomSubject(id){
  ttCustomSubjects = ttCustomSubjects.filter(s => s.id !== id);
  ttSaveCustom();
  if(ttSelected && ttSelected.id === id) ttSelected = null;
  renderTtPalette();
}

function ttHandlePaletteClick(id){
  const sub = ttAllSubjects().find(s => s.id === id);
  if(!sub) return;
  ttSelected = (ttSelected && ttSelected.id === sub.id) ? null : sub;
  renderTtPalette();
}

function ttHintText(){
  if(ttSelected){
    return t('tt_hint_selected').replace('{name}', () => ttSelected.name);
  }
  return t('tt_hint_default');
}

function renderTtPalette(){
  const wrap = document.getElementById('tt-palette');
  if(!wrap) return;
  const all = ttAllSubjects();

  wrap.innerHTML = all.map(s => `
    <div class="tt-card ${ttSelected && ttSelected.id === s.id ? 'selected' : ''}" style="--tt-color:${safeColor(s.color)}"
      draggable="true" data-tt-id="${escapeHtml(s.id)}" data-act="tt-pick">
      <span class="tt-card-dot"></span><span class="tt-card-name">${escapeHtml(s.name)}</span>
      ${s.custom ? `<button type="button" class="tt-card-remove" data-act="tt-del" data-tt-id="${escapeHtml(s.id)}" aria-label="${t('tt_remove')}"><span class="material-icons">close</span></button>` : ''}
    </div>`).join('');

  setupTtPaletteDrag();

  const hint = document.getElementById('tt-hint');
  if(hint) hint.textContent = ttHintText();
}

function setupTtPaletteDrag(){
  document.querySelectorAll('#tt-palette .tt-card').forEach(card => {
    card.addEventListener('dragstart', e => {
      if(e.target.closest('.tt-card-remove')){ e.preventDefault(); return; }
      ttDragId = card.dataset.ttId;
      e.dataTransfer.effectAllowed = 'copy';
    });
    card.addEventListener('dragend', () => { ttDragId = null; });
  });
}

function ttDayLabel(d){
  const map = currentLang === 'ja'
    ? { mon:'月', tue:'火', wed:'水', thu:'木', fri:'金', sat:'土' }
    : { mon:'Mon', tue:'Tue', wed:'Wed', thu:'Thu', fri:'Fri', sat:'Sat' };
  return map[d];
}

function ttPeriodLabel(p){
  return currentLang === 'ja' ? `${p}時間目` : `Period ${p}`;
}

function renderTtGrid(){
  const grid = document.getElementById('tt-grid');
  if(!grid) return;

  let html = '<div class="tt-cell tt-head tt-corner"></div>';
  TT_DAYS.forEach(d => { html += `<div class="tt-cell tt-head">${escapeHtml(ttDayLabel(d))}</div>`; });

  for(let p = 1; p <= TT_PERIOD_COUNT; p++){
    html += `<div class="tt-cell tt-head tt-period-label">${escapeHtml(ttPeriodLabel(p))}</div>`;
    TT_DAYS.forEach(d => {
      const key = d + '-' + p;
      const val = ttScheduleData[key];
      if(val){
        html += `<div class="tt-cell tt-filled" data-day="${d}" data-period="${p}" style="--tt-color:${safeColor(val.color)}" data-act="tt-cell">
          <span class="tt-cell-name">${escapeHtml(val.name)}</span>
          <button type="button" class="tt-cell-remove" data-act="tt-clear" data-day="${d}" data-period="${p}" aria-label="${t('tt_remove')}"><span class="material-icons">close</span></button>
        </div>`;
      } else {
        html += `<div class="tt-cell tt-empty" data-day="${d}" data-period="${p}" data-act="tt-cell"></div>`;
      }
    });
  }

  grid.innerHTML = html;
  setupTtGridDrop();
  renderHomeTt();
}

function renderHomeTt(){
  const wrap = document.getElementById('home-tt');
  if(!wrap) return;
  const now = new Date();
  const key = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][now.getDay()];
  const sub = document.getElementById('home-tt-day');
  if(sub) sub.textContent = new Intl.DateTimeFormat(currentLang === 'ja' ? 'ja-JP' : 'en-US', { weekday: 'long' }).format(now);

  const items = [];
  for(let p = 1; p <= TT_PERIOD_COUNT; p++) items.push({ p, val: TT_DAYS.includes(key) ? ttScheduleData[key + '-' + p] : null });
  if(!items.some(i => i.val)){
    wrap.innerHTML = `<div class="dl-empty">${escapeHtml(t('home_tt_today_none'))}</div>`;
    return;
  }
  wrap.innerHTML = items.map(({ p, val }) => val
    ? `<div class="hwt-row filled" style="--tt-color:${safeColor(val.color)}"><span class="hwt-p">${escapeHtml(ttPeriodLabel(p))}</span><span class="hwt-name">${escapeHtml(val.name)}</span></div>`
    : `<div class="hwt-row"><span class="hwt-p">${escapeHtml(ttPeriodLabel(p))}</span><span class="hwt-name">—</span></div>`).join('');
}

function ttPlaceSubject(day, period, sub){
  ttScheduleData[day + '-' + period] = { name: sub.name, color: sub.color };
  ttSaveData();
  renderTtGrid();
}

function ttHandleCellClick(day, period){
  if(!ttSelected || !TT_DAYS.includes(day) || !(period >= 1 && period <= TT_PERIOD_COUNT)) return;
  ttPlaceSubject(day, period, ttSelected);
}

function ttClearCell(day, period){
  delete ttScheduleData[day + '-' + period];
  ttSaveData();
  renderTtGrid();
}

function setupTtGridDrop(){
  document.querySelectorAll('#tt-grid .tt-cell[data-day]').forEach(cell => {
    cell.addEventListener('dragover', e => { e.preventDefault(); cell.classList.add('tt-drag-over'); });
    cell.addEventListener('dragleave', () => cell.classList.remove('tt-drag-over'));
    cell.addEventListener('drop', e => {
      e.preventDefault();
      cell.classList.remove('tt-drag-over');
      if(!ttDragId) return;
      const sub = ttAllSubjects().find(s => s.id === ttDragId);
      ttDragId = null;
      if(!sub) return;
      ttPlaceSubject(cell.dataset.day, cell.dataset.period, sub);
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const ttInput = document.getElementById('tt-custom-input');
  if(ttInput) ttInput.addEventListener('keydown', e => { if(e.key === 'Enter') ttAddCustomSubject(); });
});

ttCustomSubjects = ttLoadCustom();
ttScheduleData = ttLoadData();
renderTtPalette();
renderTtGrid();

const DL_STORAGE_KEY = 'view1_deadlines';
const DL_MAX = 100;
let deadlines = [];

function dlLoad(){
  return loadJSON(DL_STORAGE_KEY, Array.isArray, [])
    .filter(d => d && typeof d.id === 'string' && /^[\w-]{1,40}$/.test(d.id) && typeof d.title === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date))
    .slice(0, DL_MAX)
    .map(d => ({ id: d.id, title: d.title.slice(0, 40), date: d.date, done: d.done === true }));
}
function dlSave(){ saveJSON(DL_STORAGE_KEY, deadlines); }

function dlParseDate(dateStr){
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setHours(0, 0, 0, 0);
  return dt;
}

function dlToYmd(dt){
  const p = n => String(n).padStart(2, '0');
  return dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate());
}

function dlTodayKey(){ return dlToYmd(new Date()); }

function dlDiffDays(dateStr){
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((dlParseDate(dateStr) - today) / 86400000);
}

function dlLevel(diff){
  if(diff < 0)  return 'overdue';
  if(diff <= 1) return 'urgent';
  if(diff <= 3) return 'soon';
  if(diff <= 7) return 'week';
  return 'later';
}

function dlFormatDate(dateStr){
  const dt = dlParseDate(dateStr);
  const days = dayNames();
  const yearPart = dt.getFullYear() !== new Date().getFullYear() ? dt.getFullYear() + '/' : '';
  return `${yearPart}${dt.getMonth() + 1}/${dt.getDate()} (${days[dt.getDay()]})`;
}

function dlCountdownLabel(diff){
  if(diff === 0) return t('dl_today');
  if(diff === 1) return t('dl_tomorrow');
  if(diff > 1) return t('dl_days_left').replace('{n}', () => diff);
  if(diff === -1) return t('dl_overdue_1');
  return t('dl_overdue').replace('{n}', () => Math.abs(diff));
}

function dlQuick(days){
  const n = Number(days);
  if(!Number.isInteger(n) || n < 0 || n > 365) return;
  const dt = new Date();
  dt.setHours(0, 0, 0, 0);
  dt.setDate(dt.getDate() + n);
  const input = document.getElementById('dl-date-input');
  if(input) input.value = dlToYmd(dt);
  document.querySelectorAll('#dl-quick-row .dl-quick-btn').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.days === String(n));
  });
}

function dlAdd(){
  const titleInput = document.getElementById('dl-title-input');
  const dateInput = document.getElementById('dl-date-input');
  const errEl = document.getElementById('dl-add-error');
  errEl.textContent = '';

  const title = titleInput.value.trim();
  const dateStr = dateInput.value;

  if(!title){ errEl.textContent = t('dl_err_title'); return; }
  if(!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)){ errEl.textContent = t('dl_err_date'); return; }
  if(deadlines.length >= DL_MAX){ errEl.textContent = t('dl_err_max'); return; }

  deadlines.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2),
    title,
    date: dateStr,
    done: false,
  });
  dlSave();

  titleInput.value = '';
  dateInput.value = '';
  document.querySelectorAll('#dl-quick-row .dl-quick-btn').forEach(btn => btn.classList.remove('selected'));
  dlRender();
}

function dlToggleDone(id){
  const item = deadlines.find(d => d.id === id);
  if(!item) return;
  item.done = !item.done;
  dlSave();
  dlRender();
}

function dlDelete(id){
  const idx = deadlines.findIndex(d => d.id === id);
  if(idx < 0) return;
  const [removed] = deadlines.splice(idx, 1);
  dlSave();
  dlRender();
  showToast(t('toast_deleted'), t('toast_undo'), () => {
    deadlines.splice(Math.min(idx, deadlines.length), 0, removed);
    dlSave();
    dlRender();
  });
}

function dlClearExpired(){
  if(!deadlines.some(d => dlDiffDays(d.date) < 0)){ alert(t('dl_clear_expired_none')); return; }
  if(!confirm(t('dl_clear_expired_confirm'))) return;
  deadlines = deadlines.filter(d => dlDiffDays(d.date) >= 0);
  dlSave();
  dlRender();
}

function dlClearDone(){
  if(!deadlines.some(d => d.done)){ alert(t('dl_clear_done_none')); return; }
  if(!confirm(t('dl_clear_done_confirm'))) return;
  deadlines = deadlines.filter(d => !d.done);
  dlSave();
  dlRender();
}

function dlSummaryHtml(){
  const c = { overdue: 0, soon: 0, week: 0 };
  deadlines.forEach(d => {
    if(d.done) return;
    const diff = dlDiffDays(d.date);
    if(diff < 0) c.overdue++;
    else if(diff <= 3) c.soon++;
    else if(diff <= 7) c.week++;
  });
  return [
    ['overdue', 'dl_sum_overdue'],
    ['soon',    'dl_sum_soon'],
    ['week',    'dl_sum_week'],
  ].map(([lv, key]) => `
    <div class="dl-sum dl-lv-${lv}${c[lv] ? ' has' : ''}">
      <span class="dl-sum-num">${c[lv]}</span>
      <span class="dl-sum-label">${escapeHtml(t(key))}</span>
    </div>`).join('');
}

function dlRenderSummary(){
  const html = dlSummaryHtml();
  ['dl-summary', 'home-dl-summary'].forEach(id => {
    const box = document.getElementById(id);
    if(!box) return;
    box.hidden = !deadlines.length;
    box.innerHTML = html;
  });
}

function dlSorted(){
  return [...deadlines].sort((a, b) =>
    (a.done - b.done) || (dlParseDate(a.date) - dlParseDate(b.date)));
}

function dlItemHtml(item, withDelete){
  const diff = dlDiffDays(item.date);
  const lv = item.done ? 'done' : dlLevel(diff);
  const badge = item.done ? t('dl_done') : dlCountdownLabel(diff);
  const toggleLabel = item.done ? t('dl_mark_undone') : t('dl_mark_done');
  return `
      <div class="dl-item dl-lv-${lv}">
        <button type="button" class="dl-check" data-act="dl-done" data-id="${escapeHtml(item.id)}" aria-pressed="${item.done}" aria-label="${escapeHtml(toggleLabel)}" title="${escapeHtml(toggleLabel)}">
          <span class="material-icons">${item.done ? 'check_circle' : 'radio_button_unchecked'}</span>
        </button>
        <div class="dl-item-main">
          <span class="dl-item-title">${escapeHtml(item.title)}</span>
          <span class="dl-item-date">${escapeHtml(dlFormatDate(item.date))}</span>
        </div>
        <span class="dl-badge">${escapeHtml(badge)}</span>
        ${withDelete ? `<button type="button" class="dl-delete-btn" data-act="dl-del" data-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(t('dl_remove'))}" title="${escapeHtml(t('dl_remove'))}">
          <span class="material-icons">delete_outline</span>
        </button>` : ''}
      </div>`;
}

const DL_HOME_MAX = 5;
function dlRenderHome(){
  const box = document.getElementById('home-dl-list');
  if(!box) return;
  if(!deadlines.length){
    box.innerHTML = `<div class="dl-empty">${escapeHtml(t('dl_empty'))}</div>`;
    return;
  }
  const sorted = dlSorted();
  const rest = sorted.length - DL_HOME_MAX;
  box.innerHTML = sorted.slice(0, DL_HOME_MAX).map(item => dlItemHtml(item, false)).join('') +
    (rest > 0 ? `<div class="hw-more">${escapeHtml(t('home_more').replace('{n}', () => rest))}</div>` : '');
}

function dlRender(){
  dlRenderSummary();
  dlRenderHome();

  const list = document.getElementById('dl-list');
  if(!list) return;

  if(!deadlines.length){
    list.innerHTML = `<div class="dl-empty">${t('dl_empty')}</div>`;
    return;
  }

  list.innerHTML = dlSorted().map(item => dlItemHtml(item, true)).join('');
}

document.addEventListener('DOMContentLoaded', () => {
  const dlTitleInput = document.getElementById('dl-title-input');
  if(dlTitleInput) dlTitleInput.addEventListener('keydown', e => { if(e.key === 'Enter') dlAdd(); });
  const dlDateInput = document.getElementById('dl-date-input');
  if(dlDateInput) dlDateInput.addEventListener('change', () => {
    document.querySelectorAll('#dl-quick-row .dl-quick-btn').forEach(btn => btn.classList.remove('selected'));
  });
});

deadlines = dlLoad();
dlRender();

let dlLastDay = dlTodayKey();
function dlRefreshIfDayChanged(force){
  const k = dlTodayKey();
  if(force || k !== dlLastDay){ dlLastDay = k; dlRender(); renderHomeTt(); }
}
setInterval(() => dlRefreshIfDayChanged(false), 60 * 1000);
document.addEventListener('visibilitychange', () => { if(!document.hidden) dlRefreshIfDayChanged(true); });
window.addEventListener('pageshow', () => dlRefreshIfDayChanged(true));

let toastTimer = null, toastAction = null;
function showToast(msg, actionLabel, action){
  const el = document.getElementById('toast');
  if(!el) return;
  document.getElementById('toast-msg').textContent = msg;
  const btn = document.getElementById('toast-btn');
  btn.textContent = actionLabel || '';
  btn.hidden = !actionLabel;
  toastAction = action || null;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 5000);
}
function hideToast(){
  const el = document.getElementById('toast');
  if(el) el.classList.remove('show');
  toastAction = null;
}

(function(){
  document.addEventListener('touchstart', () => {}, { passive: true });

  const PRESS = '.search-btn,.dl-quick-btn,.dl-clear-expired-btn,.settings-btn,.set-nav-btn,.clock-move-btn,.dl-check,.dl-delete-btn,.tt-card,.toast-btn,.tab-btn,.set-row,.clock-remove-btn';
  const MIN_PRESS_MS = 160;
  const active = new Map();

  document.addEventListener('pointerdown', e => {
    if(e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.target.closest(PRESS);
    if(!el || el.disabled) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--px', (e.clientX - r.left) + 'px');
    el.style.setProperty('--py', (e.clientY - r.top) + 'px');
    el.classList.add('is-pressed');
    active.set(e.pointerId, { el, t: performance.now() });
  }, { passive: true });

  function release(e){
    const p = active.get(e.pointerId);
    if(!p) return;
    active.delete(e.pointerId);
    const wait = Math.max(0, MIN_PRESS_MS - (performance.now() - p.t));
    setTimeout(() => p.el.classList.remove('is-pressed'), wait);
  }
  document.addEventListener('pointerup', release, { passive: true });
  document.addEventListener('pointercancel', release, { passive: true });
  document.addEventListener('scroll', () => {
    active.forEach(p => p.el.classList.remove('is-pressed'));
    active.clear();
  }, { passive: true, capture: true });
})();

(function(){
  const nav = document.querySelector('.sidebar nav');
  if(!nav) return;
  let dragging = false, moved = false, target = null, startX = 0;

  const tabs = () => Array.from(nav.querySelectorAll('.tab-btn'));
  function tabAt(x){
    const list = tabs();
    let best = list[0], bestD = Infinity;
    list.forEach(b => {
      const r = b.getBoundingClientRect();
      const d = x < r.left ? r.left - x : (x > r.right ? x - r.right : 0);
      if(d < bestD){ bestD = d; best = b; }
    });
    return best;
  }

  nav.addEventListener('pointerdown', e => {
    if(e.pointerType === 'mouse' && e.button !== 0) return;
    const b = e.target.closest('.tab-btn');
    if(!b || b.dataset.tab !== currentTab) return;
    dragging = true; moved = false; target = b; startX = e.clientX;
    nav.classList.add('is-pressing');
  });
  document.addEventListener('pointermove', e => {
    if(!dragging) return;
    if(Math.abs(e.clientX - startX) > 6) moved = true;
    if(!moved) return;
    const b = tabAt(e.clientX);
    if(b && b !== target){ target = b; movePill(b.dataset.tab, false); }
  }, { passive: true });
  function end(){
    if(!dragging) return;
    dragging = false;
    nav.classList.remove('is-pressing');
    if(moved && target && target.dataset.tab !== currentTab){
      switchTab(target.dataset.tab, target);
      const stop = ev => { ev.stopImmediatePropagation(); ev.preventDefault(); };
      document.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => document.removeEventListener('click', stop, true), 80);
    } else {
      movePill(currentTab, false);
    }
  }
  document.addEventListener('pointerup', end, { passive: true });
  document.addEventListener('pointercancel', end, { passive: true });
})();

document.addEventListener('keydown', e => {
  if(e.key !== 'Escape') return;
  const ov = document.getElementById('settings-modal-overlay');
  if(!ov || !ov.classList.contains('open')) return;
  if(document.querySelector('.settings-modal').classList.contains('pushed')) settingsShowPage('main');
  else closeSettingsModal();
});

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if(!el) return;
  const d = el.dataset;
  switch(d.act){
    case 'tab': switchTab(d.tab, el); if(d.tab === 'deadline') dlRender(); break;
    case 'open-settings': openSettingsModal(); break;
    case 'close-settings': closeSettingsModal(); break;
    case 'overlay': if(e.target === el) closeSettingsModal(); break;
    case 'set-lang': setLang(d.lang); setTimeout(() => settingsShowPage('main'), 320); break;
    case 'settings-push': settingsShowPage(d.page); break;
    case 'settings-back': settingsShowPage('main'); break;
    case 'toast-action': if(toastAction){ const f = toastAction; hideToast(); f(); } break;
    case 'search-weather': searchWeatherCity(); break;
    case 'wx-toggle': wxToggle(d.id); break;
    case 'tt-add': ttAddCustomSubject(); break;
    case 'tt-pick': ttHandlePaletteClick(d.ttId); break;
    case 'tt-del': ttRemoveCustomSubject(d.ttId); break;
    case 'tt-cell': ttHandleCellClick(d.day, +d.period); break;
    case 'tt-clear': ttClearCell(d.day, +d.period); break;
    case 'dl-quick': dlQuick(d.days); break;
    case 'dl-done': dlToggleDone(d.id); break;
    case 'dl-clear-done': dlClearDone(); break;
    case 'dl-add': dlAdd(); break;
    case 'dl-clear': dlClearExpired(); break;
    case 'dl-del': dlDelete(d.id); break;
  }
});

applyLang();
