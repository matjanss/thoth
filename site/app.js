import { noteContact, closeReceipt, headline, noteTaken, receiptText, startWatching } from './receipt.js';
import { decode, peaks, recordingSources, SAMPLE_RATE, startRecording, toWav } from './audio.js';
import { joinTurns, mix, placeOf } from './calls.js';
import {
  buildCues, countWords, cueIndexAt, listSpeakers, shortTime, speakerName, timestamp, toMarkdown, toSrt, toText, toVtt,
  mainLanguage, noSpaces, quietBase,
} from './format.js';
import { assignSpeaker, cleanName, speakerFor, speakersIn } from './speakers.js';
import { liveFeed } from './live.js';
import { mp3Writer, toMp3 } from './mp3.js';
import { askAccess, canPick, isAllowed, pickFolder } from './folder.js';
import { copyExists, freeCopyName, isWhole, listCopies, matchCopies, readCopy, removeCopy, removeCopyKey, writeCopy, writeCopyKey } from './copies.js';
import { openCopies, storedKeys } from './vault-door.js';
import * as vault from './vault.js';
import { cutOff, deletePieces, getRecording, loadChoice, loadFolder, saveChoice, putPiece, putRecording, saveFolder } from './recordings.js';
import * as archive from './archive.js';
import { home, isHomeName } from './home.js';
import { door } from './home-door.js';
import { HANDHELD, IPHONE, MOBILE, SAFARI, TABLET } from './device.js';
import { KINDS, opensAs } from './documents.js';
import { $, download, element, icon, megabytes } from './dom.js';
import { holdsMeetings, isPackageName } from './package.js';
import { labelRequest, readLabels } from './labels.js';
import { askNames, attach, exportMeetings, importBatch, importFiles, labelsOf, lengthOf, listedMeetings, moment, offerFolderPlan, openLibrary, prepareMeeting, refreshLibrary, removeMeetings, removeSound, setUpLibrary, showDetails, showOptions } from './library.js';
import * as meetings from './meetings.js';
import { chooseFor, filesOfDrop, filesOfInput, offerDelete, setUpOriginals } from './originals.js';
import { markdownElements } from './markdown.js';
import { SPEAKERS, SPEECH, SUMMARIES, summaryFits } from './models.js';
import { offerPlace, setUpStorage, showPlace, showStorage, tellDamaged } from './storage.js';
import * as store from './store.js';
import { DEV } from './edition.js';
import { decimals, english, INTERFACES, LOCALE, t } from './i18n.js';
import { addToList, correctSegments, lessonFrom, readList, reword } from './words.js';
import { lengthText, momentsOf, momentText, turnsBefore } from './moments.js';
import { agendaOf } from './agenda.js';
import { askElsewhere, askRequest, findTimes } from './ask.js';
import { askAllRequest, findPassages, findSources, hideEverywhere, newestSummaries, passagesOf, readWords, searchRequest, wordsOfQuestion } from './ask-all.js';
import { changeRequest, cleanChange, IDEAS } from './change.js';
import { closeDesk, followMeeting, openDesk, pauseDesk } from './desk.js';
import { fillIn, linesOf } from './notes.js';
import { PHRASES, playBingo, priceOf, readPhrases, UNITS } from './extras.js';
import { cleanHaiku, cookies, DIRECTNESS, haikuRequest, readSaid, saidRequest, saidTable, syllables } from './fun.js';
import { PAUSE, silenceMeter, WARN } from './quiet.js';
import { canFloat, openFloating } from './floating.js';
import { dateText, measured, openMinutes, WORDS } from './minutes.js';
import { countText, isEmpty } from './batches.js';
import { isPicture, photosOf, photoType, readPhoto, readTime } from './photos.js';
import { hiderFor, summaryRequest, WRITERS } from './summary.js';
import { chosenKind, chosenLevel, setUpKinds, showChoices, showSummarySettings } from './kinds.js';
import { summaryBlocks, summarySheets, transcriptBlocks, transcriptSheets } from './exports.js';
import { toMm, toOpml } from './map-files.js';
import { canDraw, drawMap, mapPicture, mapPoints } from './mindmap.js';
import { toOds, toOdt } from './opendocument.js';
import { readBrief, showBrief } from './open-points.js';
import { keepTicks, parkedIn } from './parked.js';
import { namesLeft } from './privacy.js';
import { openGuard, startWorker } from './trusted.js';

startWatching();

const LANGUAGES = {
  '': t('Automatic'), en: t('English'), nl: t('Dutch'), ar: t('Arabic'), zh: t('Chinese (Mandarin)'), fr: t('French'),
  de: t('German'), el: t('Greek'), it: t('Italian'), ja: t('Japanese'), ko: t('Korean'), pl: t('Polish'), pt: t('Portuguese'),
  es: t('Spanish'), vi: t('Vietnamese'),
};
const SOURCES = {
  mic: { name: t('Microphone'), short: t('Microphone') },
  tab: {
    name: t('Microphone and a browser tab'),
    short: t('Microphone and tab'),
    hint: t('For Teams or Webex in this browser. After you press Record, pick the meeting’s tab and make sure that sharing its audio is on.'),
  },
  system: {
    name: t('Microphone and all computer sound'),
    short: t('Microphone and computer sound'),
    hint: t('For the Teams or Webex app. After you press Record, pick your entire screen and switch on sharing the system audio. Other sounds on this computer are recorded too.'),
  },
};
const CALL_ADVICE = t(' Only the sound is recorded, not the picture. Tell the others that you record, and use headphones if you can.');
const LIMIT_WARNING = 60; // Seconds before the time limit that Thoth warns
const MISSING = 2; // Seconds of sound that may be missing from the live transcript
const MAX_LIMIT = 600; // Minutes
const BEHIND = 45; // Seconds the live text may lag before Thoth says so
const QUIET_CALL = 10; // Seconds without sound from the call before Thoth says so
const SAMPLE = 'sample.mp3'; // Comes with the page. Source and licence: docs/development.md
const COLOURS = 8; // Speaker colours in style.css
const HOLD = 400; // Milliseconds after which a press counts as holding the button
const BACK = 5; // Seconds before a mark at which the player starts
const PEAKS = 2000; // Kept with a recording for the waveform, which never has more bars
const MARKED = '#f5b942';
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
let session; // What happens during the recording: { marks, offRecord, off }, where `off` is when it went off the record
let floating; // The small recorder that stays on top
let live; // Writing during a recording: { feed, sent, heard }, until the speakers are labelled
let busy = false;
let starting = false; // Between the click on Record and the microphone's answer
let job; // Timing of the running transcription
let partial; // The paragraph being written
let atEnd = true; // Whether the transcript is scrolled to its end
let wakeLock;
let folder; // Where the copies go, if the user picked a folder
let saving = Promise.resolve(); // Files are written one after the other.
let unwritten = 0; // How many of those jobs are not finished
let libraryOpen = false;
let tab = 'text'; // The view of a meeting that the user chose
let choosing = false; // Whether the user is choosing a new summary, although there is one
const RECENT = 6; // Meetings in the side panel of a computer
let device; // What this computer has for writing summaries; see summaryFits()
let writer; // The worker that does it
let writing; // The summary being written: { id, text, waiting }, about the transcript with that id. `waiting` lasts until
// the model is on this computer. With `question` it is an answer, with `labels` a title and tags, with `change` another
// version of the summary, and with `all` an answer about all meetings, which has no `id`.

function showError(text = '') {
  $('error').textContent = text;
  $('error').hidden = !text;
}

function refreshControls() {
  const supported = modelState !== 'unsupported';
  const locked = busy || starting || !supported;
  const cannotRecord = MOBILE ? busy || starting : locked; // A phone records without the speech models.
  const hasText = !busy && !live && Boolean(current?.segments.length);
  $('record').disabled = cannotRecord;
  for (const id of ['choose', 'sample', 'again', 'language', 'mode', 'source', 'live']) $(id).disabled = locked || Boolean(recording);
  $('speech').disabled = locked || Boolean(recording) || Boolean(live); // Free while loading, to go back from a long download.
  $('limit').disabled = $('limitMinutes').disabled = cannotRecord; // Not while recording, because a meeting can run late.
  $('folderMove').disabled = busy || Boolean(recording) || Boolean(live) || Boolean(writing);
  $('fullVersion').disabled = $('interface').disabled = busy || starting || Boolean(recording) || Boolean(live) || Boolean(writing);
  $('settingsLocked').hidden = !$('speech').disabled || !supported;
  document.querySelectorAll('#summarise, #saveRequest').forEach((button) => (button.disabled = !hasText));
  if ($('writer').value === 'device' && (writing || recording || starting)) $('summarise').disabled = true;
  $('askGo').disabled = !hasText || Boolean(writing) || Boolean(recording) || starting;
  $('changeGo').disabled = !hasText || Boolean(writing) || Boolean(recording) || starting;
  $('askAllGo').disabled = Boolean(writing) || isRunning() || !askable().length;
  $('desk').hidden = MOBILE || !recording;
  $('loadModel').disabled = $('summariser').disabled = Boolean(writing);
  document.querySelectorAll('#history button, #clearHistory, #sendAll').forEach((button) => (button.disabled = busy || Boolean(live)));
  document.querySelectorAll('#transcript :is(.edit, .remove, input)').forEach((node) => (node.disabled = busy || Boolean(live)));
  document.querySelectorAll('#transcript .who').forEach((button) => (button.disabled = busy || Boolean(live)));
  document.querySelectorAll('.listen').forEach((button) => (button.disabled = busy || Boolean(live) || !audio));
  $('saveRecording').hidden = !audio?.mp3 || audio.recording !== current?.recording;
  $('saveFirst').hidden = !current?.original;
  $('markHere').hidden = !hasText || !audio;
  $('speakers').hidden = !hasText;
  $('working').hidden = !busy;
  $('chooseHere').disabled = $('choose').disabled;
  $('library').hidden = !libraryOpen;
  if (libraryOpen) $('libraryOpen').setAttribute('aria-current', 'page');
  else $('libraryOpen').removeAttribute('aria-current');
  $('showWork').hidden = !libraryOpen || !current;
  $('ongoing').hidden = !libraryOpen || !recording;
  $('record').hidden = Boolean(recording); // Stopping is in the bar at the bottom, which is always in view.
  $('setup').hidden = modelState !== 'absent';
  $('empty').hidden = MOBILE || libraryOpen || Boolean(current) || busy || Boolean(recording);
  $('listening').hidden = libraryOpen || Boolean(current) || !recording;
  $('document').hidden = libraryOpen || !current;
  const meeting = meetings.get(current?.id);
  const kind = current && !busy && !live && !recording && !current.segments.length && meeting && meetings.kindOf(meeting);
  const isBatch = kind === 'photos';
  $('noText').hidden = !kind || (MOBILE && kind !== 'planned');
  $('noTextNote').textContent = isBatch ? t('These photos and marks are not with a meeting yet.')
    : kind === 'recording' ? t('This recording has no transcript yet.')
    : t('Nothing is recorded yet. You can also drop an audio file here, and it becomes part of this meeting.');
  $('noTextGo').textContent = isBatch ? t('Add to a meeting…') : kind === 'recording' ? t('Transcribe') : t('Record this meeting');
  $('noTextGo').disabled = (locked && !isBatch) || (kind === 'recording' && !audio);
  $('back').hidden = MOBILE && cannotRecord;
  const idle = Boolean(meeting) && !busy && !live && !recording;
  $('rename').hidden = !meeting;
  $('more').hidden = !idle;
  $('again').hidden = !hasText || !audio || !supported;
  $('prepareNext').hidden = !hasText;
  $('phoneActions').hidden = !idle || kind === 'planned';
  $('batchActions').hidden = !isBatch;
  const unsaved = unsavedPhotos().length;
  $('savePhotosRow').hidden = !unsaved;
  $('savePhotosText').textContent = unsaved === 1 ? t('Save the photo to Photos too') : t`Save ${unsaved} photos to Photos too`;
  $('sendOne').disabled = isBatch && isEmpty(meeting);
  $('takePhotos').disabled = cannotRecord;
  $('transcribeHere').hidden = kind !== 'recording' || !supported;
  $('transcribeHere').disabled = !audio;
  $('phoneHint').textContent = isBatch ? t('For a meeting that your computer records. It puts these at the right moment, by their time.') : kind !== 'recording' ? '' : supported
    ? t('Nothing happens to this recording until you choose. A computer writes the transcript faster and better.')
    : t('This phone can’t write transcripts. A computer can.');
  $('removeNames').hidden = !hasText || Boolean(meeting?.anonymised);
  $('removeSound').hidden = !hasText || !meeting?.recording;
  $('downloadText').hidden = !hasText;
  $('downloadSummary').hidden = !current?.summary?.text;
  $('downloadMap').hidden = !current?.summary?.text || !canDraw(current.summary.text);
  $('minutesOpen').hidden = !hasText;
  $('savePackage').hidden = !meeting || kind === 'planned';
  $('downloads').hidden = busy || Boolean(live) || Boolean(recording) || (!hasText && (!meeting || kind === 'planned'));
  showTools();
  // In a narrow window, a meeting takes the whole page. The notes about a recording are in the side panel.
  document.body.classList.toggle('viewing', !$('document').hidden && !recording);
  document.body.classList.toggle('recording', Boolean(recording));
  $('recordBar').hidden = !recording;
  $('audioInfo').hidden = Boolean(recording);
  $('playerMore').hidden = $('player').hidden;
  $('dock').hidden = !recording && ($('player').hidden || libraryOpen);
  for (const id of ['cuePrevious', 'cueFollowing']) $(id).disabled = !audio || Boolean(live) || cues.length === 0;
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
// With `language`, it also asks for the spoken language, which is then in #askLanguage.
function askFirst({ title, text, small, yes, language }) {
  const dialog = $('ask');
  $('askTitle').textContent = title;
  $('askText').textContent = text;
  $('askSmall').textContent = small;
  $('askSmall').hidden = !small;
  $('askYes').textContent = yes;
  $('askSpoken').hidden = language === undefined;
  $('askLanguage').value = language ?? '';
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
    small: t('Hugging Face then sees your internet address, your browser type and which files are requested, as with any download. Your audio and transcripts are not sent.'),
    yes: t('Download'),
  });

// Model

const chosenSpeech = () => SPEECH[$('speech').value];

function setModel(state) {
  modelState = state;
  if (state !== 'ready') loaded = undefined;
  $('modelText').textContent = {
    unknown: t('Checking for the speech models…'),
    unsupported: t('Transcription is not available in this browser.'),
    absent: t`Not downloaded yet. The one-time download is about ${chosenSpeech().size}.`,
    stored: t('Stored. It loads when you need it.'),
    loading: t('Starting the speech models…'),
    ready: t`Loaded (4-bit, ${loaded?.dtype === 'q4f16' ? t('half') : t('full')} precision), ${loaded?.speakers ? t`together with ${SPEAKERS.name} for the speakers.` : t('but without the model that tells speakers apart.')}`,
  }[state];
  $('modelStatus').dataset.state = state;
  $('setupText').textContent = t`Thoth first needs its speech models: a one-time download of about ${chosenSpeech().size}.`;
  if (state !== 'loading') $('downloading').hidden = true;
  $('loadModel').hidden = !['absent', 'stored'].includes(state);
  $('loadModel').textContent = state === 'absent' ? t('Download') : t('Load now');
  $('modelProgress').hidden = state !== 'loading';
  $('modelProgress').removeAttribute('value'); // Only a download tells how far it is.
  showModels();
  refreshControls();
}

// Whether the summary model is there, and which models are stored.
function showModels() {
  $('summaryModel').textContent = folderReady()
    ? { true: t('Loaded.'), false: stored[$('summariser').value]?.complete ? t('Stored, and loads when you ask for a summary.') : t`Not downloaded yet. The one-time download is about ${summariser().size}.` }[Boolean(writer) && !writing?.waiting]
    : '';
}

async function refreshStorage() {
  stored = await store.modelsInStorage().catch(() => ({}));
  showModels();
  refreshControls();
  if (!$('storagePane').hidden) await showStorage();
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
  worker = startWorker('./worker.js', { type: 'module' });
  worker.onmessage = ({ data }) => handlers[data.type](data);
  worker.onerror = (event) => {
    handlers.error({ text: event.message || t('the speech engine did not start. Check your connection.') });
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
    t`Download ${chosenSpeech().name}?`,
    t`Thoth needs this model to transcribe, and a small one to tell speakers apart. What is not here yet comes from huggingface.co and its download servers, about ${chosenSpeech().size}, and stays on this computer.`,
  ))) return false;
  navigator.storage?.persist?.().catch(() => {});
  if (writing) showError(t('The summary stopped, because transcribing needs the memory. You can start it again afterwards.'));
  dropWriter();
  setModel('loading');
  $('downloading').hidden = !download;
  $('downloadingText').textContent = t('Downloading the speech models…');
  $('downloadingProgress').removeAttribute('value');
  getWorker().postMessage({ type: 'load', speech: $('speech').value, download });
  return true;
}

