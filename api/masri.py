"""Serve signed Arabic companion snippets as Egyptian speech."""
import hashlib
import hmac
import io
import json
import os
from pathlib import Path
import re
import sys
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler

ROOT = Path(__file__).resolve().parents[1] / "masri_voice"
sys.path.insert(0, str(ROOT))
os.environ["ARZ_ESPEAK_ROOT"] = str(ROOT / "native")
os.environ["ARZ_LEXICON"] = "off"
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
lock = threading.Lock()
session = None


def valid(data):
    if not isinstance(data, dict):
        return False
    text, expiry, proof = (data.get(k) for k in ("input", "expiry", "proof"))
    secret = os.getenv("GROQ_API_KEY")
    if not (secret and isinstance(text, str) and 0 < len(text) <= 180 and
            isinstance(expiry, int) and expiry > time.time() * 1000 and
            isinstance(proof, str) and re.fullmatch("[0-9a-f]{64}", proof)):
        return False
    body = f"mentor-masri-v1/{expiry}/{text}".encode()
    return hmac.compare_digest(hmac.new(secret.encode(), body, hashlib.sha256).hexdigest(), proof)


def synthesize(text):
    global session
    import numpy as np
    import onnxruntime as ort
    import egyptian_text

    if session is None:
        options = ort.SessionOptions()
        options.intra_op_num_threads = 1
        options.inter_op_num_threads = 1
        options.enable_cpu_mem_arena = False
        session = ort.InferenceSession(str(ROOT / "voice.onnx"), options, providers=["CPUExecutionProvider"])

    # The Arabic front end runs on the short, already cleaned speech segments.
    if re.search(r"[A-Za-z]", text) or not re.search("[ء-ي]", text):
        raise ValueError("Arabic only")
    text = re.sub(r"[^\u0621-\u0652\u0660-\u0669\u0670\u06710-9،؟؛!.,: ]", " ", text)
    text = text.replace("ٱ", "ا")
    try:
        phones = egyptian_text.phonemize(text)
    finally:
        egyptian_text._ctx_cache.clear()
    if len(phones.ids) > 330:
        raise ValueError("Too many phonemes")
    audio, = session.run(["audio"], {
        "tokens": np.array([phones.ids], dtype=np.int64),
        "stress": np.array([phones.stress], dtype=np.int64),
        "voice": np.array([0], dtype=np.int64),
        "speed": np.array([1.0], dtype=np.float32)
    })
    audio = audio.reshape(-1)
    if not 2400 < audio.size < 24000 * 60 or not np.isfinite(audio).all():
        raise ValueError("Invalid audio")
    pcm = (np.clip(audio, -1, 1) * 32767).astype("<i2")
    result = io.BytesIO()
    with wave.open(result, "wb") as writer:
        writer.setparams((1, 2, 24000, 0, "NONE", ""))
        writer.writeframes(pcm.tobytes())
    return result.getvalue()


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 2500:
                return self.send_error(400)
            data = json.loads(self.rfile.read(size))
            if not valid(data):
                return self.send_error(403)
        except (ValueError, UnicodeError):
            return self.send_error(400)
        try:
            with lock:
                output = synthesize(data["input"])
        except Exception as err:
            print("Masri speech unavailable", type(err).__name__)
            return self.send_error(503)
        self.send_response(200)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(output)))
        self.send_header("Cache-Control", "private, no-store")
        self.end_headers()
        self.wfile.write(output)
