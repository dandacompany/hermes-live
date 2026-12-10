# Changelog

## 0.13.0

- Codex calls offer all 26 GPT Live v3 voices reported by `thread/realtime/listVoices` (codex-cli 0.174). The v1 voices stay first, so saved selections keep working.
- The voice chosen for a bot is the voice you hear. GPT Live v3 speaks with the Codex account voice, so Live sets `account/voiceSettings` to the call's voice before `thread/realtime/start`, matching display names to account ids (Spruce is `orbit`). This also changes the voice of ChatGPT voice mode on the same account; two simultaneous Codex calls can overwrite each other's account voice. A failed sync never blocks the call.
- Hands-free name calling works on Hermes builds that moved speech code from `tools/` to the `speech` package (2026-11-30). Older Hermes builds keep working.
- The microphone test still shows `microphoneFailed`, but now logs the underlying exception to the gateway log.

## 0.12.6

- Switchboard local voice links work when Hermes Desktop reports a local connection without an ID. Commands still require local token verification and are rejected when a remote connection is active.
- Switchboard can end the matching remote bot’s active call even if its connection is offline or has been removed. Both Stop and Toggle work in this case. A command for a different bot cannot end the call.
