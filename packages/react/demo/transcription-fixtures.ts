import type { ClientVoiceInputConfig } from "@opengeni/sdk";

/** Browser and server fixtures for dictation harnesses: a tone for a microphone and a recordings API in localStorage. */

export type FixtureMode = "normal" | "denied" | "hanging";

export const capability: ClientVoiceInputConfig = {
  available: true,
  maxDurationSeconds: 60,
  maxSizeBytes: 25 * 1024 * 1024,
  acceptedMimeTypes: ["audio/webm", "audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"],
  // The deployment keeps dictations: each one is a recording until its text is in the draft.
  resumable: {
    maxDurationSeconds: 2 * 60 * 60,
    maxSizeBytes: 512 * 1024 * 1024,
    maxChunkSizeBytes: 8 * 1024 * 1024,
    providerSegmentSeconds: 50,
  },
};

/** A real microphone-like stream: a quiet tone, so the browser's own MediaRecorder records it. */
function toneStream(): MediaStream {
  const context = new AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  gain.gain.value = 0.05;
  const destination = context.createMediaStreamDestination();
  oscillator.connect(gain).connect(destination);
  oscillator.start();
  for (const track of destination.stream.getTracks()) {
    const stop = track.stop.bind(track);
    track.stop = () => {
      document.documentElement.dataset.transcriptionTracksStopped = "true";
      stop();
    };
  }
  return destination.stream;
}

export function installBrowserFixtures(mode: FixtureMode) {
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia:
        mode === "denied"
          ? async () => {
              throw new DOMException("Permission denied", "NotAllowedError");
            }
          : async () => {
              const requests = Number(
                document.documentElement.dataset.transcriptionMicRequests ?? "0",
              );
              document.documentElement.dataset.transcriptionMicRequests = String(requests + 1);
              return toneStream();
            },
    },
  });
}

type FixtureVersion = {
  id: string;
  recordingId: string;
  versionNumber: number;
  state: "running" | "complete";
  errorCode: null;
  createdAt: string;
};
type FixtureRecording = { id: string; state: string; version: FixtureVersion | null };

/**
 * The deployment's recordings API, kept in localStorage so it survives a
 * reload like a real server. Uploads are acknowledged as already stored, and
 * a finalized dictation is heard at once, or never in `hanging` mode.
 */
function createFixtureServer(mode: FixtureMode, transcript: string) {
  const key = "opengeni.transcription-fixture.server";
  const read = (): Record<string, FixtureRecording> => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, FixtureRecording>;
    } catch {
      return {};
    }
  };
  const write = (recordings: Record<string, FixtureRecording>) =>
    localStorage.setItem(key, JSON.stringify(recordings));
  const recordingView = (recording: FixtureRecording) => ({
    id: recording.id,
    workspaceId: "11111111-1111-4111-8111-111111111111",
    purpose: "dictation",
    state: recording.state,
    errorCode: null,
    transcript: recording.version,
    tracks: [],
  });
  const gone = () =>
    Object.assign(new Error("Recording not found."), { status: 404, code: "not_found" });
  return async (method: string, path: string, body?: unknown): Promise<unknown> => {
    const [, recordingId, rest = ""] =
      path.match(/\/recordings(?:\/([^/]+))?(\/.*)?$/u) ?? ([] as string[]);
    const recordings = read();
    const recording = recordingId ? recordings[recordingId] : undefined;
    if (method === "GET" && !recordingId) {
      return {
        recordings: Object.values(recordings).map(recordingView),
        nextBefore: null,
      };
    }
    if (method === "POST" && !recordingId) {
      const id = (body as { recordingId: string }).recordingId;
      recordings[id] = recordings[id] ?? { id, state: "capturing", version: null };
      write(recordings);
      return recordingView(recordings[id]);
    }
    if (!recording) throw gone();
    if (method === "POST" && rest === "/uploads") {
      document.documentElement.dataset.transcriptionChunkEmitted = "true";
      const chunks = (body as { chunks: Array<{ chunkNumber: number }> }).chunks;
      return {
        uploads: chunks.map((chunk) => ({
          chunkNumber: chunk.chunkNumber,
          uploaded: true,
          url: null,
          method: "PUT",
          headers: {},
          expiresAt: null,
        })),
      };
    }
    if (method === "POST" && rest === "/chunks/complete") {
      return { uploaded: (body as { chunkNumbers: number[] }).chunkNumbers, missing: [] };
    }
    if (method === "POST" && rest === "/finalize") {
      document.documentElement.dataset.transcriptionUpload = "started";
      const heard = mode !== "hanging";
      recording.state = heard ? "ready" : "processing";
      recording.version = {
        id: `${recording.id}-v1`,
        recordingId: recording.id,
        versionNumber: 1,
        state: heard ? "complete" : "running",
        errorCode: null,
        createdAt: new Date().toISOString(),
      };
      write(recordings);
      return { recording: recordingView(recording), transcript: recording.version };
    }
    if (method === "GET" && rest === "/transcripts") {
      return { versions: recording.version ? [recording.version] : [] };
    }
    if (method === "GET" && rest === "/transcript") {
      document.documentElement.dataset.transcriptionUpload = "completed";
      return {
        version: recording.version,
        speakers: [],
        segments: [{ index: 0, text: transcript }],
        nextAfter: null,
      };
    }
    if (method === "DELETE" && rest === "") {
      delete recordings[recording.id];
      write(recordings);
      return undefined;
    }
    throw new Error(`The fixture server has no ${method} ${path}.`);
  };
}

export function createFixtureClient(mode: FixtureMode, transcript = "fixture transcript") {
  const server = createFixtureServer(mode, transcript);
  return {
    requestJson: async (method: string, path: string, body?: unknown) =>
      await server(method, path, body),
    async transcribeAudio(
      _workspaceId: string,
      input: { signal?: AbortSignal | undefined },
    ): Promise<{ text: string; languages: string[] }> {
      document.documentElement.dataset.transcriptionUpload = "started";
      if (mode === "hanging") {
        await new Promise<never>((_resolve, reject) => {
          input.signal?.addEventListener(
            "abort",
            () => reject(input.signal?.reason ?? new DOMException("Aborted", "AbortError")),
            { once: true },
          );
        });
      }
      if (input.signal?.aborted) {
        throw input.signal.reason ?? new DOMException("Aborted", "AbortError");
      }
      document.documentElement.dataset.transcriptionUpload = "completed";
      return { text: transcript, languages: ["en"] };
    },
  };
}
