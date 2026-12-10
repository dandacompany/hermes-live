# Changelog

## 0.13.0

- With Codex CLI 0.174 or later, Codex calls offer all 26 GPT Live v3 voices reported by `thread/realtime/listVoices`; older CLIs keep the nine v1 voices. The v1 voices stay first, so saved selections keep working.
- GPT Live v3 speaks with the Codex account voice, so Live sets `account/voiceSettings` to the call's voice before `thread/realtime/start`, matching display names to account ids (Spruce is `orbit`). Calls apply the voice and start one at a time. This also changes the voice of ChatGPT voice mode on the same account. If the update fails, the call still starts with the account's current voice.
- Hands-free name calling works on Hermes builds that moved speech code from `tools/` to the `speech` package (2026-11-30). Older Hermes builds keep working.
- The microphone test still shows `microphoneFailed`, but now logs the underlying exception to the gateway log.

## 0.12.6

- Switchboard local voice links work when Hermes Desktop reports a local connection without an ID. Commands still require local token verification and are rejected when a remote connection is active.
- Switchboard can end the matching remote bot’s active call even if its connection is offline or has been removed. Both Stop and Toggle work in this case. A command for a different bot cannot end the call.
