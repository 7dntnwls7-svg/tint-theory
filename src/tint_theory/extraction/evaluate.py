"""속성 추출 평가: MAVE JSONL 예측 vs 정답의 속성별·전체(micro) 정밀도·재현율·F1.

값 단위 비교다. 같은 레코드 id, 같은 key에서 정규화한 값(공백 정리·소문자)이 같으면 정답으로 친다.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

from tint_theory.extraction.attributes import read_jsonl


@dataclass
class Score:
    tp: int = 0
    fp: int = 0
    fn: int = 0

    @property
    def precision(self) -> float:
        return self.tp / (self.tp + self.fp) if self.tp + self.fp else 0.0

    @property
    def recall(self) -> float:
        return self.tp / (self.tp + self.fn) if self.tp + self.fn else 0.0

    @property
    def f1(self) -> float:
        p, r = self.precision, self.recall
        return 2 * p * r / (p + r) if p + r else 0.0

    def as_dict(self) -> dict[str, float]:
        return {
            "precision": round(self.precision, 4),
            "recall": round(self.recall, 4),
            "f1": round(self.f1, 4),
            "tp": self.tp,
            "fp": self.fp,
            "fn": self.fn,
        }


def _normalize(value: str) -> str:
    return " ".join(value.split()).lower()


def _value_sets(record: dict[str, Any]) -> dict[str, set[str]]:
    return {
        a["key"]: {_normalize(e["value"]) for e in a.get("evidences", [])}
        for a in record.get("attributes", [])
    }


def evaluate_records(
    predictions: list[dict[str, Any]], gold: list[dict[str, Any]]
) -> dict[str, dict[str, float]]:
    """속성별 점수와 'micro' 합계를 돌려준다. 예측에 없는 레코드는 전부 놓친 것으로 센다."""
    pred_by_id = {r["id"]: _value_sets(r) for r in predictions}
    scores: dict[str, Score] = {}
    for record in gold:
        gold_sets = _value_sets(record)
        pred_sets = pred_by_id.get(record["id"], {})
        for key in set(gold_sets) | set(pred_sets):
            score = scores.setdefault(key, Score())
            g, p = gold_sets.get(key, set()), pred_sets.get(key, set())
            score.tp += len(g & p)
            score.fp += len(p - g)
            score.fn += len(g - p)
    micro = Score(
        tp=sum(s.tp for s in scores.values()),
        fp=sum(s.fp for s in scores.values()),
        fn=sum(s.fn for s in scores.values()),
    )
    report = {key: score.as_dict() for key, score in sorted(scores.items())}
    report["micro"] = micro.as_dict()
    return report


def evaluate_files(
    prediction_path: str | Path, gold_path: str | Path
) -> dict[str, dict[str, float]]:
    return evaluate_records(read_jsonl(prediction_path), read_jsonl(gold_path))
