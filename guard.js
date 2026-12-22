'use strict';

const $ = selector => document.querySelector(selector);
const guard = $('#guard');
const workspace = $('#workspace');
const popup = $('#popup');
const dialog = $('dialog');
const demo = $('#demo');
const devices = [[1024,768,'e5f7ed21f20796d5'], [1280,768,'90361cbc7dac4873'], [1600,900,'3b5ffe87c7db45d9']];
const cameras = [
  ['01_ЭЦП_365', 'assets/7bce2a2541c4456c.png', 35, 35],
  ['Пруд', 'assets/pond.png', 70, 23],
  ['Детская', 'assets/room.png', 26, 73],
  ['Игровая', 'assets/playroom.png', 50, 75],
  ['Приёмная', 'assets/v4_result_12_reception_0915.jpg', 17, 30],
  ['Офис', 'assets/v4_result_02_office_cam01.jpg', 55, 40],
  ['Парковка', 'assets/v4_result_03_outdoor_cam01.jpg', 81, 62],
  ['Кафе', 'assets/v4_result_04_cafe_p31.jpg', 66, 66],
  ['Спортзал', 'assets/v4_result_05_gym_cam01.jpg', 42, 53],
  ['Ночная камера', 'assets/night.jpg', 18, 49],
  ['Камера в бассейне', 'assets/pool.jpg', 83, 36],
  ['Холл', 'assets/lobby.jpg', 38, 67],
  ['Переговорная', 'assets/meeting.jpg', 54, 21],
  ['Камера_PTZ_OMNY', 'assets/omny.jpg', 23, 22],
  ['АХО_Камера 19 Кабинет 111 Блок 2_Отдел продаж 1_60', 'assets/office19.jpg', 36, 22],
  ['АХО_Камера 25 Кабинет 115 Блок 2 (Отдел продаж)_60', 'assets/office25.jpg', 70, 44],
  ['АХО_Камера 26 Кабинет 115 Блок 2 (Отдел продаж)_60', 'assets/office26.jpg', 74, 77]
];
const discovered = [0,1,2,9,3,10,11,12];
const locations = [
  {city:'г. Ярославль', address:'ул. Угличская, 36/44 › 2 этаж', room:'202 ЩИТОВАЯ', ids:[13]},
  {city:'г. Ярославль', address:'ул. Наумова, д. 20', room:'1 ЭТАЖ', ids:[14,15,16], tag:'Избранное55'},
  {city:'г. Ярославль', address:'ул. Наумова, д. 20 › 1 этаж', room:'ВХОД Н20 Блок 5', ids:[6], tag:'Екатеринбург'},
  {city:'г. Ярославль', address:'ул. Наумова, д. 20', room:'ОФИС', ids:[4,5,7,8]},
  {city:'Алматы', address:'Спортивный комплекс', room:'БАССЕЙН', ids:[10]},
  {city:'г. Архангельск', address:'Детский центр', room:'1 ЭТАЖ', ids:[2,3,9]},
  {city:'г. Абакан', address:'Территория', room:'ДВОР', ids:[1]},
  {city:'г. Элиста', address:'ул. В.И.Ленина, д. 255А', room:'1 ЭТАЖ', ids:[0,11,12]}
];
const people = [
  {name:'Пятков Денис', role:'Руководитель направления (3 категория)', photo:'pyatkov', card:'7800000000000001'},
  {name:'Костина Светлана', patronymic:'Масугумовна', role:'Менеджер проекта (3 категории)', photo:'kostina', card:'7800000000000000'},
  {name:'Потемкин Даниил', role:'Инженер-программист (1 категории)', photo:'potemkin', card:'7800000000000002'},
  {name:'Сиварев Владимир', role:'Инженер-программист (1 категории)', photo:'sivarev', card:'7800000000000003'},
  {name:'Гаврилова Полина', role:'Дизайнер', photo:'profile', card:'7800000000000004'}
];
const types = ['Движение', 'Открытие двери', 'Операция'];
const events = Array.from({length: 54}, (_, i) => ({
  id:i % cameras.length, type:types[(i + Math.floor(i / cameras.length)) % types.length],
  time:Date.now() - (i * i * 25 + i * 63 + 18) * 1000
}));
const range = count => Array.from({length:count}, (_, i) => i);
const saved = {
  screens:[{name:'Экран 1', ids:range(4)}], active:0, links:{}, passes:{},
  dark:false, auto:true, top:false, motion:[], messages:[]
};
// Места и количества из макета; демонстрационные камеры распределены по ним по кругу.
const clusters = [[54.7,36,10],[41.5,49,8],[43.4,41.1,2],[34,48.6,5],[36.8,52.4,2],[45.9,54.6,4],[48.2,70.4,9],[39.1,88.1,7]]
  .map(([x,y,count],i) => [x,y,range(count).map(n => (i + n * 8) % cameras.length)]);
const clusterOf = id => id === null ? -1 : id % clusters.length;
const key = 'sabyguard.prototype.v1';
try {
  Object.assign(saved, JSON.parse(localStorage.getItem(key)));
} catch { /* При запрете хранилища доступен текущий сеанс. */ }
const screenData = () => saved.screens[saved.active];
const sources = new Map();
let device = 2, dots = true, mode = 'grid', selected = null, pinned = null;
let editing = false, draft, undo, redo, zoom, placing = false;
let mapZoom = 1, offline = false, muted = false;
let live = true, playing = true, speed = 1, unit = 3600000; // unit: цена деления шкалы
let moment = Date.now(), last = performance.now(), archiveEnd = moment;

function message(text, buttons) {
  popup.hidePopover();
  dialog.innerHTML = `<div class="confirm"><p id="title">${text}</p>${buttons}</div>`;
  dialog.showModal();
  dialog.querySelector('[data-action=dismiss]').focus();
}
function notify(text) {
  // После текущего обработчика: render() закрывает открытые окна.
  queueMicrotask(() => message(text, item('dismiss','Ок')));
}

function save() {
  try { localStorage.setItem(key, JSON.stringify(saved)); }
  catch { notify('Браузер не сохранил изменения. Они доступны до перезагрузки.'); }
}

