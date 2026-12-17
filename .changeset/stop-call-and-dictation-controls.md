---
"@opengeni/react": minor
"@opengeni/react-native": minor
"@opengeni/sdk": minor
"@opengeni/contracts": minor
"@opengeni/core": minor
"@opengeni/db": minor
"@opengeni/api-router": patch
---

Stop, end call and finish dictation no longer look alike in the chat composer.

- Ending a voice call is a red "End call" button with a hang-up icon, grouped with the call's mute controls and set apart from Stop. Hanging up only ends the call: the last words of the call are now added without resuming a chat that was paused during the call. The glow around the composer during a call now follows the composer's own rounded shape instead of showing as a second, differently rounded outline.
- Finishing a dictation is a "Done" button with a check, not a stop square, and its accessible name reads "Done, add to message". Dictated text that is still in the box shows "Not sent yet" next to the microphone until it is sent or edited.
- Hosts can opt in to a Stop confirmation with `confirmStopBeyondReply` on `useComposer` (and `useOpenGeniNativeSession`). Stop then stays one click when only the chat's own reply runs; when it would also end working sub-chats or running background commands, the composer asks "Stop this chat, 6 agents and 2 commands?" with Cancel and Stop. Without the option Stop stops everything at once, as before.
- The control route takes an optional `expectOnlyReply` with `stop`: when the stop would end more than the reply, nothing stops and the route answers 409 `stop_needs_confirmation` with the counts. `stopSession` in the SDK takes the option, and `stopNeedsConfirmation(error)` reads the counts. Servers without it ignore the flag and stop everything.
