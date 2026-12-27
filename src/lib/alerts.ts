let audio: AudioContext | undefined;

/** Browsers only allow sound after a tap, so this runs when a set is ticked. */
export function unlockAudio() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    // No audio on this device. The countdown is still shown.
  }
}

export function restOverAlert({ sound, vibration }: { sound: boolean; vibration: boolean }) {
  if (vibration) navigator.vibrate?.([200, 100, 200]);
  if (!sound || audio?.state !== 'running') return;
  for (const offset of [0, 0.25]) {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = 880;
    volume.gain.setValueAtTime(0.25, audio.currentTime + offset);
    volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + offset + 0.2);
    tone.connect(volume).connect(audio.destination);
    tone.start(audio.currentTime + offset);
    tone.stop(audio.currentTime + offset + 0.2);
  }
}
