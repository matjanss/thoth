// Notices that nobody has talked for a while, from the level of the sound. The room, a fan and the microphone's own
// volume control differ a lot, so talking is what stands out from the noise of the last minute.
export const WARN = 5 * 60; // Seconds
export const PAUSE = 10 * 60;

const MEMORY = 60; // Seconds of levels
const WINDOW = 10; // Talking lasts, a slamming door doesn't.
const FAINT = 0.008;
const LOUDER = 3; // Than the noise

// Returns a function that takes a level (0 to 1) at a time in seconds. Once a second it gives how many of the levels in
// the last `span` seconds were talking, and how many there were. In between it gives nothing.
function voices(span) {
  let ticks = [];
  let measured = -Infinity;
  const meter = (level, at) => {
    ticks.push({ level, at });
    if (at - measured < 1) return undefined;
    measured = at;
    ticks = ticks.filter((tick) => tick.at > at - MEMORY);
    const sorted = ticks.map((tick) => tick.level).sort((a, b) => a - b);
    const noise = sorted[Math.floor(sorted.length * 0.2)];
    const recent = ticks.filter((tick) => tick.at > at - span);
    return { loud: recent.filter((tick) => tick.level > Math.max(FAINT, noise * LOUDER)).length, all: recent.length };
  };
  meter.reset = () => (ticks = []);
  return meter;
}

// Returns a function that takes a level at a time, and gives the number of seconds of silence.
export function silenceMeter() {
  const voice = voices(WINDOW);
  let talked = 0;
  const meter = (level, at) => {
    const { loud, all } = voice(level, at) ?? {};
    if (loud >= Math.max(2, all * 0.08)) talked = at;
    return at - talked;
  };
  // Starts counting again, for example because the user says that the meeting goes on.
  meter.reset = (at) => {
    talked = at;
    voice.reset();
  };
  return meter;
}

const TURN = 15; // Seconds that decide who is talking, so that "yes, yes" from the other side doesn't count as a turn

// Returns a function that takes the levels of both sides of a call at a time, and gives for how many seconds the side of
// the microphone has been talking without a real answer. The microphone can hear the call too, so the call goes first.
export function talkMeter() {
  const mine = voices(TURN);
  const theirs = voices(TURN);
  let began;
  const meter = ({ mic, call }, at) => {
    const us = mine(mic, at);
    const them = theirs(call, at);
    if (us && them) {
      if (them.loud > them.all * 0.25 || us.loud < us.all * 0.1) began = undefined;
      else began ??= at;
    }
    return began === undefined ? 0 : at - began;
  };
  meter.reset = () => {
    began = undefined;
    mine.reset();
    theirs.reset();
  };
  return meter;
}
