import { decode, peaks, recordingSources, SAMPLE_RATE, startRecording, toWav } from './audio.js';
import { joinTurns, mix, placeOf } from './calls.js';
import {
  buildCues, countWords, cueIndexAt, fileBase, listSpeakers, shortTime, speakerName, timestamp, toMarkdown, toSrt, toText, toVtt,
} from './format.js';
import { assignSpeaker, cleanName, speakerFor, speakersIn } from './speakers.js';
import { liveFeed } from './live.js';
import { mp3Writer, toMp3 } from './mp3.js';
import { askAccess, canPick, freeName, isAllowed, pickFolder, writeFile } from './folder.js';
import { getRecording, loadFolder, putRecording, saveFolder } from './recordings.js';
import { markdownElements } from './markdown.js';
import { MODELS, SPEAKERS, SPEECH, SUMMARIES, summaryFits } from './models.js';
import * as store from './store.js';
import { DEV } from './edition.js';
import { DETAILS, STYLES, summaryRequest, WRITERS } from './summary.js';

const LANGUAGES = {
  '': 'Automatic', en: 'English', nl: 'Dutch', ar: 'Arabic', zh: 'Chinese (Mandarin)', fr: 'French',
  de: 'German', el: 'Greek', it: 'Italian', ja: 'Japanese', ko: 'Korean', pl: 'Polish', pt: 'Portuguese',
  es: 'Spanish', vi: 'Vietnamese',
};
const SOURCES = {
  mic: { name: 'Microphone', short: 'Microphone' },
  tab: {
    name: 'Microphone and a browser tab',
    short: 'Microphone and tab',
    hint: 'For Teams or Webex in this browser. After you press Record, pick the meeting’s tab and make sure that sharing its audio is on.',
  },
  system: {
    name: 'Microphone and all computer sound',
    short: 'Microphone and computer sound',
    hint: 'For the Teams or Webex app. After you press Record, pick your entire screen and switch on sharing the system audio. Other sounds on this computer are recorded too.',
  },
};
const CALL_ADVICE = ' Only the sound is recorded, not the picture. Tell the others that you record, and use headphones if you can.';
const LIMIT_WARNING = 60; // Seconds before the time limit that Thoth warns
const MISSING = 2; // Seconds of sound that may be missing from the live transcript
const MAX_LIMIT = 600; // Minutes
const BEHIND = 45; // Seconds the live text may lag before Thoth says so
const QUIET_CALL = 10; // Seconds without sound from the call before Thoth says so
const SAMPLE = 'https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano/resolve/main/tests/audio/en_us-1671__row_000110.wav';
const COLOURS = 8; // Speaker colours in style.css
const PEAKS = 2000; // Kept with a recording for the waveform, which never has more bars
const BAR = 4; // Pixels per waveform bar, gap included.

const $ = (id) => document.getElementById(id);
const player = $('audio');
// An iPad says that it is a Mac, but no Mac has a touch screen.
const MOBILE = /iPhone|iPad|Android/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);

let worker;
let modelState = 'unknown'; // unknown, absent, stored, loading, ready
let loaded; // What the worker has loaded: { dtype, speakers }
let stored = {}; // Per model { bytes, complete }
let current; // The transcript on screen: { id, source, date, duration, segments, names, elapsed, model }
let earlier = []; // The segments before each correction, for undoing
let cues = [];
let activeCue = -1;
let audio; // What the player has: { name, duration, peaks, tracks, at, recording, mp3, making }. An older recording
// has no `tracks`, the samples, until it is transcribed again. `mp3` is there once `making` resolves. `at` is when a
// recording started.
let listeningTo; // The speaker whose Listen button started the player
let bars = [];
let recording;
let recorded = 0; // Seconds of the running recording
let limit = 0; // Seconds after which it stops, 0 for never
let live; // Writing during a recording: { feed, sent, heard }, until the speakers are labelled
let busy = false;
let starting = false; // Between the click on Record and the microphone's answer
let job; // Timing of the running transcription
let partial; // The paragraph being written
let atEnd = true; // Whether the transcript is scrolled to its end
let wakeLock;
let folder; // Where to save by itself, if the user picked a folder
let saving = Promise.resolve(); // Files are written one after the other.
let unwritten = 0; // How many of those jobs are not finished
const places = new Map(); // Per id of a transcript that was saved in a folder: { folder, name }
const savedRecordings = new Set(); // Transcribing again must not save the same recording twice.
let device; // What this computer has for writing summaries; see summaryFits()
let writer; // The worker that does it
let writing; // The summary being written: { id, text, waiting, about }, about the transcript with that id, and
// `waiting` lasts until the model is on this computer

const element = (tag, text, props = {}) => Object.assign(document.createElement(tag), { textContent: text, ...props });
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}
const megabytes = (bytes) => (bytes < 1e9 ? `${Math.round(bytes / 1e6)} MB` : `${(bytes / 1e9).toFixed(1)} GB`);

function showError(text = '') {
  $('error').textContent = text;
  $('error').hidden = !text;
}

function refreshControls() {
  const supported = modelState !== 'unsupported';
  const locked = busy || starting || !supported;
  const hasText = !busy && !live && Boolean(current?.segments.length);
  $('record').disabled = locked;
  for (const id of ['choose', 'sample', 'again', 'language', 'mode', 'source', 'live']) $(id).disabled = locked || Boolean(recording);
  $('speech').disabled = locked || Boolean(recording) || Boolean(live); // Free while loading, to go back from a long download.
  $('limit').disabled = $('limitMinutes').disabled = locked; // Not while recording, because a meeting can run late.
  $('folderMove').disabled = busy || Boolean(recording) || Boolean(live) || Boolean(writing);
  $('settingsLocked').hidden = !$('speech').disabled || !supported;
  $('copy').disabled = !hasText && !(live && current?.segments.length);
  $('clear').disabled = !hasText;
  document.querySelectorAll('[data-export], #summarize, #saveRequest').forEach((button) => (button.disabled = !hasText));
  if ($('writer').value === 'device' && (writing || recording || starting)) $('summarize').disabled = true;
  $('loadModel').disabled = $('summarizer').disabled = Boolean(writing);
  document.querySelectorAll('#history button, #clearHistory').forEach((button) => (button.disabled = busy || Boolean(live)));
  document.querySelectorAll('#transcript .who').forEach((button) => (button.disabled = busy || Boolean(live)));
  document.querySelectorAll('.listen').forEach((button) => (button.disabled = busy || Boolean(live) || !audio));
  $('saveRecording').hidden = !audio?.mp3 || audio.recording !== current?.recording;
  $('speakers').hidden = !hasText;
  $('undo').hidden = !hasText || earlier.length === 0;
  document.querySelectorAll('#storedModels button').forEach((button) => {
    button.disabled = busy || starting || Boolean(recording) || Boolean(live) || Boolean(writing) || modelState === 'loading';
  });
  $('working').hidden = !busy;
  $('chooseHere').disabled = $('choose').disabled;
  $('empty').hidden = Boolean(current) || busy || Boolean(recording);
  $('listening').hidden = Boolean(current) || !recording;
  $('document').hidden = !current;
  $('recordBar').hidden = !recording;
  $('audioInfo').hidden = Boolean(recording);
  $('playerMore').hidden = $('player').hidden;
  $('dock').hidden = $('player').hidden && !recording;
  for (const id of ['cuePrevious', 'cuePlay', 'cueFollowing']) $(id).disabled = !audio || Boolean(live) || cues.length === 0;
}

// Keeps the screen on, because a sleeping laptop stops the recording and the transcription.
async function updateWakeLock() {
  const wanted = busy || Boolean(recording) || Boolean(writing);
  if (wanted && !wakeLock && document.visibilityState === 'visible') {
    wakeLock = await navigator.wakeLock?.request('screen').catch(() => undefined);
    wakeLock?.addEventListener('release', () => (wakeLock = undefined));
  } else if (!wanted) {
    await wakeLock?.release();
  }
}
document.addEventListener('visibilitychange', updateWakeLock);

// Permission

// Every contact with another site goes through here first. Resolves to true if the user agrees.
// `onYes` runs during the click itself, because Safari only allows copying then.
function askFirst({ title, text, small, yes, onYes }) {
  const dialog = $('ask');
  $('askTitle').textContent = title;
  $('askText').textContent = text;
  $('askSmall').textContent = small;
  $('askYes').textContent = yes;
  $('askYes').onclick = onYes ?? null;
  dialog.returnValue = 'no'; // Also the answer when the dialog is closed with Escape.
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
  });
}

const askToDownload = (title, text) =>
  askFirst({
    title,
    text,
    small: 'Hugging Face then sees your internet address, your browser type and which files are requested, as with any download. Your audio and transcripts are not sent.',
    yes: 'Download',
  });

// Model

const chosenSpeech = () => SPEECH[$('speech').value];

