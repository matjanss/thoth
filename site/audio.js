import { t } from './i18n.js';

export const SAMPLE_RATE = 16000;

// Decoding in a 16 kHz context resamples to what the model expects.
export async function decode(blob) {
  const context = new AudioContext({ sampleRate: SAMPLE_RATE });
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

// Browser recordings have no duration and can't be searched, so the player gets a WAV instead.
export function toWav(samples) {
  const bytes = samples.length * 2;
  const view = new DataView(new ArrayBuffer(44 + bytes));
  const ascii = (offset, text) => [...text].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + bytes, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, bytes, true);
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  }
  return new Blob([view], { type: 'audio/wav' });
}

// Loudest sample in each of `count` slices, scaled so that the loudest slice is 1.
export function peaks(samples, count) {
  const result = new Float32Array(count);
  for (let b = 0; b < count; b++) {
    const end = Math.floor(((b + 1) * samples.length) / count);
    for (let i = Math.floor((b * samples.length) / count); i < end; i++) {
      result[b] = Math.max(result[b], Math.abs(samples[i]));
    }
  }
  const top = Math.max(...result, 0.01);
  return result.map((p) => p / top);
}

// Which kinds of recording this browser offers. It is asked by letting it read options that it may not know;
// without sound or picture the request itself always fails, so nothing is shown to the user.
export async function recordingSources() {
  const known = new Set();
  const options = { audio: false, video: false };
  for (const name of ['systemAudio', 'windowAudio']) {
    Object.defineProperty(options, name, { get: () => void known.add(name) });
  }
  try {
    await navigator.mediaDevices.getDisplayMedia(options);
  } catch {
    // Expected, see above.
  }
  // Browsers that share sound know these options. Firefox and Safari share only the picture.
  return known.size ? ['mic', 'tab', 'system'] : ['mic'];
}

const stopTracks = (stream) => stream?.getTracks().forEach((track) => track.stop());

async function shareSound(source) {
  const controller = globalThis.CaptureController && new CaptureController();
  const tab = source === 'tab';
  let stream;
  try {
    const request = navigator.mediaDevices.getDisplayMedia({
      ...(controller && { controller }),
      video: { displaySurface: tab ? 'browser' : 'monitor' }, // Browsers don't share sound without a picture.
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      selfBrowserSurface: 'exclude',
      surfaceSwitching: 'exclude',
      systemAudio: tab ? 'exclude' : 'include',
      windowAudio: tab ? 'exclude' : 'system',
      ...(tab && { monitorTypeSurfaces: 'exclude' }),
    });
    // Stays on this page, where the browser may still ask for the microphone.
    try {
      controller?.setFocusBehavior('no-focus-change');
    } catch {
      // An older browser: it shows the shared tab instead.
    }
    stream = await request;
  } catch (error) {
    if (error.name !== 'NotAllowedError') throw error;
    throw new Error(t('Nothing was shared. If the browser did not let you choose, your organisation may have blocked sharing.'));
  }
  stream.getVideoTracks().forEach((track) => track.stop()); // The picture is never used.
  if (!stream.getAudioTracks().length) {
    throw new Error(t('The call was shared without its sound. Try again, and switch on sharing the audio where you choose what to share.'));
  }
  return stream;
}

async function tapInto(context, numberOfInputs, onSound) {
  try {
    await context.audioWorklet.addModule('./tap.js');
    const tap = new AudioWorkletNode(context, 'tap', { numberOfInputs, channelCount: 1, channelCountMode: 'explicit' });
    tap.port.onmessage = ({ data }) => onSound(data, context.sampleRate);
    tap.connect(context.destination); // Plays only silence, but browsers may skip a node that leads nowhere.
    return tap;
  } catch (error) {
    console.warn('No live sound:', error);
    return undefined;
  }
}

// Records the microphone, and with source "tab" or "system" also the sound of a call, as a separate recording.
// `finished` resolves to { mic, call }. `onSound` also gets the sound itself while it is recorded, as [mic, call] with
// a sample rate. `tapped` tells whether that works in this browser.
export async function startRecording(source, { onLevel, onMicLost, onSound }) {
  // The call first, because browsers allow this only right after a click.
  const call = source === 'mic' ? undefined : await shareSound(source);
  let mic;
  try {
    // "all" also removes the sound of other programs from the microphone. Browsers that don't know it take it as "yes".
    mic = await navigator.mediaDevices.getUserMedia({ audio: call ? { echoCancellation: { ideal: 'all' } } : true });
  } catch (error) {
    stopTracks(call);
    throw new Error(t`The microphone could not be used: ${error.message}`);
  }
  const context = new AudioContext();
  const tap = onSound && (await tapInto(context, call ? 2 : 1, onSound));
  const side = (stream) => {
    const input = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    input.connect(analyser);
    if (tap) input.connect(tap, 0, stream === mic ? 0 : 1);
    let recorded = stream;
    if (call) {
      // A silent call may send nothing at all. Going through the same clock keeps both recordings equally long.
      const output = context.createMediaStreamDestination();
      output.channelCount = 1;
      input.connect(output);
      recorded = output.stream;
    }
    const parts = [];
    const recorder = new MediaRecorder(recorded);
    recorder.ondataavailable = (event) => parts.push(event.data);
    const finished = new Promise((resolve) => {
      recorder.onstop = () => resolve(new Blob(parts, { type: recorder.mimeType }));
    });
    const samples = new Float32Array(analyser.fftSize);
    const level = () => {
      analyser.getFloatTimeDomainData(samples);
      return samples.reduce((m, s) => Math.max(m, Math.abs(s)), 0);
    };
    return { recorder, finished, level };
  };
  const sides = { mic: side(mic), ...(call && { call: side(call) }) };
  const stop = () => Object.values(sides).forEach(({ recorder }) => recorder.state !== 'inactive' && recorder.stop());

  // A phone stops the sound when it locks or gets a call. This picks it up again afterwards.
  const wake = () => document.visibilityState === 'visible' && !['running', 'closed'].includes(context.state) && context.resume().catch(() => {});
  document.addEventListener('visibilitychange', wake);
  context.addEventListener('statechange', wake);

  const started = performance.now();
  const tick = () => onLevel({ mic: sides.mic.level(), call: sides.call?.level() }, (performance.now() - started) / 1000);
  const timer = setInterval(tick, 100);
  // Browsers slow down the timers of a tab in the background, but not the recorder. The time limit needs to be on time.
  for (const { recorder } of Object.values(sides)) recorder.addEventListener('dataavailable', tick);
  // Also resolves if the microphone is unplugged, so that recording is not lost.
  const finished = Promise.all([sides.mic.finished, sides.call?.finished]).then(([micBlob, callBlob]) => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', wake);
    context.removeEventListener('statechange', wake);
    stopTracks(mic);
    stopTracks(call);
    context.close();
    return { mic: micBlob, call: callBlob };
  });
  for (const { recorder } of Object.values(sides)) recorder.start(1000);
  if (call) {
    const [track] = call.getAudioTracks();
    track.addEventListener('ended', stop); // Sharing was stopped or the meeting's tab was closed.
    if (track.readyState === 'ended') stop();
    mic.getAudioTracks()[0].addEventListener('ended', onMicLost);
  }
  // Off the record: the browser then gives silence instead of sound, to everything that listens. The silence stays in the
  // recording, so all times stay right.
  const hush = (on) => [mic, call].forEach((stream) => stream?.getAudioTracks().forEach((track) => (track.enabled = !on)));
  return { stop, hush, finished, tapped: Boolean(tap) };
}
