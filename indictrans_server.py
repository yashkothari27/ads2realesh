# /// script
# requires-python = ">=3.10,<3.12"
# dependencies = ["torch", "transformers>=4.44,<4.50", "IndicTransToolkit", "sentencepiece"]
# ///
"""Local AI4Bharat IndicTrans2 translator (English to Gujarati/Hindi/Marathi) for server.js.

The model is gated: accept its terms at https://huggingface.co/ai4bharat/indictrans2-en-indic-dist-200M
then run:   HF_TOKEN=hf_xxx uv run indictrans_server.py
and start server.js with INDICTRANS_URL=http://127.0.0.1:5005
"""
import json
import os
import re
from http.server import BaseHTTPRequestHandler, HTTPServer

import torch
from IndicTransToolkit.processor import IndicProcessor
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

MODEL = "ai4bharat/indictrans2-en-indic-dist-200M"
# pinned: trust_remote_code runs Python from the model repository
REVISION = "2cfd0a20057756d756bf3e53528f492afc52f91a"
LANGS = {"gu": "guj_Gujr", "hi": "hin_Deva", "mr": "mar_Deva"}

tokenizer = AutoTokenizer.from_pretrained(MODEL, revision=REVISION, trust_remote_code=True)
model = AutoModelForSeq2SeqLM.from_pretrained(MODEL, revision=REVISION, trust_remote_code=True).eval()
processor = IndicProcessor(inference=True)


def translate(text: str, lang: str) -> str:
    # one line or sentence at a time: the model truncates long input
    lines = [re.split(r"(?<=[.!?])\s+(?=[A-Z])", line.strip()) for line in text.splitlines()]
    sentences = [s for line in lines for s in line if s]
    batch = processor.preprocess_batch(sentences, src_lang="eng_Latn", tgt_lang=LANGS[lang])
    inputs = tokenizer(batch, truncation=True, padding="longest", return_tensors="pt")
    with torch.inference_mode():
        output = model.generate(**inputs, max_length=256, num_beams=5)
    decoded = tokenizer.batch_decode(output, skip_special_tokens=True, clean_up_tokenization_spaces=True)
    done = iter(processor.postprocess_batch(decoded, lang=LANGS[lang]))
    return "\n".join(" ".join(next(done) for s in line if s) for line in lines)


class Handler(BaseHTTPRequestHandler):
    def do_POST(self) -> None:
        try:
            body = json.loads(self.rfile.read(min(int(self.headers.get("content-length", 0)), 20_000)))
            text = str(body["text"]).strip()[:1200]
            if self.path != "/translate" or not text or body.get("lang") not in LANGS:
                self.send_error(400)
                return
            reply = json.dumps({"text": translate(text, body["lang"])}).encode()
        except (ValueError, KeyError, TypeError):
            self.send_error(400)
            return
        self.send_response(200)
        self.send_header("content-type", "application/json")
        self.end_headers()
        self.wfile.write(reply)


# stays on this computer unless HOST says otherwise (the container sets it; the port is never published)
HOST = os.environ.get("HOST", "127.0.0.1")
print(f"IndicTrans2 on http://{HOST}:5005", flush=True)
HTTPServer((HOST, 5005), Handler).serve_forever()