function setModel(state) {
  modelState = state;
  if (state !== 'ready') loaded = undefined;
  $('modelText').textContent = {
    unknown: 'Checking for the speech models…',
    unsupported: 'Transcription is not available in this browser.',
    absent: `${stored.speakers?.complete ? 'This speech model is' : 'The speech models are'} not on this computer yet. The one-time download is about ${chosenSpeech().size}.`,
    stored: 'The speech models are stored on this computer and load when you need them.',
    loading: 'Starting the speech models…',
    ready: loaded?.speakers ? `Loaded, together with ${SPEAKERS.name} for the speakers.` : 'Loaded, but without the model that tells speakers apart.',
  }[state];
  $('modelCard').dataset.state = state;
  $('loadModel').hidden = !['absent', 'stored'].includes(state);
  $('loadModel').textContent = state === 'absent' ? 'Download models' : 'Load now';
  $('modelProgress').hidden = state !== 'loading';
  $('modelProgress').removeAttribute('value'); // Only a download tells how far it is.
  showModels();
  refreshControls();
}

// Which models are in use and whether they are loaded, and below that which ones are stored.
function showModels() {
  $('modelName').textContent = chosenSpeech().name;
  const status = (key) => {
    if (modelState === 'ready') {
      if (key === 'speakers' && !loaded.speakers) return 'Could not be loaded, so speakers are not told apart';
      return `Loaded (4-bit, ${loaded.dtype === 'q4f16' ? 'half' : 'full'} precision)`;
    }
    if (modelState === 'loading') return 'Loading…';
    return stored[key]?.complete ? 'Stored, not loaded' : 'Not downloaded';
  };
  const rows = [[chosenSpeech().name, $('speech').value], [`${SPEAKERS.name}, for the speakers`, 'speakers']];
  $('summaryModel').textContent = canWrite()
    ? { true: 'Loaded.', false: stored[$('summarizer').value]?.complete ? 'Stored, and loads when you ask for a summary.' : `Not downloaded yet. The one-time download is about ${summarizer().size}.` }[Boolean(writer) && !writing?.waiting]
    : '';
  $('models').hidden = ['unknown', 'unsupported'].includes(modelState);
  $('models').replaceChildren(...rows.flatMap(([name, key]) => [element('dt', name), element('dd', status(key))]));
  $('storedModels').replaceChildren(
    ...Object.keys(MODELS).filter((key) => stored[key]?.bytes).map((key) => {
      const row = element('li', '', { className: 'row' });
      const { bytes, complete } = stored[key];
      const label = element('span', `${MODELS[key].name}, ${megabytes(bytes)}${complete ? '' : ', incomplete'}`, { className: 'grow' });
      row.append(label, element('button', 'Remove', { type: 'button', onclick: () => removeModel(key), ariaLabel: `Remove ${MODELS[key].name}` }));
      return row;
    }),
  );
}

async function refreshStorage() {
  stored = await store.modelsInStorage().catch(() => ({}));
  showModels();
  refreshControls();
  $('stored').textContent = megabytes(await store.storageUsed());
}

async function removeModel(key) {
  if (key === $('summarizer').value) dropWriter();
  if (key === 'speakers' || key === $('speech').value) {
    dropWorker();
    setModel('unknown');
  }
  await store.removeModel(key);
  checkModel();
}

// Another speech model needs a new worker, which frees the memory of the one before.
function changeSpeech() {
  $('speechHint').textContent = chosenSpeech().hint;
  dropWorker();
  setModel('unknown');
  checkModel();
}

function getWorker() {
  if (worker) return worker;
  worker = new Worker('./worker.js', { type: 'module' });
  worker.onmessage = ({ data }) => handlers[data.type](data);
  worker.onerror = (event) => {
    handlers.error({ text: event.message || 'the speech engine did not start. Check your connection.' });
  };
  return worker;
}

function dropWorker() {
  if (worker) worker.onmessage = worker.onerror = null; // Messages can still be on their way.
  worker?.terminate();
  worker = undefined;
}

// Returns false if the models are not here and the user doesn't want to download them.
async function loadModel() {
  if (modelState === 'unknown') await checkModel();
  if (modelState === 'ready' || modelState === 'loading') return true;
  if (modelState === 'unsupported') return false;
  const download = modelState === 'absent';
  if (download && !(await askToDownload(
    `Download ${chosenSpeech().name}?`,
    `Thoth needs this model to transcribe, and a small one to tell speakers apart. What is not here yet comes from huggingface.co and its download servers, about ${chosenSpeech().size}, and stays in this browser.`,
  ))) return false;
  navigator.storage?.persist?.().catch(() => {});
  if (writing) showError('The summary stopped, because transcribing needs the memory. You can start it again afterwards.');
  dropWriter();
  setModel('loading');
  getWorker().postMessage({ type: 'load', speech: $('speech').value, download });
  return true;
}

const handlers = {
  loading({ loaded: done, total }) {
    $('modelProgress').value = done / total;
    $('modelText').textContent =
      done < total ? `Loading the speech models: ${megabytes(done)} of ${megabytes(total)}` : 'Starting the speech models…';
  },
  ready({ gpu, dtype, speakers }) {
    loaded = { dtype, speakers };
    $('gpu').textContent = gpu || 'Not reported by the browser';
    setModel('ready');
    refreshStorage();
  },
  speakers({ done }) {
    job.started ??= performance.now();
    $('workText').textContent = 'Listening for who speaks when';
    $('workProgress').value = done;
  },
  unlabelled({ text }) {
    const rest = audio.tracks.call ? 'Only your side and the call are told apart.' : 'The transcript continues without them.';
    showError(`The speakers could not be labelled: ${text}. ${rest}`);
  },
  // One part of a running recording is done.
  heard({ end }) {
    live.heard++;
    if (busy) job.started ??= performance.now();
    live.end = end;
    showLive();
  },
  // The text of a live transcript once more, now with speakers.
  labelled({ segments }) {
    current.segments = segments;
    atEnd = true;
    $('transcript').replaceChildren(...segments.map(paragraph));
    scrollToEnd();
    showCues();
  },
  part({ index, count }) {
    const now = performance.now();
    job.started ??= now;
    job.writing ??= now;
    let text = `Transcribing part ${index + 1} of ${count}`;
    if (index > 0) {
      const left = ((now - job.writing) / index) * (count - index);
      text += left < 60000 ? ', less than a minute left' : `, about ${Math.ceil(left / 60000)} min left`;
    }
    $('workText').textContent = text;
    $('workProgress').value = index / count;
    partial = undefined;
  },
  partial({ text }) {
    if (!partial) {
      partial = element('p', '');
      $('transcript').append(partial);
    }
    partial.textContent += text;
    scrollToEnd();
  },
  segment({ type, ...segment }) {
    partial?.remove();
    partial = undefined;
    // The two sides of a call don't arrive in the order in which they spoke.
    if (live) current.duration = Math.max(current.duration, segment.end);
    const place = placeOf(segment, current.segments);
    current.segments.splice(place, 0, segment);
    $('transcript').insertBefore(paragraph(segment), $('transcript').children[place] ?? null);
    scrollToEnd();
    showCues();
    saveCurrent(); // After every part, so a crash loses at most one.
  },
  done({ stopped }) {
    if (!stopped && !live) current.elapsed = (performance.now() - job.started) / 1000;
    if (audio.tracks.call && !live) {
      current.segments = joinTurns(current.segments);
      $('transcript').replaceChildren(...current.segments.map(paragraph));
      showCues();
    }
    if (current.segments.length) saveCurrent();
    // One side without speech can mean that the wrong microphone or tab was recorded.
    const silent = audio.tracks.call && ['mic', 'call'].find((side) => !current.segments.some((s) => s.track === side));
    const note = silent && `No speech was found ${silent === 'mic' ? 'from the microphone' : 'in the call'}.`;
    const item = current;
    finish(stopped ? 'Stopped.' : current.segments.length ? note : 'No speech was found.');
    if (!stopped && item.segments.length) autoSave(item, audio); // One that was stopped is not complete.
  },
  // Part of the stored models is gone, for example because the browser made room. Starting again asks the user.
  missing() {
    dropWorker();
    if (recording) dropLive();
    const waiting = busy;
    if (waiting) finish();
    setModel('absent');
    if (waiting) transcribe();
    else loadModel();
  },
  error({ text }) {
    dropWorker();
    if ($('speech').value === 'full') text += '. The full model may be too much for this computer: Nano needs far less memory';
    if (recording && live) {
      dropLive();
      showError(`The live text stopped: ${text}. The recording goes on, and is transcribed when it ends.`);
    } else {
      finish();
      showError(`Transcription failed: ${text}`);
    }
    checkModel();
  },
};

async function checkModel() {
  const adapter = await navigator.gpu?.requestAdapter().catch(() => null);
  device = { mobile: MOBILE, adapter, memory: navigator.deviceMemory };
  showSummarizers();
  showWriters();
  if (!adapter) {
    $('unsupported').hidden = false;
    setModel('unsupported');
    return;
  }
  await refreshStorage();
  if (!worker) setModel(stored[$('speech').value]?.complete && stored.speakers?.complete ? 'stored' : 'absent');
}

// Transcript

