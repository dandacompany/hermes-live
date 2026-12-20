> **Hermes Live 0.14.0** — name calling requires Apple Silicon macOS. Open the settings beside the Live button and select **Pause Live voice** before using Hermes’s built-in voice or dictation. This ends the Live call and releases its wake microphone. Choose **Resume name listening** after finishing the other voice feature. Pause survives reload; bot, voice, microphone and auto-start preferences are preserved. Built-in voice activity is not detected automatically.

# hermes-live

**Live voice calls with Gemini, Grok, Qwen, and a Codex subscription in Hermes Desktop.**

Korean documentation: [README.ko.md](./README.ko.md)

A plugin that adds a Live call button next to the Hermes Desktop composer without modifying or rebuilding the official app. Its dedicated call panel supports Gemini Live, Grok Voice, Qwen Realtime, and GPT Live through a Codex subscription, with model and voice selection, transcripts, microphone muting, and call controls.

The labeled Live call button and its settings are visible below the composer. Calling a selected name opens that bot in the Bots tab before starting the call. Enable Bots in Desktop; existing Sessions tabs are preserved.

## What's new since 0.12.1

- **0.12.2 · Remote bots.** Switchboard can open the Bot Chat for a registered remote connection and profile. Its voice key can start or stop a call for that bot. On older Desktop builds, pair the deck once on the Desktop computer.
- **0.12.3 · Hermes 0.22.0 and later.** The Live call button stays visible below the composer. Use the adjacent settings button to choose a provider, model and voice.
- **0.12.4 · First use.** The ZIP installs the Desktop plugin once per computer and the backend in each selected profile. The Desktop switch starts on and remembers an explicit off choice. With no saved provider, Live selects Codex subscription when the current profile reports it available and falls back to Gemini Live otherwise. Starting with a missing API key opens Call settings with a setup action.
- **0.12.5 · Windows installation.** Plugin files inherit the target folder's access permissions, so a regular Desktop or gateway session can read an installation made from an elevated shell. The Windows and macOS/Linux installation examples use the profile selected by `hermes -p` and also cover an explicit `HERMES_HOME`.
- **0.12.6 · Switchboard.** Local voice links work when Desktop omits the local connection ID. Stop or Toggle can end the matching remote bot’s active call even if its connection is offline or removed.
- **0.13.0 · GPT Live v3 and Hermes 1.0.** With Codex CLI 0.174 or later, Codex calls offer all 26 GPT Live v3 voices. GPT Live v3 speaks with the Codex account voice, so Live sets the account voice to the bot's choice before each call; if that update fails, the call uses the account's current voice. Hands-free name calling works again on Hermes builds that moved speech code to the `speech` package, and the microphone test logs its real cause to the gateway log.

On macOS VMs running Hermes 0.22.0 and 0.23.3, the 0.12.4 ZIP was checked for Desktop activation, composer controls and missing-key guidance. On Windows Server running Hermes 0.22.5, the 0.12.5 ZIP was installed from an elevated shell. A regular user could read the files, see the Live button and open settings with Codex subscription selected. These checks did not exercise a live audio call or verify Korean labels in the native app.

## What's new in 0.12.1

