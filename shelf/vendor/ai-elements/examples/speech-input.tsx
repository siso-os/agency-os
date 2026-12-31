// Modified by Agency OS for the shelf (local imports, theme or example data). See ../licences/.
"use client";

import { SpeechInput } from "../ai-elements/speech-input.tsx";
import { useCallback, useState } from "react";

/**
 * Firefox has no speech recognition of its own: there the part records, and hands you the sound.
 * Send it to your own server and answer with the words. Never put a provider's key in the page.
 */
const handleAudioRecorded = async (_sound: Blob): Promise<string> => "";

const Example = () => {
  const [transcript, setTranscript] = useState("");

  const handleTranscriptionChange = useCallback((text: string) => {
    setTranscript((prev) => {
      const newText = prev ? `${prev} ${text}` : text;
      return newText;
    });
  }, []);

  const handleClear = useCallback(() => {
    setTranscript("");
  }, []);

  return (
    <div className="flex size-full flex-col items-center justify-center gap-4">
      <div className="flex gap-2">
        <SpeechInput
          onAudioRecorded={handleAudioRecorded}
          onTranscriptionChange={handleTranscriptionChange}
          size="icon"
          variant="outline"
        />
        {transcript && (
          <button
            className="text-muted-foreground text-sm underline hover:text-foreground"
            onClick={handleClear}
            type="button"
          >
            Clear
          </button>
        )}
      </div>
      {transcript ? (
        <div className="max-w-md rounded-lg border bg-card p-4 text-sm">
          <p className="text-muted-foreground">
            <strong>Transcript:</strong>
          </p>
          <p className="mt-2">{transcript}</p>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          Press the microphone and speak
        </p>
      )}
    </div>
  );
};

export default Example;
