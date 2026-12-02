"""Pure-NumPy fallback implementing the hnswlib.Index interface for ChromaDB SegmentAPI.

Used automatically only when native `hnswlib` is unavailable or blocked by OS
Application Control policies.
"""

from pathlib import Path
import pickle
import sys
import types
import numpy as np


class _NumpyHnswIndex:
    def __init__(self, space: str = "l2", dim: int = 0):
        self.space = space
        self.dim = dim
        self.max_elements = 1000
        self.vectors: dict[int, np.ndarray] = {}
        self.deleted: set[int] = set()
        self.persistence_location: Path | None = None

    def init_index(
        self,
        max_elements: int = 1000,
        ef_construction: int = 200,
        M: int = 16,
        is_persistent_index: bool = False,
        persistence_location: str | None = None,
    ) -> None:
        self.max_elements = max_elements
        if is_persistent_index and persistence_location:
            self.persistence_location = Path(persistence_location)
            self.persistence_location.mkdir(parents=True, exist_ok=True)

    def load_index(
        self,
        path: str,
        is_persistent_index: bool = False,
        max_elements: int = 1000,
    ) -> None:
        self.persistence_location = Path(path)
        self.max_elements = max_elements
        data_file = self.persistence_location / "numpy_hnsw_data.pkl"
        if data_file.exists():
            with open(data_file, "rb") as f:
                saved = pickle.load(f)
            self.vectors = {int(k): np.asarray(v, dtype=np.float32) for k, v in saved["vectors"].items()}
            self.deleted = set(saved.get("deleted", []))

    def persist_dirty(self) -> None:
        if not self.persistence_location:
            return
        self.persistence_location.mkdir(parents=True, exist_ok=True)
        data_file = self.persistence_location / "numpy_hnsw_data.pkl"
        with open(data_file, "wb") as f:
            pickle.dump({"vectors": self.vectors, "deleted": self.deleted}, f)

    def open_file_handles(self) -> None:
        pass

    def close_file_handles(self) -> None:
        self.persist_dirty()

    def set_ef(self, ef: int) -> None:
        pass

    def set_num_threads(self, num_threads: int) -> None:
        pass

    def get_max_elements(self) -> int:
        return self.max_elements

    def resize_index(self, new_size: int) -> None:
        self.max_elements = new_size

    def add_items(self, data, ids) -> None:
        arr = np.asarray(data, dtype=np.float32)
        if arr.ndim == 1:
            arr = arr.reshape(1, -1)
        for vec, label in zip(arr, ids):
            lbl = int(label)
            self.vectors[lbl] = vec
            self.deleted.discard(lbl)
        if self.persistence_location:
            self.persist_dirty()

    def mark_deleted(self, label: int) -> None:
        lbl = int(label)
        self.deleted.add(lbl)
        self.vectors.pop(lbl, None)
        if self.persistence_location:
            self.persist_dirty()

    def get_items(self, labels):
        return [
            self.vectors.get(int(lbl), np.zeros(self.dim, dtype=np.float32)).tolist()
            for lbl in labels
        ]

    def _compute_distances(self, query: np.ndarray, matrix: np.ndarray) -> np.ndarray:
        if self.space == "cosine":
            q_norm = np.linalg.norm(query) + 1e-12
            m_norms = np.linalg.norm(matrix, axis=1) + 1e-12
            sims = (matrix @ query) / (m_norms * q_norm)
            return np.clip(1.0 - sims, 0.0, 2.0)
        if self.space == "ip":
            return 1.0 - (matrix @ query)
        diff = matrix - query
        return np.sum(diff * diff, axis=1)

    def knn_query(self, data, k: int = 1, filter=None):
        queries = np.asarray(data, dtype=np.float32)
        if queries.ndim == 1:
            queries = queries.reshape(1, -1)

        candidate_labels = [
            lbl
            for lbl in self.vectors
            if lbl not in self.deleted and (filter is None or filter(lbl))
        ]
        if not candidate_labels or k <= 0:
            return np.empty((len(queries), 0), dtype=np.int64), np.empty(
                (len(queries), 0), dtype=np.float32
            )

        matrix = np.vstack([self.vectors[lbl] for lbl in candidate_labels])
        actual_k = min(k, len(candidate_labels))
        out_labels = np.zeros((len(queries), actual_k), dtype=np.int64)
        out_dists = np.zeros((len(queries), actual_k), dtype=np.float32)

        for i, q in enumerate(queries):
            dists = self._compute_distances(q, matrix)
            top_idx = np.argsort(dists)[:actual_k]
            out_labels[i] = [candidate_labels[idx] for idx in top_idx]
            out_dists[i] = dists[top_idx]

        return out_labels, out_dists


def ensure_hnswlib_available() -> None:
    if "hnswlib" in sys.modules:
        return
    try:
        import hnswlib  # noqa: F401
    except (ImportError, OSError):
        mod = types.ModuleType("hnswlib")
        mod.Index = _NumpyHnswIndex
        sys.modules["hnswlib"] = mod