// Not while the user has scrolled up to read something.
function scrollToEnd() {
  if (atEnd) $('transcript').scrollTop = $('transcript').scrollHeight;
}
$('transcript').addEventListener('scroll', () => {
  const { scrollHeight, scrollTop, clientHeight } = $('transcript');
  atEnd = scrollHeight - scrollTop - clientHeight < 40;
});

const nameOf = (speaker) => speakerName(speaker, current?.names);

const SIDES = { mic: 'Microphone', call: 'Call' };

// The colour and first letter that stand for a speaker.
function markSpeaker(node, speaker, fallback = '') {
  if (speaker !== undefined) node.dataset.colour = speaker % COLOURS;
  const given = current?.names?.[speaker];
  node.dataset.mark = given ? [...given][0].toUpperCase() : speaker === undefined ? fallback.slice(0, 1) : speaker + 1;
}

function paragraph({ start, text, speaker, track }) {
  const p = element('p', '', { dir: 'auto' });
  markSpeaker(p, speaker, SIDES[track]);
  const heading = element('span', '', { className: 'heading' });
  const who = element('button', nameOf(speaker) || SIDES[track] || 'Unknown speaker', { type: 'button', className: 'who', disabled: busy || Boolean(live) });
  who.hidden = Boolean(live) && speaker === undefined && !track;
  who.title = 'Change who said this';
  who.onclick = () => askWho([{ index: [...$('transcript').children].indexOf(p) }], text);
  const listen = element('button', '', { type: 'button', className: 'listen', title: 'Listen from here', disabled: busy || Boolean(live) || !audio });
  listen.append(element('time', timestamp(start)));
  listen.onclick = () => playFrom(start);
  heading.append(who, listen);
  p.append(heading, element('span', text, { className: 'said' }));
  return p;
}

// In a narrow window, the transcript is below the settings.
function showMain() {
  if (matchMedia('(max-width: 820px)').matches) $('main').scrollIntoView();
}

function showFacts(note = '') {
  const facts = [note];
  if (current?.segments.length) {
    const languages = [...new Set(current.segments.map((s) => s.language).filter(Boolean))];
    const speakers = listSpeakers(current.segments, current.names).length;
    if (speakers) facts.push(speakers === 1 ? '1 speaker' : `${speakers} speakers`);
    facts.push(`${countWords(current.segments)} words`, languages.map((code) => LANGUAGES[code] ?? code).join(' and '));
    if (Object.hasOwn(SPEECH, current.model ?? '')) facts.push(SPEECH[current.model].name);
    if (current.elapsed) facts.push(`${(current.duration / current.elapsed).toFixed(1)} times real time`);
  }
  $('title').textContent = current?.source ?? '';
  $('facts').textContent = facts.filter(Boolean).join(' · ');
  $('emptyNote').textContent = current ? '' : note;
}

function showTranscript(item) {
  current = item;
  $('savedNote').hidden = true;
  $('summaryStatus').hidden = true;
  earlier = [];
  $('transcript').replaceChildren(...(item?.segments.map(paragraph) ?? []));
  showCues();
  showFacts();
  showNames();
  showHistory();
  showSummary();
}

function saveCurrent() {
  if (!store.saveTranscript(current)) showError('This browser could not save the transcript. Download it before you close the page.');
  showHistory();
}

function startTranscript(source, duration, names = {}) {
  $('savedNote').hidden = true;
  $('summaryStatus').hidden = true;
  current = { id: crypto.randomUUID(), source, date: new Date().toLocaleString(), duration, segments: [], names, model: $('speech').value };
  earlier = [];
  atEnd = true;
  $('transcript').replaceChildren();
  showCues();
  showFacts();
  showNames();
  showSummary();
}

async function transcribe(names = {}) {
  showError();
  if (!(await loadModel())) {
    finish('Not transcribed: the speech models are not on this computer.');
    return;
  }
  busy = true;
  job = {};
  startTranscript(audio.name, audio.duration, names);
  Object.assign(current, { recording: audio.recording, at: audio.at });
  $('workText').textContent = 'Waiting for the speech models…';
  $('workProgress').value = 0;
  refreshControls();
  updateWakeLock();
  showMain();
  getWorker().postMessage({ type: 'transcribe', tracks: audio.tracks, language: $('language').value, mode: $('mode').value });
}

function finish(note) {
  busy = false;
  if (live) {
    live = undefined;
    $('liveNote').hidden = true;
    $('transcript').replaceChildren(...current.segments.map(paragraph));
    scrollToEnd();
    if (current.segments.length) saveCurrent();
  }
  partial?.remove();
  partial = undefined;
  if (current && !current.segments.length) showTranscript(undefined);
  showFacts(note);
  showNames();
  refreshControls();
  updateWakeLock();
}

$('stop').addEventListener('click', () => {
  if (job.started) {
    $('workText').textContent = 'Stopping…';
    worker.postMessage({ type: 'stop' });
  } else {
    // Still loading the model, which can't be interrupted.
    dropWorker();
    finish('Stopped.');
    checkModel();
  }
});

$('clear').addEventListener('click', () => showTranscript(undefined));

// Live transcript

function startLive(name) {
  live = { sent: 0, heard: 0, end: 0 };
  job = {};
  dropAudio(); // The player gets this recording when it ends.
  startTranscript(name, 0);
  current.live = true;
  getWorker().postMessage({ type: 'liveStart', language: $('language').value, mode: $('mode').value, isCall: $('source').value !== 'mic' });
  showLive();
}

// Gets the sound of the running recording, block by block.
function feedLive(blocks, rate) {
  if (!live) return;
  live.feed ??= liveFeed(blocks.length > 1 ? ['mic', 'call'] : ['all'], rate, (part) => {
    live.sent++;
    getWorker().postMessage({ type: 'hear', ...part }, [part.chunk.buffer]);
  });
  live.feed.push(blocks);
}

function showLive() {
  let text = 'Listening. The text appears after a pause in the conversation.';
  if (busy) {
    const left = live.sent - live.heard;
    text = '';
    if (left > 0) $('workText').textContent = `Writing the last of the recording: ${left} ${left === 1 ? 'part' : 'parts'} left`;
    $('workProgress').value = live.heard / live.sent || 0;
  } else if (modelState !== 'ready') {
    text = 'Waiting for the speech models. The text catches up once they are ready.';
  } else if (live.sent > live.heard && recorded - live.end > BEHIND) {
    const minutes = Math.round((recorded - live.end) / 60);
    text = `The text is ${minutes > 1 ? `${minutes} minutes` : 'a minute'} behind. Nothing is lost: Thoth goes on writing after the recording ends.`;
  }
  if ($('liveNote').textContent !== text) $('liveNote').textContent = text;
  $('liveNote').hidden = !text;
}

// The recording itself goes on, and is transcribed as usual when it ends.
function dropLive() {
  if (!live) return;
  live = undefined;
  $('liveNote').hidden = true;
  partial?.remove();
  partial = undefined;
  refreshControls();
}

// All sound has been passed on. What is left to do is writing the last parts and labelling the speakers.
function finishLive(name, tracks) {
  busy = true;
  Object.assign(current, { source: name, recording: audio.recording, at: audio.at });
  current.duration = (tracks.all ?? tracks.mic).length / SAMPLE_RATE;
  $('workText').textContent = modelState === 'ready' ? 'Writing the last of the recording…' : 'Waiting for the speech models…';
  if (live.heard) job.started = performance.now(); // Then the models are ready, and "Stop" can be passed on to them.
  refreshControls();
  updateWakeLock();
  showLive();
  getWorker().postMessage({ type: 'finishLive', tracks });
}

// Speakers

function saveCorrection() {
  if (!store.updateTranscript(current)) showError('This browser could not save the correction. Download the transcript before you close the page.');
  saveAgain(current);
  showCues();
  showFacts();
  showHistory();
}

function playFrom(seconds, speaker) {
  listeningTo = speaker;
  player.currentTime = seconds;
  player.play();
  showPlaying();
}

// Offers to stop the player wherever the user is on the page.
function showPlaying() {
  const playing = !player.paused;
  if (!playing) listeningTo = undefined;
  document.querySelectorAll('#names .listen').forEach((button) => {
    button.textContent = playing && button.dataset.speaker === String(listeningTo) ? 'Stop' : 'Listen';
  });
  $('whoStop').hidden = !playing;
  $('dock').classList.toggle('playing', playing);
  $('playLabel').textContent = playing ? 'Stop' : 'Play';
  showPosition();
}

function showPosition() {
  const time = player.currentTime;
  const total = audio?.duration ?? 0;
  const segment = current?.segments.findLast((s) => s.start <= time && time < s.end);
  $('playTime').textContent = [player.paused ? '' : nameOf(segment?.speaker), `${shortTime(time)} / ${shortTime(total)}`].filter(Boolean).join(' · ');
  $('waveform').ariaValueMax = Math.round(total);
  $('waveform').ariaValueNow = Math.round(time);
  $('waveform').ariaValueText = `${shortTime(time)} of ${shortTime(total)}`;
}

