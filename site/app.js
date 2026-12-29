import { decode, peaks, recordingSources, SAMPLE_RATE, startRecording, toWav } from './audio.js';
import { joinTurns, mix, placeOf } from './calls.js';
import {
  buildCues, countWords, cueIndexAt, listSpeakers, shortTime, speakerName, timestamp, toMarkdown, toSrt, toText, toVtt,
} from './format.js';
import { assignSpeaker, cleanName, speakerFor, speakersIn } from './speakers.js';
import { liveFeed } from './live.js';
import { mp3Writer, toMp3 } from './mp3.js';
import { askAccess, canPick, deleteFile, fileExists, fileIn, freeName, isAllowed, listFiles, pickFolder, writeFile } from './folder.js';
import { getRecording, loadChoice, loadFolder, saveChoice, putRecording, saveFolder } from './recordings.js';
import * as archive from './archive.js';
import { MOBILE, SAFARI } from './device.js';
import { KINDS, opensAs } from './documents.js';
import { $, download, element, icon, megabytes } from './dom.js';
import { holdsMeetings } from './package.js';
import { labelRequest, readLabels } from './labels.js';
import { attach, chosenMeeting, exportMeetings, importFiles, openLibrary, refreshLibrary, setUpLibrary, showOptions } from './library.js';
import * as meetings from './meetings.js';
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

const player = $('audio');

