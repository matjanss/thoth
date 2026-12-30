// Notices that nobody has talked for a while, from the level of the sound. The room, a fan and the microphone's own
// volume control differ a lot, so talking is what stands out from the noise of the last minute.
export const WARN = 5 * 60; // Seconds
export const PAUSE = 10 * 60;

const MEMORY = 60; // Seconds of levels
const WINDOW = 10; // Talking lasts, a slamming door doesn't.
const FAINT = 0.008;
const LOUDER = 3; // Than the noise

// Returns a function that takes a level (0 to 1) at a time in seconds, and gives the number of seconds of silence.
export function silenceMeter() {
  let ticks = [];
  let talked = 0;
  let noise = 0;
  let measured = -Infinity;
  const meter = (level, at) => {
    ticks.push({ level, at });
    if (at - measured < 1) return at - talked;
    measured = at;
    ticks = ticks.filter((tick) => tick.at > at - MEMORY);
    const sorted = ticks.map((tick) => tick.level).sort((a, b) => a - b);
    noise = sorted[Math.floor(sorted.length * 0.2)];
    const recent = ticks.filter((tick) => tick.at > at - WINDOW);
    const loud = recent.filter((tick) => tick.level > Math.max(FAINT, noise * LOUDER));
    if (loud.length >= Math.max(2, recent.length * 0.08)) talked = at;
    return at - talked;
  };
  // Starts counting again, for example because the user says that the meeting goes on.
  meter.reset = (at) => {
    talked = at;
    ticks = [];
  };
  return meter;
}