const handlers = {
  contact: noteContact,
  loading({ loaded: done, total }) {
    const text = done < total ? t`Loading the speech models: ${megabytes(done)} of ${megabytes(total)}` : t('Starting the speech models…');
    $('modelProgress').value = $('downloadingProgress').value = done / total;
    $('modelText').textContent = $('downloadingText').textContent = text;
    if (busy && !live && !job.started) $('workText').textContent = text;
  },
  ready({ gpu, dtype, speakers }) {
    loaded = { dtype, speakers };
    $('gpu').textContent = gpu || t('Not reported by the browser');
    setModel('ready');
    refreshStorage();
  },
  speakers({ done }) {
    job.started ??= performance.now();
    $('workText').textContent = t('Listening for who speaks when');
    $('workProgress').value = done;
  },
  unlabelled({ text }) {
    const rest = audio.tracks.call ? t('Only your side and the call are told apart.') : t('The transcript continues without them.');
    showError(t`The speakers could not be labelled: ${t(text)}. ${rest}`);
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
    renderText();
    scrollToEnd();
    showCues();
  },
  part({ index, count }) {
    const now = performance.now();
    job.started ??= now;
    job.writing ??= now;
    let text = t`Transcribing part ${index + 1} of ${count}`;
    if (index > 0) {
      const left = ((now - job.writing) / index) * (count - index);
      text += left < 60000 ? t(', less than a minute left') : t`, about ${Math.ceil(left / 60000)} min left`;
    }
    $('workText').textContent = text;
    $('workProgress').value = index / count;
    partial = undefined;
  },
  partial({ text }) {
    if (!partial) {
      partial = element('p', '', { className: 'partial' });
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
    $('transcript').insertBefore(paragraph(whileWriting(segment)), paragraphs()[place] ?? null);
    showMoments();
    showBingo();
    scrollToEnd();
    showCues();
    saveCurrent(); // After every part, so a crash loses at most one.
  },
  done({ stopped }) {
    if (!stopped && !live) current.elapsed = (performance.now() - job.started) / 1000;
    if (audio.tracks.call && !live) {
      current.segments = joinTurns(current.segments);
    }
    useWordList();
    if (!live) renderText();
    showCues();
    if (current.again && !stopped && current.segments.length) keepPrevious();
    if (current.segments.length) saveCurrent();
    // One side without speech can mean that the wrong microphone or tab was recorded.
    const silent = audio.tracks.call && ['mic', 'call'].find((side) => !current.segments.some((s) => s.track === side));
    const note = silent && t`No speech was found ${silent === 'mic' ? t('from the microphone') : t('in the call')}.`;
    const item = current;
    const sound = audio;
    finish(stopped ? t('Stopped.') : current.segments.length ? note : t('No speech was found.'));
    if (!stopped && item.segments.length) complete(item, sound); // One that was stopped is not complete.
  },
  // Part of the stored models is gone, for example because the browser made room. Starting again asks the user.
  missing() {
    dropWorker();
    if (recording) dropLive();
    const waiting = busy;
    if (waiting) finish();
    setModel('absent');
    if (MOBILE) showError(t('The browser removed the speech models. Choose “Transcribe here” to download them again.'));
    else if (waiting) transcribe();
    else loadModel();
  },
  error({ text: reason }) {
    toTranscribe = [];
    dropWorker();
    let text = t(reason);
    if ($('speech').value === 'full') text += t('. The full model may be too much for this computer: Nano needs far less memory');
    if (recording && live) {
      dropLive();
      showError(t`The live text stopped: ${text}. The recording goes on, and is transcribed when it ends.`);
    } else {
      finish();
      showError(t`Transcription failed: ${text}`);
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
    $('unsupported').hidden = MOBILE; // It can still record.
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

const SIDES = { mic: t('Microphone'), call: t('Call') };

// The colour and first letter that stand for a speaker.
function markSpeaker(node, speaker, fallback = '') {
  if (speaker !== undefined) node.dataset.colour = speaker % COLOURS;
  const given = current?.names?.[speaker];
  node.dataset.mark = given ? [...given][0].toUpperCase() : speaker === undefined ? fallback.slice(0, 1) : speaker + 1;
}

const paragraphs = () => $('transcript').querySelectorAll(':scope > p:not(.partial)');

// The word list is used for good once everything is written, but shows its work before that.
const whileWriting = (segment) => (busy || live ? correctSegments([segment], wordList())[0] : segment);

function renderText() {
  $('transcript').replaceChildren(...(current?.segments ?? []).map((segment) => paragraph(whileWriting(segment))));
  showMoments();
  showBingo();
}

function paragraph({ start, text, speaker, track }) {
  const p = element('p', '', { dir: 'auto' });
  markSpeaker(p, speaker, SIDES[track]);
  const heading = element('span', '', { className: 'heading' });
  const who = element('button', nameOf(speaker) || SIDES[track] || t('Unknown speaker'), { type: 'button', className: 'who', disabled: busy || Boolean(live) });
  who.hidden = Boolean(live) && speaker === undefined && !track;
  who.title = t('Change who said this');
  who.onclick = () => askWho([{ index: [...paragraphs()].indexOf(p) }], text);
  const listen = element('button', '', { type: 'button', className: 'listen', title: t('Listen from here'), disabled: busy || Boolean(live) || !audio });
  listen.append(element('time', timestamp(start)));
  listen.onclick = () => playFrom(start);
  const edit = element('button', '', { type: 'button', className: 'edit', title: t('Correct the words'), ariaLabel: t('Correct the words'), disabled: busy || Boolean(live) });
  edit.append(icon('pen'));
  edit.onclick = () => editWords(p);
  heading.append(who, listen, edit);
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
  $('detailsTab').hidden = !meeting;
  showOpenPoints();
  $('labels').replaceChildren(...(meeting ? labelsOf(meeting) : []));
}

// For the details: how the transcript was made.
function transcriptFacts() {
  if (!current?.segments.length) return [];
  const languages = [...new Set(current.segments.map((s) => s.language).filter(Boolean))];
  return [
    [t('Language'), languages.map((code) => LANGUAGES[code] ?? code).join(t(' and '))],
    [t('Words'), countWords(current.segments).toLocaleString(LOCALE)],
    [t('Speech model'), SPEECH[Object.hasOwn(SPEECH, current.model ?? '') ? current.model : '']?.name],
    [t('Transcribed at'), current.elapsed && t`${decimals(current.duration / current.elapsed, 1)} times real time`],
  ];
}

// A note, such as that no speech was found, stays until another meeting is shown.
let note = '';
function showFacts(text = note) {
  note = text;
  const facts = [note];
  const meeting = meetings.get(current?.id);
  if (current) facts.push(meeting && moment(meetings.timeOf(meeting)), current.duration && lengthOf(current.duration), meeting?.batch && countText(meeting.photos?.length, meeting.marks?.length));
  if (current?.segments.length) {
    const speakers = listSpeakers(current.segments, current.names).length;
    if (speakers) facts.push(speakers === 1 ? t('1 speaker') : t`${speakers} speakers`);
  }
  showFun();
  showTitle();
  $('facts').textContent = facts.filter(Boolean).join(' · ');
  $('emptyNote').textContent = current ? '' : note;
}

function showTranscript(item) {
  current = item;
  choosing = false;
  stopRenaming();
  $('savedNote').hidden = true;
  $('summaryStatus').hidden = true;
  files = [];
  readDocuments();
  earlier = [];
  $('lesson').hidden = true;
  renderText();
  showCues();
  showFacts('');
  showNames();
  showHistory();
  offerNotes(true);
  showSummary();
  showAnswers();
  showFun();
  showDetails(item?.id ?? null);
}

function saveCurrent() {
  if (current.again) return;
  meetings.save(current).catch(() => showError(t('This browser could not save the transcript. Download it before you close the page.')));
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

async function openMeeting(id, view = 'text') {
  if (busy || live || recording) {
    showError(t('Thoth is still working on another meeting. Wait until it is done, or stop it first.'));
    return false;
  }
  showError();
  const item = await meetings.load(id).catch((error) => showError(t`This meeting can’t be opened: ${error.message}`));
  if (!item) return false;
  libraryOpen = false;
  closeAudio();
  showTranscript(item);
  showTab(view);
  $('document').scrollIntoView({ block: 'start' });
  await openRecording(item);
  cleanUp(); // The meeting that was open before may have been waiting for it.
  return true;
}

// The documents are read apart, because a summary needs them at the moment of the click.
async function readDocuments() {
  const id = current?.id;
  const found = id && meetings.hasFiles(meetings.get(id)) ? await meetings.documentsOf(id).catch(() => []) : [];
  if (id !== current?.id) return;
  files = found;
  if (MOBILE) refreshControls();
  showFiles();
  if (photoState() !== shownPhotos) showPhotos();
}

function startTranscript(id, source, duration, names = {}) {
  $('savedNote').hidden = true;
  $('summaryStatus').hidden = true;
  libraryOpen = false;
  choosing = false;
  stopRenaming();
  files = [];
  tab = 'text';
  current = { id, source, date: new Date().toLocaleString(), duration, segments: [], names, model: $('speech').value };
  earlier = [];
  atEnd = true;
  renderText();
  showCues();
  showFacts('');
  showNames();
  showSummary();
  showAnswers();
  showFun();
  $('lesson').hidden = true;
  showDetails(id);
  readDocuments();
}

// Asked for this recording, or else as in the recording settings
const spokenLanguage = () => audio.language ?? $('language').value;

async function transcribe(names = {}) {
  showError();
  if (!(await loadModel())) {
    toTranscribe = [];
    finish(t('Not transcribed: the speech models are not on this computer.'));
    return;
  }
  const { meeting } = audio;
  busy = true;
  let before;
  try {
    before = meetings.get(meeting)?.words ? await meetings.load(meeting) : undefined;
  } catch (error) {
    busy = false;
    refreshControls();
    showError(t`This meeting can’t be opened: ${error.message}`);
    return;
  }
  job = {};
  audio.begun ??= Date.now();
  startTranscript(meeting, before?.source ?? audio.name, audio.duration, names);
  const { marks, offRecord } = before ?? (audio.marks ? audio : meetings.get(meeting) ?? {});
  Object.assign(current, { recording: audio.recording, at: audio.at, marks, offRecord, ...(before?.joined && { joined: false }) });
  showMoments();
  if (before) {
    current.again = before;
    current.summary = undefined;
  }
  $('workText').textContent = t('Waiting for the speech models…');
  $('workProgress').value = 0;
  refreshControls();
  updateWakeLock();
  showMain();
  getWorker().postMessage({ type: 'transcribe', tracks: audio.tracks, language: spokenLanguage(), mode: $('mode').value });
}

function finish(note) {
  busy = false;
  if (live) {
    live = undefined;
    $('liveNote').hidden = true;
    renderText();
    scrollToEnd();
    if (current.segments.length) saveCurrent();
  }
  partial?.remove();
  partial = undefined;
  if (current?.again) { // Not completed: what was there before is still in the archive.
    showTranscript(current.again);
    note = [note, t('The transcript that was there before is kept.')].filter(Boolean).join(' ');
  } else if (current && !current.segments.length) {
    const { id } = current;
    if (audio && !audio.at && meetings.get(id)?.recording === audio.recording && !meetings.get(id).origin && !meetings.hasFiles(meetings.get(id))) {
      audio.dropped = true; // An opened file still exists outside Thoth. A recording doesn't, so that one stays.
      meetings.remove([id]);
    } else if (audio?.at) note = [note, t('The recording is kept, so you can try again.')].filter(Boolean).join(' ');
    showTranscript(undefined);
    if (MOBILE && meetings.get(id)) openMeeting(id).then(() => showFacts(note));
  }
  showFacts(note);
  showNames();
  showTimes();
  refreshControls();
  updateWakeLock();
}

$('stop').addEventListener('click', () => {
  toTranscribe = [];
  if (job.started) {
    $('workText').textContent = t('Stopping…');
    worker.postMessage({ type: 'stop' });
  } else {
    // Still loading the model, which can't be interrupted.
    dropWorker();
    finish(t('Stopped.'));
    checkModel();
  }
});

// Closes the meeting on screen. It stays under Recordings.
function closeMeeting() {
  if (current?.batch) dropEmptyBatches();
  closeAudio();
  showTranscript(undefined);
  refreshControls();
  cleanUp();
}
const isRunning = () => busy || starting || Boolean(live) || Boolean(recording);

function goHome() {
  libraryOpen = false;
  if (isRunning()) refreshControls();
  else closeMeeting();
}
$('home').addEventListener('click', goHome);
$('showWork').addEventListener('click', goHome);
$('showRecording').addEventListener('click', goHome);
$('back').addEventListener('click', () => (MOBILE ? goHome() : toggleLibrary(true, current?.id)));

// The title

function renameMeeting() {
  const meeting = meetings.get(current?.id);
  if (!meeting) return;
  const input = $('titleInput');
  input.value = meeting.title ?? '';
  input.placeholder = meeting.source ?? '';
  input.hidden = false;
  $('titleRow').hidden = true;
  input.focus();
  input.select();
}
function stopRenaming() {
  $('titleInput').hidden = true;
  $('titleRow').hidden = false;
}
async function saveTitle() {
  if ($('titleInput').hidden) return;
  const { id } = current;
  const title = $('titleInput').value.trim() || undefined;
  stopRenaming();
  if (title !== meetings.get(id)?.title) await meetings.update(id, { title, titleBy: undefined });
}
$('rename').addEventListener('click', renameMeeting);
$('titleInput').addEventListener('blur', saveTitle);
$('titleInput').addEventListener('keydown', (event) => {
  if (event.isComposing) return;
  if (event.key === 'Escape') stopRenaming();
  else if (event.key === 'Enter') saveTitle();
  else return;
  event.preventDefault(); // Enter would press the button that gets the focus.
  $('rename').focus();
});

// Live transcript

function startLive(name, id) {
  live = { sent: 0, heard: 0, end: 0 };
  job = {};
  dropAudio(); // The player gets this recording when it ends.
  startTranscript(id, name, 0);
  Object.assign(current, { live: true, marks: session.marks, offRecord: session.offRecord });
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
  let text = t('Listening. The text appears after a pause in the conversation.');
  if (busy) {
    const left = live.sent - live.heard;
    text = '';
    if (left > 0) $('workText').textContent = left === 1 ? t('Writing the last of the recording: 1 part left') : t`Writing the last of the recording: ${left} parts left`;
    $('workProgress').value = live.heard / live.sent || 0;
  } else if (modelState !== 'ready') {
    text = t('Waiting for the speech models. The text catches up once they are ready.');
  } else if (live.sent > live.heard && recorded - live.end > BEHIND) {
    const minutes = Math.round((recorded - live.end) / 60);
    text = t`The text is ${minutes > 1 ? t`${minutes} minutes` : t('a minute')} behind. Nothing is lost: Thoth goes on writing after the recording ends.`;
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
  Object.assign(current, { source: name, recording: audio.recording, at: audio.at, marks: audio.marks, offRecord: audio.offRecord });
  current.duration = (tracks.all ?? tracks.mic).length / SAMPLE_RATE;
  $('workText').textContent = modelState === 'ready' ? t('Writing the last of the recording…') : t('Waiting for the speech models…');
  if (live.heard) job.started = performance.now(); // Then the models are ready, and "Stop" can be passed on to them.
  refreshControls();
  updateWakeLock();
  showLive();
  getWorker().postMessage({ type: 'finishLive', tracks });
}

// Speakers

function saveCorrection() {
  if (meetings.get(current.id)) meetings.save(current).catch(() => showError(t('This browser could not save the correction. Download the transcript before you close the page.')));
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
    const own = playing && button.dataset.speaker === String(listeningTo);
    button.replaceChildren(icon(own ? 'stop' : 'play'));
    button.title = own ? t('Stop') : t('Play the longest turn of this speaker');
  });
  $('whoStop').hidden = !playing;
  $('dock').classList.toggle('playing', playing);
  $('playLabel').textContent = playing ? t('Stop') : t('Play');
  showPosition();
}

function showPosition() {
  const time = player.currentTime;
  const total = audio?.duration ?? 0;
  const segment = current?.segments.findLast((s) => s.start <= time && time < s.end);
  $('audioInfo').textContent = [player.paused ? '' : nameOf(segment?.speaker), `${shortTime(time)} / ${shortTime(total)}`].filter(Boolean).join(' · ');
  $('waveform').ariaValueMax = Math.round(total);
  $('waveform').ariaValueNow = Math.round(time);
  $('waveform').ariaValueText = t`${shortTime(time)} of ${shortTime(total)}`;
}

for (const type of ['play', 'pause', 'emptied']) player.addEventListener(type, showPlaying);
for (const type of ['timeupdate', 'seeked', 'loadedmetadata']) player.addEventListener(type, showPosition);
$('play').addEventListener('click', () => (player.paused ? player.play() : player.pause()));
$('whoStop').addEventListener('click', () => player.pause());

function showNames() {
  showWordsButton();
  const segments = current?.segments ?? [];
  $('names').replaceChildren(
    ...speakersIn(segments).map((speaker) => {
      const row = element('div', '', { className: 'row' });
      markSpeaker(row, speaker);
      const sides = new Set(segments.filter((s) => s.speaker === speaker).map((s) => s.track));
      const side = sides.size === 1 && { mic: t(', microphone'), call: t(', call') }[[...sides][0]];
      const label = element('label', speakerName(speaker) + (side || ''));
      const input = element('input', '', { value: current.names?.[speaker] ?? '', maxLength: 60, placeholder: t('Name'), autocomplete: 'off' });
      input.addEventListener('change', () => rename(speaker, input));
      label.append(input);
      const listen = element('button', '', { type: 'button', className: 'listen', ariaLabel: t`Listen to ${speakerName(speaker)}` });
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
    const p = paragraphs()[i];
    p.querySelector('.who').textContent = nameOf(speaker);
    markSpeaker(p, speaker);
  });
  saveCorrection();
}

function showSegments(segments) {
  const { scrollTop } = $('transcript');
  current.segments = segments;
  renderText();
  $('transcript').scrollTop = scrollTop;
  showNames();
  saveCorrection();
}

function askWho(ranges, text) {
  const assign = (speaker) => {
    $('who').close();
    earlier.push(current.segments);
    showSegments(assignSpeaker(current.segments, ranges, speaker));
    paragraphs()[ranges[0].index]?.querySelector('.who').focus({ preventScroll: true });
  };
  $('whoText').textContent = t`“${text.length > 160 ? `${text.slice(0, 160)}…` : text}”`;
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

$('undo').addEventListener('click', () => {
  const segments = earlier.pop();
  if (segments === current.original) current.original = undefined; // Back to how Thoth wrote it
  $('lesson').hidden = true;
  showSegments(segments);
});

// Words

let list; // The word list as it was last read: { text, ...readList(text) }
function wordList() {
  const text = $('words').value;
  if (list?.text !== text) list = { text, ...readList(text) };
  return list;
}

// Changes the text, and keeps how Thoth wrote it, because the audio is proof of the one and not of the other.
function changeWords(segments) {
  current.original ??= current.segments;
  current.segments = segments;
}

const wordChanges = () => {
  const segments = correctSegments(current?.segments ?? [], wordList());
  return { segments, count: segments.filter((segment, i) => segment !== current.segments[i]).length };
};

function useWordList() {
  const { segments, count } = wordChanges();
  if (count) changeWords(segments);
}

function showWordsButton() {
  const { count } = wordChanges();
  $('useWords').hidden = count === 0;
  $('useWords').textContent = t`Correct ${count === 1 ? t('1 paragraph') : t`${count} paragraphs`} with my word list`;
}
$('useWords').addEventListener('click', () => {
  earlier.push(current.segments);
  useWordList();
  showSegments(current.segments);
});

function editWords(p) {
  const index = [...paragraphs()].indexOf(p);
  const before = current.segments[index];
  const said = p.querySelector('.said');
  const input = element('textarea', '', { value: before.text, className: 'editor', ariaLabel: t('The words of this paragraph'), title: t('Enter saves, Escape cancels. An empty paragraph is removed.') });
  const fit = () => {
    input.rows = 1;
    input.rows = Math.max(1, Math.round((input.scrollHeight - 16) / 27));
  };
  let done = false;
  const close = (save, focus) => {
    if (done) return;
    done = true;
    const after = reword(before, input.value);
    if (!save || after === before || current.segments[index] !== before) {
      input.replaceWith(said);
      if (focus) p.querySelector('.edit').focus();
      return;
    }
    earlier.push(current.segments);
    changeWords(after.text ? current.segments.with(index, after) : current.segments.toSpliced(index, 1));
    showSegments(current.segments);
    if (focus) paragraphs()[index]?.querySelector('.edit').focus({ preventScroll: true });
    offerLesson(before.text, after.text);
  };
  input.oninput = fit;
  input.onblur = () => close(true);
  input.onkeydown = (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape') close(false, true);
    else if (event.key === 'Enter') {
      event.preventDefault();
      close(true, true);
    }
  };
  said.replaceWith(input);
  fit();
  input.focus();
}

function offerLesson(before, after) {
  const lesson = lessonFrom(before, after);
  $('lesson').hidden = !lesson || MOBILE; // A phone has no word list.
  if ($('lesson').hidden) return;
  $('lessonText').textContent = t`Always write “${lesson.right}” instead of “${lesson.wrong}”?`;
  $('lessonYes').onclick = () => {
    $('lesson').hidden = true;
    $('words').value = addToList($('words').value, lesson);
    $('words').dispatchEvent(new Event('change'));
    if (!$('useWords').hidden) $('useWords').click(); // It can occur elsewhere in this transcript.
  };
}
$('lessonNo').addEventListener('click', () => ($('lesson').hidden = true));

// Marked moments, and the time off the record

// Between the paragraphs, at the time they happened.
const clockAt = (at) => (at === undefined ? '' : new Date(current.at + 1000 * at).toLocaleTimeString(LOCALE)); // In a batch
function showMoments() {
  $('transcript').querySelectorAll('.moment').forEach((node) => node.remove());
  const places = paragraphs();
  const locked = busy || Boolean(live);
  for (const moment of momentsOf(current ?? {})) {
    const { at, mark, off } = moment;
    const node = element('div', '', { className: 'moment' });
    if (off) node.append(icon('ear'), element('span', momentText(moment)));
    else {
      const listen = element('button', '', { type: 'button', className: 'listen', title: t('Listen from just before this moment'), disabled: locked || !audio });
      listen.append(element('time', current.batch ? clockAt(at) : timestamp(at)));
      listen.onclick = () => playFrom(Math.max(0, at - BACK));
      const note = element('input', '', { value: mark.note ?? '', placeholder: t('Marked. Add a note'), maxLength: 200, ariaLabel: t`Note at ${timestamp(at)}`, autocomplete: 'off', disabled: locked });
      note.onchange = () => {
        mark.note = note.value.trim() || undefined;
        saveCorrection();
      };
      const remove = element('button', '', { type: 'button', className: 'remove quiet', title: t('Remove this mark'), ariaLabel: t('Remove this mark'), disabled: locked });
      remove.append(icon('close'));
      remove.onclick = () => {
        current.marks = current.marks.filter((other) => other !== mark);
        saveCorrection();
        showMoments();
        drawWaveform();
      };
      node.append(icon('star'), listen, note, remove);
    }
    $('transcript').insertBefore(node, places[turnsBefore(current.segments, at)] ?? $('transcript').querySelector('.partial'));
  }
  showPhotos();
}

function markMoment() {
  if (session) {
    if (session.off !== undefined) return;
    session.marks.push({ at: recorded });
    if (live) showMoments();
    showRecorder();
  } else if (!$('markHere').hidden && !$('markHere').disabled) {
    current.marks = [...(current.marks ?? []), { at: player.currentTime }];
    saveCorrection();
    showMoments();
    drawWaveform();
    [...$('transcript').querySelectorAll('.moment input')].find((input) => !input.value)?.scrollIntoView({ block: 'nearest' });
  }
}
$('mark').addEventListener('click', markMoment);
$('markHere').addEventListener('click', markMoment);

// Off the record. Thoth goes back only when the user says so: if it misses that a key is let go, because another window
// came in front, hearing nothing is the safe side.
// With `quiet`, Thoth does it by itself because nobody talks.
const offNow = () => ({ start: session.off, end: recorded, ...(session.quiet ? { quiet: true } : MOBILE && { paused: true }) });
function goOff(on, quiet) {
  if (!session || on === (session.off !== undefined)) return;
  recording.hush(on);
  if (on) Object.assign(session, { off: recorded, quiet });
  else {
    session.offRecord.push(offNow());
    session.off = session.quiet = undefined;
    session.silence.reset(recorded);
    pauseDesk();
    noteQuiet('');
    if (live) showMoments();
  }
  showRecorder();
}

// A click changes it, and holding the button or key lasts as long as the user holds it.
let pressed; // { at, began }, where `began` tells that this press went off the record
function press() {
  if (!session || pressed) return;
  const began = session.off === undefined;
  if (began) goOff(true);
  pressed = { at: performance.now(), began };
}
function release() {
  if (!pressed) return;
  const { at, began } = pressed;
  pressed = undefined;
  if (!began || performance.now() - at > HOLD) goOff(false);
}
$('off').addEventListener('pointerdown', (event) => {
  if (event.button) return;
  $('off').setPointerCapture(event.pointerId);
  press();
});
$('off').addEventListener('pointerup', release);
$('off').addEventListener('pointercancel', () => (pressed = undefined));
$('off').addEventListener('click', (event) => {
  if (event.detail === 0) goOff(session?.off === undefined); // With the keyboard or a screen reader
});

function onKey(event) {
  const { key, target, repeat, ctrlKey, metaKey, altKey } = event;
  if (repeat || ctrlKey || metaKey || altKey || target.closest?.('input, textarea, select, dialog')) return;
  if (key === 'm' || key === 'M') markMoment();
  else if (key === 'o' || key === 'O') press();
}
function onKeyUp({ key }) {
  if (key === 'o' || key === 'O') release();
}
document.addEventListener('keydown', onKey);
document.addEventListener('keyup', onKeyUp);
window.addEventListener('blur', () => (pressed = undefined));

// Silence

const TITLE = document.title;
function noteQuiet(text) {
  if ($('quietNote').textContent === text) return;
  $('quietNote').textContent = text;
  $('quietNote').hidden = !text;
  document.title = text ? t('Nobody is talking: Thoth') : TITLE; // Also seen while another tab or window is in front.
}

function checkSilence(levels) {
  if (session.off !== undefined) return;
  const silent = session.silence(Math.max(levels.mic, levels.call ?? 0), recorded);
  if (!$('quiet').checked || silent < WARN) noteQuiet('');
  else if (silent < PAUSE) noteQuiet(t('Nobody has talked for 5 minutes. After 10 minutes, Thoth pauses the recording.'));
  else {
    goOff(true, true);
    noteQuiet(t('The recording is paused, because nobody talked for 10 minutes. Press “Continue recording” to go on, or stop it.'));
  }
}

// The price

let bitterbal; // { price, period, venues }, from Thoth's own site
async function loadBitterbal() {
  if (bitterbal || $('unit').value !== 'bitterballen') return;
  try {
    const found = await (await fetch('price.json')).json();
    if (!(found.price > 0)) return;
    bitterbal = found;
  } catch {
    return; // The built-in price will do.
  }
  showRecorder();
  showFacts();
  showBitterbal();
}
function showBitterbal() {
  $('bitterbalNote').hidden = $('unit').value !== 'bitterballen';
  const { price, period, venues } = bitterbal ?? { price: UNITS.bitterballen.price, period: '2026-12', venues: 258 };
  const month = new Date(`${period}-15`).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' });
  const link = (text, href) => element('a', text, { href });
  $('bitterbalNote').replaceChildren(
    t`A bitterbal counts as €${decimals(price, 2)}, the typical price in Den Haag: the median of ${venues} menus, ${month}. Source: `,
    link('Horecapi', 'https://www.horecapi.nl/en/prices/bitterballen/den-haag'), ', ', link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'),
    t('. Thoth\'s publisher fetches it once a week, so this computer doesn\'t contact Horecapi.'),
  );
}

const priceAt = (seconds, people = Number($('people').value)) =>
  priceOf(seconds, { people, rate: Number($('rate').value), unit: $('unit').value, prices: bitterbal && { bitterballen: bitterbal.price } });

// For the number of people that were heard, unless the user knows better.
function showCost() {
  const shown = $('price').checked && Boolean(current?.segments.length) && !busy && !live;
  $('costCard').hidden = !shown;
  if (!shown) return;
  const heard = listSpeakers(current.segments, current.names).length;
  const heads = current.heads || heard || Number($('people').value);
  $('costText').textContent = priceAt(current.duration, heads);
  if (document.activeElement !== $('heads')) $('heads').value = heads;
  $('heard').textContent = heard ? t`Thoth heard ${heard}.` : '';
}
$('heads').addEventListener('change', () => {
  const heads = Math.min(1000, Math.round(Number($('heads').value)));
  current.heads = Math.max(0, heads); // Empty goes back to the number that was heard.
  $('heads').blur();
  saveCorrection();
  showCost();
});

// Photos

let shownPhotos = ''; // What showPhotos() showed last
const photoUrls = new Map(); // From the id of a photo to its address in this page
const photoState = () => photosOf(files).map(({ id, at, caption }) => [id, at, caption].join(' ')).join('\n');

// Between the paragraphs, or at the end if they have no time.
function showPhotos() {
  const photos = photosOf(files);
  shownPhotos = photoState();
  for (const [id, url] of photoUrls) {
    if (photos.some((photo) => photo.id === id)) continue;
    URL.revokeObjectURL(url);
    photoUrls.delete(id);
  }
  $('transcript').querySelectorAll('figure').forEach((node) => node.remove());
  const places = paragraphs();
  const locked = busy || Boolean(live);
  for (const photo of photos) {
    if (!photoUrls.has(photo.id)) photoUrls.set(photo.id, URL.createObjectURL(new Blob([photo.blob], { type: photoType(photo.name) })));
    const url = photoUrls.get(photo.id);
    const change = (changes) => {
      Object.assign(photo, changes);
      files = files.map((file) => (file.id === photo.id ? photo : file)); // They can have been read again since.
      meetings.putDocument(photo).catch(() => showError(t('This browser could not save the change to this photo.')));
    };
    const figure = element('figure', '');
    const open = element('a', '', { href: url, target: '_blank', rel: 'noopener', title: t('Open the photo in a new tab') });
    open.append(element('img', '', { src: url, alt: photo.caption ?? '' }));
    const row = element('figcaption', '');
    const caption = element('input', '', { value: photo.caption ?? '', placeholder: t('Add a caption'), maxLength: 200, ariaLabel: t('Caption'), autocomplete: 'off', disabled: locked });
    caption.onchange = () => {
      change({ caption: caption.value.trim() || undefined });
      shownPhotos = photoState(); // Nothing has to move, so the user can go on typing in the next field.
    };
    const time = element('input', '', { value: photo.at === undefined ? '' : shortTime(photo.at), placeholder: t('Time'), size: 7, ariaLabel: t('Time in the recording'), title: t('The time in the recording, such as 12:34. Empty puts the photo at the end'), autocomplete: 'off', disabled: locked, className: 'time' });
    time.onchange = () => {
      const at = readTime(time.value);
      if (at === undefined && time.value.trim()) {
        time.value = photo.at === undefined ? '' : shortTime(photo.at);
        return;
      }
      change({ at });
      showPhotos();
    };
    const remove = element('button', '', { type: 'button', className: 'remove quiet', title: t('Remove this photo'), ariaLabel: t('Remove this photo'), disabled: locked });
    remove.append(icon('bin'));
    remove.onclick = async () => {
      if (!(await askFirst({ title: t('Remove this photo?'), text: t('It is removed from this meeting. This can’t be undone.'), small: '', yes: t('Remove') }))) return;
      await meetings.removeDocument(photo.id);
      await meetings.countDocuments(photo.meeting);
    };
    row.append(current.batch ? element('span', clockAt(photo.at), { className: 'muted time' }) : time, caption, remove);
    figure.append(open, row);
    $('transcript').insertBefore(figure, (photo.at === undefined ? undefined : places[turnsBefore(current.segments, photo.at)]) ?? $('transcript').querySelector('.partial'));
  }
}

// Adds photos to the running recording at this moment, or to the meeting on screen.
async function addPhotos(list, at, fresh) {
  if (session) {
    if (session.off !== undefined) {
      showError(t('Off the record, Thoth takes no photos either. Go back on the record first.'));
      return;
    }
    const own = session;
    const now = recorded;
    own.photos += list.length;
    showRecorder();
    // The meeting can still be without an entry in the archive. That counts the photos once it is there.
    own.adding = own.adding.then(() => attach(own.meeting, list, now, undefined, fresh)).catch((error) => showError(t`The photo could not be kept: ${error.message}`));
    return;
  }
  const id = libraryOpen ? undefined : current?.id;
  if (!meetings.get(id) || busy || live) showError(t('Open a meeting first, and add its photos there.'));
  else await attach(id, list, at).catch((error) => showError(t`The photo could not be kept: ${error.message}`));
}

// Photos and marks without a recording, on a phone; see batches.js.
const SAME_BATCH = 2 * 3600 * 1000; // Within this time, "Take photos" goes on with the last one.
$('takePhotos').addEventListener('click', async () => {
  const last = meetings.all().find((meeting) => meeting.batch && !meetings.hasCopy(meeting) && Date.now() - meeting.changed < SAME_BATCH);
  const id = last?.id ?? crypto.randomUUID();
  try {
    if (!last) await meetings.save({ id, source: `${english('Photos')} ${new Date().toLocaleString()}`, date: new Date().toLocaleString(), at: Date.now(), batch: true, duration: 0, marks: [], segments: [] });
    await openMeeting(id);
  } catch (error) {
    showError(t`This browser could not keep the photos: ${error.message}`);
  }
});
$('takePhoto').addEventListener('click', () => $('cameraFile').click());
$('cameraFile').addEventListener('change', () => {
  const list = filesOfInput($('cameraFile'));
  if (session) addPhotos(list, undefined, true);
  else attach(current.id, list, undefined, Date.now(), true).catch((error) => showError(t`The photo could not be kept: ${error.message}`));
  $('cameraFile').value = '';
});
$('markNow').addEventListener('click', () => {
  current.marks = [...(current.marks ?? []), { at: (Date.now() - current.at) / 1000 }];
  saveCorrection();
  showMoments();
});
const dropEmptyBatches = () => meetings.remove(meetings.all().filter((meeting) => meeting.batch && isEmpty(meeting)).map(({ id }) => id));

// Loose photos, such as from the normal camera, go to the meeting during which they were taken.
async function placePhotos(list) {
  const at = Date.now();
  const documents = [];
  const read = [];
  for (const file of list) {
    const photo = await readPhoto(file);
    if (photo) read.push([file, { name: photo.name, blob: photo.blob }]);
    if (photo) documents.push({ name: photo.name, blob: photo.blob, kind: 'photo', use: false, added: file.lastModified || at, ...(photo.taken && { at: (photo.taken - at) / 1000 }) });
    else showError(t`This browser can’t show “${file.name}”. Save it as JPEG first.`);
  }
  if (!documents.length) return;
  const now = new Date(at).toLocaleString();
  const placed = await importBatch({ meeting: { id: crypto.randomUUID(), source: `${english('Photos')} ${now}`, date: now, at, created: at, changed: at, batch: true, duration: 0, names: {}, marks: [], segments: [] }, documents, check: { state: 'unsigned' } });
  if (placed) for (const [file, copy] of read) await offerDelete(file, 'photo', () => meetings.holds(placed, [copy]));
}

// While recording, a phone opens its camera at once, and has another button for photos that are there already.
$('photoOther').addEventListener('click', () => $('photoFile').click());
$('photo').addEventListener('click', () => (MOBILE ? $('cameraFile').click() : chooseFor($('photoFile'))));

// Photos made here also go to the phone's own photos, if the user wants that. Android gets them as a download by itself.
// An iPhone leaves it to the user to save what a page shares, so there they wait for one tap; see `original` in library.js.
const unsavedPhotos = () => (IPHONE && $('photosToo').checked ? files.filter(({ original }) => original) : []);
$('photosToo').addEventListener('change', refreshControls);
$('savePhotos').addEventListener('click', async () => {
  const list = unsavedPhotos();
  const id = current.id;
  try {
    // Without a title or text, because then “Save Image” can be missing.
    await navigator.share({ files: list.map(({ original, added }) => new File([original], `${quietBase(added, true)}.${original.type === 'image/png' ? 'png' : 'jpg'}`, { type: original.type || 'image/jpeg' })) });
  } catch (error) {
    if (error.name !== 'AbortError') showError(t`The photos could not be saved: ${error.message}`);
    return;
  }
  for (const { id: photo } of list) await meetings.dropOriginal(photo);
  shownPhotos = undefined; // What is on screen still has the originals.
  if (id === current?.id) await readDocuments();
});
$('photoFile').addEventListener('change', () => {
  addPhotos(filesOfInput($('photoFile')));
  $('photoFile').value = '';
});
document.addEventListener('paste', (event) => {
  const list = [...(event.clipboardData?.files ?? [])].filter(isPicture);
  if (!list.length || event.target.closest?.('input, textarea') || document.querySelector('dialog[open]')) return;
  event.preventDefault();
  addPhotos(list.map((file) => new File([file], 'Screenshot.png', { type: file.type })));
});

$('minutesOpen').addEventListener('click', () => {
  $('downloads').open = false;
  const meeting = meetings.get(current.id) ?? {};
  const { id } = current;
  openMinutes(current, {
    title: meetings.titleOf(meeting.id ? meeting : current),
    start: meeting.at ?? meeting.when,
    fixed: Boolean(meeting.at),
    files,
    language: $('notes').value,
    taken: (what) => noteTaken(id, what),
    showError,
  });
});

// The state of the recorder, here and in the small window.
function showRecorder() {
  if (!session) return;
  const isOff = session.off !== undefined;
  const { length } = session.marks;
  const clock = shortTime(recorded) + (limit ? ` / ${shortTime(limit)}` : '');
  $('recordTime').textContent = clock;
  $('recordPrice').hidden = !$('price').checked;
  $('recordPrice').textContent = $('price').checked ? priceAt(recorded) : '';
  const mark = t('Mark');
  $('markLabel').textContent = length ? `${mark} (${length})` : mark;
  $('mark').disabled = $('photo').disabled = $('photoOther').disabled = isOff;
  $('photoLabel').textContent = MOBILE ? t('Take a photo') + (session.photos ? ` (${session.photos})` : '') : session.photos ? t`Photo (${session.photos})` : t('Photo');
  $('offLabel').textContent = session.quiet ? t('Continue recording') : MOBILE ? (isOff ? t('Continue') : t('Pause')) : isOff ? t('Back on the record') : t('Off the record');
  $('off').setAttribute('aria-pressed', String(isOff));
  $('dock').classList.toggle('off', isOff);
  const quietly = $('quietNote').textContent && (session.quiet ? t('Paused, because nobody talked.') : t('Nobody has talked for 5 minutes.'));
  const { nudge, line } = session.desk;
  const text = quietly ? quietly : isOff ? t`Off the record for ${shortTime(recorded - session.off)}. Thoth hears nothing.` : nudge ? nudge : [line, length && t`${length} marked`, $('price').checked && priceAt(recorded)].filter(Boolean).join(' · ') || t('Recording');
  showListening(isOff, session.quiet);
  floating?.show({ clock, isOff, text });
}
const LISTENING = [$('listeningTitle').textContent, MOBILE ? t('Keep Thoth in front. The recording is saved while it runs.') : $('listeningNote').textContent];
$('listeningNote').textContent = LISTENING[1];
function showListening(isOff, quiet) {
  const [title, note] = quiet ? [t('Paused'), t('Nobody talked for 10 minutes. Thoth hears nothing until you press “Continue recording”.')] : isOff && MOBILE ? [t('Paused'), t('Thoth hears nothing until you press “Continue”.')] : isOff ? [t('Off the record'), t('Thoth hears nothing until you go back on the record.')] : LISTENING;
  if ($('listeningTitle').textContent === title) return; // A screen reader would read it again.
  $('listeningTitle').textContent = title;
  $('listeningNote').textContent = note;
  $('listening').classList.toggle('off', Boolean(isOff));
}

$('float').hidden = !canFloat();
$('float').addEventListener('click', async () => {
  try {
    const opened = await openFloating({ mark: markMoment, off: () => goOff(session?.off === undefined), stop: () => recording?.stop(), keydown: onFloatingKey });
    floating = opened;
    opened.onClose(() => {
      if (floating === opened) floating = undefined;
      $('float').hidden = false;
    });
    $('float').hidden = true;
    if (session) showRecorder();
    else opened.close();
  } catch (error) {
    showError(t`The small window could not be opened: ${error.message}`);
  }
});
// There, a key always switches: a key that is let go elsewhere would not be noticed.
function onFloatingKey({ key, repeat }) {
  if (repeat) return;
  if (key === 'm' || key === 'M') markMoment();
  else if (key === 'o' || key === 'O') goOff(session?.off === undefined);
}

// Receipt

function openReceipt() {
  const meeting = meetings.get(current.id);
  $('receipt').textContent = receiptText({ title: meetings.titleOf(meeting), duration: meeting.duration }, meeting.receipt, location.host);
  $('receiptCopy').textContent = t('Copy');
  $('receiptDialog').showModal();
}
$('receiptCopy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('receipt').textContent);
    $('receiptCopy').textContent = t('Copied');
  } catch {
    showError(t('The browser did not allow copying.'));
  }
});

// Bingo

function bingoCard(segments, id) {
  const phrases = readPhrases($('phrases').value);
  const card = playBingo(segments, phrases, id);
  if (!card) return [element('p', t('A card needs at least 9 phrases. Add some in Settings, under Extras.'), { className: 'muted' })];
  const { size, squares, bingo } = card;
  const grid = element('ol', '', { className: `card size${size}` });
  grid.append(...squares.map(({ name, at }) => {
    const square = element('li', '');
    const text = element('button', '', { type: 'button', disabled: at === undefined || !audio || busy || Boolean(live) });
    text.append(element('span', name), ...(at === undefined ? [] : [element('time', shortTime(at))]));
    if (at !== undefined) square.className = 'heard';
    text.onclick = () => playFrom(Math.max(0, at - 1));
    square.append(text);
    return square;
  }));
  const count = squares.filter(({ at }) => at !== undefined).length;
  const verdict = bingo !== undefined ? t`won at ${shortTime(bingo)}!` : segments.length ? t`${count} of ${squares.length}. ${count < size ? t('A remarkably clear meeting') : t('Nearly there')}` : t('listen carefully');
  return [element('h3', t`Bingo: ${verdict}`, { className: bingo === undefined ? '' : 'won' }), grid];
}

function showBingo() {
  const on = $('bingo').checked;
  $('bingoCard').hidden = !on;
  showFunTab();
  $('bingoCard').replaceChildren(...(on && current ? bingoCard(current.segments, current.id) : []));
  $('bingoLive').hidden = !on || !session || Boolean(current);
  $('bingoLive').replaceChildren(...($('bingoLive').hidden ? [] : [...bingoCard([], session.meeting), element('p', t('The squares are ticked when the transcript is written. With “Show the text while recording” in Settings, you see it happen.'), { className: 'muted' })]));
}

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

const hasSelection = (selection) => !selection.isCollapsed && $('transcript').contains(selection.anchorNode);
document.addEventListener('selectionchange', () => {
  const selection = getSelection();
  $('assign').hidden = busy || Boolean(live) || !hasSelection(selection);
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
async function openAudio(blob, name, { call, sound, pieces, at, meeting = plannedOnScreen(), begun = Date.now(), marks, offRecord } = {}) {
  showError();
  busy = true;
  refreshControls();
  $('workText').textContent = t('Reading the audio…');
  $('workProgress').removeAttribute('value');
  let tracks;
  try {
    const samples = await decode(blob);
    tracks = call ? { mic: samples, call: await decode(call) } : { all: samples };
  } catch {
    sound?.cancel();
    finish();
    showError(t`This browser could not read the audio in “${name}”.`);
    return;
  }
  showAudio(name, tracks, { sound, pieces, at, meeting, begun, marks, offRecord });
  audio.file = blob;
  transcribe();
}

// A planned meeting that is on screen gets what is recorded or opened next.
const plannedOnScreen = () => (!libraryOpen && meetings.get(current?.id) && meetings.kindOf(meetings.get(current.id)) === 'planned' ? current.id : crypto.randomUUID());

function showAudio(name, tracks, { sound, pieces, at, meeting, begun, marks, offRecord }) {
  const samples = tracks.all ?? mix(tracks.mic, tracks.call);
  dropAudio();
  audio = { name, duration: samples.length / SAMPLE_RATE, peaks: peaks(samples, PEAKS), tracks, pieces, at, meeting, begun, marks, offRecord, recording: crypto.randomUUID() };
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
    showError(t`The recording could not be saved as MP3: ${error.message}. The transcript is not affected.`);
    return;
  }
  refreshControls();
  if (!(await keepRecording(item))) return;
  const { recording, meeting, mp3, file } = item;
  await offerDelete(file, 'sound', async () => meetings.get(meeting)?.recording === recording && (await getRecording(recording))?.blob.size === mp3.size);
}

// Puts the recording in the archive, with its seal, also when there is no transcript yet.
async function keepRecording(item) {
  const { recording: id, mp3, peaks: levels, duration, meeting, name, at, marks, offRecord } = item;
  if (item.dropped) {
    item.pieces?.remove();
    return;
  }
  try {
    await putRecording({ id, blob: mp3, peaks: levels, seconds: duration });
    item.seal ??= await archive.sealRecording(item, meeting).catch(() => undefined);
    if (item.dropped) {
      await meetings.dropRecordings([id]);
      item.pieces?.remove();
      return;
    }
    const facts = { recording: id, bytes: mp3.size, seal: item.seal, soundRemoved: undefined };
    if (!meetings.get(meeting)) await meetings.save({ id: meeting, source: name, date: new Date().toLocaleString(), at, marks, offRecord, segments: [] });
    const { words } = meetings.get(meeting);
    await meetings.update(meeting, words ? { ...facts, ...(item.cutOff && { at, marks, offRecord }) } : { ...facts, source: name, duration, ...(at && { at }), ...(marks && { marks, offRecord }) });
    await meetings.countWaiting(meeting);
    await item.pieces?.remove();
    return true;
  } catch (error) {
    const reason = error?.name === 'QuotaExceededError' ? t('There is no room in this browser to keep this recording') : t('This browser could not keep this recording');
    showError(t`${reason}. Download it before you close the page or open another transcript.`);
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
  URL.revokeObjectURL(player.src);
  player.src = URL.createObjectURL(blob);
  player.playbackRate = player.defaultPlaybackRate = Number($('speed').value);
  $('player').hidden = false;
  refreshControls(); // Shows the dock, so that the waveform has a width.
  showPosition();
  measureWaveform();
  showTimes();
}

// Everything with a time to listen from, which only works with audio.
function showTimes() {
  showMoments();
  showSummary();
  showFun();
  showBingo();
  showAnswers();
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
  if (recording || !player.duration || audio?.meeting !== current?.id) return;
  context.globalAlpha = 1;
  context.fillStyle = MARKED;
  for (const { at } of current.marks ?? []) {
    context.beginPath();
    context.arc(Math.min(width - 4, Math.max(4, (at / player.duration) * width)), 4, 4, 0, 2 * Math.PI);
    context.fill();
  }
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
$('rewind').addEventListener('click', () => (player.currentTime -= 10));
$('forward').addEventListener('click', () => (player.currentTime += 10));
$('speed').addEventListener('change', () => {
  player.playbackRate = player.defaultPlaybackRate = Number($('speed').value);
});
// The same audio gives the same speaker numbers, so the names still fit. Except for a call that was written while
// recording: its parts were in another order, so its speakers can be numbered differently.
// Nor for a meeting that was merged, of which the speakers got new numbers, or a call from the history, of which the two sides are now one.
async function transcribeAgain() {
  const wasCall = current?.segments.some((segment) => segment.track);
  if (!audio.tracks) {
    showError();
    player.pause();
    busy = true;
    refreshControls();
    $('workText').textContent = t('Reading the audio…');
    $('workProgress').removeAttribute('value');
    try {
      audio.tracks = { all: await decode(audio.mp3) };
    } catch {
      finish();
      showError(t('This browser could not read the recording.'));
      return;
    }
  }
  audio.dropped = false;
  if (audio.mp3 && !meetings.get(audio.meeting)?.recording) await keepRecording(audio); // The meeting can have been deleted.
  transcribe(current?.joined || (wasCall && (current.live || !audio.tracks.call)) ? {} : { ...current?.names });
}
// Recordings that were added without a transcript, such as from a phone. They wait until Thoth and the user are free.
let toTranscribe = [];
const wholeAgain = new Set(); // Merged meetings of which only a part has a transcript
let nextCheck;
async function transcribeNext() {
  clearTimeout(nextCheck);
  if (!toTranscribe.length) return;
  const isInUse = isRunning() || writing || !player.paused || document.querySelector('dialog[open]') || document.activeElement?.matches('input:not([type=checkbox]), textarea, [contenteditable]');
  if (!isInUse) {
    const id = toTranscribe.shift();
    const meeting = meetings.get(id);
    const isWaiting = wholeAgain.delete(id) || (meeting && meetings.kindOf(meeting) === 'recording');
    if (meeting && isWaiting && (await openMeeting(id)) && audio?.meeting === id) await transcribeAgain();
  }
  if (toTranscribe.length) nextCheck = setTimeout(transcribeNext, 2000);
}

async function askToTranscribe(question) {
  const asked = audio;
  if (!(await askFirst({ ...question, language: spokenLanguage() })) || audio !== asked) return;
  audio.language = $('askLanguage').value;
  transcribeAgain();
}
$('again').addEventListener('click', () => {
  $('more').open = false;
  if (MOBILE) transcribeHere();
  else askToTranscribe({
    title: t('Transcribe again?'),
    text: t('The new text replaces this one, with your corrections and the summary.'),
    small: '',
    yes: t('Transcribe again'),
  });
});

// On a phone

function transcribeHere() {
  askToTranscribe({
    title: t('Transcribe on this phone?'),
    text: t('This is slow and drains the battery. On an iPhone it can also fail, because the browser may run out of memory. Keep Thoth in front until it is done.'),
    small: t('If it fails, the recording is still here, and you can send it to a computer.'),
    yes: t('Transcribe here'),
  });
}
$('transcribeHere').addEventListener('click', transcribeHere);
$('sendOne').addEventListener('click', () => exportMeetings([current.id]));
$('addPhoto').addEventListener('click', () => chooseFor($('photoFile')));

const HOLDS = 3; // Seconds without sound before Thoth says that the phone stopped it

// What to say about the recording itself. `missed` is how much of it the phone didn't let through, and `waiting` how
// long ago the last sound came in, both in seconds.
function phoneNote(missed, waiting) {
  const advice = t('Keep Thoth in front and the screen on.');
  if (waiting > HOLDS) return t`The recording stands still, because the phone gives no sound. ${advice}`;
  if (missed > HOLDS) return t`${lengthText(missed)} was not recorded, because the phone was locked, or another app was in front or used the microphone. ${advice}`;
  return wakeLock || recorded < 2 ? '' : t('Thoth can’t keep the screen on here. If the phone locks itself, the recording can stop, so touch the screen now and then.');
}

// Keeps a recording, and leaves the choice of what happens next to the user. The sound is not decoded, because an hour of
// it would take hundreds of megabytes. Only if some is missing from the MP3 is the browser's own recording read.
// At least as many levels as the waveform can have bars, or a short recording would show gaps.
function peaksOf(levels) {
  const length = Math.max(PEAKS, levels.length);
  return peaks(Float32Array.from({ length }, (_, i) => levels[Math.floor((i * levels.length) / length)] ?? 0), PEAKS);
}

async function keepOnPhone(blob, { sound, heard, levels, seconds, adding, ...item }) {
  busy = true;
  refreshControls();
  updateWakeLock();
  $('workText').textContent = t('Saving the recording…');
  $('workProgress').removeAttribute('value');
  let kept;
  try {
    Object.assign(item, { mp3: await sound?.finish().catch(() => undefined), duration: heard, peaks: peaksOf(levels) });
    if (!item.mp3 || seconds - heard > HOLDS) {
      const samples = await decode(blob).catch((error) => {
        if (!item.mp3) throw error;
        return [];
      });
      if (samples.length / SAMPLE_RATE > item.duration + MISSING || !item.mp3) {
        Object.assign(item, { mp3: await toMp3(samples, SAMPLE_RATE), duration: samples.length / SAMPLE_RATE, peaks: peaks(samples, PEAKS) });
      }
    }
    await adding; // The photos, which are counted once the meeting is there.
    kept = await keepRecording(item);
  } catch (error) {
    showError(t`The recording could not be saved: ${error.message}`);
  }
  busy = false;
  refreshControls();
  updateWakeLock();
  if (kept) await openMeeting(item.meeting);
  else if (await askFirst({
    title: t('Save this recording as a file'),
    text: t('Thoth could not keep it in this browser. Save it as a file, or it may be lost when you close this window.'),
    small: '',
    yes: t('Save the file'),
  })) download(item.mp3 ?? blob, noSpaces(item.mp3 ? `${item.name}.mp3` : item.name));
}

// Recordings in pieces

// Stores a running recording every few seconds, until it is kept as a whole.
function pieceKeeper(meeting, at, levels) {
  const id = crypto.randomUUID();
  let number = 0;
  let used = 0; // Levels that are stored
  let failed = false;
  let writing = Promise.resolve();
  return {
    id,
    add({ blob, seconds }) {
      const marks = session?.marks ?? [];
      const offRecord = [...(session?.offRecord ?? []), ...(session?.off === undefined ? [] : [offNow()])];
      const piece = { blob, levels: Float32Array.from(levels.slice(used)) };
      used = levels.length;
      const now = number++;
      const head = { meeting, at, seconds, isCall: $('source').value !== 'mic' && !MOBILE, marks: structuredClone(marks), offRecord, notes: typed.get(meeting) };
      writing = writing.then(() => putPiece(id, now, piece, head)).catch(() => {
        if (!failed) showError(t('This browser can’t save the recording while it runs, maybe because there is no room. Don’t close Thoth before you stop the recording.'));
        failed = true;
      });
    },
    remove: () => writing.then(() => deletePieces(id)).catch(() => {}),
  };
}

// Puts recordings together that were cut off because the browser stopped or closed the page. The pieces are only removed
// once the recording is kept, so a second failure costs nothing.
async function restoreRecordings() {
  const restored = [];
  for (const { id, head, blob, levels } of await cutOff().catch(() => [])) {
    const { meeting, at, seconds, isCall, marks, offRecord, notes } = head;
    if (!meetings.get(meeting)?.recording && blob.size) {
      if (notes) typed.set(meeting, notes);
      const name = `${isCall ? english('Call') : english('Recording')} ${new Date(at).toLocaleString()}`;
      const kept = await keepRecording({ recording: id, mp3: blob, peaks: peaksOf(levels), duration: seconds, meeting, name, at, marks, offRecord, cutOff: true });
      if (!kept) continue;
      restored.push(meetings.get(meeting));
    }
    await deletePieces(id);
  }
  if (!restored.length) return;
  const [{ duration }] = restored;
  $('cleanNoteText').textContent = restored.length === 1
    ? t`A recording was cut off. Thoth saved ${lengthOf(duration)} of it, and it is in the list.`
    : t`${restored.length} recordings were cut off. Thoth saved what there was, and they are in the list.`;
  $('cleanNote').hidden = false;
}

$('noTextGo').addEventListener('click', async () => {
  if (!current.batch) return audio && audio.meeting === current.id ? transcribeAgain() : startRecorder();
  return importBatch({ meeting: { ...meetings.get(current.id), segments: [] }, documents: (await meetings.documentsOf(current.id)) });
});

for (const id of ['choose', 'chooseHere']) $(id).addEventListener('click', () => chooseFor($('file')));
$('file').addEventListener('change', () => {
  const [file] = filesOfInput($('file'));
  if (file) openAudio(file, file.name);
  $('file').value = '';
});

$('sample').addEventListener('click', async () => {
  $('sample').disabled = true;
  try {
    const response = await fetch(SAMPLE);
    if (!response.ok) throw new Error();
    await openAudio(await response.blob(), english('Sample'));
  } catch {
    showError(t('The sample could not be loaded.'));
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
  const list = filesOfDrop(event.dataTransfer);
  const [file] = list;
  if (!file || document.querySelector('dialog[open]')) return;
  // Documents go to the meeting in view, archives are added, and anything else is audio.
  const target = libraryOpen ? undefined : current?.id;
  const isSound = /^(audio|video)\//.test(file.type) || /\.(mp3|m4a|wav|ogg|opus|flac|aac|webm|mp4|mov|mkv)$/i.test(file.name);
  if (isPackageName(file.name)) importFiles(list);
  else if (session && list.every(isPicture)) addPhotos(list);
  else if (!isSound && !MOBILE && meetings.get(target)) {
    // A photo goes to the paragraph it is dropped on.
    const place = [...paragraphs()].indexOf(event.target.closest?.('#transcript > p'));
    attach(target, list, current.segments[place]?.start);
  }
  else if (!MOBILE && list.every(isPicture)) placePhotos(list);
  else if (!isSound && (opensAs(file.name) || isPicture(file) || /\.(docx?|pptx?|xlsx?|od[tsp])$/i.test(file.name))) showError(t('Open a meeting first, and drop its documents there.'));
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
  $('limitOff').hidden = !MOBILE || !limit || !recording || recorded >= limit || !text;
}

function checkLimit() {
  if (limit && recorded >= limit) {
    noteLimit(t`The recording stopped at the time limit of ${shortTime(limit)}.`);
    recording?.stop();
  } else if (limit > LIMIT_WARNING && limit - recorded <= LIMIT_WARNING) {
    if ($('limitNote').hidden) $('recordSettings').open = true; // Once, so that the time limit is in view.
    noteLimit(MOBILE ? t('The recording stops in less than a minute.') : t('The recording stops in less than a minute. Choose a longer time limit to go on.'));
  } else {
    noteLimit(chosenLimit() && !limit ? MOBILE ? t('This recording has no time limit now.') : t('That time has already passed, so this recording has no time limit now.') : '');
  }
}

$('limitOff').addEventListener('click', () => {
  limit = 0; // Only for this recording
  checkLimit();
});
$('recordStop').addEventListener('click', () => recording?.stop());
$('record').addEventListener('click', startRecorder);
async function startRecorder() {
  if (recording || $('record').disabled) return;
  showError();
  player.pause();
  let sound; // The MP3, made while recording
  const levels = []; // For the waveform of a recording that isn't decoded, one for each block of sound
  let lastSound = performance.now();
  const meeting = plannedOnScreen();
  const begun = Date.now();
  let pieces;
  const saveNow = () => document.visibilityState === 'hidden' && sound?.give(); // The browser may stop a page that is out of view.
  starting = true;
  refreshControls();
  if (HANDHELD) navigator.storage?.persist?.().catch(() => {});
  if (!MOBILE && !(await loadModel())) { // Asked now, so that the models are ready by the time the recording ends.
    starting = false;
    refreshControls();
    showError(t('Not recording: Thoth needs the speech models first.'));
    return;
  }
  try {
    const source = MOBILE ? 'mic' : $('source').value;
    let callHeard = source === 'mic';
    const note = (text = '') => {
      if ($('recordNote').textContent === text) return; // Screen readers would repeat it.
      $('recordNote').textContent = text;
      $('recordNote').hidden = !text;
    };
    note();
    noteLimit('');
    recorded = 0;
    setLimit();
    const onMicLost = () => showError(t('The microphone stopped. The call is still being recorded.'));
    const onLevel = (levels, seconds) => {
      if (session?.off !== undefined) callHeard = true; // Then silence is what the user asked for.
      if (!callHeard && levels.call > 0.005) {
        callHeard = true;
        note();
      } else if (!callHeard && seconds > QUIET_CALL && $('recordNote').hidden) {
        note(t('No sound from the call yet. If people are talking, stop and check what you share.'));
      }
      bars.push(Math.min(1, Math.max(levels.mic, levels.call ?? 0) * 1.5));
      bars = bars.slice(-Math.floor($('waveform').clientWidth / BAR));
      recorded = seconds;
      if (HANDHELD && sound) { // Counts what was really recorded, so that marks stay right after the phone was locked.
        recorded = sound.seconds;
        note(phoneNote(seconds - recorded, (performance.now() - lastSound) / 1000));
      }
      showRecorder();
      drawWaveform();
      if (live) showLive();
      checkSilence(levels);
      if (!MOBILE && session) session.desk = followMeeting(levels, recorded, 60 * Number($('talk').value));
      checkLimit();
    };
    const onSound = (blocks, rate) => {
      sound ??= mp3Writer(rate, pieces.add);
      sound.add(blocks);
      lastSound = performance.now();
      levels.push(Math.max(...blocks.map((block) => block.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0))));
      feedLive(blocks, rate);
    };
    pieces = pieceKeeper(meeting, Date.now(), levels); // Later than `begun`, because loading the models can take a while.
    recording = await startRecording(source, { onLevel, onMicLost, onSound });

    session = { marks: [], offRecord: [], off: undefined, meeting, silence: silenceMeter(), photos: 0, adding: Promise.resolve(), desk: {} };
    if (!MOBILE) await prepareDesk(meeting);
    if (recording.tapped && $('live').checked && !MOBILE) startLive(`${source === 'mic' ? english('Recording') : english('Call')} ${new Date().toLocaleString()}`, meeting);
    else if ($('live').checked && !MOBILE) showError(t('This browser could not show the text while recording. The recording is transcribed when it ends.'));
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
  showRecorder();
  showBingo();
  $('player').hidden = true;
  refreshControls();
  measureWaveform();
  showMain();
  updateWakeLock();

  const startedAt = performance.now() - 1000 * recorded;
  document.addEventListener('visibilitychange', saveNow);
  const { mic, call } = await recording.finished;
  document.removeEventListener('visibilitychange', saveNow);
  recording = undefined;
  const seconds = recorded;
  if (session.off !== undefined) session.offRecord.push(offNow());
  const { marks, offRecord, adding } = session;
  session = pressed = undefined;
  closeDesk();
  keepNotes(meeting);
  noteQuiet('');
  $('dock').classList.remove('off');
  showListening(false);
  floating?.close();
  showBingo();
  const lasted = (performance.now() - startedAt) / 1000;
  const at = Date.now() - 1000 * (HANDHELD ? lasted : seconds);
  if (!limit || recorded < limit) noteLimit('');
  recorded = 0;
  setLimit();
  $('recordNote').hidden = true;
  refreshControls();
  const name = `${call ? english('Call') : english('Recording')} ${new Date().toLocaleString()}`;
  if (MOBILE) {
    await keepOnPhone(mic, { name, sound, pieces, heard: sound?.seconds ?? seconds, levels, seconds: lasted, adding, at, meeting, begun, marks, offRecord, recording: pieces.id });
    return;
  }
  const tracks = live?.feed?.end();
  // If sound went missing on its way to the live transcript, the recording itself is transcribed.
  if (tracks && (tracks.all ?? tracks.mic).length / SAMPLE_RATE > seconds - MISSING) {
    showAudio(name, tracks, { sound, pieces, at, meeting, begun, marks, offRecord });
    finishLive(name, tracks);
  } else {
    if (live) dropWorker(); // It may still be writing parts.
    dropLive();
    if (!worker) await checkModel();
    openAudio(mic, name, { call, sound, pieces, at, meeting, begun, marks, offRecord });
  }
}

// What the user types during the recording is kept with the meeting as soon as the archive has it.
const typed = new Map(); // From the id of a meeting to its { notes, noted }
function keepNotes(id) {
  const notes = typed.get(id);
  if (!notes || !meetings.get(id)) return;
  typed.delete(id); // First, because this function is called again for every change in the archive.
  meetings.update(id, notes).catch(() => showError(t('This browser could not save your notes. Copy them before you close the page.')));
}

async function prepareDesk(id) {
  const meeting = meetings.get(id);
  const documents = meeting ? await meetings.documentsOf(id).catch(() => []) : [];
  openDesk({ agenda: agendaOf(meeting, documents), total: meeting?.planned ? meeting.planned * 60 : limit, notes: meeting?.notes, noted: meeting?.noted, keep: (notes) => typed.set(id, notes) });
  if (meeting) showDetails(); // The notes are in one place at a time.
}

// Subtitles

function showCues() {
  cues = buildCues(current?.segments ?? []);
  activeCue = -1;
  $('cueNow').textContent = cues.length ? t('Play the audio, or pick a line below.') : t('Subtitles appear here.');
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
for (const type of ['timeupdate', 'seeked', 'loadedmetadata']) {
  player.addEventListener(type, () => {
    drawWaveform();
    syncCue();
  });
}

// Without a transcript, the details are all there is to see.
const isBare = () => !MOBILE && Boolean(current) && !current.segments.length && !busy && !live;
function showTab(name = tab) {
  tab = name;
  showTools();
}

// Shows the chosen view, and next to the tabs what can be done with it.
function showTools() {
  const bare = isBare();
  const hasSummaryTab = !MOBILE || Boolean(current?.summary?.text); // A phone only shows a summary that is already there.
  const chosen = bare ? 'details' : MOBILE && !(hasSummaryTab && tab === 'summary') ? 'text' : tab;
  $('views').hidden = bare || (MOBILE && !current?.segments.length);
  $('summaryTab').hidden = !hasSummaryTab;
  $('textTab').hidden = !hasSummaryTab;
  for (const view of ['text', 'cue', 'summary', 'ask', 'details', 'fun']) {
    $(`${view}View`).hidden = view !== chosen;
    $(`${view}Tab`).setAttribute('aria-pressed', String(view === chosen));
  }
  const hasSummary = chosen === 'summary' && Boolean(current?.summary?.text) && !$('summaryResult').hidden && !(writing && writing.id === current?.id && !writing.labels);
  $('undo').hidden = chosen !== 'text' || busy || Boolean(live) || earlier.length === 0;
  $('copy').hidden = !(hasSummary || (chosen === 'text' && current?.segments.length));
  $('mapToggle').hidden = !hasSummary || !canDraw(current.summary.text);
  $('summaryNew').hidden = !hasSummary || Boolean(writing);
  $('summaryUndo').hidden = !hasSummary || Boolean(writing) || !summariesBefore.get(current?.id)?.length;
  $('openPoints').hidden = !$('brief').children.length || !(chosen === 'details' || recording);
}
for (const view of ['text', 'cue', 'summary', 'ask', 'details', 'fun']) $(`${view}Tab`).addEventListener('click', () => showTab(view));

// Export

$('copy').addEventListener('click', async () => {
  const isSummary = tab === 'summary';
  try {
    await navigator.clipboard.writeText(isSummary ? current.summary.text : toText(current.segments, current.names));
    noteTaken(current.id, isSummary ? t('Copied the summary') : t('Copied the transcript'));
    $('copyLabel').textContent = t('Copied');
    setTimeout(() => ($('copyLabel').textContent = t('Copy')), 1500);
  } catch {
    showError(t('The browser did not allow copying.'));
  }
});

const exporters = {
  md: () => toMarkdown({ ...current, title: meetings.get(current.id)?.title, photos: photosOf(files).map(({ at, caption }) => ({ at, caption })) }),
  txt: () => toText(current.segments, current.names),
  srt: () => toSrt(cues, current.names),
  vtt: () => toVtt(cues, current.names),
  odt: async () => {
    const about = aboutFile();
    return toOdt(transcriptBlocks(current, { ...about, photos: await measured(photosOf(files)) }), about.file);
  },
  ods: () => toOds(transcriptSheets(current, aboutFile()), aboutFile().file),
};
// The title, date and language for an OpenDocument file
function aboutFile() {
  const meeting = meetings.get(current.id) ?? current;
  const language = ($('notes').value || mainLanguage(current.segments)) === 'nl' ? 'nl' : 'en';
  const start = meeting.at ?? meeting.when;
  const title = meetings.titleOf(meeting);
  return { title, language, date: start ? dateText(start, meeting.at ? current.duration : 0, language) : '', file: { title, language: WORDS[language].code, page: WORDS[language].page } };
}
const fileName = (item) => {
  const meeting = meetings.get(item.id) ?? item;
  return quietBase(meetings.timeOf(meeting) ?? Date.now()); // See packageName() in archive.js.
};

$('saveFirst').addEventListener('click', () => {
  $('downloads').open = false;
  download(toMarkdown({ ...current, title: t`${meetings.titleOf(meetings.get(current.id) ?? current)}: first version, as Thoth wrote it`, segments: current.original }), `${fileName(current)}-first-version.md`);
  noteTaken(current.id, t('Downloaded the first version of the transcript'));
});
$('saveRecording').addEventListener('click', () => {
  $('downloads').open = false;
  download(audio.mp3, `${fileName(current)}.mp3`);
  noteTaken(current.id, t('Downloaded the recording'));
});
$('savePackage').addEventListener('click', () => {
  $('downloads').open = false;
  exportMeetings([current.id]);
});

// Files that take a moment to make. The meeting on screen can be another one by then.
async function saveAs(make, name, note) {
  $('downloads').open = false;
  const { id } = current;
  try {
    download(await make(), name);
    noteTaken(id, note);
  } catch (error) {
    showError(t`The file could not be made: ${error.message}`);
  }
}
document.querySelectorAll('[data-export]').forEach((button) => {
  button.addEventListener('click', () => {
    const type = button.dataset.export;
    saveAs(exporters[type], `${fileName(current)}.${type}`, t`Downloaded the transcript (.${type})`);
  });
});

// What removes something asks first. After deleting, there is nothing left to show.
for (const [id, act] of [
  ['removeNames', askNames],
  ['removeSound', (meeting) => removeSound([meeting])],
  ['removeMeeting', async (meeting) => {
    if ((await removeMeetings([meeting])) && !MOBILE) toggleLibrary(true);
  }],
]) {
  $(id).addEventListener('click', () => {
    $('more').open = false;
    act(current.id);
  });
}

$('prepareNext').addEventListener('click', () => {
  $('more').open = false;
  prepareMeeting(meetings.get(current.id));
});

// A menu closes with Escape and with a click anywhere else.
for (const menu of document.querySelectorAll('.menu')) {
  document.addEventListener('click', ({ target }) => {
    if (!menu.contains(target)) menu.open = false;
  });
  menu.addEventListener('keydown', ({ key }) => {
    if (key !== 'Escape' || !menu.open) return;
    menu.open = false;
    menu.firstElementChild.focus();
  });
}

// A copy of every meeting, next to what Thoth keeps itself, or instead of it. In Edge and Chrome that goes to a folder, and in other
// browsers to Downloads.

// What happens once a transcript is complete.
async function complete(item, sound) {
  unwritten++;
  try {
    await sound.making;
    await meetings.countWaiting(item.id);
    await closeReceipt(item.id, sound.begun);
    sound.begun = undefined;
    if (archive.options.labels && !MOBILE) await archive.label(item.id);
    const where = $('autoSave').value;
    if (where === 'folder') await saveToFolder([item.id]);
    else if (where === 'downloads') await saveToDownloads(item.id);
  } catch (error) {
    showError(t`The meeting could not be saved as a file: ${error.message} It is still in Thoth.`);
  } finally {
    unwritten--;
  }
}

// The page can't see whether a download arrived, or was refused. So the meeting stays in the archive.
async function saveToDownloads(id) {
  const before = meetings.get(id);
  const made = await archive.pack([id]);
  const [blob, name] = vault.isOn() ? [await vault.seal(made.blob), made.name + vault.SEALED] : [made.blob, made.name];
  download(blob, name);
  await noteTaken(id, t('Saved to Downloads'));
  await archive.markCopied([before]);
  noteSaved(id, t`Sent to Downloads as “${name}”. Names and corrections you add now are not in that file.`);
}

function noteSaved(id, text) {
  if (current?.id !== id) return;
  $('savedNote').textContent = text;
  $('savedNote').hidden = false;
}

// One job after the other, because two can be about the same file.
function queue(job) {
  unwritten++;
  const next = saving.then(job).finally(() => unwritten--);
  saving = next.catch(() => {});
  return next;
}

const moves = () => $('autoSave').value === 'folder' && $('moveCopies').checked;
const folderReady = async () => Boolean(folder) && isAllowed(folder).catch(() => false);
// Tells which copies Thoth has seen, so that it doesn't offer its own.
const rememberCopy = async (name) => remember([await readCopy(folder, name)]);

async function saveToFolder(ids) {
  for (const id of ids) {
    await queue(async () => {
      if (!meetings.get(id)) return;
      try {
        if (!(await folderReady())) throw new DOMException('', 'NotAllowedError');
        await finishMatching();
        const { changed } = meetings.get(id);
        const name = await freeCopyName(folder, archive.packageName(meetings.get(id)));
        await writeCopy(folder, name, await archive.looseFiles(id));
        await rememberCopy(name);
        await meetings.update(id, { saved: { name, at: Math.max(changed, 1) }, unsaved: undefined, changed });
        await noteTaken(id, t('Copied to your folder for copies'));
        noteSaved(id, moves()
          ? t`Moved to the folder “${folder.name}”, as “${name}”. When you open another meeting, this one leaves Thoth’s list.`
          : t`Copied to the folder “${folder.name}”, as “${name}”. Your changes go into that copy too.`);
      } catch (error) {
        await meetings.update(id, { unsaved: true });
        if (error.name !== 'NotAllowedError') showError(t`The meeting could not be saved in “${folder?.name}”: ${error.message} It is still in Thoth.`);
      }
    });
  }
  await showCopies();
}

// A copy follows the changes in Thoth, if it is still there. Waits until the user pauses.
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

// `again` tells that this was tried before, so that the user doesn't get the same message twice.
async function rewrite(id, again) {
  const meeting = meetings.get(id);
  const { saved, changed } = meeting ?? {};
  if (!saved || !folder) return;
  try {
    if (!(await folderReady()) || !(await copyExists(folder, saved.name))) {
      if (meeting.anonymised && !again) showError(t`Thoth could not reach “${saved.name}” in “${folder.name}”, so the names are still in that file. Allow the folder again, or delete the file yourself.`);
      return;
    }
    await finishMatching();
    const wanted = archive.packageName(meeting);
    // A ZIP comes from an earlier version, which could also put the title in the name.
    const stays = saved.name.startsWith(wanted) && !isPackageName(saved.name);
    const name = stays ? saved.name : await freeCopyName(folder, wanted);
    await writeCopy(folder, name, await archive.looseFiles(id));
    await rememberCopy(name);
    if (!meetings.get(id)) return;
    await meetings.update(id, { saved: { ...saved, name, at: changed }, changed: meetings.get(id).changed });
    if (!stays) await removeCopy(folder, saved.name); // Only once the new one is complete
  } catch (error) {
    showError(t`The change could not be saved in “${folder.name}”: ${error.message} It is saved in Thoth.`);
  }
}

// Copies that missed a change, because the folder could not be reached then
const catchUp = () => {
  for (const { id, saved, changed } of meetings.all()) if (saved && saved.at < changed) queue(() => rewrite(id, true));
};

const isInFolder = async (meeting) => $('autoSave').value === 'folder' && (await folderReady()) && isWhole(folder, meeting).catch(() => false);

// Only what Thoth made, and only if the user asked for it.
async function removeFile({ saved }) {
  if (!archive.options.files || !saved || !(await folderReady())) return;
  await removeCopy(folder, saved.name).catch(() => showError(t`“${saved.name}” could not be removed from the folder “${folder.name}”.`));
}

// After encryption was switched on or off, or the password changed, the copies follow. If their folder can't be reached then,
// that waits until it can: `copiesWait` remembers it. With `must`, it fails instead.
async function matchAllCopies(must = false) {
  if (!folder || $('autoSave').value !== 'folder') return;
  await saveChoice('copiesWait', true);
  if (must && !(await askAccess(folder))) throw new Error(t`Thoth can’t reach the folder for copies, “${folder.name}”. Allow it, or switch the copies off first`);
  await queue(finishMatching).catch((error) => {
    if (must) throw error;
    showError(t`The copies in “${folder.name}” are not all changed yet: ${error.message}`);
  });
}
async function finishMatching() {
  if (!(await loadChoice('copiesWait')) || !(await folderReady())) return;
  const locked = await storedKeys();
  if (vault.isOn()) await writeCopyKey(folder, locked);
  const count = await matchCopies(folder, async (before, name) => {
    for (const { id, saved, changed } of meetings.all()) if (saved?.name === before) await meetings.update(id, { saved: { ...saved, name }, changed });
  });
  await remember(await listCopies(folder));
  // Written again, so that the names of documents go from the names of files too; see meetingFiles().
  if (vault.isOn() && count) for (const { id, saved, changed } of meetings.all()) if (saved) await meetings.update(id, { saved: { ...saved, at: 0 }, changed });
  if (!vault.isOn() && locked) await removeCopyKey(folder, locked);
  await saveChoice('copiesWait', undefined);
}

// Reading the folder back. Thoth remembers which copies it has seen, in the same database as the meetings. So after that is
// wiped, every copy counts as new, while a meeting that was deleted on purpose doesn't come back by itself.
let newFiles = []; // Copies in the folder that are new or changed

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
  if (MOBILE || $('autoSave').value !== 'folder' || (!everything && moves()) || !(await folderReady())) return;
  try {
    const seen = (await loadChoice('seen')) ?? {};
    const known = new Set(meetings.all().map(({ saved }) => saved?.name));
    const list = [];
    const fine = [];
    for (const file of await listCopies(folder)) {
      const { name } = file;
      if (!everything && (seen[name] === markOf(file) || (!(name in seen) && known.has(name)))) continue;
      if (/\.zip$/i.test(name) && !file.open && !(await holdsMeetings(file))) fine.push(file);
      else list.push(file);
    }
    if (fine.length) await remember(fine); // Something else that happens to be there
    newFiles = list;
  } catch (error) {
    showError(t`Thoth could not read the folder “${folder.name}”: ${error.message}`);
  }
  $('foundNote').hidden = newFiles.length === 0;
  $('foundNoteText').textContent = newFiles.length === 1 ? t`In “${folder.name}”, 1 meeting is new to Thoth or changed.` : t`In “${folder.name}”, ${newFiles.length} meetings are new to Thoth or changed.`;
}

async function readWaiting() {
  const list = newFiles;
  newFiles = [];
  $('foundNote').hidden = true;
  if (!list.length || !(await openCopies(folder, list))) return;
  toggleLibrary(true);
  await importFiles(list, async (id, { file, alone, meeting: { changed: at } }) => {
    const { changed } = meetings.get(id);
    // From now on, changes in Thoth go into that copy. Not into a file with more meetings or a password, because writing
    // this meeting there would lose the others or the password.
    await meetings.update(id, { ...(alone ? { saved: { name: file, at }, unsaved: undefined } : { copied: at }), changed });
  });
  await remember(list);
  showCopies();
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
  if (moves()) { // Otherwise they would leave again right away.
    $('moveCopies').checked = false;
    await archive.setOptions({ keepSaved: true });
  }
  await lookInFolder({ everything: true });
  $('settingsDialog').close();
  if (newFiles.length) readWaiting();
  else showError(t`There are no meetings in “${folder.name}”.`);
});

const unsaved = () => meetings.all().filter((meeting) => meeting.unsaved).map(({ id }) => id);
const notInFolder = () => meetings.all().filter((meeting) => !meeting.saved && meetings.kindOf(meeting) !== 'planned').map(({ id }) => id);

async function showCopies() {
  const where = $('autoSave').value;
  const count = where === 'folder' ? notInFolder().length : 0;
  $('copyOn').checked = Boolean(where);
  $('copyName').textContent = canPick() ? t('Also save a copy in another folder') : t('Also save a copy in Downloads');
  $('moveCopies').checked = !archive.options.keepSaved;
  $('moveRow').hidden = $('folderRead').hidden = where !== 'folder';
  $('folderChange').hidden = !where || !canPick();
  $('folderChange').textContent = where === 'folder' ? t('Change folder…') : t('Choose a folder…');
  $('folderMove').hidden = count === 0;
  $('folderMove').textContent = count === 1 ? t('Copy the meeting that isn’t there yet') : t`Copy the ${count} meetings that aren’t there yet`;
  $('copyHint').textContent = {
    '': canPick()
      ? t('When its transcript is done, every meeting is also saved in a folder you choose, such as on another disk. Thoth keeps its own.')
      : t('When its transcript is done, every meeting is also downloaded as one ZIP file. Thoth keeps its own. Only Edge and Chrome can save to a folder you choose.'),
    downloads: t('When its transcript is done, every meeting is also downloaded as one ZIP file. Changes you make later are not in it.'),
    folder: t`Every meeting gets a folder in “${folder?.name}”, with the transcript, the summary, the audio and the documents. It follows the changes you make in Thoth.`,
  }[where]
    + (where && vault.isOn() ? t(' The copies are encrypted too.') : '')
    + (where ? t(' If that folder is synchronised, for example with OneDrive or iCloud, the files leave this computer.') : '');
  const waiting = unsaved().length;
  const allowed = await folderReady();
  $('folderNote').hidden = $('autoSave').value !== 'folder' || !folder || (allowed && !waiting);
  $('folderNoteText').textContent = allowed
    ? t`Not saved in “${folder?.name}” yet: ${waiting === 1 ? t('1 meeting') : t`${waiting} meetings`}.`
    : t`The browser wants your permission before Thoth can save in “${folder?.name}” again.`;
  $('folderRetry').textContent = allowed ? t('Try again') : t('Allow');
}

// Thoth can't keep its copies among its own files.
async function isOwnFolder(picked) {
  const path = await door.picked?.resolve?.(picked).catch(() => null);
  return isHomeName(picked.name) || (Boolean(path) && (isHomeName(door.picked.name) || isHomeName(path[0])));
}

async function changeFolder() {
  let isSame;
  try {
    const picked = await pickFolder();
    if (!picked) return;
    if (await isOwnFolder(picked)) throw new Error(t('Thoth keeps its own data there. Choose another one'));
    isSame = Boolean(await folder?.isSameEntry(picked));
    folder = picked;
  } catch (error) {
    showError(t`This folder can’t be used: ${error.message}`);
    $('settingsDialog').close(); // Otherwise the message is behind it.
    return;
  }
  $('autoSave').value = 'folder';
  $('autoSave').dispatchEvent(new Event('change'));
  await saveFolder(folder).catch(() => {}); // Then it lasts until the page closes.
  if (!isSame) {
    for (const { id, saved, changed } of meetings.all()) if (saved) await meetings.update(id, { saved: undefined, changed }); // That was in the other folder.
    await saveChoice('seen', {}).catch(() => {});
  }
  if (vault.isOn()) await writeCopyKey(folder, await storedKeys()).catch((error) => showError(error.message));
  await showCopies();
  await saveToFolder(unsaved());
  await lookInFolder();
}

$('copyOn').addEventListener('change', async () => {
  const to = (value) => {
    $('autoSave').value = value;
    $('autoSave').dispatchEvent(new Event('change')); // Which remembers it
  };
  if (!$('copyOn').checked) {
    to('');
    if (!archive.options.keepSaved) await archive.setOptions({ keepSaved: true });
  }
  else if (!canPick()) to('downloads');
  else if (folder && (await askAccess(folder).catch(() => false))) to('folder');
  else await changeFolder();
  await showCopies();
  await lookInFolder();
});
$('folderChange').addEventListener('click', changeFolder);
$('moveCopies').addEventListener('change', async () => {
  const count = meetings.all().filter(({ saved, changed }) => saved && saved.at >= changed).length;
  const agreed = !$('moveCopies').checked || (await askFirst({
    title: t('Move meetings there?'),
    text: t`Meetings then leave Thoth once they are in “${folder.name}”: you can’t find, play or search them here any more.` + (count ? t` Now, that goes for ${count === 1 ? t('1 meeting') : t`${count} meetings`}.` : ''),
    small: t('They stay in that folder. “Read this folder back in” brings them back to Thoth.'),
    yes: t('Move them'),
  }));
  if (agreed) await archive.setOptions({ keepSaved: !$('moveCopies').checked });
  await showCopies();
  if (agreed) await cleanUp();
});
$('folderMove').addEventListener('click', async () => {
  if (await askAccess(folder)) saveToFolder(notInFolder());
});
$('folderRetry').addEventListener('click', async () => {
  showError();
  if (await askAccess(folder)) {
    await queue(finishMatching).catch((error) => showError(error.message));
    await saveToFolder(unsaved());
    catchUp();
    await lookInFolder();
  }
  showCopies();
});

// Summary

const hidesNames = () => $('hideNames').checked;
const namesAlwaysOut = () => archive.splitNames(archive.options.others);

// Asks before something goes to an outside service in which there still seem to be names. `texts` are what goes along, without
// the names that Thoth knows.
async function mayGoOut(texts) {
  const left = hidesNames() ? namesLeft(texts.filter(Boolean)) : [];
  if (!left.length) return true;
  const more = left.length > SHOWN_NAMES ? t` and ${left.length - SHOWN_NAMES} more` : '';
  return askFirst({
    title: t('There may still be names in this text'),
    text: t`Thoth replaces the names it knows. These words look like names too, and stay in the text: ${left.slice(0, SHOWN_NAMES).join(', ')}${more}.`,
    small: t('This is a guess: some may not be names, and others can be missing. To take a name out, add it to “Names that are always taken out” in Settings, under Privacy.'),
    yes: t('Go on'),
  });
}
const SHOWN_NAMES = 12;

// The texts about the open meeting that go along, as they go out
function textsOut(...more) {
  const { notes, noted } = chosenKind().id === 'filled' ? meetings.get(current.id) ?? {} : {};
  const documents = [...files.filter(({ use, text }) => use && text), ...typedAgenda()].flatMap(({ name, text }) => [name, text]);
  const hide = hiderFor(current, namesAlwaysOut());
  return [...current.segments.map(({ text }) => text), ...(more.length ? more : [...documents, $('own').value, ...[chosenKind(), chosenLevel()].map((item) => (item.own || item.changed) && item.text), notes, ...(noted ?? []).map(({ text }) => text)])].filter(Boolean).map(hide);
}

const buildRequest = () =>
  summaryRequest(current, {
    kind: chosenKind(),
    level: chosenLevel(),
    language: $('notes').value,
    times: $('times').checked,
    hideNames: hidesNames() && $('writer').value !== 'device',
    others: namesAlwaysOut(),
    brief: $('writer').value === 'device',
    own: $('own').value,
    documents: [...files.filter(({ use, text }) => use && text), ...typedAgenda()],
    notes: meetings.get(current.id)?.notes,
    noted: meetings.get(current.id)?.noted,
  });

// The agenda that the user typed counts as a document, unless there is one already.
function typedAgenda() {
  const agenda = meetings.get(current?.id)?.agenda;
  return agenda && !files.some(({ kind, use, text }) => kind === 'agenda' && use && text) ? [{ kind: 'agenda', name: 'Agenda', text: agenda }] : [];
}

// The kind of summary that fills in the user's notes is only there if there are any. With `fresh`, it is also chosen
// for a meeting in which the user typed notes, without changing the kind that Thoth remembers.
function offerNotes(fresh) {
  const { notes, noted } = meetings.get(current?.id) ?? {};
  const has = linesOf(notes).length > 0;
  const option = $('style').querySelector('[value=filled]');
  if (option) option.hidden = option.disabled = !has;
  const before = $('style').value;
  if (before === 'filled' && (!has || fresh)) showChoices('kinds', store.loadSettings().style ?? 'notes');
  if (option && has && fresh && noted?.some(({ at }) => at !== undefined) && !current.summary) $('style').value = 'filled';
  if ($('style').value !== before) showSummaryOptions();
}

function showFiles() {
  showSummaryRecap();
  const readable = files.filter(({ text }) => text);
  $('summaryDocuments').hidden = readable.length === 0;
  $('summaryFiles').replaceChildren(...readable.map((file) => {
    const label = element('label', '', { className: 'check' });
    const box = element('input', '', { type: 'checkbox', className: 'switch', checked: file.use });
    box.onchange = () => {
      file.use = box.checked;
      showSummaryRecap();
      meetings.putDocument(file);
    };
    label.append(box, `${file.name} (${KINDS[file.kind]})`);
    return label;
  }));
  $('summaryFilesHint').textContent = $('writer').value === 'external'
    ? (hidesNames() ? t('Their text goes along with the transcript. The names you gave are replaced there too.') : t('Their text goes along with the transcript, also with any names in it.'))
    : t('A template decides the headings, and the summary follows the order of an agenda.');
}

const TYPE_THIS = t('“Follow the instructions in this file.”');

async function saveRequest() {
  const { id } = current;
  if (!(await mayGoOut(textsOut())) || current?.id !== id) return;
  download(buildRequest(), `${fileName(current)}-to-summarise.md`);
  noteTaken(current.id, t('Downloaded the transcript for an external AI service'));
}

// What is set under the folded options.
function showSummaryRecap() {
  const used = files.filter(({ use, text }) => use && text).length;
  $('summaryRecap').textContent = [
    $('times').checked && chosenKind().times !== false && t('times'),
    used && (used === 1 ? t('1 document') : t`${used} documents`),
    typedAgenda().length > 0 && t('your agenda'),
    $('own').value.trim() && t('your own instructions'),
  ].filter(Boolean).join(', ');
}

function showSummaryOptions() {
  const onDevice = $('writer').value === 'device';
  const external = $('writer').value === 'external';
  document.querySelectorAll('.summaryOption').forEach((node) => (node.hidden = !onDevice && !external));
  $('externalWarning').hidden = $('clipboardHint').hidden = !external;
  $('timesLabel').hidden = chosenKind().times === false;
  $('hideNamesLabel').hidden = !external; // Nothing leaves this computer.
  $('hideNamesHint').hidden = !external || !$('hideNames').checked;
  $('saveRequest').hidden = onDevice;
  $('summaryCancel').hidden = !choosing;
  showSummaryRecap();
  $('summarise').textContent = onDevice ? t('Write the summary') : t('Copy instructions and transcript');
  $('summaryHint').textContent = onDevice
    ? t`${summariser().name} writes it on this computer, and the transcript stays here. It is a small model: check decisions, names and dates. You can choose another one in Settings, under Models.`
    : t`Paste the copied text into the service of your choice, or upload the file there and type: ${TYPE_THIS} Thoth sends nothing itself.`;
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
    $('writer').value = 'device';
  } else if (!canWrite() && offered) {
    const chosen = $('writer').value;
    $('writer').options[0].remove();
    $('writer').value = chosen === 'device' ? '' : chosen;
    dropWriter();
  }
  $('deviceSummary').disabled = fits() === 'no';
  $('deviceState').textContent = {
    no: t('This computer or browser can\u2019t run the summary model, so a summary needs an external AI service.'),
    maybe: t`This computer reports less than ${summariser().memory} GB of memory, so “Automatic” leaves it off. You can try it with “On”, with other apps closed.`,
    yes: canWrite() ? t`This computer can do it. ${summariser().name} writes the summaries.` : t('This computer can do it.'),
  }[fits()];
  showSummaryOptions();
  showAsk();
  showAskAll();
  showFun();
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
  if (writing.begun) closeReceipt(writing.id, writing.begun);
  writing = undefined;
  showSummary();
  showAnswers();
  showAskAll();
  showFun();
  showModels();
  refreshControls();
  updateWakeLock();
}

// The summary of the transcript on screen, also while it is being written.
function showSummary() {
  const own = Boolean(writing) && writing.id === current?.id && !writing.question && !writing.all;
  const fresh = own && !writing.labels; // While it chooses a title and tags, the summary is there already.
  const text = fresh && writing.text ? (writing.lines ? fillIn(writing.text, writing.lines) : writing.text) : current?.summary?.text;
  $('summaryWork').hidden = !own;
  $('summaryResult').hidden = !text || (choosing && !fresh);
  $('summaryForm').hidden = own || (Boolean(text) && !choosing);
  $('summaryCancel').hidden = !choosing;
  $('changeForm').hidden = own || !canWrite();
  const { by, date, cut, seconds } = current?.summary ?? {};
  $('summaryBy').textContent = fresh ? '' : t`Written on this computer by ${by}${seconds ? t` in ${shortTime(seconds)} min` : ''}, ${date}.${cut ? t(' It stopped early.') : ''}`;
  $('summaryText').replaceChildren(...(fresh ? markdownElements(text ?? '') : answerText(text ?? '')));
  $('downloadMap').hidden = !text || fresh || !canDraw(text);
  $('summaryOds').hidden = !text || !summarySheets(text).length;
  showTools();
  showMap(fresh);
}

// The summary as text or as a mind map
let asMap = false;
let drawn; // What the map on screen was made of
const mapTitle = () => meetings.titleOf(meetings.get(current.id) ?? current);
async function showMap(fresh = Boolean(writing) && writing.id === current?.id && !writing.question && !writing.labels) {
  const text = current?.summary?.text;
  const on = asMap && !fresh && Boolean(text) && canDraw(text);
  $('mapToggleLabel').textContent = on ? t('Show as text') : t('Mind map');
  $('summaryText').hidden = on;
  $('summaryMap').hidden = !on;
  if (!on) return;
  const title = mapTitle();
  const source = `${title}\n${text}`;
  if (drawn === source) return;
  drawn = source;
  const map = await drawMap(title, text);
  if (drawn !== source) return;
  map.style.minWidth = `${Math.round(map.width.baseVal.value * 0.75)}px`; // Smaller would be hard to read, so then it scrolls.
  $('summaryMap').replaceChildren(map);
  $('summaryMap').scrollLeft = ($('summaryMap').scrollWidth - $('summaryMap').clientWidth) / 2; // Starts in the middle
}
$('mapToggle').addEventListener('click', () => {
  asMap = !asMap;
  showMap();
});
$('summaryNew').addEventListener('click', () => {
  choosing = true;
  showSummary();
});
$('summaryCancel').addEventListener('click', () => {
  choosing = false;
  showSummary();
});
const mapMakers = {
  png: () => mapPicture(mapTitle(), current.summary.text),
  mm: () => toMm(mapTitle(), mapPoints(current.summary.text)),
  opml: () => toOpml(mapTitle(), mapPoints(current.summary.text)),
};
document.querySelectorAll('[data-map]').forEach((button) => {
  button.addEventListener('click', () => {
    const type = button.dataset.map;
    saveAs(mapMakers[type], `${fileName(current)}-mind-map.${type}`, t`Downloaded the mind map (.${type})`);
  });
});

// The brief: what came out of earlier meetings of the same series. Open at first for a meeting that still has to begin.
let briefFor; // The meeting that the brief is for
async function showOpenPoints() {
  const meeting = meetings.get(current?.id);
  const brief = meeting && (await readBrief(meeting));
  if (meeting?.id !== current?.id) return;
  const left = brief ? showBrief($('brief'), meeting, brief, (id) => openMeeting(id, 'summary')) : ($('brief').replaceChildren(), {});
  showTools();
  $('openPointsTitle').textContent = [t('From earlier meetings'), left.actions && (left.actions === 1 ? t('1 open action') : t`${left.actions} open actions`), left.points && t`${left.points} parked`].filter(Boolean).join(' · ');
  if (briefFor === meeting?.id) return;
  briefFor = meeting?.id;
  $('openPoints').open = Boolean(meeting) && meetings.kindOf(meeting) !== 'transcript';
}

async function keepSummary({ id, text: written, started, labels, question, fun, all, change, lines, style, language }, cut) {
  if (all) return; // Only on screen; see continueAll()
  if (change && cut) {
    if (current?.id === id) showError(t('The summary stays as it was, because the new version was not finished.'));
    return;
  }
  const text = change ? cleanChange(written) : lines ? fillIn(written, lines, { complete: !cut, language }) : written;
  if (fun) {
    if (!cut) await keepFun(id, fun, text); // Half a haiku is no haiku.
    return;
  }
  if (labels || !text.trim()) return;
  // The user can have opened another transcript in the meantime.
  const item = current?.id === id ? current : await meetings.load(id);
  if (!item) return;
  if (question) {
    const answer = { question, text: text.trim(), by: summariser().name, date: new Date().toLocaleString(), cut };
    item.answers = [answer, ...(item.answers ?? [])];
  } else {
    if (item.summary) summariesBefore.set(id, [...(summariesBefore.get(id) ?? []), item.summary].slice(-10));
    item.summary = { text: text.trim(), by: summariser().name, date: new Date().toLocaleString(), cut, seconds: started && (performance.now() - started) / 1000, style: change ? item.summary?.style : style };
  }
  const parked = question ? undefined : parkedIn(item.summary.text);
  const extra = parked && { parked: keepTicks(parked, meetings.get(id)?.parked) };
  if (meetings.get(id)) await meetings.save(item, extra).catch(() => showError(t('This browser could not save what the model wrote. Copy it before you close the page.')));
}

// The versions before a change, until the page closes. Not kept longer, because they can hold what the user took out.
const summariesBefore = new Map();
$('summaryUndo').addEventListener('click', () => {
  current.summary = summariesBefore.get(current.id).pop();
  const parked = parkedIn(current.summary.text);
  meetings.save(current, parked && { parked: keepTicks(parked, meetings.get(current.id)?.parked) }).catch(() => showError(t('This browser could not save the summary.')));
  showSummary();
});

const step = (text, progress) => {
  const place = writing?.all ? 'askAll' : writing?.fun ? 'fun' : writing?.question ? 'ask' : 'summary';
  $(`${place}Step`).textContent = text;
  if (progress === undefined) $(`${place}Progress`).removeAttribute('value');
  else $(`${place}Progress`).value = progress;
};

const writerHandlers = {
  downloading({ done, total }) {
    step(t`Downloading the summary model: ${megabytes(done)} of ${megabytes(total)}. If you stop, it goes on from there next time.`, done / total);
  },
  loading() {
    writing.waiting = false;
    store.setWriting(true);
    step(t('Starting the summary model…'));
    refreshStorage();
  },
  reading({ done }) {
    writing.waiting = false;
    writing.started ??= performance.now();
    store.setWriting(true);
    if (!writing.labels) step(done < 1 ? (writing.all ? t('Reading what was found…') : writing.change ? t('Reading…') : t('Reading the transcript…')) : writing.finding ? t('Choosing words to search for…') : writing.question ? t('Writing the answer…') : t('Writing the summary…'), done < 1 ? done : undefined);
  },
  text({ text }) {
    writing.text += text;
    if (writing.drawing || writing.labels) return;
    writing.drawing = true;
    requestAnimationFrame(() => {
      if (!writing) return;
      writing.drawing = false;
      if (writing.all) showAskAll();
      else if (writing.fun) showFun();
      else if (writing.question) showAnswers();
      else showSummary();
    });
  },
  async done({ stopped, cut }) {
    const { id, text, labels, question, begun, all, change, lines } = writing;
    if (all) {
      await continueAll(stopped, cut);
      return;
    }
    if (labels) {
      const found = !stopped && readLabels(text, archive.options.categories);
      if (found) await archive.applyLabels(id, found, {}, 'model');
      endWriting();
      return;
    }
    await keepSummary(writing, stopped || cut);
    if (!writing) return;
    if (question || change || stopped || cut || !archive.options.labels || !meetings.get(id)) {
      endWriting();
      return;
    }
    // The model is loaded now, and the summary is short, so a title and better tags take little time.
    const { categories } = archive.options;
    writing = { id, text: '', labels: true, begun };
    step(t('Choosing a title, a category and tags…'));
    showSummary();
    writer.postMessage({ type: 'write', model: $('summariser').value, request: labelRequest(lines ? fillIn(text, lines) : text, categories, $('notes').value || meetings.get(id).language), mayDownload: false });
  },
  tooLong() {
    const { question } = writing;
    endWriting();
    showError(question
      ? t('This meeting is too long to answer questions about on this computer. A larger model at an external AI service may manage it, but then the transcript leaves this computer.')
      : t('This meeting is too long to summarise on this computer. A larger model at an external AI service may manage it, but then the transcript leaves this computer.'));
  },
  // Part of the stored model is gone, for example because the browser made room. Starting again asks the user.
  async missing() {
    const { id, question, fun, all, change } = writing;
    dropWriter();
    await refreshStorage();
    if (all) {
      askAll(question);
      return;
    }
    if (id !== current?.id) return;
    if (fun) makeFun(fun);
    else if (question) ask(question);
    else if (change) changeSummary(change);
    else writeSummary();
  },
  error({ text: reason }) {
    const text = t(reason);
    const { waiting, labels, question } = writing;
    keepSummary(writing, true);
    dropWriter();
    refreshStorage();
    if (labels) return; // The summary is there, and that is what the user asked for.
    showError(waiting
      ? t`The summary model could not be downloaded: ${text}. What is already here is kept, so you can try again.`
      : question
        ? t`The answer could not be written on this computer: ${text}. Close other apps and try again, or choose another model under Models in Settings.`
        : t`The summary could not be written on this computer: ${text}. Close other apps and try again, or choose another model under Models in Settings.`);
  },
};

const writeSummary = () => {
  const style = $('style').value;
  const { notes } = meetings.get(current.id) ?? {};
  return startWriting({ style, ...(style === 'filled' && { lines: linesOf(notes), language: $('notes').value || mainLanguage(current.segments) }) }, () => ({ request: buildRequest() }));
};
const changeSummary = (wish) => startWriting({ change: wish }, () => ({ request: changeRequest(current, wish, $('changeTranscript').checked) }));
$('changeIdeas').append(...IDEAS.map((idea) => new Option(idea)));
$('changeForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const wish = $('change').value.trim();
  if (!wish || $('changeGo').disabled) return;
  await changeSummary(wish);
  if (!writing) return;
  $('change').value = '';
  $('changeTranscript').checked = false;
});

// `job` is added to `writing`, and `build` gives what the worker needs.
async function startWriting(job, build) {
  showError();
  if (writing) return;
  const begun = Date.now();
  const id = job.all ? undefined : current.id;
  const model = $('summariser').value;
  const mayDownload = !stored[model]?.complete;
  if (mayDownload) {
    // What fits in the browser says nothing about a folder.
    const { quota, usage } = (await navigator.storage?.estimate?.().catch(() => undefined)) ?? {};
    const needed = Object.values(summariser().files).reduce((sum, size) => sum + size, 0) - (stored[model]?.bytes ?? 0);
    if (!home() && quota - usage < needed) {
      showError(t`There is not enough free space in this browser for the summary model: it needs ${megabytes(needed)}.`);
      return;
    }
    if (!(await askToDownload(
      t`Download ${summariser().name}?`,
      t`Thoth needs this model to write summaries and answer questions on this computer. It comes from huggingface.co and its download servers, about ${megabytes(needed)}, and stays on this computer.`,
    ))) return;
    navigator.storage?.persist?.().catch(() => {});
  }
  if ((!job.all && current?.id !== id) || writing || busy || recording) return; // Something else began in the meantime.
  // The speech models make room in memory, and load again when they are needed.
  dropWorker();
  setModel('unknown');
  checkModel();
  if (!writer) {
    writer = startWorker('./writer.js', { type: 'module' });
    writer.onmessage = ({ data }) => (data.type === 'contact' ? noteContact(data) : writing && writerHandlers[data.type](data));
    writer.onerror = (event) => writing && writerHandlers.error({ text: event.message || t('it did not start') });
  }
  writing = { id, text: '', waiting: true, begun, ...job };
  if (!job.question && !job.change) choosing = false;
  step(t('Starting the summary model…'));
  writer.postMessage({ type: 'write', model, mayDownload, ...build() });
  showSummary();
  showAnswers();
  showAskAll();
  showFun();
  refreshControls();
  updateWakeLock();
  $(job.all ? 'askAllWork' : job.fun ? 'funWork' : job.question ? 'askWork' : 'summaryWork').scrollIntoView({ block: 'nearest' });
}

// Questions

const ask = (question) => startWriting({ question }, () => askRequest(current, question));

function showAsk() {
  const here = canWrite();
  $('askWarning').hidden = here;
  $('askGo').textContent = here ? t('Ask') : t('Copy question and transcript');
  $('askHint').textContent = here
    ? t`${summariser().name} answers on this computer, and nothing leaves it. The first question about a meeting takes the longest, because the model then reads the transcript. It makes mistakes: click a time to hear what was said.`
    : t('Paste the copied text into the service of your choice. Thoth sends nothing itself.');
}

// Markdown, with buttons for the times in it.
function answerText(text) {
  return withButtons(markdownElements(text), (piece) => {
    const parts = findTimes(piece).map(({ text: part, at }) => {
      if (at === undefined || !audio || at > audio.duration) return part;
      return element('button', part, { type: 'button', className: 'jump', title: t('Listen from here'), onclick: () => playFrom(at) });
    });
    // A button needs no brackets around it.
    for (let i = 1; i < parts.length - 1; i++) {
      if (typeof parts[i] === 'string' || !/\[$/.test(parts[i - 1]) || !/^\]/.test(parts[i + 1])) continue;
      parts[i - 1] = parts[i - 1].slice(0, -1);
      parts[i + 1] = parts[i + 1].slice(1);
    }
    return parts;
  });
}

// Replaces every piece of text in `nodes` by what `cut` makes of it.
function withButtons(nodes, cut) {
  for (const node of nodes) {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    for (const piece of texts) piece.replaceWith(...cut(piece.data));
  }
  return nodes;
}

function showAnswers() {
  const own = Boolean(writing?.question) && !writing.fun && !writing.all && writing.id === current?.id;
  $('askWork').hidden = !own;
  const cards = (current?.answers ?? []).map((answer) => {
    const card = element('article', '');
    const row = element('div', '', { className: 'row' });
    const remove = element('button', '', { type: 'button', className: 'quiet', title: t('Delete'), ariaLabel: t('Delete this answer') });
    remove.append(icon('bin'));
    remove.onclick = () => {
      current.answers = current.answers.filter((other) => other !== answer);
      saveCorrection();
      showAnswers();
    };
    row.append(element('h3', answer.question, { className: 'grow' }), remove);
    const by = element('p', `${answer.by}, ${answer.date}.${answer.cut ? t(' It stopped early.') : ''}`, { className: 'muted' });
    card.append(row, ...answerText(answer.text), by);
    return card;
  });
  if (own) {
    const card = element('article', '');
    card.append(element('h3', writing.question), ...markdownElements(writing.text));
    cards.unshift(card);
  }
  $('answers').replaceChildren(...cards);
}

$('askForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const question = $('question').value.trim();
  if (!question || $('askGo').disabled) return;
  if (canWrite()) {
    await ask(question);
    if (writing) $('question').value = '';
    return;
  }
  try {
    const { id } = current;
    if (!(await mayGoOut(textsOut(question))) || current?.id !== id) return;
    await navigator.clipboard.writeText(askElsewhere(current, question, hidesNames(), namesAlwaysOut()));
    noteTaken(current.id, t('Copied the transcript for an external AI service'));
    $('askHint').textContent = t('Copied. Thoth sends nothing itself: paste it where you want.');
  } catch {
    showError(t('The browser did not allow copying.'));
  }
});

// Questions about all meetings, or those that the filters leave. The answers stay on screen until the page closes: kept
// longer, they would tell about meetings that were deleted or lost their names.

let allAnswers = []; // [{ question, text, sources, by, date, cut }]
const askable = () => listedMeetings().filter(({ words }) => words);

// First the model thinks of words to search for, then Thoth searches, and then the model reads what was found.
const askAll = (question) => startWriting({ all: true, question, finding: true, ids: askable().map(({ id }) => id) }, () => ({ request: searchRequest(question) }));

async function passagesFor(question, ids, more, change = (meeting) => meeting) {
  const list = [];
  for (const id of ids) {
    const found = await meetings.load(id).catch(() => undefined);
    const meeting = found && { ...found, title: meetings.titleOf(found) };
    if (!meeting) continue;
    const shown = change(meeting);
    list.push({ id, title: shown.title, when: meetings.timeOf(meeting), passages: passagesOf(shown) });
  }
  const words = wordsOfQuestion(question);
  const found = findPassages(list, words, more);
  return found.length || words.length ? found : newestSummaries(list);
}

async function continueAll(stopped, cut) {
  const own = writing;
  const { question, text, finding, ids, sources } = own;
  if (finding && !stopped) {
    step(t('Searching your meetings…'));
    const found = await passagesFor(question, ids, readWords(text));
    if (writing !== own) return; // Stopped in the meantime
    if (found.length) {
      Object.assign(writing, { finding: false, text: '', sources: found.map(({ passages, ...source }) => ({ ...source, anonymised: meetings.get(source.id)?.anonymised })) });
      writer.postMessage({ type: 'write', model: $('summariser').value, mayDownload: false, request: askAllRequest(question, found) });
      return;
    }
    allAnswers.unshift({ question, text: t('Nothing in these meetings fits this question. Try other words.'), sources: [] });
  } else if (!finding && text.trim()) allAnswers.unshift({ question, text: text.trim(), sources, by: summariser().name, cut: stopped || cut });
  endWriting();
}

async function openAt(id, at) {
  if (!(await openMeeting(id, at === undefined ? 'summary' : 'text')) || at === undefined) return;
  const index = current.segments.findLastIndex(({ start }) => start <= at + 1);
  paragraphs()[index]?.scrollIntoView({ block: 'center' });
  paragraphs()[index]?.querySelector('.listen').focus({ preventScroll: true });
  if (audio) player.currentTime = at;
}

const sourceName = ({ title, when }) => `${title}, ${new Date(when).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })}`;

function allAnswerCard({ question, text, sources, by, cut }, remove) {
  const card = element('article', '');
  const row = element('div', '', { className: 'row' });
  row.append(element('h3', question, { className: 'grow' }));
  if (remove) {
    const button = element('button', '', { type: 'button', className: 'quiet', title: t('Delete'), ariaLabel: t('Delete this answer'), onclick: remove });
    button.append(icon('bin'));
    row.append(button);
  }
  const known = sources.filter(({ id }) => meetings.get(id));
  const used = new Set();
  const nodes = withButtons(markdownElements(text), (piece) => findSources(piece, known).map(({ text: part, number, at }) => {
    if (number === undefined) return part;
    used.add(number);
    const source = known.find((one) => one.number === number);
    return element('button', part, { type: 'button', className: 'jump source', title: sourceName(source), onclick: () => openAt(source.id, at) });
  }));
  card.append(row, ...nodes);
  if (used.size) {
    const list = element('ul', '', { className: 'sources' });
    list.append(...known.filter(({ number }) => used.has(number)).map((source) => {
      const item = element('li', `${source.number} `);
      item.append(element('button', sourceName(source), { type: 'button', className: 'jump', onclick: () => openAt(source.id) }));
      return item;
    }));
    card.append(list);
  }
  if (by) card.append(element('p', `${by}.${cut ? t(' It stopped early.') : ''}`, { className: 'muted' }));
  return card;
}

function showAskAll() {
  const here = canWrite();
  const count = askable().length;
  const own = Boolean(writing?.all);
  $('askAllWarning').hidden = here;
  $('askAllGo').textContent = here ? t('Ask') : t('Copy question and passages');
  $('askAllGo').disabled = Boolean(writing) || isRunning() || !count;
  $('askAllScope').textContent = count === 0 ? t('The list below has no meeting with a transcript.') : count === 1 ? t('Asks the 1 meeting with a transcript in the list below.') : t`Asks the ${count} meetings with a transcript in the list below. Filter the list to ask fewer.`;
  $('askAllHint').textContent = here
    ? t`Thoth searches for passages that fit, and ${summariser().name} reads only those, on this computer. So it can miss something that was said in other words. Click a source to check it. Answers disappear when you close Thoth.`
    : t('Thoth searches for passages that fit, and copies them with your question. Paste them into the service of your choice. Thoth sends nothing itself.');
  $('askAllWork').hidden = !own;
  $('allAnswers').replaceChildren(
    ...(own && !writing.finding ? [allAnswerCard({ ...writing, by: undefined })] : []),
    ...allAnswers.map((answer) => allAnswerCard(answer, () => {
      allAnswers = allAnswers.filter((other) => other !== answer);
      showAskAll();
    })),
  );
}
$('askAllOpen').addEventListener('click', () => {
  $('askAll').hidden = !$('askAll').hidden;
  $('askAllOpen').setAttribute('aria-expanded', String(!$('askAll').hidden));
  showAskAll();
  if (!$('askAll').hidden) $('askAllQuestion').focus();
});
$('askAllForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const question = $('askAllQuestion').value.trim();
  if (!question || $('askAllGo').disabled) return;
  if (canWrite()) {
    await askAll(question);
    if (writing) $('askAllQuestion').value = '';
    return;
  }
  const hidden = hidesNames() ? hideEverywhere(meetings.all(), namesAlwaysOut()) : undefined;
  // The search is in the same words as the passages, so also without names.
  const asked = hidden ? hidden.hide(question) : question;
  const found = await passagesFor(asked, askable().map(({ id }) => id), [], hidden?.meeting);
  if (!found.length) {
    $('askAllHint').textContent = t('Nothing in these meetings fits this question. Try other words.');
    return;
  }
  try {
    if (!(await mayGoOut([asked, ...found.flatMap(({ title, passages }) => [title, ...passages.map(({ text }) => text)])]))) return;
    await navigator.clipboard.writeText(askAllRequest(asked, found));
    for (const { id } of found) await noteTaken(id, t('Copied passages for an external AI service'));
    $('askAllHint').textContent = t`Copied, with passages from ${found.length === 1 ? t('1 meeting') : t`${found.length} meetings`}. Thoth sends nothing itself: paste it where you want.` + ($('hideNames').checked ? t(' The names you gave to speakers are replaced by Person A, B and so on, as set on the Summary tab.') : '');
  } catch {
    showError('The browser did not allow copying.');
  }
});

// For fun: { haiku, said } with { text, by, date } are kept with the meeting. Fortune cookies are not, because they are always there.

const FUN = { haiku: t('Write a haiku'), said: t('Translate the meeting') };
const makeFun = (kind) => startWriting({ fun: kind, question: FUN[kind] }, () =>
  kind === 'haiku' ? haikuRequest(current, current.fun?.haiku?.text) : saidRequest(current, $('directness').value));

async function keepFun(id, kind, text) {
  const item = current?.id === id ? current : await meetings.load(id);
  if (!item) return;
  let result;
  if (kind === 'haiku') result = cleanHaiku(text);
  else {
    const rows = readSaid(text, item);
    result = rows.length ? saidTable(rows) : t('Everybody said exactly what they meant. Or the model found nothing.');
  }
  if (!result) return;
  item.fun = { ...item.fun, [kind]: { text: result, by: summariser().name, date: new Date().toLocaleString() } };
  await meetings.save(item);
}

function showFunTab() {
  const any = ['bingo', 'price', 'haiku', 'said', 'fortune'].some((kind) => $(kind).checked);
  $('funTab').hidden = !any;
  if (!any && tab === 'fun') showTab('text');
}

function showFun() {
  const on = (kind) => $(kind).checked;
  showCost();
  showFunTab();
  $('funNote').hidden = canWrite() || !(on('haiku') || on('said'));
  $('funWork').hidden = !(writing?.fun && writing.id === current?.id);
  for (const kind of ['haiku', 'said']) {
    $(`${kind}Card`).hidden = !on(kind);
    const made = current?.fun?.[kind];
    $(`${kind}Go`).textContent = made ? { haiku: t('Another one'), said: t('Again') }[kind] : FUN[kind];
    $(`${kind}Go`).disabled = !canWrite() || !current?.segments.length || Boolean(writing) || busy || Boolean(live) || Boolean(recording);
    $(`${kind}By`).textContent = made ? `${made.by}, ${made.date}.` : '';
  }
  const haiku = current?.fun?.haiku?.text;
  $('haikuText').hidden = !haiku;
  $('haikuText').textContent = haiku ?? '';
  if (haiku) {
    const counts = haiku.split('\n').map((line) => syllables(line, mainLanguage(current.segments)));
    $('haikuBy').textContent += counts.join() === '5,7,5' ? t(' 5, 7 and 5 syllables, by Thoth\'s count.') : t` ${counts.join(', ')} syllables, by Thoth's count. The poet took liberties.`;
  }
  $('saidText').replaceChildren(...answerText(current?.fun?.said?.text ?? ''));
  $('cookieCard').hidden = !on('fortune');
  $('cookieGo').disabled = !current?.segments.length;
  if (fortune.id !== current?.id) $('cookieText').hidden = true;
}

let fortune = {}; // { id, next }, which one of the meeting's cookies comes next
for (const kind of ['haiku', 'said']) $(`${kind}Go`).addEventListener('click', () => makeFun(kind));
$('cookieGo').addEventListener('click', () => {
  const found = cookies(current);
  if (fortune.id !== current.id) fortune = { id: current.id, next: Math.floor(Math.random() * Math.min(5, found.length)) };
  const { text, at } = found[fortune.next % found.length] ?? {};
  fortune.next++;
  $('cookieText').hidden = false;
  $('cookieText').replaceChildren(...(text ? [element('span', text), ...answerText(`[${shortTime(at)}]`)] : [t('Empty. Nobody said anything wise.')]));
});

for (const id of ['summaryStop', 'askStop', 'funStop', 'askAllStop']) $(id).addEventListener('click', () => {
  if (writing.text || writing.labels) {
    step(t('Stopping…'));
    writer.postMessage({ type: 'stop' }); // Keeps what is written, and the model.
  } else {
    dropWriter();
    refreshStorage();
  }
});
$('summarySave').addEventListener('click', () => {
  $('downloads').open = false;
  download(`${current.summary.text}\n`, `${fileName(current)}-summary.md`);
  noteTaken(current.id, t('Downloaded the summary'));
});
$('summaryOdt').addEventListener('click', () => saveAs(() => toOdt(summaryBlocks(current.summary.text, aboutFile()), aboutFile().file), `${fileName(current)}-summary.odt`, t('Downloaded the summary (.odt)')));
$('summaryOds').addEventListener('click', () => saveAs(() => toOds(summarySheets(current.summary.text), aboutFile().file), `${fileName(current)}-tables.ods`, t('Downloaded the tables in the summary (.ods)')));
window.addEventListener('pagehide', () => store.setWriting(false)); // Doesn't happen when the browser ends the page.

$('saveRequest').addEventListener('click', saveRequest);
$('summarise').addEventListener('click', async () => {
  if ($('writer').value === 'device') {
    writeSummary();
    return;
  }
  showError();
  const { id } = current;
  if (!(await mayGoOut(textsOut())) || current?.id !== id) return;
  try {
    await navigator.clipboard.writeText(buildRequest());
    noteTaken(current.id, t('Copied the transcript for an external AI service'));
  } catch {
    showError(t('The browser did not allow copying. Use “Download as a file” instead.'));
    return;
  }
  $('summaryStatus').textContent = t`Copied. Paste it with ${/Mac/.test(navigator.platform) ? '⌘V' : 'Ctrl+V'}. If it becomes an attachment, also type: ${TYPE_THIS}`;
  $('summaryStatus').hidden = false;
});

// History

function showHistory() {
  const items = meetings.all().filter((meeting) => MOBILE || meetings.kindOf(meeting) !== 'planned');
  $('historyPanel').hidden = items.length === 0;
  $('libraryOpen').hidden = MOBILE;
  $('clearHistory').hidden = !MOBILE;
  const waiting = archive.withoutCopy().length;
  $('sendAll').hidden = !MOBILE || waiting < 2; // One goes from its own screen.
  $('sendAllLabel').textContent = t`Send ${waiting} recordings to computer`;
  $('libraryCount').textContent = meetings.all().length || '';
  $('history').replaceChildren(
    ...items.slice(0, MOBILE ? undefined : RECENT).map((item) => {
      const row = element('li', '');
      const title = meetings.titleOf(item);
      const open = element('button', title, { type: 'button', className: 'open' });
      const when = new Date(meetings.timeOf(item)).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
      open.append(element('span', [when, meetings.kindOf(item) === 'planned' ? t('planned') : item.batch ? countText(item.photos?.length, item.marks?.length) : lengthOf(item.duration ?? 0), MOBILE ? (meetings.hasCopy(item) ? t('sent') : t('not sent yet')) : meetings.kindOf(item) === 'recording' && t('not transcribed')].filter(Boolean).join(' · '), { className: 'muted' }));
      if (item.id === current?.id) open.setAttribute('aria-current', 'true');
      open.onclick = () => openMeeting(item.id);
      row.append(open);
      return row;
    }),
  );
  refreshControls();
}

// Something in the archive changed, here or in another tab.
function onArchive(ids) {
  for (const id of ids) {
    keepNotes(id);
    if (!meetings.get(id) || meetings.get(id).anonymised) summariesBefore.delete(id);
  }
  // An answer about a meeting that is gone, or that lost its names, goes too.
  allAnswers = allAnswers.filter(({ sources }) => sources.every((source) => meetings.get(source.id) && Boolean(meetings.get(source.id).anonymised) === Boolean(source.anonymised)));
  showHistory();
  refreshLibrary(ids);
  if (ids.includes(current?.id) && !$('details').contains(document.activeElement)) showDetails(current.id);
  showOpenPoints();
  if (current && ids.includes(current.id)) {
    const meeting = meetings.get(current.id);
    const gone = !meeting && !busy && !live && !writing && !current.again;
    if (gone || (meeting && (Boolean(meeting.anonymised) !== Boolean(current.anonymised)))) showAgain(current.id);
    else {
      if (meeting && !meeting.recording && audio?.recording === current.recording && meeting.soundRemoved) closeAudio();
      showFacts();
      offerNotes();
      showMap(); // It has the title in the middle.
      readDocuments();
      refreshControls();
    }
  }
  follow(ids);
}

const isBusyWith = (id) => (current?.id === id && (busy || Boolean(live))) || writing?.id === id || (audio?.meeting === id && busy);

async function cleanUp() {
  if (MOBILE) return;
  const text = await archive.cleanUp((id) => id === current?.id || isBusyWith(id), removeFile, isInFolder).catch((error) => {
    showError(t`Cleaning up did not work: ${error.message}`);
  });
  if (!text) return;
  $('cleanNoteText').textContent = t`Automatic clean-up: ${text}.`;
  $('cleanNote').hidden = false;
}
$('cleanNoteClose').addEventListener('click', () => ($('cleanNote').hidden = true));

function toggleLibrary(open, id) {
  if (open) {
    if (isRunning()) player.pause();
    else closeMeeting();
  }
  libraryOpen = open;
  refreshControls();
  if (open) openLibrary(id);
}
$('libraryOpen').addEventListener('click', () => toggleLibrary(true));
$('backLabel').textContent = MOBILE ? t('Back') : t('Recordings');
$('sendAll').addEventListener('click', () => exportMeetings(archive.withoutCopy().map(({ id }) => id)));

setUpOriginals({ folders: () => [folder, door.picked].filter(Boolean) });
setUpStorage({
  ask: askFirst,
  copies: { match: matchAllCopies },
  openStorage: () => openSettings('storage'),
  showError,
  isRunning: () => isRunning() || Boolean(writing) || modelState === 'loading',
  isOpen: (id) => id === current?.id || isBusyWith(id),
  removeModel,
  readFiles(files, onRead) {
    toggleLibrary(true);
    return importFiles(files, onRead);
  },
});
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
        if (saved && (await copyExists(folder, saved.name))) await queue(() => rewrite(id));
        else await saveToFolder([id]);
      }
    } else asFile();
  },
  ask: askFirst,
  open: openMeeting,
  isBusyWith,
  cleanUp,
  documentsChanged: (id) => id === current?.id && readDocuments(),
  rename: renameMeeting,
  isRunning,
  canTranscribe: () => !MOBILE && modelState !== 'unsupported',
  async merged(id, again) {
    if ($('autoSave').value === 'folder' && !again) saveToFolder([id]);
    if (again) {
      wholeAgain.add(id);
      this.transcribe([id]);
    } else if (!isRunning()) await openMeeting(id);
  },
  transcribe(ids) {
    if (MOBILE || modelState === 'unsupported') return;
    toTranscribe.push(...ids);
    transcribeNext();
  },
  isRecording: (id) => session?.meeting === id,
  listChanged: showAskAll,
  transcriptFacts,
  receipt: (id) => (meetings.get(id)?.receipt?.from ? { text: headline(meetings.get(id).receipt), open: openReceipt } : undefined),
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
  if (await askFirst({ title: t('Delete everything?'), text: t('All transcripts and recordings are removed from this browser. This can’t be undone.'), small: '', yes: t('Delete all') })) meetings.remove(ids);
});

