"use client";
import { useState } from "react";
import { AudioPlayerWithWaveform } from "../ui/audio-player-with-waveform";

/** Three seconds of a small tune, written here so there is something to play. */
function tune() {
  const rate = 8000, length = rate * 3, bytes = new DataView(new ArrayBuffer(44 + length * 2)), word = (at: number, text: string) => [...text].forEach((one, i) => bytes.setUint8(at + i, one.charCodeAt(0)));
  word(0, "RIFF"); bytes.setUint32(4, 36 + length * 2, true); word(8, "WAVEfmt "); bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 1, true); bytes.setUint32(24, rate, true); bytes.setUint32(28, rate * 2, true); bytes.setUint16(32, 2, true); bytes.setUint16(34, 16, true); word(36, "data"); bytes.setUint32(40, length * 2, true);
  const notes = [392, 494, 587, 494, 659, 587, 494, 392, 440, 494, 392, 392];
  for (let i = 0; i < length; i += 1) { const each = length / notes.length, at = (i % each) / each; bytes.setInt16(44 + i * 2, Math.sin((2 * Math.PI * notes[Math.floor(i / each)]! * i) / rate) * Math.exp(-3 * at) * (0.45 + 0.4 * Math.sin((Math.PI * i) / length)) * 26000, true); }
  return new Blob([bytes.buffer], { type: "audio/wav" });
}

export function VoiceNoteExample() {
  const [sound] = useState(tune);
  return <AudioPlayerWithWaveform source={sound} title="Voice note" artist="Maya, 08:12" />;
}