for (const type of ['play', 'pause', 'emptied']) player.addEventListener(type, showPlaying);
for (const type of ['timeupdate', 'seeked', 'loadedmetadata']) player.addEventListener(type, showPosition);
$('play').addEventListener('click', () => (player.paused ? player.play() : player.pause()));
$('whoStop').addEventListener('click', () => player.pause());

function showNames() {
  const segments = current?.segments ?? [];
  $('names').replaceChildren(
    ...speakersIn(segments).map((speaker) => {
      const row = element('div', '', { className: 'row' });
      markSpeaker(row, speaker);
      const sides = new Set(segments.filter((s) => s.speaker === speaker).map((s) => s.track));
      const side = sides.size === 1 && { mic: ' (microphone)', call: ' (call)' }[[...sides][0]];
      const label = element('label', speakerName(speaker) + (side || ''));
      const input = element('input', '', { value: current.names?.[speaker] ?? '', maxLength: 60, placeholder: 'Name', autocomplete: 'off' });
      input.addEventListener('change', () => rename(speaker, input));
      label.append(input);
      const listen = element('button', 'Listen', { type: 'button', className: 'listen', title: 'Play the longest turn of this speaker' });
      listen.dataset.speaker = speaker;
      listen.onclick = () => {
        if (!player.paused && listeningTo === speaker) {
          player.pause();
          return;
        }
        const turns = current.segments.filter((s) => s.speaker === speaker);
        playFrom(turns.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a)).start, speaker);
      };
      row.append(label, listen);
      return row;
    }),
  );
  showPlaying();
}

function rename(speaker, input) {
  input.value = cleanName(input.value);
  current.names = { ...current.names, [speaker]: input.value };
  markSpeaker(input.closest('.row'), speaker);
  // Changes the labels in place, so that a click that ends the typing still reaches its button.
  current.segments.forEach((segment, i) => {
    if (segment.speaker !== speaker) return;
    const p = $('transcript').children[i];
    p.querySelector('.who').textContent = nameOf(speaker);
    markSpeaker(p, speaker);
  });
  saveCorrection();
}

function showSegments(segments) {
  const { scrollTop } = $('transcript');
  current.segments = segments;
  $('transcript').replaceChildren(...segments.map(paragraph));
  $('transcript').scrollTop = scrollTop;
  showNames();
  saveCorrection();
}

function askWho(ranges, text) {
  const assign = (speaker) => {
    $('who').close();
    earlier.push(current.segments);
    showSegments(assignSpeaker(current.segments, ranges, speaker));
    $('transcript').children[ranges[0].index]?.querySelector('.who').focus({ preventScroll: true });
  };
  $('whoText').textContent = text.length > 160 ? `“${text.slice(0, 160)}…”` : `“${text}”`;
  $('whoChoices').replaceChildren(
    ...speakersIn(current.segments).map((speaker) =>
      element('button', nameOf(speaker), { type: 'button', onclick: () => assign(speaker) }),
    ),
  );
  $('whoName').value = '';
  $('whoAdd').onclick = (event) => {
    event.preventDefault();
    const name = cleanName($('whoName').value);
    const speaker = speakerFor(name, current.segments, current.names);
    if (!speakersIn(current.segments).includes(speaker)) current.names = { ...current.names, [speaker]: name };
    assign(speaker);
  };
  $('who').showModal();
}
$('whoCancel').addEventListener('click', () => $('who').close());

$('undo').addEventListener('click', () => showSegments(earlier.pop()));

// The selected words, as positions in the text of each paragraph.
function selectedRanges() {
  const selection = getSelection();
  if (!selection.rangeCount || selection.isCollapsed) return [];
  const range = selection.getRangeAt(0);
  const ranges = [];
  $('transcript').querySelectorAll('.said').forEach((said, index) => {
    if (!range.intersectsNode(said)) return;
    const before = document.createRange();
    before.selectNodeContents(said);
    const position = (node, offset) => {
      before.setEnd(node, offset);
      return before.toString().length;
    };
    const from = said.contains(range.startContainer) ? position(range.startContainer, range.startOffset) : 0;
    const to = said.contains(range.endContainer) ? position(range.endContainer, range.endOffset) : said.textContent.length;
    if (said.textContent.slice(from, to).trim()) ranges.push({ index, from, to });
  });
  return ranges;
}

document.addEventListener('selectionchange', () => {
  const selection = getSelection();
  $('assign').disabled = busy || selection.isCollapsed || !$('transcript').contains(selection.anchorNode);
});
$('assign').addEventListener('mousedown', (event) => event.preventDefault()); // Keeps the selection.
$('assign').addEventListener('click', () => {
  const ranges = selectedRanges();
  if (!ranges.length) return;
  askWho(ranges, ranges.map(({ index, from, to }) => current.segments[index].text.slice(from, to).trim()).join(' '));
});

// Audio

// `call` is the other side of a recorded call, `sound` the MP3 that was made of both while
// recording and `at` the moment that started.
async function openAudio(blob, name, { call, sound, at } = {}) {
  showError();
  busy = true;
  refreshControls();
  $('workText').textContent = 'Reading the audio…';
  $('workProgress').removeAttribute('value');
  let tracks;
  try {
    const samples = await decode(blob);
    tracks = call ? { mic: samples, call: await decode(call) } : { all: samples };
  } catch {
    sound?.cancel();
    finish();
    showError(`This browser could not read the audio in “${name}”.`);
    return;
  }
  showAudio(name, tracks, { sound, at });
  transcribe();
}

function showAudio(name, tracks, { sound, at }) {
  const samples = tracks.all ?? mix(tracks.mic, tracks.call);
  dropAudio();
  audio = { name, duration: samples.length / SAMPLE_RATE, peaks: peaks(samples, PEAKS), tracks, at, recording: crypto.randomUUID() };
  audio.making = makeMp3(audio, samples, sound);
  showPlayer(toWav(samples));
}

// The MP3 made while recording has the full sound. A file, or a recording of which sound went missing on its way to that
// MP3, gets one made of the samples for the speech model, which sound like a good phone line.
async function makeMp3(item, samples, sound) {
  try {
    const complete = sound?.seconds > item.duration - MISSING;
    if (!complete) sound?.cancel();
    item.mp3 = await (complete ? sound.finish() : toMp3(samples, SAMPLE_RATE));
  } catch (error) {
    showError(`The recording could not be saved as MP3: ${error.message}. The transcript is not affected.`);
    return;
  }
  refreshControls();
  await keepRecording(item);
}

async function keepRecording({ recording: id, mp3, peaks: levels, duration }) {
  try {
    await putRecording({ id, blob: mp3, peaks: levels, seconds: duration });
    $('stored').textContent = megabytes(await store.storageUsed());
  } catch (error) {
    const reason = error?.name === 'QuotaExceededError' ? 'There is no room in this browser to keep this recording' : 'This browser could not keep this recording';
    showError(`${reason}. Download it before you close the page or open another transcript.`);
  }
}

// Shows the recording of an older transcript, if there is one.
async function openRecording(item) {
  if (!item.recording) return;
  const found = await getRecording(item.recording).catch(() => undefined);
  if (!found || current !== item || audio || recording || busy) return;
  audio = { name: item.source, duration: found.seconds, peaks: found.peaks, at: item.at, recording: item.recording, mp3: found.blob };
  showPlayer(found.blob);
}

// Lets go of the audio in the player. Its recording stays if it has a transcript.
function dropAudio() {
  if (audio) store.dropUnused(audio.recording);
  audio = undefined;
}

function showPlayer(blob) {
  const { name } = audio;
  URL.revokeObjectURL(player.src);
  player.src = URL.createObjectURL(blob);
  player.playbackRate = player.defaultPlaybackRate = Number($('speed').value);
  $('audioName').textContent = name;
  $('player').hidden = false;
  refreshControls(); // Shows the dock, so that the waveform has a width.
  showPosition();
  measureWaveform();
}

function measureWaveform() {
  const canvas = $('waveform');
  canvas.width = canvas.clientWidth * devicePixelRatio;
  canvas.height = canvas.clientHeight * devicePixelRatio;
  if (audio && !recording) bars = peaks(audio.peaks, Math.max(1, Math.floor(canvas.clientWidth / BAR)));
  drawWaveform();
}

function drawWaveform() {
  const canvas = $('waveform');
  const context = canvas.getContext('2d');
  const { clientWidth: width, clientHeight: height } = canvas;
  context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.fillStyle = getComputedStyle(canvas).color;
  const played = recording ? 1 : player.currentTime / (player.duration || 1);
  bars.forEach((level, i) => {
    const size = Math.max(2, level * height);
    context.globalAlpha = i / bars.length < played ? 1 : 0.35;
    context.fillRect(i * BAR, (height - size) / 2, BAR - 1.5, size);
  });
}

new ResizeObserver(measureWaveform).observe($('waveform'));