// Settings and start

for (const id of ['language', 'askLanguage']) $(id).append(...Object.entries(LANGUAGES).map(([code, name]) => new Option(name, code)));
const settings = store.loadSettings();
if (MOBILE) for (const name of ['words', 'bingo', 'price', 'haiku', 'said', 'fortune', 'live', 'openFile']) delete settings[name]; // For computers only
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
setUpKinds({ ask: askFirst, showError, onChange: () => { offerNotes(); showSummaryOptions(); } });
showChoices('kinds', settings.style);
showChoices('levels', settings.detail);
const firstChoices = { style: $('style').value, detail: $('detail').value };
$('kindsOpen').addEventListener('click', () => openSettings('summary'));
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
$('words').value = settings.words ?? '';
$('words').addEventListener('change', showWordsButton);
$('bingo').checked = settings.bingo === true;
$('phrases').value = settings.phrases || PHRASES;
$('phrases').addEventListener('change', () => ($('phrases').value ||= PHRASES));
$('price').checked = settings.price === true;
const validNumber = (id, most, fallback) => {
  const check = (value) => ($(id).value = Math.min(most, Math.max(1, Math.round(value) || fallback)));
  check(settings[id]);
  $(id).addEventListener('change', () => check($(id).value));
};
validNumber('people', 1000, 4);
validNumber('rate', 10000, 75);
fill('unit', namesOf(UNITS), 'coffee');
for (const id of ['bingo', 'phrases']) $(id).addEventListener('change', showBingo);
for (const id of ['price', 'people', 'rate', 'unit']) {
  $(id).addEventListener('change', () => {
    showRecorder();
    showCost();
    showBitterbal();
    loadBitterbal();
  });
}
showBitterbal();
loadBitterbal();
fill('directness', namesOf(DIRECTNESS), 'hague');
for (const id of ['haiku', 'said', 'fortune']) {
  $(id).checked = settings[id] === true;
  $(id).addEventListener('change', showFun);
}
$('quiet').checked = settings.quiet !== false;
$('talk').value = settings.talk ?? '';
if ($('talk').selectedIndex < 0) $('talk').value = '';
showBingo();
$('openFile').checked = settings.openFile === true;
const showOpenFile = () => ($('choose').hidden = $('chooseHere').hidden = !$('openFile').checked);
$('openFile').addEventListener('change', showOpenFile);
showOpenFile();
for (const id of ['limit', 'limitMinutes']) $(id).addEventListener('change', setLimit);
setLimit();