const escapeText = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const svg = name => `<img alt="" src="assets/${name}.svg">`;
// В макете эти символы принадлежат шрифту cbuc-icons, недоступному в автономном HTML.
const glyphs = {
  add:'M12 4v16M4 12h16',
  staff:'M15 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 20v-2q0-4 8-4t8 4v2H3M17 5a4 4 0 0 1 0 7q5 1 5 5',
  editor:'M10 2h4l.6 3 2 .9 2.7-1.3 2.1 3.5-2.4 2v3.8l2.4 2-2.1 3.5-2.7-1.3-2 .9-.6 3h-4l-.6-3-2-.9-2.7 1.3-2.1-3.5 2.4-2v-3.8l-2.4-2 2.1-3.5 2.7 1.3 2-.9ZM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0',
  home:'M4 6h11q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V8q0-2 2-2M17 10l5-4v12l-5-4',
  map:'M20 10q0 4-8 12Q4 14 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  eye:'M1 12q11-15 22 0Q12 27 1 12ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  journal:'M5 17h14l-2-4V9a5 5 0 0 0-10 0v4ZM10 20q2 3 4 0',
  pin:'M10 3h9l-1 3v5l3 4H8l3-4V6ZM14 15v7',
  layout:'M4 2h16q2 0 2 2v16q0 2-2 2H4q-2 0-2-2V4q0-2 2-2ZM2 10h10M12 2v20',
  new:'M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6q0-2 2-2ZM2 21h20M6 8v5',
  rename:'M6 5H1v14h5M12 5h11v14H12M9 2v20M7 2h4M7 22h4',
  delete:'M2 4l20 16M22 4 2 20',
  logout:'M6 9V2h15v18l-10 3V5l10-3M6 17v3h3M1 13h8l-3-3m3 3-3 3',
  search:'M21 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM9 14l-7 7',
  card:'M1 5h22v14H1ZM1 9h22M1 12h22',
  undo:'M9 5 4 10l5 5M4 10h12a4 4 0 0 1 0 8H9',
  redo:'M15 5l5 5-5 5m5-5H8a4 4 0 0 0 0 8h7',
  reset:'M12 2v6l4-3a8 8 0 1 1-9 0',
  zoomIn:'M21 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM9 14l-7 7M11 9h6M14 6v6',
  zoomOut:'M21 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM9 14l-7 7M11 9h6',
  screens:'M2 8l10-5 10 5-10 5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  apply:'M4 12l5 5L20 6',
  download:'M2 6h5l2-3h6l2 3h5v14H2ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  export:'M12 16V3M7 8l5-5 5 5M3 14v7h18v-7',
  sound:'M3 9v6h4l6 5V4L7 9ZM16 8q3 4 0 8q3-4 0-8M19 5q6 7 0 14q6-7 0-14',
  mute:'M3 9v6h4l6 5V4L7 9ZM16 9l6 6M22 9l-6 6',
  swap:'M9 8H22M2 8l7-4v8ZM15 17H2M22 17l-7-4v8Z',
  floor:'M2 21V7l12-4v18ZM14 9h7v12h-7M5 10h2m3 0h1M5 14h2m3 0h1M6 21v-3h4v3',
  motion:'M18 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0M7 10l4-3 4 1 2 4 4 1M13 8l-3 6 4 3v5M10 14l-2 5-5 1M3 13l4-3',
  locate:'M21 3 3 11l8 2 2 8Z',
  prev:'M15 5l-7 7 7 7', next:'M9 5l7 7-7 7', fold:'M4 9l8 6 8-6',
  maximize:'M5 5h14v14H5Z', minimize:'M5 12h14'
};
function icon(name) {
  if (name === 'menu' || name === 'options') return '<i class="more">⋮</i>';
  if (name === 'close') return svg('0b92dc84a174f4db');
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${glyphs[name]}"/></svg>`;
}
function button(action, title, content = icon(action), value = '', cls = '') {
  return `<button type="button" class="${cls}" data-action="${action}" data-value="${value}"
    title="${escapeText(title)}" aria-label="${escapeText(title)}">${content}</button>`;
}
function item(action, label, value, cls) {
  return button(action, label, escapeText(label), value, cls);
}
function toggle(name, label, checked) {
  return `<label class="toggle"><input type="checkbox" data-switch="${name}" ${checked ? 'checked' : ''}>${label}</label>`;
}
function radio(name, value, label, checked) {
  return `<label><input type="radio" name="${name}" value="${value}" ${checked ? 'checked' : ''}>${label}</label>`;
}
function renderPanel() {
  const [w,h] = devices[device];
  document.body.style.setProperty('--ratio', w / h);
  document.body.style.setProperty('--width', `${w}px`);
  const typical = !['login','empty'].includes(mode);
  demo.innerHTML = `<div class="devices">${devices.map(([x,y,img],i) =>
    button('device', `${x}×${y}`, svg(img), i, device === i ? 'chosen' : '')).join('')}
    ${button('panel','Скрыть панель прототипа', '›')}</div>
    <small>${w}х${h} &nbsp; ${device === 2 ? 'монитор' : 'ноутбук'}</small>
    <div class="group">
      <div class="card">
        ${toggle('dots','Точки',dots)}
        ${radio('scenario','login','Первый вход',mode === 'login')}
        ${radio('scenario','empty','Пустое представление',mode === 'empty')}
        ${radio('scenario','grid','Типовое представление',typical)}
      </div>
      ${typical ? `<div class="caption">Количество камер</div><div class="card">
        ${[1,2,4,6,9].map(n => radio('count',n,`${n} ${n === 1 ? 'камера' : n < 5 ? 'камеры' : 'камер'}`,
          screenData().ids.length === n)).join('')}</div>` : ''}
    </div>
    <div class="switches">
      ${toggle('many','Много экранов',saved.screens.some(s => s.demo))}
      ${toggle('motion','Индикация',saved.motion.length > 0)}
      ${mode === 'player' ? item('video',sources.has(selected) ? 'Вернуть кадр' : 'Открыть видеофайл…',selected,'link') : ''}
    </div>
    <div class="offline">${toggle('offline','Оффлайн-режим',offline)}</div>
    <footer class="group">
      <div>Демонстрационный режим</div>
      <div class="card">SabyGuard</div>
      <div class="card">Design: <span>Гаврилова Полина<br>
        <a href="https://www.figma.com/proto/KVn9a93OEBre6J7uOIbDon/Sabyguard?page-id=2934%3A33910&node-id=2937-69693" target="_blank" rel="noopener">Прототип Figma</a></span></div>
      <div class="card">Develop: <span>Пятков Денис</span></div>
    </footer>`;
}