$('waveform').addEventListener('click', (event) => {
  if (!recording && player.duration) player.currentTime = (event.offsetX / $('waveform').clientWidth) * player.duration;
});
$('waveform').addEventListener('keydown', (event) => {
  const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -30, PageUp: 30, Home: -Infinity, End: Infinity }[event.key];
  if (!step || recording || !player.duration) return;
  event.preventDefault();
  player.currentTime = Math.min(player.duration, Math.max(0, player.currentTime + step));
});
$('volume').addEventListener('input', () => (player.volume = $('volume').value));
$('back').addEventListener('click', () => (player.currentTime -= 10));
$('forward').addEventListener('click', () => (player.currentTime += 10));
$('speed').addEventListener('change', () => {
  player.playbackRate = player.defaultPlaybackRate = Number($('speed').value);
});
// The same audio gives the same speaker numbers, so the names still fit. Except for a call that was written while
// recording: its parts were in another order, so its speakers can be numbered differently.
// Nor for a call from the history, of which the two sides are now one.
$('again').addEventListener('click', async () => {
  const wasCall = current?.segments.some((segment) => segment.track);
  if (!audio.tracks) {
    showError();
    player.pause();
    busy = true;
    refreshControls();
    $('workText').textContent = 'Reading the audio…';
    $('workProgress').removeAttribute('value');
    try {
      audio.tracks = { all: await decode(audio.mp3) };
    } catch {
      finish();
      showError('This browser could not read the recording.');
      return;
    }
  }
  if (audio.mp3) keepRecording(audio); // Its transcript, and so the recording, can have been deleted.
  transcribe(wasCall && (current.live || !audio.tracks.call) ? {} : { ...current?.names });
});

for (const id of ['choose', 'chooseHere']) $(id).addEventListener('click', () => $('file').click());
$('file').addEventListener('change', () => {
  const [file] = $('file').files;
  if (file) openAudio(file, file.name);
  $('file').value = '';
});

$('sample').addEventListener('click', async () => {
  if (!(await askToDownload('Download the sample?', 'It is a short English recording of 0.3 MB from huggingface.co and its download servers.'))) return;
  $('sample').disabled = true;
  try {
    const response = await fetch(SAMPLE);
    if (!response.ok) throw new Error();
    await openAudio(await response.blob(), 'Sample');
  } catch {
    showError('The sample could not be downloaded.');
    refreshControls();
  }
});

// Dropping a file anywhere must not make the browser leave the page.
window.addEventListener('dragover', (event) => {
  event.preventDefault();
  document.body.classList.add('drop');
});
window.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) document.body.classList.remove('drop');
});
window.addEventListener('drop', (event) => {
  event.preventDefault();
  document.body.classList.remove('drop');
  const [file] = event.dataTransfer.files;
  if (file && !$('choose').disabled && !document.querySelector('dialog[open]')) openAudio(file, file.name);
});

// Time limit

const chosenLimit = () => 60 * Number($('limit').value === 'custom' ? $('limitMinutes').value : $('limit').value);

// A limit that has already passed is ignored, so that a wrong choice never cuts off a meeting.
function setLimit() {
  $('limitCustom').hidden = $('limit').value !== 'custom';
  limit = chosenLimit() > recorded ? chosenLimit() : 0;
}

function noteLimit(text) {
  if ($('limitNote').textContent === text) return; // Screen readers would repeat it.
  $('limitNote').textContent = text;
  $('limitNote').hidden = !text;
}

function checkLimit() {
  if (limit && recorded >= limit) {
    noteLimit(`The recording stopped at the time limit of ${shortTime(limit)}.`);
    recording?.stop();
  } else if (limit > LIMIT_WARNING && limit - recorded <= LIMIT_WARNING) {
    if ($('limitNote').hidden) $('recordSettings').open = true; // Once, so that the time limit is in view.
    noteLimit('The recording stops in less than a minute. Choose a longer time limit to go on.');
  } else {
    noteLimit(chosenLimit() && !limit ? 'That time has already passed, so this recording has no time limit now.' : '');
  }
}

$('recordStop').addEventListener('click', () => recording?.stop());
$('record').addEventListener('click', async () => {
  if (recording) {
    recording.stop();
    return;
  }
  showError();
  player.pause();
  let sound; // The MP3, made while recording
  starting = true;
  refreshControls();
  if (!(await loadModel())) { // Asked now, so that the models are ready by the time the recording ends.
    starting = false;
    refreshControls();
    showError('Not recording: Thoth needs the speech models first.');
    return;
  }
  try {
    const source = $('source').value;
    let callHeard = source === 'mic';
    const note = (text = '') => {
      $('recordNote').textContent = text;
      $('recordNote').hidden = !text;
    };
    note();
    noteLimit('');
    recorded = 0;
    setLimit();
    const onMicLost = () => showError('The microphone stopped. The call is still being recorded.');
    const onLevel = (levels, seconds) => {
      if (!callHeard && levels.call > 0.005) {
        callHeard = true;
        note();
      } else if (!callHeard && seconds > QUIET_CALL && $('recordNote').hidden) {
        note('No sound from the call yet. If people are talking, stop and check what you share.');
      }
      bars.push(Math.min(1, Math.max(levels.mic, levels.call ?? 0) * 1.5));
      bars = bars.slice(-Math.floor($('waveform').clientWidth / BAR));
      recorded = seconds;
      $('recordTime').textContent = shortTime(seconds) + (limit ? ` / ${shortTime(limit)}` : '');
      drawWaveform();
      if (live) showLive();
      checkLimit();
    };
    const onSound = (blocks, rate) => {
      sound ??= mp3Writer(rate);
      sound.add(blocks);
      feedLive(blocks, rate);
    };
    recording = await startRecording(source, { onLevel, onMicLost, onSound });
    if (recording.tapped && $('live').checked) startLive(`${source === 'mic' ? 'Recording' : 'Call'} ${new Date().toLocaleString()}`);
    else if ($('live').checked) showError('This browser could not show the text while recording. The recording is transcribed when it ends.');
  } catch (error) {
    sound?.cancel();
    showError(error.message);
    return;
  } finally {
    starting = false;
    refreshControls();
  }
  bars = [];
  $('recordLabel').textContent = 'Stop recording';
  $('record').classList.add('on');
  $('recordTime').textContent = shortTime(0);
  $('player').hidden = true;
  refreshControls();
  measureWaveform();
  showMain();
  updateWakeLock();

  const { mic, call } = await recording.finished;
  recording = undefined;
  const seconds = recorded;
  const at = Date.now() - 1000 * seconds;
  if (!limit || recorded < limit) noteLimit('');
  recorded = 0;
  setLimit();
  $('recordLabel').textContent = 'Record';
  $('record').classList.remove('on');
  $('recordNote').hidden = true;
  refreshControls();
  const name = `${call ? 'Call' : 'Recording'} ${new Date().toLocaleString()}`;
  const tracks = live?.feed?.end();
  // If sound went missing on its way to the live transcript, the recording itself is transcribed.
  if (tracks && (tracks.all ?? tracks.mic).length / SAMPLE_RATE > seconds - MISSING) {
    showAudio(name, tracks, { sound, at });
    finishLive(name, tracks);
  } else {
    if (live) dropWorker(); // It may still be writing parts.
    dropLive();
    if (!worker) await checkModel();
    openAudio(mic, name, { call, sound, at });
  }
});

// Subtitles

function showCues() {
  cues = buildCues(current?.segments ?? []);
  activeCue = -1;
  $('cueNow').textContent = cues.length ? 'Play the audio, or pick a line below.' : 'Subtitles appear here.';
  $('cueNext').textContent = '';
  $('cues').replaceChildren(
    ...cues.map((cue, i) => {
      const item = document.createElement('li');
      const button = element('button', '', { type: 'button', onclick: () => goToCue(i) });
      button.append(element('time', shortTime(cue.start)));
      if (cue.speaker !== undefined && nameOf(cue.speaker) !== nameOf(cues[i - 1]?.speaker)) button.append(element('b', nameOf(cue.speaker)));
      button.append(element('span', cue.text, { dir: 'auto' }));
      item.append(button);
      return item;
    }),
  );
  syncCue();
}

function goToCue(index) {
  if (!cues[index]) return;
  if (audio) player.currentTime = cues[index].start + 0.01;
  highlight(index);
}

function highlight(index) {
  if (index === activeCue || !cues[index]) return;
  const buttons = $('cues').querySelectorAll('button');
  buttons[activeCue]?.removeAttribute('aria-current');
  buttons[index].setAttribute('aria-current', 'true');
  activeCue = index;
  $('cueNow').textContent = cues[index].text;
  $('cueNext').textContent = cues[index + 1]?.text ?? '';
  if ($('follow').checked) {
    const list = $('cues');
    list.scrollTop = buttons[index].offsetTop - list.clientHeight / 2;
  }
}

function syncCue() {
  if (audio && player.currentTime > 0) highlight(cueIndexAt(cues, player.currentTime));
}

