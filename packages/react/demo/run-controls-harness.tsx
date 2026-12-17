import type { SessionRealtimeControllerSnapshot } from "@opengeni/sdk/realtime";
import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { ChatComposer, type ComposerState, type ComposerStopConfirmation } from "@opengeni/react";
import { RealtimeVoiceControl } from "@opengeni/react/realtime";
import "./styles.css";
import {
  capability,
  createFixtureClient,
  installBrowserFixtures,
  type FixtureMode,
} from "./transcription-fixtures";

/*
  The composer's three "end something" controls side by side, for visual QA:
  Stop (ends the agent's work), the voice call's End call, and dictation's
  Done. `?call=1` holds a live voice call; `?mode=hanging` keeps a dictation
  transcribing; `?tree=1` makes Stop ask first, as it does when the chat
  has working agents or running commands; `?theme=light` for light.
*/

const params = new URLSearchParams(window.location.search);
if (params.get("theme") === "light") document.documentElement.dataset.ogTheme = "light";
else delete document.documentElement.dataset.ogTheme;
const mode: FixtureMode = params.get("mode") === "hanging" ? "hanging" : "normal";
const callActive = params.get("call") === "1";
const tree = params.get("tree") === "1";

const activeCall: SessionRealtimeControllerSnapshot = {
  status: "active",
  realtimeId: "33333333-3333-4333-8333-333333333333",
  mode: {
    id: "33333333-3333-4333-8333-333333333333",
    sessionId: "22222222-2222-4222-8222-222222222222",
    operationId: "44444444-4444-4444-8444-444444444444",
    browserInstanceId: "55555555-5555-4555-8555-555555555555",
    model: "opengeni-gateway/openai/gpt-realtime-mini",
    state: "active",
    version: 1,
    connectionEpoch: 1,
    leaseExpiresAt: "2026-12-17T12:00:30.000Z",
    lastHeartbeatAt: "2026-12-17T12:00:00.000Z",
    startedAt: "2026-12-17T12:00:00.000Z",
    endedAt: null,
    endReason: null,
  },
  bridge: null,
  microphone: "active",
  inputMuted: false,
  audibleOutput: "audible",
  outputMuted: false,
  connectionGeneration: 1,
  reconnectAttempt: 0,
  diagnostic: null,
  error: null,
};

const idleCall: SessionRealtimeControllerSnapshot = {
  ...activeCall,
  status: "idle",
  realtimeId: null,
  mode: null,
  microphone: "inactive",
  audibleOutput: "inactive",
  connectionGeneration: 0,
};

function App() {
  const [value, setValue] = useState("");
  const [running, setRunning] = useState(true);
  const [call, setCall] = useState(callActive);
  const [confirmation, setConfirmation] = useState<ComposerStopConfirmation | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const note = (entry: string) => setLog((entries) => [...entries, entry]);
  const client = useMemo(
    () => createFixtureClient(mode, "Also check the release notes before you merge."),
    [],
  );
  useMemo(() => {
    installBrowserFixtures(mode);
    return null;
  }, []);

  const composer: ComposerState = {
    value,
    setValue,
    hasDraftContent: () => value.trim().length > 0,
    send: async () => {
      note(`sent: ${value}`);
      setValue("");
      return true;
    },
    steer: async () => true,
    sending: false,
    canSend: value.trim().length > 0,
    pause: async () => {},
    pausing: false,
    stop: async () => {
      // A chat with working agents or running commands asks first.
      if (tree) {
        setConfirmation({ agentCount: 6, commandCount: 2 });
        return false;
      }
      note("stopped");
      setRunning(false);
      return true;
    },
    stopping: false,
    stopConfirmation: confirmation,
    confirmStop: async () => {
      setConfirmation(null);
      note("stopped everything");
      setRunning(false);
      return true;
    },
    cancelStopConfirmation: () => setConfirmation(null),
    resume: async () => {},
    resumeScope: async () => {},
    resuming: false,
    draft: null,
    draftRevision: 0,
    draftLoading: false,
    draftSaving: false,
    draftConflict: null,
    applyDraft: () => {},
    reloadDraft: async () => {},
    resolveDraftConflict: async () => {},
    restoredResources: [],
    removeRestoredResource: () => {},
    error: null,
    clearError: () => {},
  };

  return (
    <main
      data-run-controls-harness
      className="og-root mx-auto flex min-h-screen max-w-3xl flex-col justify-end gap-4 bg-og-bg p-4 text-og-fg"
    >
      <div className="flex flex-col gap-2 rounded-og-xl border border-og-border bg-og-surface-1 p-4">
        <p className="text-og-sm text-og-fg">Refactor the billing module and update the tests.</p>
        <p data-testid="agent-state" className="text-og-xs text-og-fg-muted">
          {running ? "The agent is working…" : "The agent stopped."}
          {call ? " A voice call is open." : ""}
        </p>
        {log.length > 0 ? (
          <p data-testid="harness-log" className="font-og-mono text-og-xs text-og-fg-subtle">
            {log.join(" · ")}
          </p>
        ) : null}
      </div>
      <ChatComposer
        composer={composer}
        running={running}
        // As in the app: dictation steps aside while a voice call is open.
        transcriptionSuppressed={call}
        transcription={{
          client: client as never,
          workspaceId: "11111111-1111-4111-8111-111111111111",
          capability,
          workspaceEnabled: true,
        }}
        actionsEnd={
          <RealtimeVoiceControl
            snapshot={call ? activeCall : idleCall}
            canStart={!call}
            modelAvailable={true}
            modelMenu="context"
            primary="when-empty"
            onStart={async () => setCall(true)}
            onStop={async () => {
              note("call ended");
              setCall(false);
            }}
            onRetry={async () => {}}
            onRetryAudibleOutput={async () => {}}
            onSetInputMuted={() => {}}
            onSetOutputMuted={() => {}}
          />
        }
        idleAction={null}
        placeholder="Message the agent…"
      />
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
createRoot(root).render(<App />);