function render() {
  guard.querySelectorAll('.flying').forEach(node => node.remove());
  const map = $('.map:not(.leaving):has(.city)');
  const mapRect = map?.getBoundingClientRect();
  const markers = map && [...map.querySelectorAll('.spot button')].map(marker => marker.getBoundingClientRect());
  popup.hidePopover();
  dialog.close();
  const simple = ['login','minimized'].includes(mode);
  const empty = mode === 'empty' || (mode === 'grid' && !editing && !screenData().ids.length);
  guard.classList.toggle('discovery', empty);
  guard.classList.toggle('dark', saved.dark);
  guard.classList.toggle('dots', dots);
  $('#actions').innerHTML = simple || empty ? '' :
    button('add','Добавить камеру') + button('staff','Найти сотрудника') +
    button('editor','Настроить экран') + button('menu','Главное меню');
  $('#window').innerHTML = button('minimize','Свернуть') + button('maximize','Развернуть или восстановить окно') + button('close','Закрыть окно');
  const onMap = mode === 'map' || mode === 'floor';
  $('#views').innerHTML = simple || empty ? '' :
    button('home','Камеры',icon('home'),'',onMap ? '' : 'active') +
    button('map','Камеры на карте',icon('map'),'',onMap ? 'active' : '');
  const tabs = $('#tabs');
  tabs.innerHTML = simple || onMap || mode === 'empty' || saved.screens.length === 1 ? '' :
    button('scroll','Прокрутить влево',icon('prev'),-1) + `<div>${saved.screens.map((s,i) =>
      item('screen',s.name,i,i === saved.active ? 'active' : '')).join('')}</div>` +
    button('scroll','Прокрутить вправо',icon('next'),1);
  tabs.querySelector('.active')?.scrollIntoView({block:'nearest', inline:'nearest'});
  if (simple) {
    workspace.innerHTML = `<div class="center"><div class="welcome"><h1>${mode === 'minimized' ? 'SabyGuard' : offline ? 'Оффлайн-режим' : 'Вход'}</h1>
      <p>Демонстрационное рабочее место охранника</p>
      ${item(mode === 'minimized' ? 'home' : 'start',mode === 'minimized' ? 'Восстановить окно' : 'Войти в деморежим','','primary')}
      ${item('panel','Панель прототипа')}</div></div>`;
  } else if (empty) {
    renderDiscovery();
  } else if (onMap) {
    renderMap();
  } else if (mode === 'player') {
    renderPlayer();
  } else {
    renderGrid();
  }
  renderPanel();
  sync();
  if (map && !editing && ['grid','player'].includes(mode)) flyFromMap(map,mapRect,markers);
}

function home(next = 'grid') {
  mode = next;
  selected = pinned = null;
  editing = placing = false;
  render();
}
function frame(id) {
  if (sources.has(id)) return `<video muted playsinline data-camera="${id}" src="${sources.get(id)}"></video>`;
  return `<img class="frame" src="${cameras[id][1]}" alt="${cameras[id][0]}" draggable="false">`;
}
function renderDiscovery() {
  workspace.innerHTML = `<div class="empty">
    <div class="discovery-actions"><h1>Найдено ${discovered.length} камер</h1>
      <button type="button" class="add-cameras">Добавить все</button>
      <button type="button" class="select-cameras">Выбрать</button>
    </div>
    <div class="samples" role="group" aria-label="Найденные камеры">
      ${discovered.map((id,i) => {
        const label = id === 10 ? cameras[id][0] : `Камера ${i+1}`;
        return `<label><input type="checkbox" value="${id}" aria-label="${label}">
          ${frame(id)}<span>${label}</span></label>`;
      }).join('')}
    </div>
  </div>`;
  const samples = $('.samples');
  const add = $('.add-cameras');
  const select = $('.select-cameras');
  const chosen = () => [...samples.querySelectorAll(':checked')].map(input => Number(input.value));
  samples.onchange = () => {
    const count = chosen().length;
    add.textContent = count ? `Добавить (${count})` : 'Добавить все';
  };
  select.onclick = () => picker(null,chosen());
  add.onclick = () => {
    const ids = chosen();
    setCameras(ids.length ? ids : [...discovered]);
  };
}
function controls(id, full = false) {
  const marks = events.filter(e => e.id === id).map(e =>
    `<i data-time="${e.time}" class="mark"></i>`).join('');
  return `<div class="controls ${full ? 'full' : ''}">
    ${full ? button('fold','Свернуть или развернуть шкалу') : ''}
    <div class="track">${marks}<input type="range" min="0" max="10000" aria-label="Общий архив"><div class="scale"></div></div>
    <div class="transport">
      <div>${button('seek','Назад на 10 секунд',svg('a8ea0b4f39e94bc0'),-10)}
        ${button('play', playing ? 'Пауза' : 'Воспроизвести', svg(playing ? 'de306138ff81cfcd' : 'cfdbc0ed4995b3d3'))}
        ${button('seek','Вперёд на 10 секунд',svg('73cff5378337571f'),10)}
        ${full ? button('sound','Звук',icon(muted ? 'mute' : 'sound')) + button('speed','Скорость архива',`${speed}×`) : ''}</div>
      ${button('clock','Дата и время архива','')}
      <div>${button('live','К прямому эфиру','LIVE')}
        ${full ? button('eye','Связи камер') + button('journal','Журнал событий') + button('export','Выгрузить запись') +
          button('span','Масштаб шкалы',icon('zoomIn')) + button('download','Сохранить кадр')
          : button('pin','Закрепить управление',icon('pin'),id)}</div>
    </div></div>`;
}
function renderGrid() {
  const ids = editing ? draft : screenData().ids;
  const cols = ids.length > 6 ? Math.ceil(Math.sqrt(ids.length)) : ids.length > 1 ? 2 : 1;
  const grid = `<div class="grid" style="--columns:${cols};--rows:${Math.ceil(ids.length / cols) || 1}">
    ${ids.map(id => `<article class="tile ${pinned === id ? 'pinned' : ''}" data-id="${id}" draggable="${editing}">
      <button class="picture" data-action="${editing ? 'swap' : 'camera'}" data-value="${id}" aria-label="Камера ${id+1}: ${cameras[id][0]}">
        ${frame(id)}<span class="label">Камера ${id+1}</span>
      </button>
      ${button('options','Меню камеры',icon('options'),id)}
      ${editing ? '' : controls(id)}</article>`).join('')}</div>`;
  if (!editing) {
    workspace.innerHTML = grid;
    return;
  }
  workspace.innerHTML = `<div class="editor">
    <div class="editbar">
      ${button('undo','Отменить')}${button('redo','Повторить')}${button('reset','Сбросить изменения')}
      ${button('preview','Предпросмотр',icon('eye'))}${button('layout','Раскладка камер')}
      <div class="zoom">${button('zoom','Уменьшить',icon('zoomOut'),-1)}${zoom}%${button('zoom','Увеличить',icon('zoomIn'),1)}</div>
      ${button('apply','Сохранить экран')}${button('home','Отмена',icon('close'))}
    </div>
    <div class="editbody"><div class="rail">${saved.screens.map((s,i) =>
      button('screen',s.name,'',i,i === saved.active ? 'active' : '')).join('')}</div>
    <div class="canvas" style="--zoom:${zoom / 100}">${grid}</div>
    <div>${button('add','Добавить камеру')}${button('screens','Экраны')}${button('settings','Настройки',icon('editor'))}</div>
    </div></div>`;
  $('[data-action=undo]').disabled = !undo.length;
  $('[data-action=redo]').disabled = !redo.length;
  $('[data-action=reset]').disabled = draft === screenData().ids;
}
function setCameras(ids) {
  if (editing) {
    undo.push(draft);
    redo = [];
    draft = ids;
  } else {
    screenData().ids = ids;
    save();
    return home();
  }
  render();
}
function renderPlayer() {
  const links = saved.links[selected] || [];
  workspace.innerHTML = `<div class="player">
    <div class="crumb">${button('home','Вернуться к камерам',icon('prev'))}
      <b>${cameras[selected][0]}</b> ${placing ? 'Укажите точку перехода на кадре' + item('cancelLink','Отменить')
        : 'г. Элиста, ул. В.И.Ленина, д. 255А'}</div>
    <div class="stage ${placing ? 'placing' : ''}">
      <div class="media">${frame(selected)}
        ${links.map(({target,x,y}) => `<div class="spot" style="left:${x}%;top:${y}%">${button('camera',cameras[target][0],icon('eye'),target)}</div>`).join('')}
      </div>
      ${button('options','Меню камеры',icon('options'),selected)}
      ${button('prev','Предыдущая камера')}${button('next','Следующая камера')}
    </div>${controls(selected,true)}</div>`;
  const media = $('.media');
  const source = media.firstElementChild;
  function fit() {
    const ratio = source instanceof HTMLVideoElement ? source.videoWidth / source.videoHeight : source.naturalWidth / source.naturalHeight;
    media.style.setProperty('--aspect',ratio);
  }
  if (source.complete) fit();
  else source.addEventListener(source.tagName === 'VIDEO' ? 'loadedmetadata' : 'load', fit, {once:true});
}
function openPlayer(id) {
  mode = 'player';
  selected = id;
  placing = editing = false;
  render();
}

