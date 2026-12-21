"""Backend-owned drive signals for the web 3D digital human.

Self-contained on purpose: ``fay_core`` cannot be imported in the web backend
(it needs the runtime package's ``test_olipsync``), so this module reuses only
the importable ``action_signal`` rules and mirrors the keyword sentiment scale.

When the runtime package is installed and an audio path is supplied, visemes
come from its LipSyncGenerator; otherwise a deterministic text timeline is
returned so the web model is still driven by a backend-owned signal.
"""
from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

from core.action_signal import resolve_action_signal

_CJK = re.compile(r'[\u3400-\u9fff\uf900-\ufaff]')
_SENTENCE = re.compile(r'[。！？!?；;…]')
_CLAUSE = re.compile(r'[，,、：:]')
_LATIN = re.compile(r"[A-Za-z0-9']")
_CJK_SHAPES = ((0.88, 0.05), (0.62, 0.90), (0.76, 0.20), (0.58, 0.95))

_VERY_POSITIVE = ('开心', '高兴', '喜欢', '爱', '太好了', '棒', '优秀', '成功',
                  '快乐', '幸福', '满足', '谢谢', '感谢', '赞', '哈哈', '太棒了',
                  '厉害', '赢了', '庆祝', '完美', '精彩', '激动', '兴奋')
_POSITIVE = ('好', '对', '是', 'yes', '好的', '可以', '没问题', '明白', '当然',
             '没错', '行', '欢迎', '请进', '请', '乐意', '愿意')
_NEGATIVE = ('不好', '差', '错', '糟糕', '失败', '失望', '生气', '不', 'no',
             '不要', '不行', '不能', '不是', '难过', '烦', '讨厌', '担心', '害怕')
_VERY_NEGATIVE = ('伤心', '痛苦', '悲伤', '哭', '恨', '愤怒', '滚', '完蛋',
                  '绝望', '崩溃', '讨厌死', '气死', '糟糕透顶')


def _text_visemes(text: str, rate: float = 1.0) -> List[Dict[str, float]]:
    """Deterministic opening/rounding timeline, mirroring the web estimator."""
    speed = min(2.0, max(0.5, float(rate) if rate else 1.0))
    steps: List[Dict[str, float]] = []
    cursor = 0.0
    syllable = 0

    def push(duration: float, opening: float, rounding: float) -> None:
        nonlocal cursor, syllable
        steps.append({'startMs': round(cursor, 1), 'durationMs': round(duration, 1),
                      'opening': round(opening, 3), 'rounding': round(rounding, 3)})
        cursor += duration
        syllable += 1

    chars = list((text or '').strip())
    i = 0
    while i < len(chars):
        ch = chars[i]
        if ch.isspace():
            cursor += 60 / speed
        elif _SENTENCE.match(ch):
            cursor += 300 / speed
        elif _CLAUSE.match(ch):
            cursor += 150 / speed
        elif _CJK.match(ch):
            shape = _CJK_SHAPES[syllable % len(_CJK_SHAPES)]
            jitter = 0.86 + (ord(ch) % 5) * 0.035
            push(185 / speed, min(1.0, shape[0] * jitter), shape[1])
        elif _LATIN.match(ch):
            word = ch
            while i + 1 < len(chars) and _LATIN.match(chars[i + 1]):
                i += 1
                word += chars[i]
            groups = re.findall(r'[aeiouy]+', word.lower())
            if groups:
                for group in groups:
                    v = group[0]
                    if v in 'ou': push(150 / speed, 0.68, 0.90)
                    elif v == 'i': push(150 / speed, 0.56, 0.08)
                    elif v == 'y': push(150 / speed, 0.60, 0.35)
                    else: push(150 / speed, 0.82, 0.08)
            else:
                for _ in range(max(1, min(4, (len(word) + 1) // 2))):
                    push(150 / speed, 0.62, 0.35)
        else:
            cursor += 80 / speed
        i += 1
    return steps


def _sentiment(text: str) -> float:
    """-2..+2, same scale as fay_core's keyword fallback."""
    score = (2 * sum(1 for k in _VERY_POSITIVE if k in text)
             + sum(1 for k in _POSITIVE if k in text)
             - sum(1 for k in _NEGATIVE if k in text)
             - 2 * sum(1 for k in _VERY_NEGATIVE if k in text))
    return float(max(-2, min(2, score)))


def _audio_visemes(audio_path: str) -> Optional[List[Dict[str, Any]]]:
    """Use Fay's real lip-sync when the runtime package is installed."""
    if not audio_path:
        return None
    try:
        import os
        import sys
        runtime_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
        lipsync_dir = os.path.join(runtime_dir, 'test', 'ovr_lipsync')
        if lipsync_dir not in sys.path:
            sys.path.insert(0, lipsync_dir)
        from test_olipsync import LipSyncGenerator  # type: ignore
        generator = LipSyncGenerator()
        visemes = generator.generate_visemes(os.path.abspath(audio_path))
        return generator.consolidate_visemes(visemes)
    except Exception:
        return None


def build_drive_signals(text: str, audio_path: str = '', rate: float = 1.0) -> Dict[str, Any]:
    """Return the 3D-human drive block attached to a chat reply."""
    reply = text or ''
    visemes = _audio_visemes(audio_path) or _text_visemes(reply, rate)
    duration_ms = 0
    if visemes:
        last = visemes[-1]
        duration_ms = round(float(last.get('startMs', 0)) + float(last.get('durationMs', 0)), 1)
    return {
        'visemes': visemes,
        'durationMs': duration_ms,
        'emotion': _sentiment(reply),
        'action': resolve_action_signal(reply),
        'source': 'lipsync' if audio_path and visemes else 'text',
    }