// Before the loop below, which remembers the choice as soon as it changes.
$('interface').append(...Object.entries(INTERFACES).map(([code, name]) => new Option(name, code)));
$('interface').value = Object.hasOwn(INTERFACES, settings.interface ?? '') ? settings.interface : '';

const PHONE_SETTINGS = ['photosToo', 'interface', 'speech', 'language', 'mode', 'limit', 'limitMinutes', 'quiet'];
const SETTINGS = MOBILE ? PHONE_SETTINGS : ['interface', 'speech', 'language', 'mode', 'source', 'limit', 'limitMinutes', 'live', 'openFile', 'autoSave', 'deviceSummary', 'summariser', 'writer', 'style', 'detail', 'notes', 'times', 'hideNames', 'own', 'words', 'bingo', 'phrases', 'price', 'people', 'rate', 'unit', 'quiet', 'talk', 'haiku', 'said', 'fortune', 'directness'];
for (const id of SETTINGS) {
  $(id).addEventListener('change', () =>
    store.saveSettings({ ...store.loadSettings(), ...Object.fromEntries(SETTINGS.filter((name) => name !== 'style' || $('style').value !== 'filled').map((name) => [name, $(name).type === 'checkbox' ? $(name).checked : $(name).value])) }),
  );
}
// Opening the page again is the only way to translate everything on it.
$('interface').addEventListener('change', () => location.reload());
$('photosTooHint').textContent = IPHONE
  ? t('For photos you take in Thoth. A web page can’t do this by itself on an iPhone or iPad, so Thoth shows one button for all new photos of a meeting.')
  : t('For photos you take in Thoth. They go to the Downloads folder, which most photo apps show as an album.');