function renderMap() {
  const floor = mode === 'floor';
  const spots = floor ? cameras.map(([name,,x,y],i) => [x,y,button('camera',name,icon('home'),i),i === selected]) :
    clusters.map(([x,y,ids],i) => [x,y,button('cluster',`Камеры на карте: ${ids.length}`,ids.length,i),i === clusterOf(selected)]);
  const focus = spots.find(spot => spot[3]);
  workspace.innerHTML = `<div class="map">
    <div class="plan ${floor ? 'floor' : 'city'}" style="--scale:${mapZoom};transform-origin:${focus ? `${focus[0]}% ${focus[1]}%` : 'center'}">
      ${floor ? `<div class="blocks">${['Приёмная','Офис','Двор','Детская','Холл','Кафе'].map(name =>
        `<div>${name}</div>`).join('')}</div>` : ''}
      ${spots.map(([x,y,content,active]) => `<div class="spot ${active ? 'highlight' : ''}" style="left:${x}%;top:${y}%">
        ${content}${active ? `<strong>${cameras[selected][0]}</strong>` : ''}</div>`).join('')}
    </div>
    <div class="mapzoom">${button('zoom','Приблизить',icon('add'),1)}${button('zoom','Отдалить',icon('minimize'),-1)}
      ${button('locate','Показать все камеры')}</div>
    ${floor ? '<small>Демонстрационная схема · Элиста, ул. В.И.Ленина, 255А</small>' : ''}
    </div>`;
}
// Кадры, которые видны до перехода; вызывать перед render().
function visibleShots() {
  return [...workspace.querySelectorAll('.tile, .media')].map(box => ({
    id:box.dataset.id ? Number(box.dataset.id) : selected, rect:box.getBoundingClientRect(), node:box.querySelector('.frame, video')
  }));
}
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const flightTiming = i => ({duration:900, delay:i * 70, easing:'cubic-bezier(.5,0,.2,1)', fill:'both'});
const inPlace = {transform:'none', clipPath:'inset(0px 0px round 12px)', opacity:1};
// Кадр rect, сжатый в кружок на месте метки.
function onMarker({left,top,width,height}, marker) {
  const side = Math.min(width,height);
  const x = marker.left + marker.width / 2 - left - width / 2;
  const y = marker.top + marker.height / 2 - top - height / 2;
  return {transform:`translate(${x}px,${y}px) scale(${marker.width / side})`,
    clipPath:`inset(${(height - side) / 2}px ${(width - side) / 2}px round ${side / 2}px)`, opacity:0};
}
const placeAt = ({left,top,width,height}) => ({left:`${left}px`,top:`${top}px`,width:`${width}px`,height:`${height}px`});
function flyFromMap(map, mapRect, markers) {
  if (calm.matches) return;
  workspace.querySelectorAll('.tile, .stage').forEach((box,i) => {
    const id = box.dataset.id ? Number(box.dataset.id) : selected;
    box.animate([onMarker(box.getBoundingClientRect(),markers[clusterOf(id)]), {opacity:1, offset:.15}, inPlace],
      {...flightTiming(i), fill:'backwards'});
  });
  map.classList.add('leaving');
  map.inert = true;
  Object.assign(map.style,placeAt(mapRect));
  workspace.prepend(map);
  map.animate({opacity:[1,0]},{duration:600, fill:'forwards'}).onfinish = () => map.remove();
}
function flyToMap(shots) {
  if (!shots.length || calm.matches) return;
  $('.map').animate({opacity:[0,1]},400);
  const markers = document.querySelectorAll('.city .spot button');
  shots.forEach(({id,rect,node},i) => {
    const marker = markers[clusterOf(id)];
    const timing = flightTiming(i);
    node.className = 'flying';
    Object.assign(node.style,placeAt(rect));
    guard.append(node);
    node.animate([inPlace, {opacity:1, offset:.85}, onMarker(rect,marker.getBoundingClientRect())],timing)
      .onfinish = () => node.remove();
    marker.animate({scale:[1,1.3,1]},{duration:300, delay:timing.delay + 750});
  });
}

const dateTime = new Intl.DateTimeFormat('ru-RU',{timeStyle:'medium'}).format;
const shortDate = time => new Date(time).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})
  .replace(/(\p{L}{3}).*/u,'$1');
