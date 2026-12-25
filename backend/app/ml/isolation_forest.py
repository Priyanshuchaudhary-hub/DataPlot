"""Isolation Forest (Liu et al., 2008) implemented with NumPy only.

Kept in-tree instead of scikit-learn so the serverless bundle stays below
Vercel's function size limit (scikit-learn + SciPy add ~150 MB).
"""
import math
from dataclasses import dataclass
from typing import List, Optional, Tuple

import numpy as np

_EULER_GAMMA = 0.5772156649


def _average_path_length(n: int) -> float:
    if n <= 1:
        return 0.0
    if n == 2:
        return 1.0
    return 2.0 * (math.log(n - 1) + _EULER_GAMMA) - 2.0 * (n - 1) / n


@dataclass
class _Node:
    feature: Optional[int] = None
    threshold: float = 0.0
    left: Optional["_Node"] = None
    right: Optional["_Node"] = None
    size: int = 0


def _build_tree(data: np.ndarray, depth: int, max_depth: int, rng: np.random.Generator) -> _Node:
    size = data.shape[0]
    if size <= 1 or depth >= max_depth:
        return _Node(size=size)

    mins = data.min(axis=0)
    maxs = data.max(axis=0)
    candidate_features = np.flatnonzero(maxs > mins)
    if candidate_features.size == 0:
        return _Node(size=size)

    feature = int(rng.choice(candidate_features))
    low, high = float(mins[feature]), float(maxs[feature])
    threshold = float(rng.uniform(low, high))
    if threshold <= low or threshold >= high:
        threshold = (low + high) / 2.0

    left_mask = data[:, feature] <= threshold
    if not left_mask.any() or left_mask.all():
        return _Node(size=size)

    return _Node(
        feature=feature,
        threshold=threshold,
        left=_build_tree(data[left_mask], depth + 1, max_depth, rng),
        right=_build_tree(data[~left_mask], depth + 1, max_depth, rng),
        size=size,
    )


class IsolationForest:
    def __init__(
        self,
        n_estimators: int = 100,
        contamination: float = 0.05,
        random_state: Optional[int] = 42,
        max_samples: int = 256,
    ):
        self.n_estimators = n_estimators
        self.contamination = float(min(max(contamination, 0.0), 0.5))
        self.random_state = random_state
        self.max_samples = max_samples
        self.trees: List[_Node] = []
        self._mean = None
        self._scale = None
        self._subsample_size = 0
        self._max_depth = 1

    def fit(self, values: np.ndarray) -> "IsolationForest":
        data = np.asarray(values, dtype=float)
        n_samples = data.shape[0]

        self._mean = data.mean(axis=0)
        scale = data.std(axis=0)
        scale[scale == 0] = 1.0
        self._scale = scale
        scaled = (data - self._mean) / self._scale

        rng = np.random.default_rng(self.random_state)
        self._subsample_size = int(min(self.max_samples, n_samples))
        self._max_depth = max(1, int(math.ceil(math.log2(self._subsample_size)))) if self._subsample_size > 1 else 1

        self.trees = []
        for _ in range(self.n_estimators):
            if self._subsample_size < n_samples:
                sample_idx = rng.choice(n_samples, self._subsample_size, replace=False)
            else:
                sample_idx = np.arange(n_samples)
            self.trees.append(_build_tree(scaled[sample_idx], 0, self._max_depth, rng))
        return self

    def anomaly_scores(self, values: np.ndarray) -> np.ndarray:
        """Returns scores in (0, 1]; ~0.5 is normal, values near 1 are anomalies."""
        if not self.trees:
            raise ValueError("IsolationForest must be fitted before scoring")

        data = np.asarray(values, dtype=float)
        scaled = (data - self._mean) / self._scale
        path_totals = np.zeros(scaled.shape[0])

        for tree in self.trees:
            stack: List[Tuple[np.ndarray, Optional[_Node], int]] = [(np.arange(scaled.shape[0]), tree, 0)]
            while stack:
                indices, node, depth = stack.pop()
                if node is None:
                    continue
                if node.feature is None:
                    path_totals[indices] += depth + _average_path_length(node.size)
                    continue
                left = scaled[indices, node.feature] <= node.threshold
                if left.any():
                    stack.append((indices[left], node.left, depth + 1))
                if (~left).any():
                    stack.append((indices[~left], node.right, depth + 1))

        avg_path = path_totals / len(self.trees)
        norm_factor = _average_path_length(self._subsample_size)
        if norm_factor <= 0:
            return np.zeros(scaled.shape[0])
        return np.power(2.0, -avg_path / norm_factor)

    def fit_predict(self, values: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
        """Returns (anomaly_mask, anomaly_scores)."""
        self.fit(values)
        scores = self.anomaly_scores(values)
        if self.contamination <= 0 or scores.size == 0:
            return np.zeros(scores.shape[0], dtype=bool), scores
        threshold = float(np.quantile(scores, 1.0 - self.contamination))
        mask = scores >= threshold
        return mask, scores
