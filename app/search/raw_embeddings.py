"""Reads a candidate's embedding straight from MongoDB's bytes.

A search compares the query with thousands of repos, 384 numbers each. Decoding them the usual way builds a
Python object per number, which took half of the search time. In BSON an array of 384 doubles always has the
same layout, so numpy can pick the numbers out of the bytes directly.

BSON (bsonspec.org): a document is its length (4 bytes), its fields, and a zero byte. A field is a type byte,
its name ending in a zero byte, and its value. An array is a document whose names are "0", "1", "2", ...
"""

from typing import Any

import bson
import numpy as np

from app.search.vectors import DIMENSIONS

DOUBLE, STRING, ARRAY = b"\x01", b"\x02", b"\x04"


def _layout() -> tuple[int, np.ndarray, np.ndarray]:
    """For an array of DIMENSIONS doubles: its length, where the type bytes are, and where the numbers are."""
    types, numbers = [], []
    at = 4  # after the length
    for index in range(DIMENSIONS):
        types.append(at)
        at += 1 + len(str(index)) + 1  # type, name, zero byte
        numbers.append(at)
        at += 8
    return at + 1, np.array(types), np.array(numbers)[:, None] + np.arange(8)


_LENGTH, _TYPES, _NUMBERS = _layout()


def read_candidate(raw: bytes) -> dict[str, Any]:
    """`_id`, `textSource` and `embedding` of a raw `repos` document. The embedding is a numpy vector, or
    whatever is stored when that isn't an array of 384 doubles."""
    embedding = _read_doubles(raw)
    if embedding is None:
        return bson.decode(raw)
    return {
        "_id": _read_string(raw, b"_id"),
        "textSource": _read_string(raw, b"textSource"),
        "embedding": embedding,
    }


def _value_of(raw: bytes, kind: bytes, name: bytes) -> int:
    """Where a field's value starts, or -1. Repo names hold no zero or control bytes, so they can't look like
    a field, and the numbers, which can, come after their own field's name."""
    field = kind + name + b"\x00"
    at = raw.find(field)
    return at + len(field) if at >= 0 else -1


def _read_string(raw: bytes, name: bytes) -> str | None:
    at = _value_of(raw, STRING, name)
    if at < 0:
        return None
    length = int.from_bytes(raw[at : at + 4], "little")  # counts the zero byte at the end
    return raw[at + 4 : at + 4 + length - 1].decode("utf-8")


def _read_doubles(raw: bytes) -> np.ndarray | None:
    at = _value_of(raw, ARRAY, b"embedding")
    if at < 0 or int.from_bytes(raw[at : at + 4], "little") != _LENGTH:
        return None
    array = np.frombuffer(raw, np.uint8, _LENGTH, at)
    if (array[_TYPES] != DOUBLE[0]).any():
        return None
    return array[_NUMBERS].reshape(-1).view("<f8")
