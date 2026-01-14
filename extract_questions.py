"""
Авто‑конвертация PDF «1сПроф Платформа.pdf» в questions.js.

Что делает:
1) Читает PDF, вытаскивает текст построчно вместе с цветом.
2) Предполагает, что правильные ответы в PDF выделены красным.
3) Ищет вопросы вида «1) ...», «2. ...» и варианты «A) ...», «Б) ...».
4) Сохраняет черновик в questions.generated.json и готовый questions.generated.js.

Как запустить (PowerShell):
  python -m pip install "pymupdf>=1.24.9"
  python extract_questions.py

После генерации:
  - откройте questions.generated.js, проверьте, что все вопросы корректны;
  - скопируйте содержимое массива QUESTIONS в файл questions.js.
"""

from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional, Tuple

import fitz  # pymupdf

PDF_PATH = Path("1сПроф Платформа.pdf")
OUT_JSON = Path("questions.generated.json")
OUT_JS = Path("questions.generated.js")


@dataclass
class Line:
    text: str
    is_red: bool
    y: float


def is_red_color(rgb: Tuple[float, float, float]) -> bool:
    r, g, b = rgb
    return r > 0.8 and g < 0.2 and b < 0.2


def collect_lines(pdf_path: Path) -> List[Line]:
    doc = fitz.open(pdf_path)
    lines: List[Line] = []
    for page in doc:
        page_dict = page.get_text("dict")
        for block in page_dict.get("blocks", []):
            if block.get("type") != 0:
                continue
            for line in block.get("lines", []):
                spans = line.get("spans", [])
                if not spans:
                    continue
                texts = [s.get("text", "") for s in spans]
                txt = "".join(texts).strip()
                if not txt:
                    continue
                # Определяем «красность» строки, если хоть один span красный.
                red_flag = False
                for span in spans:
                    color = span.get("color", 0)
                    # color приходит как int, нужно в rgb 0..1
                    r = (color >> 16) & 255
                    g = (color >> 8) & 255
                    b = color & 255
                    rgb = (r / 255.0, g / 255.0, b / 255.0)
                    if is_red_color(rgb):
                        red_flag = True
                        break
                y = line["bbox"][1]
                lines.append(Line(txt, red_flag, y))
    # Сортировка по y, затем как есть (fitz уже даёт упорядоченно)
    lines.sort(key=lambda l: l.y)
    return lines


QUESTION_START_RE = re.compile(r"^\s*(\d{1,4})[.)]\s*(.+)$")
OPTION_START_RE = re.compile(
    r"^\s*([A-DА-Г])[\).]\s*(.+)$", flags=re.IGNORECASE
)


def build_questions(lines: List[Line]) -> List[dict]:
    questions: List[dict] = []
    current = None

    def finalize_current():
        nonlocal current
        if not current:
            return
        # вычисляем correctIndex по первой красной опции
        correct_idx = None
        for idx, opt in enumerate(current["options"]):
            if opt["is_red"]:
                correct_idx = idx
                break
        current["correctIndex"] = correct_idx
        questions.append(
            {
                "id": len(questions) + 1,
                "text": current["text"].strip(),
                "options": [o["text"].strip() for o in current["options"]],
                "correctIndex": correct_idx,
            }
        )
        current = None

    for line in lines:
        q_match = QUESTION_START_RE.match(line.text)
        if q_match:
            finalize_current()
            current = {"text": q_match.group(2), "options": []}
            continue

        if not current:
            # ещё не встретился вопрос — пропускаем
            continue

        opt_match = OPTION_START_RE.match(line.text)
        if opt_match:
            current["options"].append(
                {"text": opt_match.group(2), "is_red": line.is_red}
            )
        else:
            # продолжение предыдущей строки (либо вопроса, либо опции)
            if current["options"]:
                current["options"][-1]["text"] += " " + line.text
                current["options"][-1]["is_red"] = (
                    current["options"][-1]["is_red"] or line.is_red
                )
            else:
                current["text"] += " " + line.text

    finalize_current()
    return questions


def save_outputs(questions: List[dict]) -> None:
    OUT_JSON.write_text(
        json.dumps(questions, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    js_body = "const QUESTIONS = " + json.dumps(
        questions, ensure_ascii=False, indent=2
    ) + ";\n\nif (typeof module !== 'undefined') { module.exports = QUESTIONS; }\n"
    OUT_JS.write_text(js_body, encoding="utf-8")


def main():
    if not PDF_PATH.exists():
        raise SystemExit(f"Файл не найден: {PDF_PATH}")
    lines = collect_lines(PDF_PATH)
    questions = build_questions(lines)
    save_outputs(questions)

    with_correct = sum(
        1 for q in questions if q.get("correctIndex") is not None
    )
    print(f"Собрано вопросов: {len(questions)}")
    print(f"С определённым правильным ответом: {with_correct}")
    print(f"Черновик вопросов: {OUT_JSON}")
    print(f"Готовый JS: {OUT_JS}")
    if with_correct != len(questions):
        print(
            "ВНИМАНИЕ: есть вопросы без распознанного правильного ответа — "
            "проверьте вручную."
        )


if __name__ == "__main__":
    main()


