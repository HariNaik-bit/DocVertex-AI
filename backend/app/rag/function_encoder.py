"""Pinned FP32 MiniLM inference for the standard Python Function experiment."""
import gzip
from pathlib import Path
from shutil import copyfileobj
from tempfile import TemporaryDirectory
from threading import Lock

import numpy as np

MODEL = "sentence-transformers/all-MiniLM-L6-v2"
REVISION = "1110a243fdf4706b3f48f1d95db1a4f5529b4d41"
ASSETS = Path(__file__).resolve().parents[3] / "runtime_assets"


class SentenceEncoder:
    def __init__(self, model_name: str, revision: str | None):
        if (model_name, revision) != (MODEL, REVISION):
            raise ValueError("The function encoder requires the pinned MiniLM revision")
        self.lock = Lock()
        self.session = None

    @property
    def loaded(self) -> bool:
        return self.session is not None

    def encode(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.empty((0, 384), dtype=np.float32)
        with self.lock:
            if self.session is None:
                import onnxruntime as ort
                from tokenizers import Tokenizer

                self.tokenizer = Tokenizer.from_file(str(ASSETS / "tokenizer.json"))
                self.tokenizer.enable_truncation(max_length=256)
                self.tokenizer.enable_padding(pad_id=0, pad_token="[PAD]")
                options = ort.SessionOptions()
                options.intra_op_num_threads = options.inter_op_num_threads = 1
                with TemporaryDirectory(prefix="askmydocs-minilm-") as temporary:
                    model = Path(temporary) / "model.onnx"
                    with gzip.open(ASSETS / "model.onnx.gz", "rb") as source, model.open("wb") as output:
                        copyfileobj(source, output)
                    self.session = ort.InferenceSession(str(model), options, providers=["CPUExecutionProvider"])
                self.inputs = {item.name for item in self.session.get_inputs()}
            vectors = []
            for start in range(0, len(texts), 16):
                rows = self.tokenizer.encode_batch(texts[start:start + 16])
                values = {
                    "input_ids": np.asarray([row.ids for row in rows], dtype=np.int64),
                    "attention_mask": np.asarray([row.attention_mask for row in rows], dtype=np.int64),
                    "token_type_ids": np.asarray([row.type_ids for row in rows], dtype=np.int64),
                }
                tokens = self.session.run(None, {name: values[name] for name in self.inputs})[0]
                mask = values["attention_mask"][..., None].astype(np.float32)
                pooled = (tokens * mask).sum(axis=1, dtype=np.float32)
                pooled /= mask.sum(axis=1)
                norm = np.maximum(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-12)
                vectors.append(pooled / norm)
            return np.concatenate(vectors)
