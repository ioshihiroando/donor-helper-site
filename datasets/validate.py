"""Локальная проверка и экспорт активных карточек. Python 3.10+."""
import argparse
import json
import sys
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
FILES = {
    "01_basics": 20, "02_preparation": 25, "03_contraindications": 35,
    "04_procedure": 20, "05_recovery": 20, "06_faq": 40, "07_website": 15,
}
HOSTS = {"donor.blood.ru", "www.donor.blood.ru", "www.who.int", "yadonor.ru",
         "publication.pravo.gov.ru", "sklif.mos.ru", "github.com"}
PROJECT = "https://github.com/ioshihiroando/donor-helper-site/blob/"
REVIEW = date(2027, 1, 1)


def check(ok, message):
    if not ok:
        raise ValueError(message)


def read(name):
    rows = json.loads((ROOT / (name + ".json")).read_text(encoding="utf-8"))
    check(isinstance(rows, list) and rows and all(isinstance(r, dict) for r in rows), name)
    return rows


def text(value):
    return isinstance(value, str) and bool(value.strip())


def unique(seen, value, label):
    check(text(value), label)
    key = " ".join(value.casefold().split())
    check(key not in seen, f"{label} — повтор {value}")
    seen.add(key)


def validate(backend=False):
    if backend:
        sys.path.insert(0, str(ROOT.parent / "backend"))
        from app.schemas import DonationRuleCreate

    urls, titles, contents, questions, used = set(), set(), set(), set(), set()
    active = []
    for source in read("sources"):
        url = source["url"]
        parsed = urlsplit(url)
        check(parsed.scheme == "https" and parsed.netloc in HOSTS and parsed.path
              and not any(ch.isspace() for ch in url) and len(url) <= 500, url)
        check(text(source["publisher"]) and text(source["title"]), url)
        check(date.fromisoformat(source["checked_at"]) <= date.today(), url)
        check(url not in urls, f"Повтор ссылки {url}")
        urls.add(url)

    fields = {"title", "category", "content", "source_url", "sort_order", "is_active"}
    categories = set()
    for name, count in FILES.items():
        rows = read(name)
        check(len(rows) == count, f"{name} — ожидается {count} записей")
        unique(categories, rows[0]["category"], name)
        for n, row in enumerate(rows, 1):
            label = f"{name} [{n}]"
            check(set(row) == fields, label)
            unique(titles, row["title"], label)
            unique(contents, row["content"], label)
            check(len(row["title"]) <= 255 and len(row["category"]) <= 100, label)
            check(row["category"] == rows[0]["category"], label)
            check(type(row["sort_order"]) is int and row["sort_order"] == n, label)
            check(type(row["is_active"]) is bool, label)
            url = row["source_url"]
            check(url in urls, f"{label} — источник отсутствует в реестре")
            if name == "07_website":
                check(url.startswith(PROJECT), label)
            else:
                check(urlsplit(url).netloc != "github.com", label)
            used.add(url)
            if name == "03_contraindications" and n >= 31 and date.today() < REVIEW:
                check(not row["is_active"], f"{label} — преждевременная активация")
            if backend:
                DonationRuleCreate.model_validate(row)
            if row["is_active"]:
                active.append(row)
    check(used == urls, f"Неиспользуемые ссылки {urls - used}")
    for i, case in enumerate(read("test_questions"), 1):
        check(type(case["id"]) is int and case["id"] == i and text(case["expected"]), f"Тест {i}")
        unique(questions, case["question"], f"Тест {i}")
    check(len(questions) == 45, "Ожидалось 45 тестовых сценариев")
    print(f"Памятки {len(titles)}, активны {len(active)}, источники {len(urls)}, сценарии {len(questions)}")
    if backend:
        print("DonationRuleCreate OK")
    print("Формат OK")
    if date.today() >= REVIEW:
        print("Внимание! Пересмотрите сроки по приказу № 215н перед публикацией.", file=sys.stderr)
    return active


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--backend", action="store_true", help="Проверить через схему проекта")
    parser.add_argument("--export", type=Path, help="Новый файл JSON вне datasets")
    args = parser.parse_args()
    try:
        data = validate(args.backend)
        if args.export:
            check(not args.export.resolve().is_relative_to(ROOT), "Выберите путь вне datasets")
            check(args.export.suffix == ".json", "Нужен файл .json")
            with args.export.open("x", encoding="utf-8") as output:
                json.dump(data, output, ensure_ascii=False, indent=2)
                output.write("\n")
    except (ValueError, KeyError, OSError, ImportError, TypeError, AttributeError) as exc:
        sys.exit(f"Ошибка проверки — {exc}")
