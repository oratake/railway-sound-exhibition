import { makeProgram } from './program.js';

const byId = (id) => document.getElementById(id);
const status = byId('status');
const warning = byId('error');
const photo = byId('photo');
const information = byId('information');
const toggle = byId('toggle');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let config;
let program = [];
let cursor = -1;
let current;
let lastPlayed;
const DEBUG = new URLSearchParams(location.search).has('debug');
function log(...args) { if (DEBUG) console.log('[展示]', ...args); }
let media;
let operation;
let paused = false;
let phase = 'loading';
let messageTimer;
let selectedRepeatCount = 2;
let activeRepeatCount = 2;
let completedPlays = 0;

function setPhase(next, label) {
  phase = next;
  status.textContent = label;
  toggle.textContent = paused || next === 'error' ? '再生' : '一時停止';
}

function halt(message) {
  paused = true;
  setPhase('error', '停止');
  warning.textContent = message;
  warning.hidden = false;
}

function wait(seconds, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, seconds * 1000);
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', cancel, { once: true });
  });
}

function loadSound(item, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const audio = new Audio();
    const timeout = setTimeout(() => finish(new Error('音源の読み込みがタイムアウトしました')), 8000);
    const ready = () => { log('音源OK:', item.sound); finish(); };
    const failed = () => { log('音源エラー:', item.sound, audio.error); finish(new Error('音源が見つからないか、読み込めません')); };
    const cancel = () => finish(signal.reason);

    function finish(error) {
      clearTimeout(timeout);
      audio.removeEventListener('canplay', ready);
      audio.removeEventListener('error', failed);
      signal.removeEventListener('abort', cancel);
      if (error) {
        audio.removeAttribute('src');
        audio.load();
        reject(error);
      } else {
        resolve(audio);
      }
    }

    audio.addEventListener('canplay', ready);
    audio.addEventListener('error', failed);
    signal.addEventListener('abort', cancel, { once: true });
    audio.preload = 'auto';
    audio.src = item.sound;
  });
}

function newProgram(order = config.playbackOrder) {
  program = makeProgram(config.exhibits, order, lastPlayed);
  cursor = -1;
}

function takeNext(direction) {
  if (direction === -1) {
    cursor = (cursor - 1 + program.length) % program.length;
  } else {
    if (cursor + 1 >= program.length) newProgram();
    cursor++;
  }
  return program[cursor];
}

async function findPlayable(direction, signal, unavailable = new Set()) {
  while (unavailable.size < config.exhibits.length) {
    const item = takeNext(direction);
    if (unavailable.has(item)) continue;
    try {
      log('試行:', item.id, item.sound);
      return { item, audio: await loadSound(item, signal) };
    } catch (error) {
      signal.throwIfAborted();
      unavailable.add(item);
      log('スキップ:', item.id, item.sound, error.message);
      console.warn('演目をスキップ', item.id, item.sound, error.message);
    }
  }
  return null;
}

function showMessages(settings) {
  clearTimeout(messageTimer);
  const texts = settings?.texts ?? [];
  let index = -1;
  function show() {
    if (texts.length === 0) {
      information.replaceChildren();
      information.className = 'information';
      return;
    }
    index = settings.type === 'random'
      ? Math.floor(Math.random() * texts.length)
      : (index + 1) % texts.length;
    const entry = texts[index];
    const message = document.createElement('span');
    message.id = 'message';
    message.textContent = entry.text;
    information.replaceChildren(message);
    message.className = entry.mode === 'marquee' ? 'marquee' : '';
    information.className = entry.blink || entry.Blink ? 'information blink' : 'information';
    message.style.color = { orange: '#ffc078', green: '#8aeb9a', white: '#f7f4ec' }[entry.color] ?? '#f7f4ec';
    const duration = Math.max(5, (information.clientWidth + message.offsetWidth) / 90);
    message.style.setProperty('--scroll-duration', duration + 's');
    if (texts.length > 1) messageTimer = setTimeout(show, duration * 1000);
  }
  show();
}