const dateLabel = time => new Date(time).toDateString() === new Date().toDateString() ? 'Сегодня' : shortDate(time);
// Деление шкалы занимает 56 px, как в макете. Справа от текущего времени остаётся запас.
const trackSpan = () => (workspace.querySelector('.controls')?.clientWidth || 1280) / 56 * unit;
const liveEnd = () => Date.now() + unit * 1.25;
function trackEnd() {
  if (live) return liveEnd();
  const span = trackSpan();
  if (moment > archiveEnd || moment < archiveEnd - span) archiveEnd = Math.min(liveEnd(), moment + span / 2);
  return archiveEnd;
}
function ticks(end, span) {
  const offset = new Date(end).getTimezoneOffset() * 60000;
  const first = Math.floor((end - span - offset) / unit) * unit + offset;
  return range(Math.ceil(span / unit) + 2).map(i => {
    const time = first + i * unit;
    const label = dateTime(time);
    return `<span style="left:${(1 - (end - time) / span) * 100}%">${label === '00:00:00' ? shortDate(time) :
      unit < 60000 ? label : label.slice(0,5)}</span>`;
  }).join('');
}
function sync() {
  const end = trackEnd();
  const span = trackSpan();
  const progress = 1 - (end - moment) / span;
  const labels = ticks(end, span);
  workspace.querySelectorAll('.controls').forEach(bar => {
    const input = bar.querySelector('input');
    input.value = progress * 10000;
    input.style.setProperty('--pos',progress);
    bar.querySelector('[data-action=clock]').textContent = `${dateLabel(moment)}  ${dateTime(moment)}`;
    bar.querySelectorAll('[data-action=live],[data-action=speed]').forEach(btn => btn.hidden = live);
    bar.querySelector('.scale').innerHTML = labels;
    bar.querySelectorAll('.mark').forEach(mark => {
      const x = (1 - (end - Number(mark.dataset.time)) / span) * 100;
      mark.hidden = x < 0 || x > 100;
      mark.style.left = `${x}%`;
    });
  });
  workspace.querySelectorAll('.tile').forEach(tile => {
    tile.classList.toggle('motion', live && saved.motion.includes(+tile.dataset.id) && moment % 15000 < 10000);
  });
  workspace.querySelectorAll('video').forEach(video => {
    if (!Number.isFinite(video.duration) || !video.duration) return;
    const offset = (moment / 1000) % video.duration;
    if (Math.abs(video.currentTime - offset) > (playing ? 0.5 : 0.04)) video.currentTime = offset;
    video.playbackRate = speed;
    video.muted = muted || mode !== 'player';
    if (!playing) video.pause();
    else if (video.paused) video.play().catch(() => {});
  });
}
function seek(time, play = playing) {
  if (live) archiveEnd = liveEnd();
  live = time >= Date.now() - 250 && play;
  playing = play;
  moment = Math.min(time,Date.now());
  last = performance.now();
  if (live) speed = 1;
  workspace.querySelectorAll('[data-action=play]').forEach(btn => {
    btn.title = btn.ariaLabel = playing ? 'Пауза' : 'Воспроизвести';
    btn.innerHTML = svg(playing ? 'de306138ff81cfcd' : 'cfdbc0ed4995b3d3');
  });
  if ($('[data-action=speed]')) $('[data-action=speed]').textContent = `${speed}×`;
  sync();
}
setInterval(() => {
  const now = performance.now();
  if (playing) moment += (now - last) * speed;
  last = now;
  if (!live && playing && moment >= Date.now()) return seek(Date.now());
  if (live) moment = Date.now();
  if (mode === 'player' || mode === 'grid') sync();
}, 300);

function menu(anchor, content, kind = 'simple-menu') {
  popup.className = kind;
  popup.innerHTML = content;
  popup.showPopover();
  const rect = anchor.getBoundingClientRect();
  let x = rect.left, y = rect.bottom;
  if (kind === 'main-menu') {
    x = rect.right - popup.offsetWidth;
    y = rect.top - 5;
  } else if (kind === 'camera-menu') {
    x = rect.right - popup.offsetWidth - 16;
    y = rect.top - 6;
  } else if (kind === 'staff-search') {
    x = rect.left - 13;
    y = rect.top;
  } else if (kind === 'employee-card') {
    x += (rect.width - popup.offsetWidth) / 2;
    y = rect.top + (rect.height - popup.offsetHeight) / 2;
  }
  popup.style.left = `${Math.max(4,Math.min(x,innerWidth - popup.offsetWidth - 16))}px`;
  popup.style.top = `${Math.max(2,Math.min(y,innerHeight - popup.offsetHeight - 4))}px`;
}
function mainMenu(anchor) {
  function row(action, title, hint) {
    return button(action, title, `${icon(action)}<span>${title}<small>${hint}</small></span>`);
  }
  menu(anchor, `${button('dismiss','Закрыть',icon('close'),'','floating-close')}
    <div class="menu-section">
      ${row('add','Добавить камеру','Добавление новой камеры')}
      ${row('new','Добавить экран','Группировка камер на одном экране')}
      ${row('staff','Найти сотрудника','Выдать пропуск')}
      ${row('editor','Настроить экран','Перейти в конструктор сетки')}
    </div>
    <div class="menu-section">
      ${row('rename','Переименовать экран','Переименование активного экрана')}
      ${row('delete','Удалить экран','Удаление активного экрана')}
    </div>
    ${button('settings','Настройки',`${icon('editor')}Настройки${icon('next')}`)}
    <div class="settings-menu" hidden>${settings()}</div>
    ${button('logout','Выйти из профиля','<img src="assets/profile.png" alt="">Гаврилова Полина'+icon('logout'))}`, 'main-menu');
}
const settings = () => toggle('auto','Автозапуск SabyGuard',saved.auto) +
  toggle('top','Открывать поверх всех окон',saved.top) + toggle('dark','Темная тема оформления',saved.dark);