$('cuePrevious').addEventListener('click', () => goToCue(Math.max(0, activeCue - 1)));
$('cueFollowing').addEventListener('click', () => goToCue(activeCue + 1));
$('cuePlay').addEventListener('click', () => (player.paused ? player.play() : player.pause()));
player.addEventListener('play', () => ($('cuePlay').textContent = 'Pause'));
player.addEventListener('pause', () => ($('cuePlay').textContent = 'Play'));
for (const type of ['timeupdate', 'seeked', 'loadedmetadata']) {
  player.addEventListener(type, () => {
    drawWaveform();
    syncCue();
  });
}

function showTab(name) {
  for (const tab of ['text', 'cue', 'summary']) {
    $(`${tab}View`).hidden = tab !== name;
    $(`${tab}Tab`).setAttribute('aria-pressed', String(tab === name));
  }
}
$('textTab').addEventListener('click', () => showTab('text'));
$('cueTab').addEventListener('click', () => showTab('cue'));
$('summaryTab').addEventListener('click', () => showTab('summary'));

// Export

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(toText(current.segments, current.names));
    $('copyLabel').textContent = 'Copied';
    setTimeout(() => ($('copyLabel').textContent = 'Copy'), 1500);
  } catch {
    showError('The browser did not allow copying.');
  }
});

const exporters = {
  md: () => toMarkdown(current),
  txt: () => toText(current.segments, current.names),
  srt: () => toSrt(cues, current.names),
  vtt: () => toVtt(cues, current.names),
};
const fileName = (text) => text.replace(/\.[^.]{1,5}$/, '').replace(/[^\p{L}\p{N}]+/gu, '-');

$('saveRecording').addEventListener('click', () => {
  $('downloads').open = false;
  download(audio.mp3, `${fileName(current.source)}.mp3`);
});

