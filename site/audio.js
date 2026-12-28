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

export async function startRecording(onLevel) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const started = performance.now();
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    onLevel(samples.reduce((m, s) => Math.max(m, Math.abs(s)), 0), (performance.now() - started) / 1000);
  }, 100);

  const parts = [];
  const recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (event) => parts.push(event.data);
  // Also resolves if the microphone is unplugged, so that recording is not lost.
  const finished = new Promise((resolve) => {
    recorder.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach((track) => track.stop());
      context.close();
      resolve(new Blob(parts, { type: recorder.mimeType }));
    };
  });
  recorder.start(1000);
  return { stop: () => recorder.state !== 'inactive' && recorder.stop(), finished };
}