function modal(title, content) {
  popup.hidePopover();
  dialog.innerHTML = `<div class="heading"><h2 id="title">${title}</h2>${button('dismiss','Закрыть',icon('close'))}</div>${content}`;
  dialog.showModal();
}
function picker(replace = null, ids = editing ? draft : screenData().ids) {
  const selectedIds = new Set(replace === null ? ids : []);
  const cities = [...new Set(locations.map(group => group.city))];
  const removedTags = new Set();
  let city = '', room = null, marked = false;
  const applyTitle = replace === null ? 'Добавить выбранные камеры' : 'Заменить камеру';
  const today = new Date();
  popup.hidePopover();
  dialog.innerHTML = `<div class="camera-picker">
    <div class="picker-head">
      <h2 id="title">Камеры</h2>
      <button class="picker-apply" aria-label="${applyTitle}" title="${applyTitle}">${icon('add')}</button>
      <input type="search" placeholder="Найти" aria-label="Поиск камер">
    </div>
    <nav class="locations" aria-label="Адреса камер"></nav>
    <section class="camera-list">
      <button class="marked" aria-pressed="false"></button>
      <div class="camera-results"></div>
    </section>
    <div class="picker-rail">
      ${button('dismiss','Закрыть',icon('close'))}
      ${button('journal','Журнал событий',icon('journal'))}
      ${button('clock','Дата и время архива',`${today.getDate()}<small>${today.toLocaleDateString('ru-RU',{weekday:'short'})}</small>`)}
      ${button('channels','Каналы','<svg viewBox="0 0 24 24"><path d="M5 18l-2 3 5-2C24 23 27 4 12 4 3 4 0 12 5 18Z"/></svg>')}
      <button class="picker-help" aria-label="Помощь" title="Помощь">?</button>
    </div></div>`;
  const search = $('.picker-head input');
  const apply = $('.picker-apply');
  const tree = $('.locations');
  const results = $('.camera-results');
  const counter = $('.marked');
  function updateCount() {
    counter.textContent = `Отмечено ${selectedIds.size}`;
    counter.setAttribute('aria-pressed',marked);
    apply.disabled = !selectedIds.size;
  }
  function showLocations() {
    tree.innerHTML = `<button data-city="" class="${city ? '' : 'current'}">Все <span>${cameras.length}</span></button>` +
      cities.map(name => {
        const groups = locations.filter(g => g.city === name);
        const total = groups.reduce((n,g) => n + g.ids.length,0);
        return `<button data-city="${name}" aria-expanded="${city === name}" class="${city === name && !room ? 'current' : ''}">
          <b>${name}</b><span>${total}</span></button>` +
          (city === name ? groups.map(g => `<button class="room ${room === g ? 'current' : ''}" data-room="${locations.indexOf(g)}" title="${g.address}">
            <b>${g.room}</b><span>${g.ids.length}</span></button>`).join('') : '');
      }).join('');
  }
  function showResults() {
    const query = search.value.trim().toLowerCase();
    results.innerHTML = locations.map(group => {
      if ((city && city !== group.city) || (room && room !== group)) return '';
      const address = `${group.city} › ${group.city}, ${group.address}`;
      const visible = group.ids.filter(id => (!marked || selectedIds.has(id)) &&
        `${group.room} ${address} ${cameras[id][0]} Камера ${id+1}`.toLowerCase().includes(query));
      if (!visible.length) return '';
      return `<div class="location-title"><b title="${group.room}">${group.room}</b>${visible.length}<span title="${address}">${address}</span></div>` +
        visible.map(id => {
          const disabled = replace !== null && ids.includes(id);
          const name = cameras[id][0];
          return `<div class="camera-option">
            <label><input type="${replace === null ? 'checkbox' : 'radio'}" name="pick" value="${id}" aria-label="${name}"
              ${disabled ? 'disabled' : ''} ${selectedIds.has(id) ? 'checked' : ''}>
              <img src="${cameras[id][1]}" alt="" loading="lazy"><span>${name}</span></label>
            ${group.tag && !removedTags.has(id) ? `<button class="tag" data-tag="${id}" title="Убрать метку">${group.tag} ×</button>` : ''}
            <button class="accept" title="${applyTitle}" aria-label="${applyTitle}">${icon('apply')}</button>
          </div>`;
        }).join('');
    }).join('') || '<p>Камеры не найдены</p>';
    updateCount();
  }
  tree.onclick = e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.hasAttribute('data-room')) room = locations[btn.dataset.room];
    else {
      city = city === btn.dataset.city && !room ? '' : btn.dataset.city;
      room = null;
    }
    showLocations();
    showResults();
    results.scrollTop = 0;
  };
  results.onchange = e => {
    const id = Number(e.target.value);
    if (replace !== null) selectedIds.clear();
    if (e.target.checked) selectedIds.add(id);
    else selectedIds.delete(id);
    if (marked) showResults();
    else updateCount();
  };
  results.onclick = e => {
    const tag = e.target.closest('.tag');
    if (tag) { removedTags.add(Number(tag.dataset.tag)); tag.remove(); }
    if (e.target.closest('.accept')) apply.click();
  };
  counter.onclick = () => { marked = !marked; showResults(); results.scrollTop = 0; };
  search.oninput = () => { showResults(); results.scrollTop = 0; };
  apply.onclick = () => {
    const chosen = [...selectedIds];
    setCameras(replace === null ? chosen : ids.map(id => id === replace ? chosen[0] : id));
  };
  $('.picker-help').onclick = () => modal('Выбор камер',
    '<p>Выберите адрес или найдите камеру по названию. Отметьте нужные кадры и нажмите зелёную галочку или «+». Кнопка «Отмечено» показывает только выбранные камеры.</p>');
  showLocations();
  showResults();
  dialog.showModal();
  search.focus();
}
function staffSearch() {
  menu($('#actions'), `<div class="search-bar"><div class="search-field">
    <input type="search" placeholder="Найти" aria-label="Найти сотрудника">
    ${button('clearSearch','Очистить',icon('close'))}${button('search','Найти')}</div>
    ${button('dismiss','Закрыть',icon('close'))}</div>
    <div id="people"></div>${button('morePeople','Показать всех сотрудников','•••')}`, 'staff-search');
  const input = popup.querySelector('input');
  function results(all = false) {
    const words = input.value.trim().toLowerCase().split(/\s+/);
    const matches = people.filter(p => words.every(word =>
      `${p.name} ${p.patronymic || ''}`.toLowerCase().includes(word)));
    $('#people').innerHTML = matches.slice(0,all ? matches.length : 4).map(({name,role,photo}) =>
      button('employee', name, `<img src="assets/${photo}.png" alt=""><span>${name}<small>${role}</small></span>`,photo)
    ).join('') || '<p>Сотрудники не найдены</p>';
    popup.querySelector('[data-action=morePeople]').hidden = all || matches.length <= 4;
  }
  input.oninput = () => results();
  input.onkeydown = e => {
    if (e.key === 'Enter') $('#people button')?.click();
  };
  popup.querySelector('[data-action=clearSearch]').onclick = () => {
    input.value = '';
    results();
    input.focus();
  };
  popup.querySelector('[data-action=search]').onclick = () => input.focus();
  popup.querySelector('[data-action=morePeople]').onclick = () => results(true);
  results();
  input.focus();
}
function employeeCard(photo) {
  const {name,patronymic,role,card} = people.find(p => p.photo === photo);
  const issued = saved.passes[photo] === new Date().toDateString();
  const action = issued ? 'Отозвать временный пропуск' : 'Выдать временный пропуск';
  menu(guard, `${button('dismiss','Закрыть',icon('close'),'','floating-close')}
    <div class="employee-info">
      <h2>${name}${patronymic ? `<br>${patronymic}` : ''}</h2>
      <div class="position">${role}</div>
      <div class="access">Вход в здание ${button('pass',action,icon(issued ? 'minimize' : 'add'),photo)}</div>
      <div class="pass-number">${icon('card')}Пропуск №${card}</div>
      ${issued ? '<div class="issued" role="status">Временный пропуск до конца суток</div>' : ''}
    </div>
    <div class="portrait"><img alt="${name}" src="assets/${photo === 'kostina' ? 'kostina-large' : photo}.png"></div>`,
    'employee-card');
  popup.querySelector('[data-action=pass]').focus({preventScroll:true});
}
function journal() {
  const ids = new Set(screenData().ids);
  if (selected !== null) ids.add(selected);
  modal('Журнал событий', `<div class="filters">
    <select aria-label="Камера" id="cam"><option value="">Все камеры</option>${[...ids].map(i =>
      `<option value="${i}">${cameras[i][0]}</option>`).join('')}</select>
    <select aria-label="Тип события" id="type"><option value="">Все события</option>${types.map(t => `<option>${t}</option>`).join('')}</select>
    <select aria-label="Период" id="period"><option value="24">Сутки</option><option value="1">Час</option><option value="6">6 часов</option></select></div>
    <div class="list" id="events"></div>`);
  function filter() {
    $('#events').innerHTML = events.filter(e => ids.has(e.id) &&
      (!$('#cam').value || +$('#cam').value === e.id) && (!$('#type').value || $('#type').value === e.type) &&
      Date.now() - e.time < +$('#period').value * 3600000).map(e =>
        item('event',`${dateLabel(e.time)} ${dateTime(e.time)} · ${cameras[e.id][0]} · ${e.type}`,e.time)).join('') || '<p>Событий нет</p>';
  }
  dialog.querySelectorAll('select').forEach(el => el.onchange = filter);
  filter();
}