function download(content, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type: 'text/plain' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

document.querySelectorAll('[data-export]').forEach((button) => {
  button.addEventListener('click', () => {
    const type = button.dataset.export;
    $('downloads').open = false;
    download(exporters[type](), `${fileName(current.source)}.${type}`);
  });
});

// The menu closes with Escape and with a click anywhere else.
document.addEventListener('click', ({ target }) => {
  if (!$('downloads').contains(target)) $('downloads').open = false;
});
$('downloads').addEventListener('keydown', ({ key }) => {
  if (key !== 'Escape' || !$('downloads').open) return;
  $('downloads').open = false;
  $('downloads').firstElementChild.focus();
});

// Saving by itself

async function autoSave(item, sound) {
  const where = $('autoSave').value;
  if (!where) return;
  unwritten++;
  try {
    await sound.making;
    if (where === 'folder') await saveToFolder(item, sound);
    else saveToDownloads(item, sound);
  } finally {
    unwritten--;
  }
}

// The page can't see whether a download arrived, or was refused. So the transcript stays in the list.
function saveToDownloads(item, { mp3, recording: id }) {
  const name = fileBase(item);
  download(toMarkdown(item), `${name}.md`);
  if (mp3 && !savedRecordings.has(id)) {
    savedRecordings.add(id);
    setTimeout(() => download(mp3, `${name}.mp3`), 1000); // Safari drops a download that comes right after another.
  }
  noteSaved(item, `Sent to Downloads as “${name}”. If your browser asks, allow it to download more than one file. Names and corrections you add now are not in that file.`);
}

function noteSaved(item, text) {
  if (current?.id !== item.id) return;
  $('savedNote').textContent = text;
  $('savedNote').hidden = false;
}

// One job after the other, because two can be about the same file.
function queue(job) {
  unwritten++;
  saving = saving.then(job).finally(() => unwritten--);
  return saving;
}

// The transcript leaves the list of this browser only after its files are complete.
const saveToFolder = (item, sound) =>
  queue(async () => {
    try {
      if (!folder || !(await isAllowed(folder))) throw new DOMException('', 'NotAllowedError');
      const open = sound ?? (audio?.recording === item.recording && audio);
      const mp3 = open ? open.mp3 : item.recording && (await getRecording(item.recording))?.blob;
      const name = await freeName(folder, fileBase(item), ['.md', '.mp3', '-summary.md']);
      if (mp3 && !savedRecordings.has(item.recording)) {
        await writeFile(folder, `${name}.mp3`, mp3);
        savedRecordings.add(item.recording);
      }
      await writeTexts(folder, name, item);
      if (open && !mp3) return; // The recording is not in the folder, so the list keeps what it has.
      places.set(item.id, { folder, name });
      delete item.unsaved;
      store.deleteTranscript(item.id);
      noteSaved(item, `Saved in the folder “${folder.name}” as “${name}”, and no longer in the list. Until you open another transcript, your changes go into that file too.`);
    } catch (error) {
      item.unsaved = true;
      store.updateTranscript(item);
      if (error.name !== 'NotAllowedError') showError(`The transcript could not be saved in “${folder?.name}”: ${error.message} It is still in the list.`);
    }
    showHistory();
    await showFolder();
  });

async function writeTexts(where, name, item) {
  await writeFile(where, `${name}.md`, toMarkdown(item));
  if (item.summary) await writeFile(where, `${name}-summary.md`, `${item.summary.text}\n`);
}

// After a correction or a new summary.
function saveAgain(item) {
  const place = places.get(item.id);
  if (!place) return;
  queue(async () => {
    try {
      await writeTexts(place.folder, place.name, item);
    } catch {
      showError(`The change could not be saved in “${place.folder.name}”. Download the transcript before you close the page.`);
    }
  });
}

async function saveAll(items) {
  for (const item of items) await saveToFolder(item.id === current?.id ? current : item);
}
const unsaved = () => store.loadHistory().filter((item) => item.unsaved);

async function showFolder() {
  const where = $('autoSave').value;
  const count = store.loadHistory().length;
  $('folderRow').hidden = where !== 'folder' || !folder;
  $('folderMove').hidden = count === 0;
  $('folderMove').textContent = count === 1 ? 'Move the transcript in the list there' : `Move the ${count} transcripts in the list there`;
  $('autoSaveHint').textContent = {
    '': 'Every new transcript and its recording can be saved as files when they are done.',
    downloads: 'Every new transcript and its recording are downloaded when they are done. They also stay in the list, because Thoth can’t see whether a download arrived.',
    folder: `Every new transcript and its recording are saved in “${folder?.name}” when they are done, and then leave the list.`,
  }[where] + (canPick() ? '' : ' Only Edge and Chrome can save to a folder you choose.')
    + (where ? ' If that folder is synchronised, for example with OneDrive or iCloud, the files leave this computer.' : '');
  const waiting = unsaved().length;
  const allowed = folder && (await isAllowed(folder).catch(() => false));
  $('folderNote').hidden = $('autoSave').value !== 'folder' || !folder || (allowed && !waiting);
  $('folderNoteText').textContent = allowed
    ? `Not saved in “${folder?.name}” yet: ${waiting === 1 ? '1 transcript' : `${waiting} transcripts`}.`
    : `The browser wants your permission before Thoth can save in “${folder?.name}” again.`;
  $('folderRetry').textContent = allowed ? 'Try again' : 'Allow';
}

async function changeFolder() {
  try {
    const picked = await pickFolder();
    if (!picked) return;
    folder = picked;
  } catch (error) {
    showError(`This folder can’t be used: ${error.message}`);
    return;
  }
  savedRecordings.clear();
  await saveFolder(folder).catch(() => {}); // Then it lasts until the page closes.
  await showFolder();
  saveAll(unsaved());
}

$('autoSave').addEventListener('change', async () => {
  savedRecordings.clear();
  if ($('autoSave').value === 'folder' && !folder) await changeFolder();
  if ($('autoSave').value === 'folder' && !folder) {
    $('autoSave').value = '';
    $('autoSave').dispatchEvent(new Event('change'));
    return;
  }
  showFolder();
});
$('folderChange').addEventListener('click', changeFolder);
$('folderMove').addEventListener('click', async () => {
  if (await askAccess(folder)) saveAll(store.loadHistory());
});
$('folderRetry').addEventListener('click', async () => {
  showError();
  if (await askAccess(folder)) await saveAll(unsaved());
  showFolder();
});

// Summary

const buildRequest = () =>
  summaryRequest(current, {
    style: $('style').value,
    detail: $('detail').value,
    language: $('notes').value,
    times: $('times').checked,
    hideNames: $('hideNames').checked && $('writer').value !== 'device',
    brief: $('writer').value === 'device',
    own: $('own').value,
  });

const TYPE_THIS = '“Follow the instructions in this file.”';

function saveRequest() {
  download(buildRequest(), `${$('hideNames').checked ? 'Meeting' : fileName(current.source)}-to-summarize.md`);
}

function showSummaryOptions() {
  const { name, site } = WRITERS[$('writer').value];
  const onDevice = $('writer').value === 'device';
  $('summaryOptions').hidden = $('writer').value === 'none';
  $('timesLabel').hidden = $('style').value === 'email';
  $('summarizerOpen').hidden = !onDevice;
  $('hideNamesLabel').hidden = onDevice; // Nothing leaves this computer.
  $('hideNamesHint').hidden = onDevice || !$('hideNames').checked;
  $('saveRequest').hidden = !site;
  $('summarize').textContent = site ? `Copy and open ${name}` : 'Download the file for Mistral';
  $('summaryHint').textContent = site
    ? `Thoth copies the instructions and the transcript, and you paste them into ${name} yourself. What you paste leaves this computer.`
    : `The file holds the instructions and the transcript. Upload it to Mistral and type: ${TYPE_THIS}`;
  if (onDevice) {
    $('summarize').textContent = 'Write the summary';
    $('summaryHint').textContent = `${summarizer().name} writes it on this computer, and the transcript stays here. It is a small model: check decisions, names and dates.`;
  }
  $('summaryStatus').hidden = true;
  refreshControls();
}

const summarizer = () => SUMMARIES[$('summarizer').value];
const fits = (model = summarizer()) => (device ? summaryFits(model, device) : 'no');

// Without a choice by the user, this is the first model that fits.
function showSummarizers() {
  const keys = Object.keys(SUMMARIES);
  for (const option of $('summarizer').options) option.disabled = fits(SUMMARIES[option.value]) === 'no';
  if (fits() === 'no' || !settings.summarizer) {
    $('summarizer').value = keys.find((key) => fits(SUMMARIES[key]) === 'yes') ?? keys.find((key) => fits(SUMMARIES[key]) === 'maybe') ?? keys[0];
  }
  $('summarizerHint').textContent = summarizer().hint;
}

// Another model needs another worker, which frees the memory of the one before.
function changeSummarizer() {
  settings.summarizer = $('summarizer').value;
  dropWriter();
  showSummarizers();
  showWriters();
}

// Offers this computer as a writer if it can do it, and starts with it.
const canWrite = () => fits() !== 'no' && ($('deviceSummary').value === 'on' || ($('deviceSummary').value === 'auto' && fits() === 'yes'));
function showWriters() {
  const offered = $('writer').options[0].value === 'device';
  if (canWrite() && !offered) {
    $('writer').prepend(new Option(WRITERS.device.name, 'device'));
    if ($('writer').value !== 'none') $('writer').value = 'device';
  } else if (!canWrite() && offered) {
    const chosen = $('writer').value;
    $('writer').options[0].remove();
    $('writer').value = chosen === 'device' ? 'mistral' : chosen;
    dropWriter();
  }
  $('deviceSummary').disabled = fits() === 'no';
  $('deviceState').textContent = {
    no: 'This computer or browser can\u2019t run the summary model, so summaries go through Mistral, Claude or ChatGPT.',
    maybe: `This computer reports less than ${summarizer().memory} GB of memory, so “Automatic” leaves it off. You can try it with “On”, with other apps closed.`,
    yes: canWrite() ? `This computer can do it. ${summarizer().name} writes the summaries. You can choose another model under Models.` : 'This computer can do it.',
  }[fits()];
  showSummaryOptions();
  showModels();
}

function dropWriter() {
  if (writer) writer.onmessage = writer.onerror = null;
  writer?.terminate();
  writer = undefined;
  endWriting();
}

function endWriting() {
  store.setWriting(false);
  if (!writing) return;
  writing = undefined;
  showSummary();
  showModels();
  refreshControls();
  updateWakeLock();
}

// The summary of the transcript on screen, also while it is being written.
function showSummary() {
  const own = Boolean(writing) && writing.id === current?.id;
  const text = own && writing.text ? writing.text : current?.summary?.text;
  $('summaryWork').hidden = !own;
  $('summaryResult').hidden = !text;
  $('summaryCopy').disabled = $('summarySave').disabled = own;
  const { by, date, cut, seconds } = current?.summary ?? {};
  $('summaryBy').textContent = own ? '' : `Written on this computer by ${by}${seconds ? ` in ${shortTime(seconds)} min` : ''}, ${date}.${cut ? ' It stopped early.' : ''}`;
  $('summaryText').replaceChildren(...markdownElements(text ?? ''));
}

function keepSummary({ id, text, started, about }, cut) {
  if (!text.trim()) return;
  // The user can have opened another transcript in the meantime.
  const item = current?.id === id ? current : store.loadHistory().find((other) => other.id === id) ?? about;
  item.summary = { text: text.trim(), by: summarizer().name, date: new Date().toLocaleString(), cut, seconds: started && (performance.now() - started) / 1000 };
  if (!store.updateTranscript(item)) showError('This browser could not save the summary. Download it before you close the page.');
  saveAgain(item);
  showHistory(); // Its buttons hold the transcripts.
}

const step = (text, progress) => {
  $('summaryStep').textContent = text;
  if (progress === undefined) $('summaryProgress').removeAttribute('value');
  else $('summaryProgress').value = progress;
};

const writerHandlers = {
  downloading({ done, total }) {
    step(`Downloading the summary model: ${megabytes(done)} of ${megabytes(total)}. If you stop, it goes on from there next time.`, done / total);
  },
  loading() {
    writing.waiting = false;
    store.setWriting(true);
    step('Starting the summary model…');
    refreshStorage();
  },
  reading({ done }) {
    writing.waiting = false;
    writing.started ??= performance.now();
    store.setWriting(true);
    step(done < 1 ? 'Reading the transcript…' : 'Writing the summary…', done < 1 ? done : undefined);
  },
  text({ text }) {
    writing.text += text;
    if (writing.drawing) return;
    writing.drawing = true;
    requestAnimationFrame(() => {
      if (!writing) return;
      writing.drawing = false;
      showSummary();
    });
  },
  done({ stopped, cut }) {
    keepSummary(writing, stopped || cut);
    endWriting();
  },
  tooLong() {
    endWriting();
    showError('This meeting is too long to summarize on this computer. Under “Written by”, choose Mistral, Claude or ChatGPT.');
  },
  // Part of the stored model is gone, for example because the browser made room. Starting again asks the user.
  async missing() {
    dropWriter();
    await refreshStorage();
    writeSummary();
  },
  error({ text }) {
    const { waiting } = writing;
    keepSummary(writing, true);
    dropWriter();
    refreshStorage();
    showError(waiting
      ? `The summary model could not be downloaded: ${text}. What is already here is kept, so you can try again.`
      : `The summary could not be written on this computer: ${text}. Close other apps and try again, or choose someone else under “Written by”.`);
  },
};

async function writeSummary() {
  showError();
  if (writing) return;
  const model = $('summarizer').value;
  const mayDownload = !stored[model]?.complete;
  if (mayDownload) {
    const { quota, usage } = (await navigator.storage?.estimate?.().catch(() => undefined)) ?? {};
    const needed = Object.values(summarizer().files).reduce((sum, size) => sum + size, 0) - (stored[model]?.bytes ?? 0);
    if (quota - usage < needed) {
      showError(`There is not enough free space in this browser for the summary model: it needs ${megabytes(needed)}.`);
      return;
    }
    if (!(await askToDownload(
      `Download ${summarizer().name}?`,
      `Thoth needs this model to write summaries on this computer. It comes from huggingface.co and its download servers, about ${megabytes(needed)}, and stays in this browser.`,
    ))) return;
    navigator.storage?.persist?.().catch(() => {});
  }
  // The speech models make room in memory, and load again when they are needed.
  dropWorker();
  setModel('unknown');
  checkModel();
  if (!writer) {
    writer = new Worker('./writer.js', { type: 'module' });
    writer.onmessage = ({ data }) => writing && writerHandlers[data.type](data);
    writer.onerror = (event) => writing && writerHandlers.error({ text: event.message || 'it did not start' });
  }
  writing = { id: current.id, about: current, text: '', waiting: true };
  step('Starting the summary model…');
  writer.postMessage({ type: 'write', model, request: buildRequest(), mayDownload });
  showSummary();
  refreshControls();
  updateWakeLock();
  $('summaryWork').scrollIntoView({ block: 'nearest' });
}

$('summaryStop').addEventListener('click', () => {
  if (writing.text) {
    step('Stopping…');
    writer.postMessage({ type: 'stop' }); // Keeps what is written, and the model.
  } else {
    dropWriter();
    refreshStorage();
  }
});
$('summaryCopy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(current.summary.text);
    $('summaryCopyLabel').textContent = 'Copied';
    setTimeout(() => ($('summaryCopyLabel').textContent = 'Copy'), 1500);
  } catch {
    showError('The browser did not allow copying.');
  }
});
$('summarySave').addEventListener('click', () => download(`${current.summary.text}\n`, `${fileName(current.source)}-summary.md`));
window.addEventListener('pagehide', () => store.setWriting(false)); // Doesn't happen when the browser ends the page.