let worker;
let modelState = 'unknown'; // unknown, absent, stored, loading, ready
let loaded; // What the worker has loaded: { dtype, speakers }
let stored = {}; // Per model { bytes, complete }
let current; // The transcript on screen: { id, source, date, duration, segments, names, elapsed, model }. With `again`, it
// is a second try, which is not saved until it is complete.
let files = []; // The documents of the meeting on screen
let earlier = []; // The segments before each correction, for undoing
let cues = [];
let activeCue = -1;
let audio; // What the player has: { name, duration, peaks, tracks, at, meeting, recording, mp3, making }. An older recording
// has no `tracks`, the samples, until it is transcribed again. `mp3` is there once `making` resolves. `at` is when a
// recording started, and `meeting` the id of the meeting it belongs to.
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
let libraryOpen = false;
const RECENT = 6; // Meetings in the side panel of a computer
let device; // What this computer has for writing summaries; see summaryFits()
let writer; // The worker that does it
let writing; // The summary being written: { id, text, waiting, about }, about the transcript with that id, and
// `waiting` lasts until the model is on this computer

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
  document.querySelectorAll('[data-export], #summarise, #saveRequest').forEach((button) => (button.disabled = !hasText));
  if ($('writer').value === 'device' && (writing || recording || starting)) $('summarise').disabled = true;
  $('loadModel').disabled = $('summariser').disabled = Boolean(writing);
  document.querySelectorAll('#history button, #clearHistory, #sendAll').forEach((button) => (button.disabled = busy || Boolean(live)));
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
  $('library').hidden = !libraryOpen;
  $('libraryOpen').setAttribute('aria-pressed', String(libraryOpen));
  $('empty').hidden = libraryOpen || Boolean(current) || busy || Boolean(recording);
  $('listening').hidden = libraryOpen || Boolean(current) || !recording;
  $('document').hidden = libraryOpen || !current;
  const kind = current && !busy && !live && !recording && !current.segments.length && meetings.get(current.id) && meetings.kindOf(meetings.get(current.id));
  $('noText').hidden = !kind;
  $('noTextGo').hidden = kind !== 'recording';
  $('noTextNote').textContent = kind === 'recording'
    ? 'This recording has no transcript yet.'
    : 'Nothing is recorded yet. Press Record, or drop an audio file here, and it becomes part of this meeting.';
  $('noTextGo').disabled = $('again').disabled || !audio;
  $('again').lastChild.textContent = current && !current.segments.length && !busy ? 'Transcribe' : 'Transcribe again';
  $('savePackage').hidden = !current || !meetings.get(current.id);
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
function askFirst({ title, text, small, yes }) {
  const dialog = $('ask');
  $('askTitle').textContent = title;
  $('askText').textContent = text;
  $('askSmall').textContent = small;
  $('askSmall').hidden = !small;
  $('askYes').textContent = yes;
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
    ? { true: 'Loaded.', false: stored[$('summariser').value]?.complete ? 'Stored, and loads when you ask for a summary.' : `Not downloaded yet. The one-time download is about ${summariser().size}.` }[Boolean(writer) && !writing?.waiting]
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
  if (key === $('summariser').value) dropWriter();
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
    if (current.again && !stopped && current.segments.length) keepPrevious();
    if (current.segments.length) saveCurrent();
    // One side without speech can mean that the wrong microphone or tab was recorded.
    const silent = audio.tracks.call && ['mic', 'call'].find((side) => !current.segments.some((s) => s.track === side));
    const note = silent && `No speech was found ${silent === 'mic' ? 'from the microphone' : 'in the call'}.`;
    const item = current;
    const sound = audio;
    finish(stopped ? 'Stopped.' : current.segments.length ? note : 'No speech was found.');
    if (!stopped && item.segments.length) complete(item, sound); // One that was stopped is not complete.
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
  showSummarisers();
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

function showTitle() {
  const meeting = meetings.get(current?.id);
  $('title').textContent = current ? meetings.titleOf(meeting ?? current) : '';
  $('detailsOpen').hidden = MOBILE || !meeting;
  $('labels').replaceChildren(...[meeting?.category, ...(meeting?.tags ?? []).map(({ name }) => name)].filter(Boolean).map((name) => element('span', name, { className: 'tag' })));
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
  showTitle();
  $('facts').textContent = facts.filter(Boolean).join(' · ');
  $('emptyNote').textContent = current ? '' : note;
}

function showTranscript(item) {
  current = item;
  $('savedNote').hidden = true;
  $('summaryStatus').hidden = true;
  files = [];
  readDocuments();
  earlier = [];
  $('transcript').replaceChildren(...(item?.segments.map(paragraph) ?? []));
  showCues();
  showFacts();
  showNames();
  showHistory();
  showSummary();
}

function saveCurrent() {
  if (current.again) return;
  meetings.save(current).catch(() => showError('This browser could not save the transcript. Download it before you close the page.'));
}

// The transcript that was there before, in case the new one is worse.
function keepPrevious() {
  const { segments, names, model } = current.again;
  if (segments.length) current.previous = { segments, names, model };
  delete current.again;
}

// Shows what the archive has, for a meeting that was changed elsewhere.
async function showAgain(id) {
  const item = await meetings.load(id);
  if (current?.id !== id || busy || live) return;
  if (item) showTranscript(item);
  else {
    closeAudio();
    showTranscript(undefined);
  }
  if (item?.recording !== audio?.recording) closeAudio();
}

async function openMeeting(id, tab = 'text') {
  if (busy || live || recording) {
    showError('Thoth is still working on another meeting. Wait until it is done, or stop it first.');
    return false;
  }
  showError();
  const item = await meetings.load(id);
  if (!item) return false;
  libraryOpen = false;
  closeAudio();
  showTranscript(item);
  showTab(tab);
  $('document').scrollIntoView({ block: 'start' });
  await openRecording(item);
  cleanUp(); // The meeting that was open before may have been waiting for it.
  return true;
}

// The documents are read apart, because a summary needs them at the moment of the click.
async function readDocuments() {
  const id = current?.id;
  const found = id && meetings.get(id)?.documents?.length ? await meetings.documentsOf(id).catch(() => []) : [];
  if (id !== current?.id) return;
  files = found;
  showFiles();
}

function startTranscript(id, source, duration, names = {}) {
  $('savedNote').hidden = true;
  $('summaryStatus').hidden = true;
  libraryOpen = false;
  current = { id, source, date: new Date().toLocaleString(), duration, segments: [], names, model: $('speech').value };
  earlier = [];
  atEnd = true;
  $('transcript').replaceChildren();
  showCues();
  showFacts();
  showNames();
  showSummary();
  readDocuments();
}

async function transcribe(names = {}) {
  showError();
  if (!(await loadModel())) {
    finish('Not transcribed: the speech models are not on this computer.');
    return;
  }
  busy = true;
  job = {};
  const { meeting } = audio;
  const before = meetings.get(meeting)?.words ? await meetings.load(meeting) : undefined;
  startTranscript(meeting, before?.source ?? audio.name, audio.duration, names);
  Object.assign(current, { recording: audio.recording, at: audio.at });
  if (before) {
    current.again = before;
    current.summary = undefined;
  }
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
  if (current?.again) { // Not completed: what was there before is still in the archive.
    showTranscript(current.again);
    note = [note, 'The transcript that was there before is kept.'].filter(Boolean).join(' ');
  } else if (current && !current.segments.length) {
    const { id } = current;
    if (audio && !audio.at && meetings.get(id)?.recording === audio.recording && !meetings.get(id).documents?.length) {
      audio.dropped = true; // An opened file still exists outside Thoth. A recording doesn't, so that one stays.
      meetings.remove([id]);
    } else if (audio?.at) note = [note, 'The recording is kept, so you can try again.'].filter(Boolean).join(' ');
    showTranscript(undefined);
  }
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

$('clear').addEventListener('click', () => {
  showTranscript(undefined);
  cleanUp();
});

// Live transcript

function startLive(name, id) {
  live = { sent: 0, heard: 0, end: 0 };
  job = {};
  dropAudio(); // The player gets this recording when it ends.
  startTranscript(id, name, 0);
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
  if (meetings.get(current.id)) meetings.save(current).catch(() => showError('This browser could not save the correction. Download the transcript before you close the page.'));
  showCues();
  showFacts();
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
async function openAudio(blob, name, { call, sound, at, meeting = plannedOnScreen() } = {}) {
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
  showAudio(name, tracks, { sound, at, meeting });
  transcribe();
}

// A planned meeting that is on screen gets what is recorded or opened next.
const plannedOnScreen = () => (!libraryOpen && meetings.get(current?.id) && meetings.kindOf(meetings.get(current.id)) === 'planned' ? current.id : crypto.randomUUID());

function showAudio(name, tracks, { sound, at, meeting }) {
  const samples = tracks.all ?? mix(tracks.mic, tracks.call);
  dropAudio();
  audio = { name, duration: samples.length / SAMPLE_RATE, peaks: peaks(samples, PEAKS), tracks, at, meeting, recording: crypto.randomUUID() };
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

// Puts the recording in the archive, with its seal, also when there is no transcript yet.
async function keepRecording(item) {
  const { recording: id, mp3, peaks: levels, duration, meeting, name, at } = item;
  if (item.dropped) return;
  try {
    await putRecording({ id, blob: mp3, peaks: levels, seconds: duration });
    item.seal ??= await archive.sealRecording(item, meeting).catch(() => undefined);
    if (item.dropped) {
      await meetings.dropRecordings([id]);
      return;
    }
    const facts = { recording: id, bytes: mp3.size, seal: item.seal, soundRemoved: undefined };
    if (!meetings.get(meeting)) await meetings.save({ id: meeting, source: name, date: new Date().toLocaleString(), at, segments: [] });
    const { words } = meetings.get(meeting);
    await meetings.update(meeting, words ? facts : { ...facts, source: name, duration, ...(at && { at, when: at }) });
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
  audio = { name: item.source, duration: found.seconds, peaks: found.peaks, at: item.at, meeting: item.id, recording: item.recording, mp3: found.blob, seal: item.seal };
  showPlayer(found.blob);
}

// Lets go of the audio in the player. Its recording stays if it has a transcript.
function dropAudio() {
  if (audio) meetings.dropRecordings([audio.recording]).catch(() => {});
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
async function transcribeAgain() {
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
  audio.dropped = false;
  if (audio.mp3 && !meetings.get(audio.meeting)?.recording) await keepRecording(audio); // The meeting can have been deleted.
  transcribe(wasCall && (current.live || !audio.tracks.call) ? {} : { ...current?.names });
}
$('again').addEventListener('click', transcribeAgain);
$('noTextGo').addEventListener('click', transcribeAgain);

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
  const list = [...event.dataTransfer.files];
  const [file] = list;
  if (!file || document.querySelector('dialog[open]')) return;
  // Documents go to the meeting in view, archives are added, and anything else is audio.
  const target = libraryOpen ? chosenMeeting() : current?.id;
  const isSound = /^(audio|video)\//.test(file.type) || /\.(mp3|m4a|wav|ogg|opus|flac|aac|webm|mp4|mov|mkv)$/i.test(file.name);
  if (/\.(zip|thoth)$/i.test(file.name)) importFiles(list);
  else if (!isSound && !MOBILE && meetings.get(target)) attach(target, list);
  else if (!isSound && (opensAs(file.name) || /\.(docx?|pptx?|xlsx?|odt)$/i.test(file.name))) showError('Open a meeting first, or choose one under Recordings, and drop its documents there.');
  else if (!$('choose').disabled) openAudio(file, file.name);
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
  const meeting = plannedOnScreen();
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
    if (recording.tapped && $('live').checked) startLive(`${source === 'mic' ? 'Recording' : 'Call'} ${new Date().toLocaleString()}`, meeting);
    else if ($('live').checked) showError('This browser could not show the text while recording. The recording is transcribed when it ends.');
  } catch (error) {
    sound?.cancel();
    showError(error.message);
    return;
  } finally {
    starting = false;
    refreshControls();
  }
  libraryOpen = false;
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
    showAudio(name, tracks, { sound, at, meeting });
    finishLive(name, tracks);
  } else {
    if (live) dropWorker(); // It may still be writing parts.
    dropLive();
    if (!worker) await checkModel();
    openAudio(mic, name, { call, sound, at, meeting });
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
  md: () => toMarkdown({ ...current, title: meetings.get(current.id)?.title }),
  txt: () => toText(current.segments, current.names),
  srt: () => toSrt(cues, current.names),
  vtt: () => toVtt(cues, current.names),
};
const fileName = (item) => (meetings.titleOf(meetings.get(item.id) ?? item)).replace(/\.[^. ]{1,5}$/, '').replace(/[^\p{L}\p{N}]+/gu, '-');

$('saveRecording').addEventListener('click', () => {
  $('downloads').open = false;
  download(audio.mp3, `${fileName(current)}.mp3`);
});
$('savePackage').addEventListener('click', () => {
  $('downloads').open = false;
  exportMeetings([current.id]);
});

document.querySelectorAll('[data-export]').forEach((button) => {
  button.addEventListener('click', () => {
    const type = button.dataset.export;
    $('downloads').open = false;
    download(exporters[type](), `${fileName(current)}.${type}`);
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

// What happens once a transcript is complete.
async function complete(item, sound) {
  unwritten++;
  try {
    await sound.making;
    if (archive.options.labels && !MOBILE) await archive.label(item.id);
    const where = $('autoSave').value;
    if (where === 'folder') await saveToFolder([item.id]);
    else if (where === 'downloads') await saveToDownloads(item.id);
  } catch (error) {
    showError(`The meeting could not be saved as a file: ${error.message} It is still in Thoth.`);
  } finally {
    unwritten--;
  }
}

// The page can't see whether a download arrived, or was refused. So the meeting stays in the archive.
async function saveToDownloads(id) {
  const before = meetings.get(id);
  const { blob, name } = await archive.pack([id]);
  download(blob, name);
  await archive.markCopied([before]);
  noteSaved(id, `Sent to Downloads as “${name}”. Names and corrections you add now are not in that file.`);
}

function noteSaved(id, text) {
  if (current?.id !== id) return;
  $('savedNote').textContent = text;
  $('savedNote').hidden = false;
}

// One job after the other, because two can be about the same file.
function queue(job) {
  unwritten++;
  saving = saving.then(job).finally(() => unwritten--);
  return saving;
}

async function saveToFolder(ids) {
  for (const id of ids) {
    await queue(async () => {
      if (!meetings.get(id)) return;
      try {
        if (!folder || !(await isAllowed(folder))) throw new DOMException('', 'NotAllowedError');
        const { changed } = meetings.get(id);
        const { blob, name } = await archive.pack([id]);
        const free = `${await freeName(folder, name.replace(/\.zip$/, ''), ['.zip'])}.zip`;
        await writeFile(folder, free, blob);
        await remember([await fileIn(folder, free)]);
        await meetings.update(id, { saved: { name: free, at: Math.max(changed, 1) }, unsaved: undefined, changed });
        noteSaved(id, `Saved in the folder “${folder.name}” as “${free}”. Your changes go into that file too.${$('keepSaved').checked ? '' : ' When you open another meeting, this one goes out of Thoth.'}`);
      } catch (error) {
        await meetings.update(id, { unsaved: true });
        if (error.name !== 'NotAllowedError') showError(`The meeting could not be saved in “${folder?.name}”: ${error.message} It is still in Thoth.`);
      }
    });
  }
  await showFolder();
}

// A file in the folder follows the changes in Thoth, if it is still there. Waits until the user pauses.
const following = new Map();
function follow(ids) {
  for (const id of ids) {
    const { saved, changed } = meetings.get(id) ?? {};
    if (!saved || saved.at >= changed || following.has(id)) continue;
    unwritten++;
    following.set(id, setTimeout(() => {
      following.delete(id);
      unwritten--;
      queue(() => rewrite(id));
    }, 3000));
  }
}

async function rewrite(id) {
  const { saved, changed } = meetings.get(id) ?? {};
  if (!saved || !folder) return;
  try {
    if (!(await isAllowed(folder)) || !(await fileExists(folder, saved.name))) return;
    const { blob } = await archive.pack([id]);
    await writeFile(folder, saved.name, blob);
    await remember([await fileIn(folder, saved.name)]);
    await meetings.update(id, { saved: { ...saved, at: changed }, changed: meetings.get(id).changed });
  } catch (error) {
    showError(`The change could not be saved in “${folder.name}”: ${error.message} It is saved in Thoth.`);
  }
}

// Only a file that Thoth made, and only if the user asked for it.
async function removeFile({ saved }) {
  if (!archive.options.files || !saved || !folder || !(await isAllowed(folder).catch(() => false))) return;
  await deleteFile(folder, saved.name).catch(() => showError(`“${saved.name}” could not be removed from the folder “${folder.name}”.`));
}

// Reading the folder back. Thoth remembers which files it has seen, in the same database as the meetings. So after that is
// wiped, every file counts as new, while a meeting that was deleted on purpose doesn't come back by itself.
let newFiles = []; // Files in the folder that are new or changed

const markOf = (file) => `${file.size} ${file.lastModified}`;
let remembering = Promise.resolve();
function remember(list) {
  remembering = remembering.catch(() => {}).then(async () => {
    const seen = (await loadChoice('seen')) ?? {};
    for (const file of list) seen[file.name] = markOf(file);
    await saveChoice('seen', seen);
  });
  return remembering;
}

async function lookInFolder({ everything = false } = {}) {
  // Without a copy in Thoth, all meetings are only in the folder, and that is how the user wants it.
  if (MOBILE || !folder || $('autoSave').value !== 'folder' || (!everything && !archive.options.keepSaved) || !(await isAllowed(folder).catch(() => false))) return;
  try {
    const seen = (await loadChoice('seen')) ?? {};
    const known = new Set(meetings.all().map(({ saved }) => saved?.name));
    const list = [];
    const fine = [];
    for (const { name, file } of await listFiles(folder)) {
      if (!everything && (seen[name] === markOf(file) || (!(name in seen) && known.has(name)))) continue;
      if (/\.zip$/i.test(name) && !(await holdsMeetings(file))) fine.push(file);
      else list.push(file);
    }
    if (fine.length) await remember(fine); // Something else that happens to be there
    newFiles = list;
  } catch (error) {
    showError(`Thoth could not read the folder “${folder.name}”: ${error.message}`);
  }
  $('foundNote').hidden = newFiles.length === 0;
  $('foundNoteText').textContent = `In “${folder.name}”, ${newFiles.length === 1 ? '1 file with meetings is' : `${newFiles.length} files with meetings are`} new to Thoth or changed.`;
}

async function readWaiting() {
  const list = newFiles;
  newFiles = [];
  $('foundNote').hidden = true;
  if (!list.length) return;
  toggleLibrary(true);
  await importFiles(list, async (id, { file, alone, meeting: { changed: at } }) => {
    const { changed } = meetings.get(id);
    // From now on, changes in Thoth go into that file. Not into one with more meetings or a password, because writing
    // this meeting there would lose the others or the password.
    await meetings.update(id, { ...(alone ? { saved: { name: file, at }, unsaved: undefined } : { copied: at }), changed });
  });
  await remember(list);
  showFolder();
}
$('foundAdd').addEventListener('click', readWaiting);
$('foundSkip').addEventListener('click', async () => {
  await remember(newFiles);
  newFiles = [];
  $('foundNote').hidden = true;
});
$('folderRead').addEventListener('click', async () => {
  showError();
  if (!(await askAccess(folder))) return;
  if (!archive.options.keepSaved) {
    await archive.setOptions({ keepSaved: true });
    $('keepSaved').checked = true;
  }
  await lookInFolder({ everything: true });
  $('settingsDialog').close();
  if (newFiles.length) readWaiting();
  else showError(`There are no files with meetings in “${folder.name}”.`);
});

const unsaved = () => meetings.all().filter((meeting) => meeting.unsaved).map(({ id }) => id);
const notInFolder = () => meetings.all().filter((meeting) => !meeting.saved && meetings.kindOf(meeting) !== 'planned').map(({ id }) => id);

async function showFolder() {
  const where = $('autoSave').value;
  const count = notInFolder().length;
  $('folderRow').hidden = $('keepSavedRow').hidden = where !== 'folder' || !folder;
  $('folderMove').hidden = count === 0;
  $('folderMove').textContent = count === 1 ? 'Save the meeting that isn’t there yet' : `Save the ${count} meetings that aren’t there yet`;
  $('autoSaveHint').textContent = {
    '': 'Every new meeting can be saved as a file when its transcript is done: one ZIP with the transcript, the summary, the audio and the documents.',
    downloads: 'Every new meeting is downloaded as one ZIP file when its transcript is done. It also stays in Thoth.',
    folder: `Every new meeting is saved in “${folder?.name}” as one ZIP file when its transcript is done. That file follows the changes you make in Thoth, and Thoth can rebuild its archive from the folder.`,
  }[where] + (canPick() ? '' : ' Only Edge and Chrome can save to a folder you choose.')
    + (where ? ' If that folder is synchronised, for example with OneDrive or iCloud, the files leave this computer.' : '');
  const waiting = unsaved().length;
  const allowed = folder && (await isAllowed(folder).catch(() => false));
  $('folderNote').hidden = $('autoSave').value !== 'folder' || !folder || (allowed && !waiting);
  $('folderNoteText').textContent = allowed
    ? `Not saved in “${folder?.name}” yet: ${waiting === 1 ? '1 meeting' : `${waiting} meetings`}.`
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
  await saveFolder(folder).catch(() => {}); // Then it lasts until the page closes.
  for (const { id, saved, changed } of meetings.all()) if (saved) await meetings.update(id, { saved: undefined, changed }); // That was in the other folder.
  await saveChoice('seen', {}).catch(() => {});
  await showFolder();
  await saveToFolder(unsaved());
  await lookInFolder();
}

$('autoSave').addEventListener('change', async () => {
  if ($('autoSave').value === 'folder' && !folder) await changeFolder();
  if ($('autoSave').value === 'folder' && !folder) {
    $('autoSave').value = '';
    $('autoSave').dispatchEvent(new Event('change'));
    return;
  }
  showFolder();
  lookInFolder();
});
$('folderChange').addEventListener('click', changeFolder);
$('keepSaved').addEventListener('change', () => archive.setOptions({ keepSaved: $('keepSaved').checked }));
$('folderMove').addEventListener('click', async () => {
  if (await askAccess(folder)) saveToFolder(notInFolder());
});
$('folderRetry').addEventListener('click', async () => {
  showError();
  if (await askAccess(folder)) {
    await saveToFolder(unsaved());
    await lookInFolder();
  }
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
    documents: files.filter(({ use, text }) => use && text),
  });

function showFiles() {
  const readable = files.filter(({ text }) => text);
  $('summaryDocuments').hidden = readable.length === 0;
  $('summaryFiles').replaceChildren(...readable.map((file) => {
    const label = element('label', '', { className: 'check' });
    const box = element('input', '', { type: 'checkbox', className: 'switch', checked: file.use });
    box.onchange = () => {
      file.use = box.checked;
      meetings.putDocument(file);
    };
    label.append(box, `${file.name} (${KINDS[file.kind].toLowerCase()})`);
    return label;
  }));
  $('summaryFilesHint').textContent = $('writer').value === 'external'
    ? 'Their text goes along with the transcript, also with any names in it.'
    : 'A template decides the headings, and the summary follows the order of an agenda.';
}

const TYPE_THIS = '“Follow the instructions in this file.”';

function saveRequest() {
  download(buildRequest(), `${$('hideNames').checked ? 'Meeting' : fileName(current)}-to-summarise.md`);
}

function showSummaryOptions() {
  const onDevice = $('writer').value === 'device';
  const external = $('writer').value === 'external';
  $('summaryOptions').hidden = !onDevice && !external;
  $('externalWarning').hidden = !external;
  $('timesLabel').hidden = $('style').value === 'email';
  $('summariserOpen').hidden = !onDevice;
  $('hideNamesLabel').hidden = onDevice; // Nothing leaves this computer.
  $('hideNamesHint').hidden = onDevice || !$('hideNames').checked;
  $('saveRequest').hidden = onDevice;
  $('summarise').textContent = onDevice ? 'Write the summary' : 'Copy instructions and transcript';
  $('summaryHint').textContent = onDevice
    ? `${summariser().name} writes it on this computer, and the transcript stays here. It is a small model: check decisions, names and dates.`
    : `Paste the copied text into the service of your choice, or upload the file there and type: ${TYPE_THIS} Thoth sends nothing itself.`;
  $('summaryStatus').hidden = true;
  showFiles();
  refreshControls();
}

const summariser = () => SUMMARIES[$('summariser').value];
const fits = (model = summariser()) => (device ? summaryFits(model, device) : 'no');

// Without a choice by the user, this is the first model that fits.
function showSummarisers() {
  const keys = Object.keys(SUMMARIES);
  for (const option of $('summariser').options) option.disabled = fits(SUMMARIES[option.value]) === 'no';
  if (fits() === 'no' || !settings.summariser) {
    $('summariser').value = keys.find((key) => fits(SUMMARIES[key]) === 'yes') ?? keys.find((key) => fits(SUMMARIES[key]) === 'maybe') ?? keys[0];
  }
  $('summariserHint').textContent = summariser().hint;
}

// Another model needs another worker, which frees the memory of the one before.
function changeSummariser() {
  settings.summariser = $('summariser').value;
  dropWriter();
  showSummarisers();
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
    $('writer').value = chosen === 'device' ? '' : chosen;
    dropWriter();
  }
  $('deviceSummary').disabled = fits() === 'no';
  $('deviceState').textContent = {
    no: 'This computer or browser can\u2019t run the summary model, so a summary needs an external AI service.',
    maybe: `This computer reports less than ${summariser().memory} GB of memory, so “Automatic” leaves it off. You can try it with “On”, with other apps closed.`,
    yes: canWrite() ? `This computer can do it. ${summariser().name} writes the summaries. You can choose another model under Models.` : 'This computer can do it.',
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
  const fresh = own && !writing.labels; // While it chooses a title and tags, the summary is there already.
  const text = fresh && writing.text ? writing.text : current?.summary?.text;
  $('summaryWork').hidden = !own;
  $('summaryResult').hidden = !text;
  $('summaryCopy').disabled = $('summarySave').disabled = fresh;
  const { by, date, cut, seconds } = current?.summary ?? {};
  $('summaryBy').textContent = fresh ? '' : `Written on this computer by ${by}${seconds ? ` in ${shortTime(seconds)} min` : ''}, ${date}.${cut ? ' It stopped early.' : ''}`;
  $('summaryText').replaceChildren(...markdownElements(text ?? ''));
}

async function keepSummary({ id, text, started, labels }, cut) {
  if (labels || !text.trim()) return;
  // The user can have opened another transcript in the meantime.
  const item = current?.id === id ? current : await meetings.load(id);
  if (!item) return;
  item.summary = { text: text.trim(), by: summariser().name, date: new Date().toLocaleString(), cut, seconds: started && (performance.now() - started) / 1000 };
  if (meetings.get(id)) await meetings.save(item).catch(() => showError('This browser could not save the summary. Download it before you close the page.'));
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
    if (!writing.labels) step(done < 1 ? 'Reading the transcript…' : 'Writing the summary…', done < 1 ? done : undefined);
  },
  text({ text }) {
    writing.text += text;
    if (writing.drawing || writing.labels) return;
    writing.drawing = true;
    requestAnimationFrame(() => {
      if (!writing) return;
      writing.drawing = false;
      showSummary();
    });
  },
  async done({ stopped, cut }) {
    const { id, text, labels } = writing;
    if (labels) {
      const found = !stopped && readLabels(text, archive.options.categories);
      if (found) await archive.applyLabels(id, found, {}, 'model');
      endWriting();
      return;
    }
    await keepSummary(writing, stopped || cut);
    if (!writing) return;
    if (stopped || cut || !archive.options.labels || !meetings.get(id)) {
      endWriting();
      return;
    }
    // The model is loaded now, and the summary is short, so a title and better tags take little time.
    const { categories } = archive.options;
    writing = { id, text: '', labels: true };
    step('Choosing a title, a category and tags…');
    showSummary();
    writer.postMessage({ type: 'write', model: $('summariser').value, request: labelRequest(text, categories, $('notes').value || meetings.get(id).language), mayDownload: false });
  },
  tooLong() {
    endWriting();
    showError('This meeting is too long to summarise on this computer. A larger model at an external AI service may manage it, but then the transcript leaves this computer.');
  },
  // Part of the stored model is gone, for example because the browser made room. Starting again asks the user.
  async missing() {
    dropWriter();
    await refreshStorage();
    writeSummary();
  },
  error({ text }) {
    const { waiting, labels } = writing;
    keepSummary(writing, true);
    dropWriter();
    refreshStorage();
    if (labels) return; // The summary is there, and that is what the user asked for.
    showError(waiting
      ? `The summary model could not be downloaded: ${text}. What is already here is kept, so you can try again.`
      : `The summary could not be written on this computer: ${text}. Close other apps and try again, or choose another model under Models in Settings.`);
  },
};

async function writeSummary() {
  showError();
  if (writing) return;
  const model = $('summariser').value;
  const mayDownload = !stored[model]?.complete;
  if (mayDownload) {
    const { quota, usage } = (await navigator.storage?.estimate?.().catch(() => undefined)) ?? {};
    const needed = Object.values(summariser().files).reduce((sum, size) => sum + size, 0) - (stored[model]?.bytes ?? 0);
    if (quota - usage < needed) {
      showError(`There is not enough free space in this browser for the summary model: it needs ${megabytes(needed)}.`);
      return;
    }
    if (!(await askToDownload(
      `Download ${summariser().name}?`,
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
  writing = { id: current.id, text: '', waiting: true };
  step('Starting the summary model…');
  writer.postMessage({ type: 'write', model, request: buildRequest(), mayDownload });
  showSummary();
  refreshControls();
  updateWakeLock();
  $('summaryWork').scrollIntoView({ block: 'nearest' });
}

$('summaryStop').addEventListener('click', () => {
  if (writing.text || writing.labels) {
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
$('summarySave').addEventListener('click', () => download(`${current.summary.text}\n`, `${fileName(current)}-summary.md`));
window.addEventListener('pagehide', () => store.setWriting(false)); // Doesn't happen when the browser ends the page.

$('saveRequest').addEventListener('click', saveRequest);
$('summarise').addEventListener('click', async () => {
  if ($('writer').value === 'device') {
    writeSummary();
    return;
  }
  showError();
  try {
    await navigator.clipboard.writeText(buildRequest());
  } catch {
    showError('The browser did not allow copying. Use “Download as a file” instead.');
    return;
  }
  $('summaryStatus').textContent = `Copied. Paste it with ${/Mac/.test(navigator.platform) ? '⌘V' : 'Ctrl+V'}. If it becomes an attachment, also type: ${TYPE_THIS}`;
  $('summaryStatus').hidden = false;
});

// History

function showHistory() {
  const items = meetings.all().filter((meeting) => MOBILE || meetings.kindOf(meeting) !== 'planned');
  $('historyPanel').hidden = items.length === 0;
  $('libraryOpen').hidden = MOBILE;
  $('clearHistory').hidden = !MOBILE;
  $('sendAll').hidden = !MOBILE;
  $('libraryCount').textContent = meetings.all().length || '';
  $('history').replaceChildren(
    ...items.slice(0, MOBILE ? undefined : RECENT).map((item) => {
      const row = element('li', '');
      const title = meetings.titleOf(item);
      const open = element('button', title, { type: 'button', className: 'open' });
      const when = new Date(meetings.timeOf(item)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
      open.append(element('span', [when, shortTime(item.duration ?? 0), !item.words && 'not transcribed'].filter(Boolean).join(' · '), { className: 'muted' }));
      if (item.id === current?.id) open.setAttribute('aria-current', 'true');
      open.onclick = () => openMeeting(item.id);
      row.append(open);
      if (MOBILE) {
        const remove = element('button', '', { type: 'button', className: 'quiet', title: 'Delete', ariaLabel: `Delete ${title}` });
        remove.append(icon('bin'));
        remove.onclick = () => meetings.remove([item.id]);
        row.append(remove);
      }
      return row;
    }),
  );
  refreshControls();
}

// Something in the archive changed, here or in another tab.
function onArchive(ids) {
  showHistory();
  refreshLibrary(ids);
  if (current && ids.includes(current.id)) {
    const meeting = meetings.get(current.id);
    const gone = !meeting && !busy && !live && !writing && !current.again;
    if (gone || (meeting && (Boolean(meeting.anonymised) !== Boolean(current.anonymised)))) showAgain(current.id);
    else {
      if (meeting && !meeting.recording && audio?.recording === current.recording && meeting.soundRemoved) closeAudio();
      showTitle();
      readDocuments();
    }
  }
  follow(ids);
}

const isBusyWith = (id) => (current?.id === id && (busy || Boolean(live))) || writing?.id === id || (audio?.meeting === id && busy);

async function cleanUp() {
  if (MOBILE) return;
  const text = await archive.cleanUp((id) => id === current?.id || isBusyWith(id), removeFile).catch((error) => {
    showError(`Cleaning up did not work: ${error.message}`);
  });
  if (!text) return;
  $('cleanNoteText').textContent = `Automatic clean-up: ${text}.`;
  $('cleanNote').hidden = false;
}
$('cleanNoteClose').addEventListener('click', () => ($('cleanNote').hidden = true));

function toggleLibrary(open, id) {
  libraryOpen = open;
  refreshControls();
  if (open) openLibrary(id);
}
$('libraryOpen').addEventListener('click', () => toggleLibrary(!libraryOpen));
$('detailsOpen').addEventListener('click', () => toggleLibrary(true, current.id));
$('sendAll').addEventListener('click', () => exportMeetings(meetings.all().map(({ id }) => id)));

setUpLibrary({
  mobile: MOBILE,
  safari: SAFARI,
  canPick: canPick(),
  showError,
  note(text) {
    $('importNote').textContent = text;
    $('importNote').hidden = !text;
  },
  // Straight to the folder if there is one, and otherwise as a file.
  async copy(asFile) {
    if ($('autoSave').value === 'folder' && folder && (await askAccess(folder))) {
      for (const { id, saved } of archive.withoutCopy()) {
        if (saved && (await fileExists(folder, saved.name))) await queue(() => rewrite(id));
        else await saveToFolder([id]);
      }
    } else asFile();
  },
  ask: askFirst,
  open: openMeeting,
  isBusyWith,
  cleanUp,
  documentsChanged: (id) => id === current?.id && readDocuments(),
  async record(id) {
    if (await openMeeting(id)) $('record').click();
  },
  async transcribe(id) {
    if (await openMeeting(id)) $('again').click();
  },
});

// The player must not show the audio of another transcript than the one on screen.
function closeAudio() {
  if (recording) return;
  dropAudio();
  player.pause();
  player.removeAttribute('src');
  player.load();
  $('player').hidden = true;
}

$('clearHistory').addEventListener('click', async () => {
  const ids = meetings.all().map(({ id }) => id);
  if (await askFirst({ title: 'Delete everything?', text: 'All transcripts and recordings are removed from this browser. This can’t be undone.', small: '', yes: 'Delete all' })) meetings.remove(ids);
});

// Settings and start

$('language').append(...Object.entries(LANGUAGES).map(([code, name]) => new Option(name, code)));
const settings = store.loadSettings();
settings.summariser ??= settings.summarizer; // Its name in settings saved before 30 December 2026
$('speech').append(...Object.entries(SPEECH).map(([key, { label }]) => new Option(label, key)));
$('summariser').append(...Object.entries(SUMMARIES).map(([key, { name, label }]) => new Option(`${name}: ${label}`, key)));
if (Object.hasOwn(SUMMARIES, settings.summariser ?? '')) $('summariser').value = settings.summariser;
else delete settings.summariser;
$('summariser').addEventListener('change', changeSummariser);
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
fill('writer', others, '');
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

const SETTINGS = ['speech', 'language', 'mode', 'source', 'limit', 'limitMinutes', 'live', 'openFile', 'autoSave', 'deviceSummary', 'summariser', 'writer', 'style', 'detail', 'notes', 'times', 'hideNames', 'own'];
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
  if (!MOBILE) showOptions();
  showPane(pane);
  $('settingsDialog').showModal();
}
$('settingsOpen').addEventListener('click', () => openSettings('general'));
for (const id of ['modelsOpen', 'summariserOpen']) $(id).addEventListener('click', () => openSettings('models'));

window.addEventListener('beforeunload', (event) => {
  if (recording || busy || writing || unwritten) event.preventDefault();
});

if (DEV) {
  document.title = `Thoth dev: ${document.title.split(': ')[1]}`;
  $('devLabel').hidden = false;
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
showRecap();
showSources();
$('archiveTab').hidden = MOBILE;
$('historyHint').textContent = MOBILE ? 'The last 20 are kept in this browser, with their recordings.' : '';
$('historyHint').hidden = !MOBILE;
refreshControls();
checkModel();

(async () => {
  await archive.loadOptions();
  $('keepSaved').checked = archive.options.keepSaved;
  await meetings.openMeetings(onArchive);
  if (meetings.problem()) showError(`Thoth can’t reach its archive in this browser, so nothing is kept: ${meetings.problem().message}`);
  showHistory();
  folder ??= await loadFolder().catch(() => undefined);
  showFolder();
  await cleanUp();
  await lookInFolder();
  setInterval(cleanUp, 15 * 60 * 1000);
})();
