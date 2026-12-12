"""Turns a query into an embedding, exactly as the enricher did with the repos (Scala `MiniLmEmbedder`)."""

from pathlib import Path

import numpy as np
from onnxruntime import InferenceSession, SessionOptions
from tokenizers import Tokenizer

from app.search.vectors import ordered_sum

MODEL_FILE = "model.onnx"
TOKENIZER_FILE = "tokenizer.json"

# The model's own limit. tokenizer.json says 128, which the enricher overrides too.
MAX_TOKENS = 256

# The characters Scala's `trim` removes: the space and everything before it. Python's strip() removes more.
SCALA_WHITESPACE = "".join(map(chr, range(ord(" ") + 1)))


def trim(text: str) -> str:
    return text.strip(SCALA_WHITESPACE)


def has_model(model_dir: Path) -> bool:
    return all((model_dir / name).is_file() for name in (MODEL_FILE, TOKENIZER_FILE))


class Embedder:
    """all-MiniLM-L6-v2, run by ONNX Runtime. Safe to use from several threads at once."""

    def __init__(self, model_dir: Path) -> None:
        self._tokenizer = Tokenizer.from_file(str(model_dir / TOKENIZER_FILE))
        self._tokenizer.enable_truncation(MAX_TOKENS)
        self._tokenizer.no_padding()

        options = SessionOptions()
        options.intra_op_num_threads = 2  # a query is short, and the pipeline needs the other cores
        self._session = InferenceSession(
            str(model_dir / MODEL_FILE), options, providers=["CPUExecutionProvider"]
        )
        self._inputs = [declared.name for declared in self._session.get_inputs()]

    def embed(self, text: str) -> np.ndarray:
        """384 float64 numbers, a vector of length 1. The text must not be blank."""
        encoding = self._tokenizer.encode(trim(text))
        values = {
            "input_ids": encoding.ids,
            "attention_mask": encoding.attention_mask,
            "token_type_ids": encoding.type_ids,
        }
        # One text at a time. Only the inputs this model file declares.
        feed = {name: np.array([values[name]], dtype=np.int64) for name in self._inputs}
        hidden = self._session.run(["last_hidden_state"], feed)[0][0]  # tokens × 384
        return mean_pool(hidden, np.array(encoding.attention_mask))


def mean_pool(hidden: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """The average of the tokens the mask keeps, scaled to length 1."""
    kept = hidden[mask != 0].astype(np.float64)
    mean = ordered_sum(kept, axis=0) / len(kept)
    return mean / np.sqrt(ordered_sum(mean * mean, axis=0))
