"""MOSS-Live bridge for hermes-live.

The renderer never sees the MOSS key: Desktop opens this backend WebSocket and the
backend opens the MOSS-Live WebSocket with `Authorization` in the handshake header
(browsers cannot set headers on a WebSocket).

Renderer <-> backend (JSON text, base64 audio):
  renderer -> backend: start(instructions), audio(data), commentary(delegation_id, content, status), close
  backend -> renderer: ready, audio(data, rate), transcript(speaker, text), tool(id, name, request),
                       cancelTools(ids), interrupt, turnEnd, usage(audioMs), error(message)

MOSS wire (verified against the moss-live plugin):
- upstream audio is bare binary 16 kHz mono PCM S16LE; downstream audio is 48 kHz
  mono PCM S16LE, preceded by a `response.audio.context` frame {chunk_id, run_id, turn_id};
- playback acknowledgements are mandatory: without them MOSS cuts the reply off
  (response.interrupted reason=playback_timeout). We schedule them from chunk
  duration, so the renderer does not have to report playback progress;
- delegations are server-initiated: `session.delegation.created` -> answer with
  `session.commentary.append` {event_id, delegation_id, content, status}.
"""
from __future__ import annotations

import asyncio
import base64
import json
import logging
import re
import uuid

logger = logging.getLogger(__name__)

MOSS_WS_URL = "wss://api.mosi.cn/v1/realtime?model=moss-live-1.1"
MAX_UPLOAD_BYTES = 640 * 2  # 20 ms @ 16 kHz mono s16le
OUTPUT_RATE = 48000
INPUT_RATE = 16000
MAX_COMMENTARY_CHARS = 2000
MAX_BROWSER_FRAME_BYTES = 256 * 1024


def speakable(text: str) -> str:
    """Prose the model can read aloud: no markdown furniture, no bare paths, no code."""
    if not text:
        return ""
    body = text if len(text) <= MAX_COMMENTARY_CHARS else text[-MAX_COMMENTARY_CHARS:]
    body = re.sub(r"```.*?```", " (code omitted) ", body, flags=re.S)
    body = re.sub(r"`([^`]*)`", r"\1", body)
    body = re.sub(r"^#{1,6}\s*", "", body, flags=re.M)
    body = re.sub(r"[*_]{1,3}", "", body)
    body = re.sub(r"[A-Za-z]:\\[^\s]+", "a file path", body)
    body = re.sub(r"(?<!\w)(?:/[\w.-]+){2,}", "a file path", body)
    body = re.sub(r"\s+", " ", body)
    return body.strip()[:MAX_COMMENTARY_CHARS]


def _dump(value: dict) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def _loads(text: str) -> dict:
    try:
        value = json.loads(text)
    except (ValueError, TypeError):
        return {}
    return value if isinstance(value, dict) else {}


class MossSession:
    """One MOSS-Live WebSocket, opened with the key in the handshake header."""

    def __init__(self, ws):
        self.ws = ws
        self.session_id = None
        self.pending_context = None
        self.current_run = {}

    @classmethod
    async def open(cls, key: str) -> "MossSession":
        try:
            from websockets.asyncio.client import connect
        except ImportError:  # websockets < 14
            from websockets.client import connect  # type: ignore[attr-defined,no-redef]
        ws = await connect(MOSS_WS_URL, additional_headers={"Authorization": f"Bearer {key}"},
                           max_size=None, ping_interval=20, ping_timeout=20)
        return cls(ws)

    async def send_action(self, action: str, **fields) -> None:
        await self.ws.send(_dump({"action": action, **fields}))

    async def send_audio(self, pcm: bytes) -> None:
        await self.ws.send(pcm)

    async def recv(self):
        raw = await self.ws.recv()
        if isinstance(raw, (bytes, bytearray)):
            return "audio", bytes(raw)
        return "json", _loads(raw if isinstance(raw, str) else raw.decode("utf-8", "replace"))

    async def close(self) -> None:
        try:
            await self.ws.close()
        except Exception:
            pass


