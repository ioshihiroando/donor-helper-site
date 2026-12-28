"""Проверка набора без подключения к БД. Python 3.10+."""
import argparse
import json
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FILES = ("01_basics", "02_preparation", "03_contraindications", "04_procedure",
         "05_recovery", "06_faq", "07_website")
SOURCE_PREFIXES = ("https://donor.blood.ru/", "https://www.who.int/", "https://yadonor.ru/")
REVIEW = date(2027, 1, 1)


def check(ok, message):
    if not ok:
        raise ValueError(message)


def read(name):
    rows = json.loads((ROOT / (name + ".json")).read_text(encoding="utf-8"))
    check(isinstance(rows, list) and rows and all(isinstance(r, dict) for r in rows), name)
    return rows


def unique(seen, s, label):
    check(isinstance(s, str) and s.strip(), label)
    key = " ".join(s.casefold().split())
    check(key not in seen, f"{label} — повтор {s}")
    seen.add(key)


def validate(backend):
    if backend:
        sys.path.insert(0, str(ROOT.parent / "backend"))
        from app.schemas import DonationRuleCreate

    urls, titles, contents, questions = set(), set(), set(), set()
    for s in read("sources"):
        check(s["url"].startswith(SOURCE_PREFIXES) and s["title"] and s["publisher"], s)
        date.fromisoformat(s["checked_at"])
        unique(urls, s["url"], "Источник")
    fields = {"title", "category", "content", "source_url", "sort_order", "is_active"}
    for name in FILES:
        for n, row in enumerate(read(name), 1):
            label = f"{name} [{n}]"
            check(set(row) == fields, label)
            unique(titles, row["title"], label)
            unique(contents, row["content"], label)
            check(len(row["title"]) <= 255 and 0 < len(row["category"].strip()) <= 100, label)
            check(type(row["sort_order"]) is int and row["sort_order"] == n, label)
            check(type(row["is_active"]) is bool, label)
            url = row["source_url"]
            check(url is None if name == "07_website" else url in urls, label)
            if backend:
                DonationRuleCreate.model_validate(row)
    for i, case in enumerate(read("test_questions"), 1):
        check(case["id"] == i and case["expected"].strip(), f"Тест {i}")
        unique(questions, case["question"], f"Тест {i}")
    print(f"Памятки {len(titles)}, источники {len(urls)}, сценарии {len(questions)}")
    if backend:
        print("DonationRuleCreate OK")
    if date.today() >= REVIEW:
        raise ValueError("Перед публикацией пересмотрите материалы по приказу № 215н.")
    print("Формат OK. До 01.01.2027 пересмотрите медицинские ограничения.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--backend", action="store_true", help="Проверить через схему проекта")
    try:
        validate(parser.parse_args().backend)
    except (ValueError, KeyError, OSError, ImportError, TypeError, AttributeError) as exc:
        sys.exit(f"Ошибка проверки — {exc}")
