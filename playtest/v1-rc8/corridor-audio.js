const corridorSoundKey = "apac-atlas-game-sound";
const corridorSoundNotes = {
  order: [[0, 293.66, .16, .22], [.062, 440, .23, .16]],
  settled: [[0, 146.83, .38, .18], [.043, 220, .33, .145], [.124, 369.99, .36, .155], [.19, 293.66, .43, .155]],
  commissioned: [[0, 146.83, .60, .17], [.051, 293.66, .49, .19], [.122, 440, .48, .16],
    [.211, 587.33, .62, .16], [.29, 739.99, .46, .072]],
  warning: [[0, 329.63, .27, .16], [.15, 440, .25, .16], [.31, 523.25, .34, .14]],
  disruption: [[0, 130.81, .41, .24], [.038, 277.18, .22, .12], [.166, 196, .52, .19], [.244, 130.81, .54, .14]],
};

function scheduleCorridorSound(context, name) {
  const start = context.currentTime + .012;
  const bus = context.createGain();
  bus.gain.value = .46;
  bus.connect(context.destination);
  const wave = context.createPeriodicWave(
    new Float32Array([0, 0, 0, 0, 0]),
    new Float32Array([0, 1, .19, .064, .021]),
  );
  let last, end = start;
  for (const [delay, frequency, length, amplitude] of corridorSoundNotes[name]) {
    const at = start + delay;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(.0001, at);
    envelope.gain.linearRampToValueAtTime(amplitude, at + .012);
    envelope.gain.exponentialRampToValueAtTime(.0001, at + length);
    envelope.connect(bus);
    const note = context.createOscillator();
    note.setPeriodicWave(wave);
    note.frequency.value = frequency;
    note.connect(envelope);
    note.start(at);
    note.stop(at + length);
    if (at + length > end) {
      end = at + length;
      last = note;
    }
  }
  last.onended = () => bus.disconnect();
  return {
    duration: end - context.currentTime,
    fade: () => bus.gain.setTargetAtTime(0, context.currentTime, .012),
  };
}

function corridorSettlementSound(report, side, revealed) {
  if (revealed) return revealed.stage === "warning" ? "warning" : "disruption";
  if (report.hazard?.stage === "impact" && report.hazard.owner === side) return "disruption";
  return report.opened.some(({owner}) => owner === side) ? "commissioned" : "settled";
}

let corridorSoundEnabled = readLocal(corridorSoundKey) !== "off";
let corridorAudioContext;
let corridorAudioIdle;
let corridorSoundAttempt = 0;
let corridorAudioCue;

function corridorAudioConstructor() {
  return window.AudioContext ?? window.webkitAudioContext;
}

function suspendIdleCorridorAudio(context, delay) {
  clearTimeout(corridorAudioIdle);
  corridorAudioIdle = setTimeout(() => {
    if (corridorAudioContext === context && context.state === "running") {
      void context.suspend().catch(() => {});
    }
    corridorAudioCue = undefined;
  }, delay);
}

function closeCorridorAudio() {
  clearTimeout(corridorAudioIdle);
  corridorSoundAttempt++;
  const context = corridorAudioContext;
  corridorAudioContext = undefined;
  corridorAudioCue = undefined;
  if (context && context.state !== "closed") void context.close().catch(() => {});
}

function prepareCorridorSound() {
  const Audio = corridorAudioConstructor();
  if (!Audio || !corridorSoundEnabled || document.hidden) return null;
  try {
    const context = corridorAudioContext ??= new Audio({latencyHint: "interactive"});
    const attempt = ++corridorSoundAttempt;
    const started = context.state === "running" ? Promise.resolve() : context.resume();
    // Handle a denied unlock even when the corresponding game command is rejected.
    const available = started.then(() => true, () => false);
    suspendIdleCorridorAudio(context, 6000);
    return (cue) => {
      const current = () => attempt === corridorSoundAttempt && corridorAudioContext === context &&
        corridorSoundEnabled && !document.hidden;
      void available.then(async (ok) => {
        if (!ok || !current()) return;
        if (context.state === "suspended") await context.resume();
        if (!current() || context.state !== "running") return;
        corridorAudioCue?.fade();
        corridorAudioCue = scheduleCorridorSound(context, cue);
        suspendIdleCorridorAudio(context, corridorAudioCue.duration * 1000 + 300);
      }).catch(() => {});
    };
  } catch {
    return null;
  }
}

function renderCorridorSoundControl() {
  const button = $("#corridor-sound");
  button.hidden = !corridorAudioConstructor();
  button.setAttribute("aria-label", tr("游戏音效", "Game sound"));
  button.setAttribute("aria-pressed", String(corridorSoundEnabled));
  button.title = corridorSoundEnabled ? tr("关闭音效", "Mute game sound") : tr("开启音效", "Unmute game sound");
}

function toggleCorridorSound() {
  corridorSoundEnabled = !corridorSoundEnabled;
  writeLocal(corridorSoundKey, corridorSoundEnabled ? "on" : "off");
  if (!corridorSoundEnabled) closeCorridorAudio();
  renderCorridorSoundControl();
}