class _Playback:
    """Send MOSS playback acknowledgements from chunk duration.

    MOSS requires playback.chunk.completed per chunk and playback.completed per turn.
    The renderer plays queued audio in real time; this mirrors that schedule so the
    server sees progress without a renderer callback. `reset()` drops every pending
    ack on an interrupt.
    """

    def __init__(self, moss: MossSession):
        self._moss = moss
        self._loop = asyncio.get_running_loop()
        self._end = 0.0
        self._timers: list[asyncio.TimerHandle] = []

    def reset(self) -> None:
        for timer in self._timers:
            timer.cancel()
        self._timers.clear()
        self._end = self._loop.time()

    def chunk(self, chunk_id: str, run_id, turn_id, nbytes: int) -> None:
        duration = max(0.001, nbytes / (OUTPUT_RATE * 2))
        now = self._loop.time()
        begin = max(now, self._end)
        self._end = begin + duration
        self._timers.append(self._loop.call_later(
            max(0.0, self._end - now), self._fire_chunk, chunk_id, run_id, turn_id))

    def audio_done(self, run_id, turn_id) -> None:
        now = self._loop.time()
        self._timers.append(self._loop.call_later(
            max(0.0, self._end - now), self._fire_done, run_id, turn_id))

    def _fire_chunk(self, chunk_id, run_id, turn_id) -> None:
        self._send("playback.chunk.completed", chunk_id=chunk_id, run_id=run_id, turn_id=turn_id)

    def _fire_done(self, run_id, turn_id) -> None:
        self._send("playback.completed", run_id=run_id, turn_id=turn_id)

    def _send(self, action: str, **fields) -> None:
        async def deliver() -> None:
            try:
                await self._moss.send_action(action, **fields)
            except Exception:
                pass
        asyncio.ensure_future(deliver())


async def _send(websocket, frame: dict) -> None:
    try:
        await websocket.send_text(_dump(frame))
    except Exception:
        pass


async def _fail(websocket, message: str) -> None:
    await _send(websocket, {"type": "error", "message": message})
    try:
        await websocket.close()
    except Exception:
        pass