$('saveRequest').addEventListener('click', saveRequest);
$('summarize').addEventListener('click', async () => {
  const { name, company, site, url } = WRITERS[$('writer').value];
  if ($('writer').value === 'device') {
    writeSummary();
    return;
  }
  if (!site) {
    saveRequest();
    return;
  }
  showError();
  const request = buildRequest();
  let copying;
  const agreed = await askFirst({
    title: `Take this transcript to ${name}?`,
    text: `Thoth copies the instructions and the whole transcript (${countWords(current.segments)} words) and opens ${site} in a new tab. Once you paste the text there, it leaves this computer and goes to ${company}.`,
    small: `Check that you may share this meeting with ${company}. Thoth itself sends nothing. Opening ${site} shows it your internet address and browser type, as with any site.`,
    yes: `Copy and open ${name}`,
    onYes: () => {
      copying = navigator.clipboard.writeText(request).then(() => true, () => false);
    },
  });
  if (!agreed) return;
  // The copy has to be finished first: a page in the background may not copy.
  if (!(await copying)) {
    showError(`The browser did not allow copying. Use “Download as a file” and add that file to a chat in ${name}.`);
    return;
  }
  const link = element('a', `Open ${name}`, { href: url, target: '_blank', rel: 'noopener noreferrer' });
  $('summaryStatus').replaceChildren(
    `Copied. Paste it into ${name} with ${/Mac/.test(navigator.platform) ? '⌘V' : 'Ctrl+V'}. If it becomes an attachment, also type: ${TYPE_THIS} No new tab? `,
    link,
  );
  $('summaryStatus').hidden = false;
  link.click();
});

// History

function showHistory() {
  const items = store.loadHistory();
  $('historyPanel').hidden = items.length === 0;
  $('history').replaceChildren(
    ...items.map((item) => {
      const row = element('li', '');
      const open = element('button', item.source, { type: 'button', className: 'open' });
      open.append(element('span', `${item.date} · ${shortTime(item.duration)}`, { className: 'muted' }));
      if (item.id === current?.id) open.setAttribute('aria-current', 'true');
      open.onclick = () => {
        closeAudio();
        showTranscript(item);
        openRecording(item);
        $('document').scrollIntoView({ block: 'start' });
      };
      const remove = element('button', '', { type: 'button', className: 'quiet', title: 'Delete', ariaLabel: `Delete ${item.source}` });
      remove.append(icon('bin'));
      remove.onclick = () => {
        store.deleteTranscript(item.id);
        showHistory();
      };
      row.append(open, remove);
      return row;
    }),
  );
  refreshControls();
}

// The player must not show the audio of another transcript than the one on screen.
function closeAudio() {
  if (recording) return;
  dropAudio();
  player.pause();
  player.removeAttribute('src');
  player.load();
  $('player').hidden = true;
}

$('clearHistory').addEventListener('click', () => {
  store.clearHistory();
  showHistory();
});

// Settings and start

$('language').append(...Object.entries(LANGUAGES).map(([code, name]) => new Option(name, code)));
const settings = store.loadSettings();
$('speech').append(...Object.entries(SPEECH).map(([key, { label }]) => new Option(label, key)));
$('summarizer').append(...Object.entries(SUMMARIES).map(([key, { name, label }]) => new Option(`${name}: ${label}`, key)));
if (Object.hasOwn(SUMMARIES, settings.summarizer ?? '')) $('summarizer').value = settings.summarizer;
else delete settings.summarizer;
$('summarizer').addEventListener('change', changeSummarizer);
$('speech').value = Object.hasOwn(SPEECH, settings.speech ?? '') ? settings.speech : 'nano';
$('speechHint').textContent = chosenSpeech().hint;
$('speech').addEventListener('change', changeSpeech);
$('language').value = settings.language in LANGUAGES ? settings.language : '';
$('mode').value = settings.mode === 'verbatim' ? 'verbatim' : 'clean';
$('notes').value = ['nl', 'en'].includes(settings.notes) ? settings.notes : '';
const fill = (id, names, fallback) => {
  $(id).append(...Object.entries(names).map(([value, name]) => new Option(name, value)));
  $(id).value = Object.hasOwn(names, settings[id]) ? settings[id] : fallback;
};
const namesOf = (choices) => Object.fromEntries(Object.entries(choices).map(([key, { name }]) => [key, name]));
const { device: _, ...others } = namesOf(WRITERS); // This computer is added once it is known what it can do.
fill('writer', others, 'mistral');
$('deviceSummary').value = ['on', 'off'].includes(settings.deviceSummary) ? settings.deviceSummary : 'auto';
fill('style', namesOf(STYLES), 'notes');
fill('detail', DETAILS, 'normal');
$('times').checked = settings.times !== false;
$('hideNames').checked = settings.hideNames === true;
$('own').value = settings.own ?? '';
for (const id of ['writer', 'style', 'detail', 'notes', 'times', 'hideNames', 'own']) $(id).addEventListener('change', showSummaryOptions);
showSummaryOptions();

const validMinutes = (value) => Math.min(MAX_LIMIT, Math.max(1, Math.round(value) || 45));
$('limit').value = settings.limit ?? '';
if ($('limit').selectedIndex < 0) $('limit').value = '';
$('limitMinutes').value = validMinutes(settings.limitMinutes);
$('limitMinutes').addEventListener('change', () => ($('limitMinutes').value = validMinutes($('limitMinutes').value)));
$('live').checked = settings.live === true;
$('openFile').checked = settings.openFile === true;
const showOpenFile = () => ($('choose').hidden = $('chooseHere').hidden = !$('openFile').checked);
$('openFile').addEventListener('change', showOpenFile);
showOpenFile();
for (const id of ['limit', 'limitMinutes']) $(id).addEventListener('change', setLimit);
setLimit();

const SETTINGS = ['speech', 'language', 'mode', 'source', 'limit', 'limitMinutes', 'live', 'openFile', 'autoSave', 'deviceSummary', 'summarizer', 'writer', 'style', 'detail', 'notes', 'times', 'hideNames', 'own'];
for (const id of SETTINGS) {
  $(id).addEventListener('change', () =>
    store.saveSettings(Object.fromEntries(SETTINGS.map((name) => [name, $(name).type === 'checkbox' ? $(name).checked : $(name).value]))),
  );
}
$('deviceSummary').addEventListener('change', showWriters);
if (store.wasWriting()) {
  $('deviceSummary').value = 'off';
  $('deviceSummary').dispatchEvent(new Event('change'));
  showError('The browser restarted this page while it wrote a summary, probably because memory ran out. Summaries on this computer are now off. You can turn them on again in Settings.');
}

// What the folded card is set to.
function showRecap() {
  const minutes = chosenLimit() / 60;
  $('recordRecap').textContent = [
    SOURCES[$('source').value]?.short,
    $('language').value ? LANGUAGES[$('language').value] : 'Automatic language',
    $('mode').selectedOptions[0].text,
    minutes ? `Stops after ${minutes} min` : 'No time limit',
  ].filter(Boolean).join(' · ');
}
$('recordSettings').addEventListener('change', showRecap);

// Offers only what this browser can record.
async function showSources() {
  const sources = await recordingSources();
  const showHint = () => {
    const { value } = $('source');
    if (value !== 'mic') $('sourceHint').textContent = SOURCES[value].hint + CALL_ADVICE;
    else if (sources.length === 1) $('sourceHint').textContent = 'This browser can record only the microphone. Edge and Chrome can also record the sound of a call.';
    $('sourceHint').hidden = value === 'mic' && sources.length > 1;
  };
  $('source').replaceChildren(...sources.map((source) => new Option(SOURCES[source].name, source)));
  $('source').value = sources.includes(settings.source) ? settings.source : 'mic';
  $('source').addEventListener('change', showHint);
  showHint();
  showRecap();
}

$('loadModel').addEventListener('click', loadModel);

// Every tab in the settings window has a data-pane, and shows the section with that name plus "Pane".
const settingsTabs = document.querySelectorAll('[data-pane]');
function showPane(name) {
  settingsTabs.forEach((tab) => {
    const chosen = tab.dataset.pane === name;
    tab.setAttribute('aria-pressed', String(chosen));
    $(`${tab.dataset.pane}Pane`).hidden = !chosen;
  });
  $('panes').scrollTop = 0;
}
settingsTabs.forEach((tab) => tab.addEventListener('click', () => showPane(tab.dataset.pane)));
function openSettings(pane) {
  showFolder();
  showPane(pane);
  $('settingsDialog').showModal();
}
$('settingsOpen').addEventListener('click', () => openSettings('general'));
for (const id of ['modelsOpen', 'summarizerOpen']) $(id).addEventListener('click', () => openSettings('models'));

window.addEventListener('beforeunload', (event) => {
  if (recording || busy || writing || unwritten) event.preventDefault();
});

if (DEV) {
  document.title = `Thoth dev: ${document.title.split(': ')[1]}`;
  $('devLabel').hidden = false;
  $('historyHint').textContent = 'Dev version: transcripts and recordings are kept until you close this tab.';
}
navigator.serviceWorker?.register('./sw.js').catch(() => {});
$('autoSaveSetting').hidden = MOBILE;
if (!canPick()) $('autoSave').querySelector('[value=folder]').remove();
$('autoSave').value = MOBILE ? '' : settings.autoSave ?? '';
if ($('autoSave').selectedIndex < 0) $('autoSave').value = '';
loadFolder().catch(() => undefined).then((found) => {
  folder ??= found;
  if (!folder && $('autoSave').value === 'folder') $('autoSave').value = '';
  showFolder();
});
store.tidy();
showRecap();
showSources();
showHistory();
refreshControls();
checkModel();
