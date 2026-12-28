import { timestamp, toMarkdown } from './format.js';

const $ = (id) => document.getElementById(id);
let worker;
let recorder;
let segments = [];
let source = '';

function status(text, progress) {
  $('status').textContent = text;
  $('progress').hidden = progress === undefined;
  if (progress !== undefined) $('progress').value = progress;
}

function setBusy(busy) {
  $('record').disabled = busy;
  $('file').disabled = busy;
  $('stop').hidden = !busy;
  $('copy').disabled = $('download').disabled = busy || segments.length === 0;
}

function finish(text) {
  setBusy(false);
  status(text);
}

function startWorker() {
  worker = new Worker('./worker.js', { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.type === 'status') status(data.text, data.progress);
    if (data.type === 'segment') addSegment(data);
    if (data.type === 'done') finish(segments.length ? 'Done.' : 'No speech was found.');
    if (data.type === 'error') finish(`Transcription failed: ${data.text}`);
  };
  worker.onerror = (event) => {
    stopWorker();
    finish(`Transcription could not start. ${event.message ?? 'Check your connection and reload.'}`);
  };
}

function stopWorker() {
  worker?.terminate();
  worker = undefined;
}

function addSegment({ start, text }) {
  segments.push({ start, text });
  const p = document.createElement('p');
  const time = document.createElement('time');
  time.textContent = timestamp(start);
  p.append(time, text);
  $('transcript').append(p);
}

// Decoding in a 16 kHz context resamples to what the model expects.
async function decode(blob) {
  const context = new AudioContext({ sampleRate: 16000 });
  try {
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    const mono = new Float32Array(buffer.length);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const channel = buffer.getChannelData(c);
      for (let i = 0; i < mono.length; i++) mono[i] += channel[i] / buffer.numberOfChannels;
    }
    return mono;
  } finally {
    await context.close();
  }
}

async function transcribe(blob, name) {
  segments = [];
  source = name;
  $('transcript').replaceChildren();
  setBusy(true);
  status('Reading the audio…');
  let audio;
  try {
    audio = await decode(blob);
  } catch {
    finish('This browser could not read the audio in that file.');
    return;
  }
  if (!worker) startWorker();
  worker.postMessage({ audio, language: $('language').value, mode: $('mode').value }, [audio.buffer]);
}

$('file').addEventListener('change', (event) => {
  const [file] = event.target.files;
  event.target.value = '';
  if (file) transcribe(file, file.name);
});

$('record').addEventListener('click', async () => {
  if (recorder) {
    recorder.stop();
    return;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    status(`No microphone access: ${error.message}`);
    return;
  }
  const parts = [];
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (event) => parts.push(event.data);
  recorder.onstop = () => {
    stream.getTracks().forEach((track) => track.stop());
    const blob = new Blob(parts, { type: recorder.mimeType });
    recorder = undefined;
    $('record').textContent = 'Record';
    $('file').disabled = false;
    transcribe(blob, 'Microphone recording');
  };
  recorder.start();
  $('record').textContent = 'Stop recording';
  $('file').disabled = true;
  status('Recording…');
});

$('stop').addEventListener('click', () => {
  stopWorker();
  finish('Stopped.');
});

const markdown = () => toMarkdown(segments, { source, date: new Date().toLocaleString() });

$('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText(markdown());
  status('Copied.');
});

$('download').addEventListener('click', () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([markdown()], { type: 'text/markdown' }));
  link.download = 'transcript.md';
  link.click();
  URL.revokeObjectURL(link.href);
});

window.addEventListener('beforeunload', (event) => {
  if (recorder) event.preventDefault();
});