const panels = ['title', 'route', 'sound-label'].map(byId);
let boardIndex = -1;

function panelLabels(item) {
  return [item.vehicle ?? item.title, item.route ?? '', item.soundLabel ?? item.subtitle ?? '']
    .map(label => label.replaceAll('<br>', '\n'));
}

function half(side, label) {
  const leaf = document.createElement('span');
  leaf.className = 'leaf ' + side;
  leaf.setAttribute('aria-hidden', 'true');
  const print = document.createElement('span');
  print.textContent = label;
  leaf.append(print);
  return leaf;
}

function fitPanel(panel, labels) {
  const maximum = panel.classList.contains('digit') ? 42 : panel.id === 'title' ? 38 : 32;
  const availableWidth = panel.clientWidth - 4;
  const availableHeight = panel.clientHeight - 4;
  const measure = document.createElement('span');
  measure.className = 'flap-measure';
  measure.style.width = `${availableWidth}px`;
  panel.append(measure);

  for (let size = maximum; size >= 12; size--) {
    measure.style.fontSize = `${size}px`;
    const fits = labels.every(label => {
      measure.textContent = label;
      return measure.scrollHeight <= availableHeight && measure.scrollWidth <= availableWidth;
    });
    if (fits || size === 12) {
      panel.style.fontSize = `${size}px`;
      break;
    }
  }
  measure.remove();
}

async function turnPanels(panels, labels, signal) {
  signal.throwIfAborted();
  const animations = [];
  const duration = config.flap.duration * 1000;
  for (const [index, panel] of panels.entries()) {
    const previous = panel.textContent;
    fitPanel(panel, [previous, labels[index]]);
    const cover = half('upper', previous);
    const landing = half('lower', labels[index]);
    const sizing = document.createElement('span');
    sizing.className = 'flap-size';
    sizing.textContent = previous;
    panel.replaceChildren(sizing, half('upper', labels[index]), half('lower', previous), cover, landing);
    const timing = { duration: duration / 2, fill: 'both' };
    animations.push(
      cover.animate([
        { transform: 'rotateX(0deg)', filter: 'brightness(1)' },
        { transform: 'rotateX(-90deg)', filter: 'brightness(0.52)' },
      ],
        {...timing, easing:'ease-in'}),
      landing.animate([
        { transform: 'rotateX(90deg)', filter: 'brightness(1.35)' },
        { transform: 'rotateX(0deg)', filter: 'brightness(1)' },
      ],
        {...timing, delay:duration / 2, easing:'ease-out'})
    );
  }
  try {
    await wait(config.flap.duration, signal);
  } finally {
    animations.forEach(animation => animation.cancel());
    panels.forEach((panel, index) => {
      panel.textContent = signal.aborted ? panel.firstChild.textContent : labels[index];
      fitPanel(panel, [panel.textContent]);
    });
  }
}

async function rollDigit(panel, target, signal) {
  let digit = Number(panel.textContent);
  if (reducedMotion.matches) {
    panel.textContent = String(target);
    fitPanel(panel, [panel.textContent]);
    return;
  }
  while (digit !== target) {
    digit = (digit + 1) % 10;
    await turnPanels([panel], [String(digit)], signal);
  }
}

async function rollNames(list, destination, signal) {
  const labels = panelLabels;
  if (reducedMotion.matches) {
    labels(list[destination]).forEach((label, i) => {
      panels[i].textContent = label;
      fitPanel(panels[i], [label]);
    });
    boardIndex = destination;
  }
  while (boardIndex !== destination) {
    const next = (boardIndex + 1) % list.length;
    await turnPanels(panels, labels(list[next]), signal);
    boardIndex = next;
  }
}