async def session_socket(websocket, key: str) -> None:
    """FastAPI WebSocket endpoint body: one renderer call <-> one MOSS session."""
    await websocket.accept()
    if not key:
        await _fail(websocket, "HL_ERROR:errKey")
        return
    try:
        first = _loads(await asyncio.wait_for(websocket.receive_text(), timeout=10))
    except Exception:
        try:
            await websocket.close()
        except Exception:
            pass
        return
    if first.get("type") != "start":
        await _fail(websocket, "HL_ERROR:errProtocol")
        return
    instructions = str(first.get("instructions") or "").strip()

    try:
        moss = await MossSession.open(key)
    except Exception as exc:
        logger.warning("hermes-live moss: open failed: %s", type(exc).__name__)
        await _fail(websocket, "HL_ERROR:errConnection")
        return

    try:
        await moss.send_action("attach_session", session_id=None, delegation={"type": "client"})
        kind, frame = await asyncio.wait_for(moss.recv(), timeout=15)
        if kind != "json" or frame.get("action") != "session_attached":
            raise RuntimeError("unexpected attach reply")
        data = frame.get("data") or {}
        moss.session_id = data.get("session_id")
        await moss.send_action("session.update", session={
            "persona": {"name": "Hermes"},
            "instructions": instructions or "You are Hermes, a calm voice companion.",
        })
        try:
            kind, reply = await asyncio.wait_for(moss.recv(), timeout=10)
            if kind == "json" and reply.get("action") == "session.updated":
                err = (reply.get("data") or {}).get("error")
                if err not in ("", None):
                    logger.warning("hermes-live moss: session.update refused: %s", str(err)[:120])
        except asyncio.TimeoutError:
            pass  # optional; continue either way
        await moss.send_action("mic_state", enabled=True)
    except Exception as exc:
        logger.warning("hermes-live moss: handshake failed: %s", type(exc).__name__)
        await moss.close()
        await _fail(websocket, "HL_ERROR:errProtocol")
        return

    await _send(websocket, {"type": "ready"})
    playback = _Playback(moss)
    stopped = asyncio.Event()
    close_sent = False

    async def from_renderer() -> None:
        nonlocal close_sent
        oversized = False
        while not stopped.is_set():
            raw = await websocket.receive_text()
            if len(raw) > MAX_BROWSER_FRAME_BYTES:
                continue
            message = _loads(raw)
            kind = message.get("type")
            if kind == "audio":
                try:
                    pcm = base64.b64decode(message.get("data") or "")
                except Exception:
                    continue
                if 0 < len(pcm) <= MAX_UPLOAD_BYTES:
                    await moss.send_audio(pcm)
                elif len(pcm) > MAX_UPLOAD_BYTES and not oversized:
                    oversized = True
                    logger.warning("hermes-live moss: dropped %d-byte audio frame "
                                   "(expected <= %d; renderer sample rate?)",
                                   len(pcm), MAX_UPLOAD_BYTES)
            elif kind == "commentary":
                did = str(message.get("delegation_id") or "")
                if not did:
                    continue
                content = speakable(str(message.get("content") or ""))
                status = str(message.get("status") or "completed")
                if status not in ("completed", "in_progress", "failed"):
                    status = "completed"
                await moss.send_action("session.commentary.append",
                                       content=content, delegation_id=did,
                                       event_id=str(uuid.uuid4()), status=status)
            elif kind == "close":
                # session.close -> session.closed (carries usage); the down pump stays
                # alive a moment to receive it.
                try:
                    await moss.send_action("session.close")
                    close_sent = True
                except Exception:
                    pass
                break

    async def from_moss() -> None:
        while not stopped.is_set():
            kind, frame = await moss.recv()
            if kind == "audio":
                ctx = moss.pending_context or {}
                moss.pending_context = None
                chunk_id = str(ctx.get("chunk_id") or uuid.uuid4())
                run_id, turn_id = ctx.get("run_id"), ctx.get("turn_id")
                moss.current_run = {"run_id": run_id, "turn_id": turn_id}
                playback.chunk(chunk_id, run_id, turn_id, len(frame))
                await _send(websocket, {"type": "audio",
                                        "data": base64.b64encode(frame).decode(),
                                        "rate": OUTPUT_RATE})
                continue

            action = frame.get("action") or frame.get("type") or ""
            data = frame.get("data") or {}

            if action == "response.audio.context":
                moss.pending_context = {
                    "chunk_id": data.get("chunk_id") or frame.get("chunk_id") or uuid.uuid4(),
                    "run_id": data.get("run_id") or frame.get("run_id"),
                    "turn_id": data.get("turn_id") or frame.get("turn_id"),
                }
            elif action == "response.created":
                moss.current_run = {"run_id": data.get("run_id") or frame.get("run_id"),
                                    "turn_id": data.get("turn_id") or frame.get("turn_id")}
            elif action == "input.transcript.done":
                text = data.get("text") or frame.get("text") or ""
                if text:
                    await _send(websocket, {"type": "transcript",
                                            "speaker": "user", "text": text})
            elif action == "output.transcript.done":
                text = data.get("text") or frame.get("text") or ""
                if text:
                    await _send(websocket, {"type": "transcript",
                                            "speaker": "assistant", "text": text})
            elif action == "response.audio.done":
                playback.audio_done(data.get("run_id") or moss.current_run.get("run_id"),
                                    data.get("turn_id") or moss.current_run.get("turn_id"))
            elif action in ("response.audio.stop", "response.interrupted"):
                rid = data.get("run_id") or frame.get("run_id") or moss.current_run.get("run_id")
                tid = data.get("turn_id") or frame.get("turn_id") or moss.current_run.get("turn_id")
                playback.reset()
                moss.pending_context = None
                if rid or tid:
                    moss.current_run = {"run_id": rid, "turn_id": tid}
                try:
                    await moss.send_action("playback.stopped", run_id=rid, turn_id=tid)
                except Exception:
                    pass
                await _send(websocket, {"type": "interrupt"})
            elif action == "response.ended":
                await _send(websocket, {"type": "turn_end"})
            elif action == "session.delegation.created":
                delegation = data.get("delegation") or {}
                did = str(delegation.get("id") or "")
                if did:
                    objective = str(data.get("objective") or "")
                    raw_parts = data.get("context")
                    parts: list = raw_parts if isinstance(raw_parts, list) else []
                    context = "\n".join(
                        f"{c.get('role', '')}: {c.get('content', '')}"
                        for c in parts if isinstance(c, dict))
                    request = objective + ("\n\n" + context if context else "")
                    await _send(websocket, {"type": "tool", "id": did,
                                            "name": "ask_hermes", "request": request})
            elif action == "session.delegation.cancelled":
                did = str((data.get("delegation") or {}).get("id") or "")
                if did:
                    await _send(websocket, {"type": "cancel_tools", "ids": [did]})
            elif action == "session.closed":
                usage = data.get("usage") or {}
                audio_ms = usage.get("audio_duration_ms")
                if isinstance(audio_ms, (int, float)) and audio_ms >= 0:
                    await _send(websocket, {"type": "usage", "audioMs": int(audio_ms)})
                stopped.set()
                return
            elif action == "error" or data.get("error"):
                logger.warning("hermes-live moss: server error")
                await _send(websocket, {"type": "error", "message": "HL_ERROR:errRejected"})

    up = asyncio.create_task(from_renderer())
    down = asyncio.create_task(from_moss())
    stopper = asyncio.create_task(stopped.wait())
    try:
        finished, pending = await asyncio.wait(
            {up, down, stopper}, return_when=asyncio.FIRST_COMPLETED)
        for task in finished:
            if task.cancelled():
                continue
            exc = task.exception()
            if exc is not None:
                logger.info("hermes-live moss: pump ended: %s", type(exc).__name__)
        if up in finished and not stopped.is_set():
            # Renderer hung up without a close frame: send session.close, then give
            # session.closed (with usage) a short chance to arrive.
            if not close_sent:
                try:
                    await moss.send_action("session.close")
                    close_sent = True
                except Exception:
                    pass
            try:
                await asyncio.wait_for(stopped.wait(), timeout=10)
            except asyncio.TimeoutError:
                pass
        for task in pending:
            task.cancel()
        await asyncio.gather(*pending, return_exceptions=True)
    finally:
        playback.reset()
        if not stopped.is_set() and not close_sent:
            try:
                await moss.send_action("session.close")
            except Exception:
                pass
        await moss.close()
        try:
            await websocket.close()
        except Exception:
            pass