- **Codex call contract for other clients.** [`CODEX-CALL-CONTRACT.md`](CODEX-CALL-CONTRACT.md) (contract version 1) documents the readiness, session, heartbeat, stop and usage routes, their timing, and the data-channel messages Desktop handles. `/codex/session` failures now carry a stable `code` beside the unchanged `detail` text (#21, #22).
- **Wake detection keeps listening after one failed transcription.** Only three failures in a row restart the local engine (#15).
- **Pausing Live voice always releases the wake microphone**, even when ending the call or saving the pause fails first (#16).
- **External voice control:** a command handled by a window that does not own the live call still publishes its `last` result in `voice-state.json`, and `last` keeps the newest result (#20).
- **Unloading the plugin always closes Codex sessions**, even when another cleanup step fails (#19).
- The wake settings description no longer shows a literal `{name}`. Wake strings that were English copies in 15 languages were removed, so the same English text now comes from the fallback (#13, #14).
- Developer diagnostics answer 404 instead of 500 when the marker is removed while the backend runs (#12).
- Documentation: whisper.cpp copyright holder and engine signing identity, Korean README version dates, and code comments (#23–#26).

## What's new in 0.12.0

- **External voice control link.** Another local app, such as a hardware key launcher, can start, stop or toggle the Live call of the chat that is open in Desktop:
  `hermes://hermes-live/voice?action=<start|stop|toggle>&profile=<profile>&nonce=<nonce>&token=<token>`
  - `nonce` is 8–64 characters of `A–Z a–z 0–9 _ -`. The token is read from `~/.hermes/state/hermes-live/voice-token`: one line of 43 base64url characters, mode 600, created by the backend on first use and replaced if it is malformed or readable by others. Links without the right token are refused.
  - `start` runs only when the chat open in Desktop belongs to `profile` on a local connection, so open that bot's chat first. `stop` ends only a call owned by `profile`. Reused nonces, links within 1.5 seconds, connecting or unknown call states and remote connections are refused.
  - Readers can follow `~/.hermes/state/hermes-live/voice-state.json`: `status` (`off`, `connecting`, `in_call`, `unknown`), the call's `profile`, `updatedAt`, and the `last` command result with a fixed `reason` code. It is refreshed on every change and every 2 seconds; treat it as unknown when `updatedAt` is more than 6 seconds old.
  - Known limitation: a start may switch Desktop's active gateway away from a profile that is mid-turn. Measurements showed such turns keep running and their chats keep updating; leaving a busy profile served by the window's primary connection was not measured.
- **Opt-in developer diagnostics** for voice recognition and handoff, with controls and a resumable monitoring API. The Desktop panel and event reporting exist only in a local developer bundle (`node scripts/build.mjs --dev-diagnostics`). The backend diagnostic routes are mounted whenever a `.dev-diagnostics` marker file is in the plugin folder when the backend starts, whichever bundle is installed; if the marker is removed later they answer 404 until the next restart. The distributed bundle is built without diagnostics and the plugin ships without the marker.
- **New wake acknowledgment sound**: a brighter crystal chime (generation details in `src/assets/README.md`).
- **In-call wake confirmation.** During a Codex call, when the live transcript shows a bot-switch command but the completed transcript stalls, the captured utterance is checked with the local Whisper model and the switch happens only when both agree. A completed transcript always takes precedence.
- **Built-in and Bluetooth microphones** now match during wake setup: Chromium's transport suffixes such as `(Built-in)` and `(Bluetooth)` are ignored, as the USB `(vid:pid)` suffix already was. Thanks @mbac (#2).
- **Wake phrases spoken while a transcription is pending** are no longer lost: the newest utterance that finishes meanwhile is sent once the worker answers. Thanks @mbac (#3).
- **Codex environment allowlist (from 0.9.2)**: the Codex app-server receives only an allowlisted environment, so bot tokens and other secrets Hermes loaded never reach it.

## First-use setup

After installing the ZIP and enabling the backend for the profile, open **Settings → Plugins → Hermes Live**. The ear button opens setup if required configuration is missing. Setup follows these steps:

1. Choose **Call bots by name** or **Start calls with a button**. Button calls do not require a local wake model.
2. Select local bots. Enable Hermes Live on a missing bot through its official plugin settings; existing selections and voices are preserved.
3. Check Codex on the backend and sign in with ChatGPT. An existing login is reused. The sign-in button opens official Codex browser authentication; install instructions and CLI fallback are available if the installed Codex does not support that flow. Account detection does not guarantee available voice quota.
4. Prepare the wake model. Setup checks configured/shared model caches, validates existing files, or downloads Whisper Small (about 488 MB). It verifies the file and starts the bundled engine before reporting ready. Download progress, cancellation, interrupted-download retry, and errors are visible. Closing setup does not cancel a backend download; stopping the backend interrupts it.
5. Allow the microphone, choose the same physical device for listening and calls, and check input. The browser and backend capture paths are checked sequentially. Adjust or disable the confirmation sound.
6. Test the wake phrase locally, then optionally start a real test call. A local recognition test never opens a cloud call. A real call uses the selected account and its usage limits. Untested calls remain labeled unverified.
7. Start listening explicitly. Listening on the next app launch is a separate preference, off for new users.

Name calling supports **Apple Silicon macOS with Hermes 0.22.0+**. The plugin ships an authenticated whisper.cpp engine and a Python stdlib adapter; new users do not need BotIn, Node.js, build tools, model paths, or paid transcription APIs. Audio capture dependencies are declared for Hermes package management. Existing explicit legacy adapter settings continue working until the user saves the managed microphone setup.

The new setup page supports Korean and English; other interface languages currently use English for this page. Existing call/audio/usage translations remain available.

## Setup limitations

An intermittent profile-switch cancellation has been reported. Subsequent tests passed, but its cause is not yet confirmed; this release does not claim to fix every transition failure.

Install and enable Hermes Live separately in each participating profile. Opening the shared setup page on a profile without its backend plugin currently shows a generic connection error rather than a missing-plugin message.

Configure a valid main chat model for each selected bot in **Hermes Settings → Model** before testing calls. Codex voice login alone does not configure that bot’s main model. A blank model can currently surface as `storage_unavailable` while Hermes creates the chat; after configuring the model, reload Desktop and retry. Setup does not yet detect this prerequisite automatically.

Whisper may spell a spoken name differently: for example, `테스트봇` can become `Testbot` or `테스트보트`. Add the spelling as an explicit spoken alias in **Choose bots**, save, and retest. This release does not yet show the recognized text in the local test, so alias discovery may require adjustment. Say the full `헤이` / `Hey` plus name and leave a short pause; a name without the greeting does not start a call.

Calls now reopen each bot’s existing **Bot Chat** in place, including after hangup or a switch back from another bot. Only the first call to a bot without a Bot Chat creates one. A failed lookup never falls back to a new side conversation. Previously created side conversations are preserved.

Version 0.11.5 keeps prior conversation in the canonical Hermes chat instead of replaying it into the Codex voice input at startup. Calls give one short greeting and wait; questions about prior conversation are delegated to the same Hermes chat.

Hangup uses the active voice model’s completed user transcript, without another Whisper listener. It accepts the observed `by` spelling and repetitions of a complete goodbye. If a completed Bye prefix is followed within three seconds by only the current bot’s exact name or alias, the two turns are joined. Questions, quotations, another bot, intervening user text, and expired fragments do not hang up.

Version 0.11.4 accepts repetitions of one complete configured wake command in a single utterance, both during a call and in local standby. Extra words, questions, quotations, mixed bot names and ambiguous aliases still do not trigger a switch. If speech recognition spells a bot name differently, add that spelling as an explicit alias in **Choose bots**; names are not guessed automatically.

Version 0.11.3 fixes cross-bot calls being cancelled while Hermes temporarily restores its default backend and the departing chat owner is still visible. The exception applies only while a new chat has no session ID; unrelated owners, connections and settled sessions remain protected. Standalone Korean Bye commands also accept the observed transcription variants `바일` and `파일`, only when followed by the current bot’s exact name or alias. Longer file requests, questions and quoted phrases do not end calls.

If upgrading from a manually configured wake engine, open **Wake model**, recheck the existing model, then select and save the microphone to use the bundled engine. The existing model can be reused; old development engine paths may be incompatible with this release.

## Call a bot by name

Select bots in setup or **Live call settings → Wake**. Each selected bot uses its current Bots title in `헤이 {name}` / `Hey {name}` with up to three spoken aliases. Duplicate enabled names are rejected; newly discovered bots remain off. Say `Bye {name}` / `바이 {name}` to end and return to standby. Calling another selected name during a call switches bots. The current call keeps its name snapshot even if settings change.

After setup, use the Wake tab in Live settings to toggle listening. A match plays the chosen local cue, opens the matching bot in Bots, and starts its Codex subscription call with a short first greeting. Preparing, connected, and listening are distinct states.

Hermes Desktop must remain open and its backend connected. This does not wake a sleeping Mac or open a closed app. Remote wake recognition is unsupported. Wake audio stays local and is not saved; voice-call audio goes to the voice provider. No API-provider fallback is used for Codex calls.

Model cache: `~/.hermes/cache/hermes-live/whisper`. Bot selections: `~/.hermes/state/hermes-live/wake-bots.json`. Managed device settings: `~/.hermes/state/hermes-live/setup.json`. Existing shared models in `~/.local/share/whisper/models` are reused after verification, not copied or removed. Cancelling or retrying installation does not delete externally managed models.

## Preview

The v0.9.0 settings panel uses Hermes Desktop’s native selectors and segmented controls.

![Hermes Live v0.9.0 native settings controls](assets/settings-v0.9.png)

An animated tour assembled from current English-interface screenshots: provider settings, audio devices, API cost estimates, and account usage. The screenshots show an earlier composer layout. In 0.12.3, Live and its settings appear below the composer.

![Hermes Live settings tour in Hermes Desktop](assets/hermes-live-demo.gif)

| Four live voice providers | Microphone and speaker settings |
| --- | --- |
| ![Gemini, Grok, Qwen, and Codex subscription providers](assets/providers.png) | ![System microphone and speaker selection with microphone test](assets/audio-settings.png) |
| **API usage and estimated costs** | **Codex subscription limits** |
| ![Grok call duration and estimated API cost](assets/api-usage.png) | ![Codex Pro weekly usage, remaining allowance, and reset time](assets/codex-usage.png) |

Captured on October 23, 2026 in Hermes Desktop v0.22.5 with Hermes Live v0.9.0. Usage figures are snapshots, not plan guarantees. The GIF cycles through actual settings screenshots; it is not a live call recording. Personal backend details are outside the capture area. The interface follows the main app language across all 17 supported languages.

## Requirements

- Hermes Desktop and backend **v0.22.0 or newer**. The release checks cover the host contracts at v0.22.0 and v0.23.3 and installation on Windows Server with Hermes v0.22.5.
- An API key for at least one API provider, or Codex CLI with a ChatGPT subscription login on the backend computer.
- Microphone permission. Node.js 24 is needed only to rebuild the plugin.

### Switchboard on older Desktop builds

On a Desktop with native plugin file access, the Switchboard v2 deck uses the local plugin directory automatically. On v0.22.0, enable Hermes Live on **This device → default** and open **Settings → Plugins → Hermes Live → Switchboard → Prepare pairing file**. Select the file at the displayed path once. Desktop stores a non-extractable key for this installation and can then service deck commands while a registered remote bot is selected. Choose a pairing file created on your own Desktop. The deck keeps using `plugin-files/data/hermes-live` under the same Desktop userData directory.

A remote-only Desktop or `plugins.isolation: host` can use the foreground connector from the unpacked ZIP on the **Desktop computer**. From the extracted `plugins/hermes-live` directory run the following with a local Python environment containing FastAPI, Uvicorn, websockets and cryptography. Windows also needs pywin32 and the Hermes Python package used by its private-file writer.

```text
python dashboard/compat_mailbox.py
```

For a custom Desktop profile directory, append `--user-data "/absolute/path/to/Desktop-userData"` (on Windows, use its absolute Windows path). This must be the **existing Electron userData directory**, which contains the Desktop settings. Under **Switchboard → Select local pairing file**, select `hermes-live-connector.key` at the path the terminal prints. Leave the connector open while using the deck and press Ctrl+C to stop. Start it with the same account and path on later runs to reuse the pairing. The local account owns the directory, and it must restrict writes to that account and system administrators. Ordinary Live buttons and local v1 links use their existing paths without this grant.

## Installation

### Install the 0.13.0 ZIP

Replace `mybot` with an existing profile name, or use `default`. Run these commands from the directory containing the ZIP. They ask Hermes for that profile's config path, then install, validate and enable its backend there. The Desktop bundle goes into the Hermes root's `desktop-plugins/hermes-live` once per Desktop installation. Additional profiles reuse the same bundle.

**macOS or Linux**

```sh
(
  set -eu
  profile=mybot
  config=$(hermes -p "$profile" config path)
  profile_home=$(dirname "$config")
  stage=$(mktemp -d)
  unzip -q hermes-live-0.13.0.zip -d "$stage"
  python3 "$stage/install.py" --profile-home "$profile_home"
  hermes -p "$profile" plugins validate "$profile_home/plugins/hermes-live" --install-deps
  hermes -p "$profile" plugins enable hermes-live
  hermes -p "$profile" plugins list
)
```

**Windows PowerShell** (requires Python 3. You can substitute its executable for `py -3`.)

```powershell
$profileName = 'mybot'
$config = hermes -p $profileName config path
if ($LASTEXITCODE -ne 0 -or !$config) { throw 'Could not resolve Hermes profile' }
$profileHome = Split-Path -Parent $config
$stage = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
Expand-Archive -LiteralPath '.\hermes-live-0.13.0.zip' -DestinationPath $stage -ErrorAction Stop
py -3 (Join-Path $stage 'install.py') --profile-home $profileHome
if ($LASTEXITCODE -ne 0) { throw 'Installation stopped' }
hermes -p $profileName plugins validate (Join-Path $profileHome 'plugins/hermes-live') --install-deps
if ($LASTEXITCODE -ne 0) { throw 'Validation failed' }
hermes -p $profileName plugins enable hermes-live
if ($LASTEXITCODE -ne 0) { throw 'Activation failed' }
hermes -p $profileName plugins list
```

On Windows, run the installer in the same user account that runs Hermes Desktop or the gateway. An elevated shell for that account also works when the target `plugins` and `desktop-plugins` directories grant that user inheritable read and execute access. Version 0.12.5 stages both packages with those permissions before publishing them. If 0.12.4 was installed from an elevated shell and Hermes reports `Skipping unreadable plugin directory`, use the backup-and-reinstall steps below for the two Hermes Live folders.

For an explicit `HERMES_HOME`, set it to the **absolute target profile directory**, extract the ZIP, and run `python install.py` in the extracted directory. In the same shell run `hermes plugins validate <absolute-path-to-that-profile/plugins/hermes-live> --install-deps`, then `hermes plugins enable hermes-live`. For a remote backend, place `plugins/hermes-live` on the server in that profile and `desktop-plugins/hermes-live` under the Hermes root on the Desktop computer.

**Upgrades.** Close Desktop, move the target profile's previous `plugins/hermes-live` and the previous shared `desktop-plugins/hermes-live` directories intact to a backup outside the scan paths, then install. Update other profiles with older unified packages as well. The ZIP registers a standalone Desktop plugin. After **Capabilities → Plugins → Rescan**, its switch starts on unless you previously turned it off.

With no saved provider, the panel and the call button use Codex subscription when the current profile's `/catalog` reports it available, otherwise Gemini Live. Starting with a missing key opens the **Call** settings with the setup message and **Configure API key**.

## GPT Live with a Codex subscription

Select **Codex subscription · GPT Live** as the provider. It supports `gpt-live-1-codex` and the voices your Codex CLI reports: all 26 GPT Live v3 voices with Codex CLI 0.174 or later (including cove, juniper, maple, marin, haetsal and hanul), or the nine v1 voices on older CLIs. Instead of requiring an API key as Gemini and Grok do, it uses the **Codex ChatGPT login on the machine running the Hermes backend**.

- Verified with Codex CLI 0.174.0. Run `codex login` on that machine first.
- GPT Live v3 speaks with the Codex account voice (`account/voiceSettings`), not a per-call voice. Before each call Live sets the account voice to the bot's choice, which also changes the voice of ChatGPT voice mode on the same account. Calls start one at a time while the voice is applied. If the update fails, the call uses the account's current voice. API key authentication is rejected for this connection path.
- Subscription usage limits apply. The plugin does not claim to report an exact number of remaining voice minutes for each plan.
- The plugin does not read login files directly or copy or refresh tokens. Codex app-server manages authentication.
- Audio uses WebRTC; transcripts and Hermes task delegation use the v3 data channel.
- Hermes chat executes tasks. Shell access, multi-agent features, apps, plugins, hooks, and inherited MCP servers are disabled in the Codex voice process. This does not guarantee that Codex's internal auxiliary responses consume no usage.
- Ending a call cleans up its app-server process. If the window disappears, heartbeat expiry triggers cleanup of the remaining session within approximately 55 seconds.
- The existing `talk-desktop` plugin is separate. Keep only one of the two calls active at a time. Hermes Live works without `talk-desktop`.
- If an older backend version is already loaded, restart the Hermes backend to load the new `/codex/*` routes. Reloading the Desktop bundle alone does not update the backend.

## Authentication and first call (v0.8.0)

Open **⌄ → Call**, select a provider, then use **Configure API key**. This opens the official Hermes **Plugins → Hermes Live** settings for the current connection and profile. Enter a Gemini, xAI, or Qwen API key in the corresponding masked secret field and save. Qwen also requires the workspace ID and matching region. Configuring one provider is enough; the other keys are optional. Return to the call panel, press **Refresh**, then start the call explicitly.

The panel displays the backend hostname, connection, and profile. A configured key is not proof of provider acceptance: model access, key validity, credits, and limits are checked when connecting. Missing configuration is checked before opening the microphone. Expired or rejected credentials show an error with the setup action available.

Permanent API keys are resolved only by the backend through Hermes's profile-scoped `get_secret`. The renderer receives short-lived tokens or WebRTC signaling responses. The plugin does not read a secret-store token file or invoke a secret-store CLI.

Default lookup order:

| Provider | Hermes secret variables, in priority order |
| --- | --- |
| Gemini | `HERMES_LIVE_GEMINI_API_KEY`, `GEMINI_API_KEY_FOR_LIVE`, `GEMINI_API_KEY`, `GOOGLE_API_KEY` |
| Grok | `HERMES_LIVE_GROK_API_KEY`, `XAI_API_KEY` |
| Qwen | `HERMES_LIVE_QWEN_API_KEY`, `DASHSCOPE_API_KEY` |

Existing secrets can come from Hermes's supported secret sources, including its Bitwarden integration or a user-configured command helper. The optional advanced `*_key_env` settings bind a provider to an exact Hermes secret variable name. An explicit binding overrides the key field and never falls back to another account. Values equal to `PENDING` are unconfigured. To switch to the normal key field, clear that provider's advanced binding.

**Upgrading from v0.7.0:** Move any `*_bws_secret_id` and `bws_token_file` configuration to Hermes's secret-source settings. The plugin no longer accesses Bitwarden directly. A legacy binding without a replacement fails closed and shows migration guidance; it does not silently use another account.

### Codex sign-in and remote connections

Select **Codex subscription · GPT Live**. The panel detects the Codex CLI login on the **backend computer**, distinguishes missing CLI, signed out, API-key login, and a failed check, and shows **Sign-in instructions** with the official guide. Install Codex CLI if needed, run `codex login` in that computer's terminal, and sign in with ChatGPT. On a remote or headless backend, run `codex login --device-auth` there. Return and press **Refresh**. Login does not start a call automatically.

The new setup page can start Codex’s official browser login; CLI instructions remain available as a fallback. The plugin never asks you to paste a subscription token. The Hermes app's own ChatGPT login and the Codex CLI account can differ; this voice path uses the latter for both calls and quota. Profiles sharing an OS user and `CODEX_HOME` may share that account.

With a remote Hermes connection, install and enable the backend plugin on that server and configure credentials there. Local Desktop login is not copied to the server. Audio devices remain on the Desktop computer. Routing follows the selected connection/profile and checks for changes before starting. Remote routing is implemented and scope guards are tested; full remote voice-call operation has not yet been verified end to end.

## Usage

**Select the Live call button below the composer to start a call with your saved settings.** Select the adjacent settings button to choose the provider, live model, and voice. During a call, the composer shows a waveform, an **End** button, and a microphone mute control. Before the connection is ready, the button shows **Preparing**; clicking it cancels the connection attempt. Once connected, it changes to **End**. Allow microphone access when macOS asks. Opening or closing the settings panel does not interrupt the call. End the call before changing the provider, model, or voice. Control names below refer to the English interface.

- End any existing GPT Live call before starting. The two call engines are independent.
- API usage is billed to the selected provider account.
- Requests involving actions, files, searches, or other tasks are submitted to the current chat through the `ask_hermes` tool. Existing composer drafts are not overwritten.
- At startup, Codex calls receive information about Hermes's ability to run local tools and its delegation rules. Hermes executes local task requests and returns the results to the voice session.
- Changing the chat, profile, or connection, or disabling the plugin, ends the call.
- Interrupting stops voice playback. Hermes tasks already underway may continue in the chat. Their results are not read aloud after the call ends.
- At call startup, recent user and assistant text from the current chat is sent to the selected voice provider: up to 24 messages and 6,000 characters in total. Hidden messages and tool results are excluded.
- When you delegate a task, the actual utterance and recent voice context are passed to Hermes through the same `voice-live` path as the built-in GPT Live feature. Recent voice context is limited to five minutes, 80 fragments, and 6,000 characters. Task requests and replies remain in the existing chat.
- For a new chat without a session ID, the first request creates the session through the official composer API. That API does not support a separate voice-context field, so context appears in the first message. Subsequent requests use the same separate context field as built-in GPT Live.
- Casual conversation is not saved as individual chat bubbles. Call transcripts are kept only in memory for the duration of the current call.

## Interface languages (v0.7.0)

The plugin follows Hermes Desktop's main **Settings → Appearance → General → Language** setting (`display.language`) through the official plugin SDK. There is no separate plugin language preference. Labels, tooltips, accessibility text, errors, and usage displays update when the app language changes; the call controller is independent of that change. Transcripts and provider voice names remain as received.

All 17 languages in the verified Hermes Desktop v0.22.5 installation are included: Afrikaans, Arabic, Chinese (Simplified and Traditional), English, French, German, Hungarian, Irish, Italian, Japanese, Korean, Portuguese, Russian, Spanish, Turkish, and Ukrainian. Arabic follows the app's right-to-left layout. Numbers, USD amounts, dates, and durations use the selected locale. Additional languages supplied by future or third-party language packs fall back to English until a plugin translation is added.

Verification includes complete translation-key and placeholder coverage, error translation, locale formatting, and call-state preservation tests. The installed app was checked with Korean, English, and Arabic, including English audio/usage panels and Arabic layout. This does not claim native-speaker review of every translation or a real voice call during language switching.

## Audio and usage (v0.5.0)

Choose a microphone and speaker under **⌄ → Audio** to the right of the Live button. Device choices are saved on this machine and applied to the next call. **Microphone test** displays only the input level for up to 15 seconds. Stopping the test, closing the menu, or starting a call releases the test microphone; audio is neither recorded nor sent to a server. If a selected device has been removed, choose another device. Output device switching requires support for `AudioContext.setSinkId`.

View Gemini, Grok, Qwen, and GPT separately under **⌄ → Usage**.

- **All providers**: Shows call duration and count for the last 24 hours and all time, covering calls connected on this device and the current connection/profile since installing this version. Preparation time is excluded. Only usage figures are stored locally, with updates every five seconds during a call; a forced shutdown may lose the last few seconds. Usage from earlier versions, other apps, or other devices is not collected retroactively.
- **Gemini**: Shows server-reported input/output tokens and estimated USD costs based on standard paid rates. When breakdowns are missing or costs such as thinking or cached tokens cannot be determined, those portions are excluded and marked **Unpriced usage**. This is not an actual bill; free allowances, discounts, taxes, and delegated Hermes task costs are excluded.
- **Grok**: Estimates voice costs as connection duration × $0.08/minute. The $0.004 charge per text input and Hermes task costs are excluded. Actual billable time may differ from connection duration.
- **GPT / Codex**: Alongside local voice duration, retrieves the **plan, official usage percentage, remaining percentage, and reset time** for the Codex-managed account used for calls. These are account-wide figures; they are not converted into voice-only remaining minutes or a monthly subscription charge. Use Refresh to retrieve updated values.

Rates checked on 2026-10-23: [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing), [xAI pricing](https://docs.x.ai/developers/pricing). Check the provider console for account-wide billing. This version adds the `/codex/usage` backend API. If an older backend is running, restart the gateway after ongoing tasks finish.

## Building and verification

The public source includes TypeScript, Python, the lockfile, and the compiled Desktop entrypoint. Rebuild with Node.js 24:

```sh
npm ci
npm run typecheck
npm run build
python3 scripts/package.py
hermes plugins validate . --install-deps
```

The build workflow checks types and confirms that rebuilding produces the committed bundle. Live provider checks use paid accounts and are not run by that workflow.

Verification on 2026-10-23: Chrome tests with synthetic input confirmed WebRTC connectivity, Korean transcripts, and non-silent audio reception using a Codex ChatGPT Pro account. No physical microphone recording or speaker playback was performed. Real short-lived token issuance, WebSocket setup, and Korean audio reception succeeded for Gemini 3.8 Live, Gemini 3.1 Flash Live Preview, and Gemini 2.5 Flash Native Audio. Grok passed real short-lived token, WebSocket setup, Korean voice response, and seeded-context recall checks. For Codex, synthetic voice input in the installed Desktop app also verified actual storage inspection by Hermes and return of the result to the voice session. Final conversation testing with a physical microphone and speakers remains separate.

## Extending providers

Each provider requires backend token issuance, an allowed-model catalog, and realtime protocol handling in `src/providers.ts`. Adding an ordinary text model or an arbitrary OpenAI-compatible URL alone does not enable realtime voice.

API references: [Gemini Live](https://ai.google.dev/gemini-api/docs/live-api), [Gemini REST](https://ai.google.dev/api/live), [xAI Voice](https://docs.x.ai/developers/model-capabilities/audio/speech-to-speech).

## Qwen Realtime (v0.6.0)

Select `qwen3.8-omni-flash-realtime` under **Alibaba Qwen Realtime**. The default voice is `Sohee`, which supports Korean; Tina, Cindy, and Raymond are also available. Calls, microphone and speaker selection, transcripts, recent chat context, and Hermes task delegation use the existing UI.

Find your region-specific API key and **Workspace ID** in Model Studio. Use **Configure API key** in the call panel to enter the Qwen key in Hermes settings. Set the workspace and region there, or use the non-secret commands below.

```sh
hermes config set plugins.entries.hermes-live.settings.qwen_workspace_id <workspace-id>
hermes config set plugins.entries.hermes-live.settings.qwen_region singapore
```

`qwen_region` must be `singapore` or `beijing` and must match the region where the key was issued. Key permissions can be restricted to `qwen3.8-omni-flash-realtime`. Access to ordinary Qwen text models alone does not enable calls.

The backend exchanges only SDP with the official workspace-specific `/api/v1/webrtc/realtime` endpoint. Long-lived keys are not passed to the browser, and audio travels over WebRTC. Microphone transmission starts only after the server acknowledges configuration with `session.updated`. An already-running Hermes backend must be restarted to load the new `/qwen/session` route after updating the setup.

Usage aggregates input and output tokens per response and applies rates for the connection region. Qwen3.8 charges for **both audio output and its corresponding text output**. Estimates exclude free allowances, discounts, taxes, and Hermes task costs. Missing token breakdowns are marked as unpriced usage. Existing Gemini, Grok, and GPT usage records are preserved.

Official references: [Realtime connections and WebRTC](https://www.alibabacloud.com/help/en/model-studio/realtime), [client events](https://www.alibabacloud.com/help/en/model-studio/client-events), [server events](https://www.alibabacloud.com/help/en/model-studio/server-events), [model and pricing](https://www.alibabacloud.com/help/en/model-studio/qwen3-8-omni-flash-realtime), [voices](https://www.alibabacloud.com/help/en/model-studio/omni-voice-list).

Verification status: In addition to automated tests, a real Singapore server test confirmed WebRTC connectivity, Sohee configuration, transcription of recorded Korean input, an `ask_hermes` call containing chat context, a Korean response to a test tool result, and receipt of audio packets and detailed token usage. Physical microphone and speaker quality, and the complete path from Qwen to actual Hermes task execution, still require separate verification.

## Security and limitations

Microphone audio and recent chat text are sent to the selected voice provider. Gemini uses `generativelanguage.googleapis.com`; Grok uses `api.x.ai`; Qwen uses the workspace endpoint under `maas.aliyuncs.com`; Codex negotiates its subscription voice connection through the installed Codex app-server and provider WebRTC service. WebRTC media destinations are negotiated by the provider. Task requests and recent voice context go to the selected Hermes backend.

The plugin stores device choices, provider selections, and usage totals in Desktop plugin storage. It keeps transcripts in memory; it does not record raw audio, persist API keys itself, or add telemetry. Keys entered in the official settings are managed by Hermes. Codex runs a child app-server with a temporary working directory; it uses the backend user's Codex configuration and login. Call end cleans it up; lost-window cleanup is described above.

If Hermes pauses a delegated task to ask the user a question, voice may keep waiting until the task finishes or times out. Answer in the chat. This is a known limitation of the current task bridge.

This is a direct-install release, not an official catalog release. The bundled authenticated Whisper engine includes its source build recipe, license, and checksum, but does not yet have a public GitHub Actions build attestation. Hermes internal APIs are still used for profiles and wake routing; future Hermes updates may require plugin updates. This release has not been submitted for catalog review. The API-key path uses official Hermes secret resolution; the Codex app-server authentication and quota path still needs catalog-maintainer policy review or a separately verified migration to Hermes-owned subscription authentication.

Authentication update verification: 53 Node tests, 26 Python tests, Hermes request-contract checks, TypeScript checks, and all 16 plugin validation checks pass. The installed Desktop app was checked for subscription detection and navigation to the official masked API-key form. Missing-login states use test fixtures; no existing account was signed out.

## Desktop design system (v0.9.0)

Provider, model, voice, and audio-device selectors use the official Hermes SDK Select. Call, Audio, and Usage share the app's segmented control, popover surface, typography, and theme colors. The model field uses the full panel width. Authentication actions align with their section heading; longer sign-in instructions expand on demand. The header and notice stay in place while long content scrolls inside the panel.

## License

Hermes Live is licensed under the [MIT License](LICENSE). Required third-party notices are included in [NOTICE.md](NOTICE.md).

## Consultation integration

Version 0.9.1 adds a versioned, voice-only integration for [Hermes Consult](https://github.com/dandacompany/hermes-consult). Install both plugins for website subscription consultations. The integration creates an isolated session registry, accepts provider-owned consultation instructions, and keeps shell, MCP, apps, plugins and hooks disabled. Existing Desktop calls keep their default persona. Since 0.9.2 the Codex app-server receives an allowlisted environment (`PATH`, `HOME`, `USER`, locale `LANG`/`LC_*`, temp directories, `CODEX_HOME`/XDG directories, proxy and CA variables) instead of a copy of Hermes's environment, so bot tokens and other secrets Hermes loaded never reach it.

## MOSS Live provider (local addition, 0.14.0)

This fork adds MOSS Live (`moss-live-1.1`) as a fifth provider; pick **MOSS Live** in the provider
selector. Everything else (composer control, transcript, delegation into the focused chat session)
works as for the other providers.

- **Key**: `MOSS_API_KEY` (or `HERMES_LIVE_MOSS_API_KEY`; set `moss_key_env` to bind another name).
  The key is read on the backend only and never reaches the renderer.
- **Transport**: the renderer connects to the plugin backend WebSocket
  `/api/plugins/hermes-live/moss/session`; the backend opens
  `wss://api.mosi.cn/v1/realtime?model=moss-live-1.1` with `Authorization: Bearer <key>` in the
  handshake header (browsers cannot set that header on a WebSocket).
- **Delegation**: MOSS delegations are server-initiated (`session.delegation.created`). The bridge
  maps them to the existing `ask_hermes` flow (`HermesBridge` submits the prompt into the focused
  chat session); the result is returned with `session.commentary.append`.
- **Playback**: MOSS requires `playback.chunk.completed` / `playback.completed` /
  `playback.stopped`; the backend schedules chunk acknowledgements from chunk duration (an
  approximation that assumes the renderer plays at real-time pace; live timing is not yet
  verified) and sends `playback.stopped` on interrupt.
- Code: `dashboard/moss_relay.py` (backend bridge), `src/moss.ts` (`MossTransport`).

---
Built by [Dante Labs](https://dante-labs.com) · [YouTube @dante-labs](https://youtube.com/@dante-labs) · [Email](mailto:dante@dante-labs.com) · [Discord](https://discord.com/invite/rXyy5e9ujs) · [Support](https://buymeacoffee.com/dante.labs)