async function switchDisplay(item, signal) {
  const list = config.exhibits;
  const destination = list.indexOf(item);
  const incoming = new Image();
  incoming.alt = item.title;
  let ready = Promise.resolve(false);
  if (item.image) {
    incoming.src = item.image;
    ready = incoming.decode().then(() => true, () => false);
  }
  showMessages();
  setPhase('transition', '切替中');
  const platform = String(item.platform ?? item.id);
  if (!/^\d{1,2}$/.test(platform)) throw new Error('番線は0〜99で指定してください');
  const [tens, units] = platform.padStart(2, '0');
  await Promise.all([
    rollDigit(byId('tens'), Number(tens), signal),
    rollDigit(byId('units'), Number(units), signal),
    rollNames(list, destination, signal),
  ]);
  await wait(config.imageTransitionDelay ?? 0.5, signal);
  const available = await ready;
  signal.throwIfAborted();
  current = item;
  if (!available) {
    photo.replaceChildren();
    return;
  }

  // The opaque image background also fades the letterbox bars between aspect ratios.
  photo.append(incoming);
  const duration = reducedMotion.matches ? 0 : config.contentTransition;
  if (duration > 0) {
    const fade = incoming.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: duration * 1000,
      easing: 'ease-in-out',
      fill: 'both',
    });
    const cancel = () => fade.cancel();
    signal.addEventListener('abort', cancel, { once: true });
    try {
      await fade.finished;
      signal.throwIfAborted();
    } finally {
      signal.removeEventListener('abort', cancel);
      if (signal.aborted) incoming.remove();
      fade.cancel();
    }
  }
  photo.replaceChildren(incoming);
}

function begin(direction = 1, unavailable) {
  operation?.abort();
  media?.pause();
  media = null;
  const controller = new AbortController();
  operation = controller;
  warning.hidden = true;
  setPhase('checking', '音源を確認中');
  log('begin: direction=', direction, 'unavailable=', unavailable?.size ?? 0);
  advance(direction, controller.signal, unavailable).catch((error) => {
    if (!controller.signal.aborted) {
      log('beginエラー:', error);
      console.error(error);
      halt('展示を続行できません。設定と音源を確認してください。');
    }
  });
}

async function advance(direction, signal, unavailable) {
  const repeatCountForNextSound = selectedRepeatCount;
  const result = await findPlayable(direction, signal, unavailable);
  signal.throwIfAborted();
  if (!result) {
    halt('再生できる音源がありません。音源を確認してページを再読み込みしてください。');
    return;
  }
  media = result.audio;
  activeRepeatCount = repeatCountForNextSound;
  completedPlays = 0;
  media.volume = config.audio.soundVolume;
  await switchDisplay(result.item, signal);
  signal.throwIfAborted();
  showMessages(result.item.marquee);
  if (paused) {
    setPhase('paused', '一時停止');
    return;
  }
  setPhase('start-delay', '再生待ち');
  await wait(config.audioStartDelay, signal);
  if (!paused && phase === 'start-delay') await playCurrent(signal);
}

async function playCurrent(signal) {
  const audio = media;
  if (!audio) return;
  setPhase('starting', '再生準備中');
  try {
    await audio.play();
  } catch (error) {
    if (signal.aborted || media !== audio || paused) return;
    if (error.name === 'NotAllowedError') {
      // Keep exhibition timing even when the browser requires a gesture for sound.
      lastPlayed = current;
      setPhase('silent', '自動巡回中（クリックで音声開始）');
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      try {
        await wait(Math.max(0, duration - audio.currentTime), signal);
        if (phase === 'silent' && media === audio) await finishPlay(signal);
      } catch (error) {
        if (!signal.aborted) throw error;
      }
      return;
    }
    console.warn('演目をスキップ', current.id, current.sound, error);
    begin(1, new Set([current]));
    return;
  }
  if (signal.aborted || media !== audio || paused) return;
  lastPlayed = current;
  setPhase('playing', '再生中');
  audio.onended = () => { void finishPlay(signal); };
  audio.onerror = () => {
    if (signal.aborted || media !== audio) return;
    console.warn('再生中に音源エラー', current.id, current.sound);
    begin(1, new Set([current]));
  };
}