function changeScreen(index) {
  saved.active = index;
  save();
  home();
}
function startEditing() {
  mode = 'grid';
  editing = true;
  draft = screenData().ids;
  undo = [];
  redo = [];
  zoom = 100;
  render();
}
function confirmAction(text, fn) {
  message(text, item('confirm','Да') + item('dismiss','Нет'));
  $('[data-action=confirm]').onclick = () => { dialog.close(); fn(); };
}
function screens() {
  modal('Экраны', `<div class="list">${saved.screens.map((s,i) => item('screen',s.name,i,i === saved.active ? 'link' : '')).join('')}</div>
    ${item('new','Добавить экран','','link')}${item('rename','Переименовать')}${item('delete','Удалить','','danger')}`);
}
function screenForm(create) {
  modal(create ? 'Добавить экран' : 'Переименовать экран', `<form><input aria-label="Название экрана" maxlength="48" required
    value="${create ? `Экран ${saved.screens.length+1}` : escapeText(screenData().name)}"><button class="primary">Сохранить</button></form>`);
  $('dialog form').onsubmit = e => {
    e.preventDefault();
    const name = $('dialog input').value.trim();
    if (!name) return;
    if (create) saved.screens.push({name,ids:[]});
    else screenData().name = name;
    changeScreen(create ? saved.screens.length - 1 : saved.active);
  };
}
function linkPicker(e) {
  const rect = $('.media').getBoundingClientRect();
  const x = 100 * (e.clientX - rect.left) / rect.width;
  const y = 100 * (e.clientY - rect.top) / rect.height;
  const links = saved.links[selected] ||= [];
  modal('Переход на камеру', `<div class="list">${cameras.map(([name],i) =>
    i === selected || links.some(l => l.target === i) ? '' : item('target', name,i)).join('')}</div>`);
  dialog.querySelectorAll('[data-action=target]').forEach(btn => btn.onclick = () => {
    links.push({target:+btn.dataset.value,x,y});
    save();
    placing = false;
    render();
  });
}
function attachVideo(id) {
  const input = $('#videoFile');
  input.value = '';
  input.onchange = () => {
    const file = input.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.onerror = () => { URL.revokeObjectURL(url); notify('Браузер не поддерживает этот видеофайл'); };
    probe.onloadeddata = () => {
      if (sources.has(id)) URL.revokeObjectURL(sources.get(id));
      sources.set(id,url);
      render();
    };
    probe.src = url;
  };
  input.click();
}

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) {
    if (placing && e.target.closest('.media')) linkPicker(e);
    return;
  }
  const action = btn.dataset.action;
  const id = Number(btn.dataset.value);
  const ids = mode === 'empty' ? [] : editing ? draft : screenData().ids;
  if (popup.contains(btn) && !['clearSearch','search','morePeople','settings'].includes(action)) popup.hidePopover();
  switch (action) {
    case 'dismiss': if (dialog.open) dialog.close(); break;
    case 'device': device = id; renderPanel(); break;
    case 'panel':
    case 'maximize': dialog.close(); document.body.classList.toggle('expanded'); break;
    case 'minimize': home('minimized'); break;
    case 'close': confirmAction('Закрыть рабочее место?', () => home('login')); break;
    case 'start': home('empty'); break;
    case 'home': home(); break;
    case 'menu': mainMenu(btn); break;
    case 'logout': confirmAction('Выйти из профиля?', () => home('login')); break;
    case 'options': {
      const on = saved.motion.includes(id);
      const row = (name, title, glyph = name, cls = '', hint = title) => button(name,hint,icon(glyph) + title,id,cls);
      menu(btn,button('dismiss','Закрыть',icon('close'),'','floating-close') +
        (ids.includes(id) ? row('swap','Сменить камеру') + row('remove','Удалить камеру','delete') : '') +
        row('floor','В помещении') + row('map','На карте') +
        row('motion','Индикация движения','motion',on ? 'on' : '',`Индикация движения: ${on ? 'включена' : 'выключена'}`),'camera-menu');
      break;
    }
    case 'cluster': menu(btn,clusters[id][2].map(n => item('camera',cameras[n][0],n)).join('')); break;
    case 'locate': selected = null; mapZoom = 1; render(); break;
    case 'motion':
      saved.motion = saved.motion.includes(id) ? saved.motion.filter(n => n !== id) : [...saved.motion,id];
      save(); render(); break;
    case 'video':
      if (sources.has(id)) {
        URL.revokeObjectURL(sources.get(id)); sources.delete(id); render();
      } else attachVideo(id);
      break;
    case 'add': picker(); break;
    case 'swap': picker(id); break;
    case 'remove': confirmAction(`Удалить Камеру ${id+1} с экрана?`, () => setCameras(ids.filter(n => n !== id))); break;
    case 'camera': openPlayer(id); break;
    case 'prev':
    case 'next': {
      const list = ids.includes(selected) ? ids : range(cameras.length);
      openPlayer(list[(list.indexOf(selected) + (action === 'next' ? 1 : -1) + list.length) % list.length]);
      break;
    }
    case 'map':
    case 'floor': {
      const shots = action === 'map' ? visibleShots() : [];
      selected = btn.dataset.value === '' ? (['map','floor'].includes(mode) ? selected : null) : id;
      mapZoom = selected === null ? 1 : 1.4;
      mode = action; editing = placing = false; render();
      flyToMap(shots);
      break;
    }
    case 'zoom':
      if (editing) zoom = Math.min(150,Math.max(50,zoom + id*10));
      else mapZoom = Math.min(2.5,Math.max(1,mapZoom + id*.25));
      render(); break;
    case 'editor': if (!editing) startEditing(); break;
    case 'undo': redo.push(draft); draft = undo.pop(); render(); break;
    case 'redo': undo.push(draft); draft = redo.pop(); render(); break;
    case 'reset': setCameras(screenData().ids); break;
    case 'layout': menu(btn,[1,2,4,6,9].map(n => item('layoutCount',`Камер: ${n}`,n)).join('')); break;
    case 'layoutCount': setCameras([...new Set([...draft,...range(9)])].slice(0,id)); break;
    case 'preview': $('.editor').classList.toggle('preview'); break;
    case 'apply': editing = false; setCameras(draft); break;
    case 'screens': screens(); break;
    case 'screen':
      if (!editing) changeScreen(id);
      else if (id !== saved.active) {
        const switchTo = () => { saved.active = id; save(); startEditing(); };
        if (draft !== screenData().ids) confirmAction('Отменить изменения и сменить экран?', switchTo);
        else switchTo();
      } else dialog.close();
      break;
    case 'new': screenForm(true); break;
    case 'rename': screenForm(false); break;
    case 'delete':
      confirmAction(`Удалить ${escapeText(screenData().name)}?`, () => {
        saved.screens.splice(saved.active,1);
        if (!saved.screens.length) saved.screens.push({name:'Экран 1',ids:[]});
        changeScreen(0);
      }); break;
    case 'scroll': $('#tabs div').scrollBy({left:id * 250,behavior:'smooth'}); break;
    case 'play': seek(moment,!playing); break;
    case 'seek': seek(moment + id*1000); break;
    case 'live': seek(Date.now(),true); break;
    case 'speed': speed = speed === 4 ? .5 : speed * 2; seek(moment - (live ? 30000 : 0)); break;
    case 'span':
      unit = unit === 3600000 ? 300000 : unit === 300000 ? 2000 : 3600000;
      archiveEnd = Math.min(liveEnd(),moment + trackSpan()/2);
      sync(); break;
    case 'sound': muted = !muted; btn.innerHTML = icon(muted ? 'mute' : 'sound'); sync(); break;
    case 'export': {
      if (!sources.has(selected)) return notify('Нет видеозаписи для выгрузки. Откройте видеофайл на панели прототипа.');
      const a = document.createElement('a');
      a.href = sources.get(selected);
      a.download = `camera-${selected+1}`;
      a.click(); break;
    }
    case 'fold': btn.closest('.controls').classList.toggle('folded'); break;
    case 'pin': pinned = pinned === id ? null : id; render(); break;
    case 'clock': {
      const local = t => new Date(t - new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,19);
      modal('Дата и время архива',`<form><input aria-label="Дата и время" type="datetime-local" step="1" required value="${local(moment)}" max="${local(Date.now())}">
        <button class="primary">Перейти</button></form>`);
      $('dialog form').onsubmit = ev => {
        ev.preventDefault(); seek(new Date($('dialog input').value).getTime()); dialog.close();
      };
      break;
    }
    case 'journal': journal(); break;
    case 'event': {
      const event = events.find(event => event.time === id);
      seek(id - 3000,true);
      if (mode === 'grid' && !editing) { pinned = event.id; render(); }
      else openPlayer(event.id);
      break;
    }
    case 'download': {
      const a = document.createElement('a');
      a.download = `camera-${selected+1}.png`;
      const video = $('.stage video');
      if (video) {
        if (!video.videoWidth) return notify('Видео ещё не загружено');
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth; canvas.height = video.videoHeight;
        canvas.getContext('2d').drawImage(video,0,0);
        a.href = canvas.toDataURL();
      } else {
        a.href = cameras[selected][1];
        a.download = a.href.split('/').pop();
      }
      a.click(); break;
    }
    case 'eye': {
      const links = saved.links[selected] || [];
      menu(btn,(links.length < 8 ? item('place','Добавить переход') : '') +
        links.map(({target},i) => item('unlink',`Удалить: ${cameras[target][0]}`,i,'danger')).join(''));
      break;
    }
    case 'place': placing = true; render(); break;
    case 'cancelLink': placing = false; render(); break;
    case 'unlink': saved.links[selected].splice(id,1); save(); render(); break;
    case 'settings':
      if (popup.contains(btn)) btn.ariaExpanded = !(btn.nextElementSibling.hidden = !btn.nextElementSibling.hidden);
      else menu(btn,settings(),'settings-menu');
      break;
    case 'staff': staffSearch(); break;
    case 'employee': employeeCard(btn.dataset.value); break;
    case 'pass': {
      const photo = btn.dataset.value;
      const today = new Date().toDateString();
      saved.passes[photo] = saved.passes[photo] === today ? null : today;
      save();
      employeeCard(photo);
      break;
    }
    case 'channels':
      modal('Каналы · Служба безопасности',`<small>Локальный чат прототипа</small><div id="messages">
        <p>Старший смены: Проверьте камеры на входе.</p>${saved.messages.map(m => `<p>Вы: ${escapeText(m)}</p>`).join('')}</div>
        <form><input placeholder="Сообщение" aria-label="Сообщение" maxlength="500" required><button class="primary">Отправить</button></form>`);
      $('dialog form').onsubmit = ev => {
        ev.preventDefault();
        const input = $('dialog input');
        if (!input.value.trim()) return;
        saved.messages.push(input.value); save();
        const p = document.createElement('p');
        p.textContent = `Вы: ${input.value}`;
        $('#messages').append(p); p.scrollIntoView(); input.value = '';
      };
      $('dialog input').focus(); break;
  }
});