$('fullVersionRow').hidden = !TABLET;
$('fullVersion').checked = !MOBILE;
$('fullVersion').addEventListener('change', () => {
  store.saveSettings({ ...store.loadSettings(), fullVersion: $('fullVersion').checked });
  location.reload();
});
$('deviceSummary').addEventListener('change', showWriters);
if (store.wasWriting()) {
  $('deviceSummary').value = 'off';
  $('deviceSummary').dispatchEvent(new Event('change'));
  showError(t('The browser restarted this page while it wrote a summary, probably because memory ran out. Summaries on this computer are now off. You can turn them on again in Settings.'));
}

// What the folded card is set to.
function showRecap() {
  const minutes = chosenLimit() / 60;
  $('recordRecap').textContent = [
    SOURCES[$('source').value]?.short,
    $('language').value ? LANGUAGES[$('language').value] : t('Automatic language'),
    $('mode').selectedOptions[0].text,
    minutes ? t`Stops after ${minutes} min` : t('No time limit'),
  ].filter(Boolean).join(' · ');
}
$('recordSettings').addEventListener('change', showRecap);

// Offers only what this browser can record.
async function showSources() {
  const sources = await recordingSources();
  const showHint = () => {
    const { value } = $('source');
    if (value !== 'mic') $('sourceHint').textContent = SOURCES[value].hint + CALL_ADVICE;
    else if (sources.length === 1) $('sourceHint').textContent = t('This browser can record only the microphone. Edge and Chrome can also record the sound of a call.');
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
  if (name === 'storage') showStorage();
  settingsTabs.forEach((tab) => {
    const chosen = tab.dataset.pane === name;
    tab.setAttribute('aria-pressed', String(chosen));
    $(`${tab.dataset.pane}Pane`).hidden = !chosen;
  });
  $('panes').scrollTop = 0;
}
settingsTabs.forEach((tab) => tab.addEventListener('click', () => showPane(tab.dataset.pane)));
function openSettings(pane) {
  showCopies();
  if (!MOBILE) {
    showOptions();
    showSummarySettings();
  }
  showPane(pane);
  $('settingsDialog').showModal();
}
$('settingsOpen').addEventListener('click', () => openSettings('recording'));
$('setupOpen').addEventListener('click', () => openSettings('models'));

window.addEventListener('beforeunload', (event) => {
  if (recording || busy || writing || unwritten) event.preventDefault();
});

if (DEV) {
  document.title = `Thoth dev: ${document.title.split(': ')[1]}`;
  $('devLabel').hidden = false;
}
openGuard();
$('autoSave').value = !MOBILE && ['downloads', ...(canPick() ? ['folder'] : [])].includes(settings.autoSave) ? settings.autoSave : '';
loadFolder().catch(() => undefined).then((found) => {
  folder ??= found;
  if (!folder && $('autoSave').value === 'folder') $('autoSave').value = '';
  showCopies();
});
showRecap();
showSources();
if (MOBILE) {
  // These have no place on the first screen of a phone.
  $('phoneLimit').append($('limit').closest('label'), $('limitCustom'));
  $('phoneLanguage').append($('language').closest('label'), $('mode').closest('label'));
  document.querySelector('[data-pane=models]').textContent = t('Transcribing');
  $('historyHint').textContent = (TABLET ? '' : t('This phone keeps the last 20, and older ones that you haven’t sent yet.'))
    + (SAFARI ? t(' Safari can delete everything after a week without a visit, so send them soon.') : '');
}
$('historyHint').hidden = !MOBILE;
refreshControls();
checkModel();

(async () => {
  await archive.loadOptions();
  // The user can have chosen something else while this was loading.
  showChoices('kinds', $('style').value === firstChoices.style ? settings.style : undefined);
  showChoices('levels', $('detail').value === firstChoices.detail ? settings.detail : undefined);
  showSummaryOptions();
  await meetings.openMeetings(onArchive);
  if (meetings.problem()) showError(t`Thoth can’t reach its archive in this browser, so nothing is kept: ${meetings.problem().message}`);
  tellDamaged();
  showPlace();
  showHistory();
  folder ??= await loadFolder().catch(() => undefined);
  showCopies();
  await cleanUp();
  if (!MOBILE && folder && $('autoSave').value === 'folder') catchUp();
  await lookInFolder();
  await restoreRecordings();
  await dropEmptyBatches();
  archive.copyReferences().then((broken) => {
    if (broken.length) showError(t`Thoth can’t read all sound or documents of ${broken.map((meeting) => `“${meetings.titleOf(meeting)}”`).join(', ')} any more, because the file they came from was moved, changed or deleted. If you still have that file, delete the meeting here and add the file again.`);
  }).catch(() => {});
  setInterval(cleanUp, 15 * 60 * 1000);
  if (!MOBILE && (await offerFolderPlan())) await cleanUp();
  await offerPlace();
})();