async function finishExhibit(signal) {
  if (signal.aborted || paused) return;
  setPhase('end-delay', '次の演目を待機中');
  const { min, max } = config.playbackEndDelay;
  try {
    await wait(min + Math.random() * (max - min), signal);
    if (phase === 'end-delay') begin();
  } catch (error) {
    if (!signal.aborted) console.error(error);
  }
}

async function finishPlay(signal) {
  if (signal.aborted || paused) return;
  completedPlays++;
  if (completedPlays < activeRepeatCount) {
    media.currentTime = 0;
    await playCurrent(signal);
    return;
  }
  await finishExhibit(signal);
}

function togglePlayback() {
  if (!config || phase === 'error') return;
  if (phase === 'end-delay') {
    begin();
    return;
  }
  if (phase === 'start-delay') {
    void playCurrent(operation.signal);
    return;
  }
  paused = !paused;
  if (phase === 'checking' || phase === 'transition') {
    toggle.textContent = paused ? '再生' : '一時停止';
    return;
  }
  if (paused) {
    media?.pause();
    if (media) media.currentTime = 0;
    setPhase('paused', '一時停止');
  } else {
    void playCurrent(operation.signal);
  }
}

function go(direction) {
  if (config && phase !== 'error') begin(direction);
}

function reshuffle() {
  if (!config || phase === 'error') return;
  newProgram('random');
  begin();
}

const playbackConsole = byId('playback-console');
document.addEventListener('click', (event) => {
  if (!playbackConsole.contains(event.target)) {
    playbackConsole.hidden = false;
    if (phase === 'silent') void playCurrent(operation.signal);
  }
});
byId('hide-console').addEventListener('click', (event) => {
  event.preventDefault();
  playbackConsole.hidden = true;
});

byId('previous').addEventListener('click', () => go(-1));
byId('next').addEventListener('click', () => go(1));
byId('shuffle').addEventListener('click', reshuffle);
toggle.addEventListener('click', togglePlayback);
const repeatInput = byId('repeat-count');
window.addEventListener('resize', () => {
  for (const panel of [...panels, byId('tens'), byId('units')]) {
    if (!panel.querySelector('.leaf')) fitPanel(panel, [panel.textContent]);
  }
});
repeatInput.addEventListener('change', () => {
  const value = Number(repeatInput.value);
  if (Number.isInteger(value) && value >= 1 && value <= 20) {
    selectedRepeatCount = value;
  } else {
    repeatInput.value = String(selectedRepeatCount);
  }
});
document.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  const action = { ' ': togglePlayback, p: () => go(-1), ArrowLeft: () => go(-1),
    n: () => go(1), ArrowRight: () => go(1), r: reshuffle };
  const handler = action[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  if (!handler || (event.key === ' ' && event.target instanceof HTMLButtonElement)) return;
  event.preventDefault();
  handler();
});

try {
  const response = await fetch('./api/config');
  if (!response.ok) throw new Error('設定の読み込みに失敗しました');
  const settings = await response.json();
  if (!Array.isArray(settings.exhibits) || !settings.exhibits.length) {
    throw new Error('演目が設定されていません');
  }
  config = settings;
  log('設定読み込みOK: 演目', settings.exhibits.length, '件');
  for (const id of ['tens', 'units']) {
    const digit = byId(id);
    fitPanel(digit, [digit.textContent]);
  }
  selectedRepeatCount = Number.isInteger(settings.audio?.repeatCount) && settings.audio.repeatCount >= 1
    ? settings.audio.repeatCount : 2;
  repeatInput.value = String(selectedRepeatCount);
  newProgram();
  begin();
} catch (error) {
  console.error(error);
  halt('展示設定を読み込めません。');
}