document.addEventListener('change', e => {
  const {name, value, checked, dataset} = e.target;
  if (name === 'scenario') { offline = false; home(value); }
  if (name === 'count') { editing = false; setCameras(range(+value)); }
  switch (dataset.switch) {
    case 'dots': dots = checked; guard.classList.toggle('dots',dots); break;
    case 'offline': offline = checked; home(offline ? 'login' : 'grid'); break;
    case 'many':
      if (checked) {
        for (let i = 1; i < 12; i++) saved.screens.push({name:`Экран ${i+1}`,ids:range(4).map(n => (n+i)%9),demo:true});
      } else saved.screens = saved.screens.filter(s => !s.demo);
      changeScreen(0); break;
    case 'motion': saved.motion = checked ? [screenData().ids[1] ?? screenData().ids[0] ?? 0] : []; save(); render(); break;
    case 'auto': case 'top': case 'dark':
      saved[dataset.switch] = checked; save(); guard.classList.toggle('dark', saved.dark); break;
  }
});
workspace.addEventListener('pointerdown', e => {
  if (e.target.type === 'range') e.target.dataset.end = trackEnd();
});
workspace.addEventListener('pointerup', e => {
  if (e.target.type === 'range') delete e.target.dataset.end;
});
workspace.addEventListener('input', e => {
  if (e.target.type === 'range') seek((+e.target.dataset.end || trackEnd()) - (1 - e.target.value/10000) * trackSpan());
});
workspace.addEventListener('dragstart', e => {
  if (editing) e.dataTransfer.setData('text/plain',e.target.closest('.tile').dataset.id);
});
workspace.addEventListener('dragover', e => { if (editing) e.preventDefault(); });
workspace.addEventListener('drop', e => {
  e.preventDefault();
  if (!editing) return;
  const from = draft.indexOf(parseInt(e.dataTransfer.getData('text/plain'),10));
  const to = draft.indexOf(Number(e.target.closest('.tile')?.dataset.id));
  if (from < 0 || to < 0 || from === to) return;
  const ids = draft.slice();
  [ids[from],ids[to]] = [ids[to],ids[from]];
  setCameras(ids);
});
document.addEventListener('keydown', e => {
  if (dialog.open || popup.matches(':popover-open') || e.target.matches('input,select,textarea')) return;
  if (e.key === 'Escape') {
    if (placing) { placing = false; render(); }
    else home();
  }
  if (mode !== 'player') return;
  if (e.key === 'ArrowLeft') $('[data-action=prev]').click();
  if (e.key === 'ArrowRight') $('[data-action=next]').click();
  if (e.code === 'Space' && !e.target.closest('button')) { e.preventDefault(); seek(moment,!playing); }
});
render();
