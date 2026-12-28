import json
import re
from functools import lru_cache
from pathlib import Path
from urllib.request import Request, urlopen

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.assistant_links import site_links

router = APIRouter(
    prefix="/api/assistant",
    tags=["Donor AI"]
)

KB = Path.home() / "donor-rag-170.json"


class Question(BaseModel):
    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid"
    )
    message: str = Field(min_length=3, max_length=500)


def terms(text):
    words = re.findall(
        r"[а-я]{4,}",
        text.lower().replace("ё", "е")
    )
    return {w[:5] for w in words} - set(
        "можно перед после сдава сдать сдача сдачи сдаче "
        "крови кровь донор донац когда нужно через "
        "сколь какой какие москв росси также".split()
    )


@lru_cache(maxsize=1)
def articles():
    rows = json.loads(KB.read_text(encoding="utf-8-sig"))
    return [
        d for d in rows
        if d["is_active"] and d["source_url"]
    ]


def find(text):
    q = terms(text)

    def score(d):
        return (
            3 * len(q & terms(d["title"]))
            + len(q & terms(d["content"]))
        )

    docs = sorted(articles(), key=score, reverse=True)

    if not docs or score(docs[0]) < 3:
        return None

    if len(docs) > 1 and score(docs[0]) == score(docs[1]):
        return None

    return docs[0]


def meta(key):
    url = "http://169.254.169.254/computeMetadata/v1/instance/" + key
    req = Request(url, headers={"Metadata-Flavor": "Google"})

    with urlopen(req, timeout=5) as r:
        return r.read().decode().strip()


def generate(text, doc):
    folder = meta("vendor/folder-id")
    token = json.loads(
        meta("service-accounts/default/token")
    )["access_token"]

    prompt = (
        "Ты Donor, ИИ-помощник по донорству крови. "
        "Отвечай кратко, понятно и дружелюбно на русском языке. "
        "Используй только информацию из памятки. "
        "Сохраняй сроки, ограничения и исключения. "
        "Не расширяй запреты. Не ставь диагнозы. "
        "Не принимай решения о допуске к донации. "
        "Если информации недостаточно, предложи "
        "обратиться в центр крови. "
        "Не придумывай факты и ссылки."
    )

    data = {
        "model": f"gpt://{folder}/yandexgpt/latest",
        "max_tokens": 220,
        "messages": [
            {
                "role": "system",
                "content": prompt
            },
            {
                "role": "user",
                "content": (
                    f"Памятка: {doc['content']}\n"
                    f"Вопрос: {text}"
                )
            }
        ]
    }

    req = Request(
        "https://ai.api.cloud.yandex.net/v1/chat/completions",
        data=json.dumps(data).encode(),
        headers={
            "Content-Type": "application/json",
            "x-folder-id": folder,
            "Authorization": f"Bearer {token}"
        }
    )

    with urlopen(req, timeout=30) as r:
        return json.load(r)["choices"][0]["message"]["content"]


@router.post("/chat")
def chat(body: Question):
    result = answer_question(body)
    result["links"] = site_links(
        body.message, result["sources"]
    )
    if result["links"] and not result["sources"]:
        result["answer"] = "По этому вопросу есть материал на сайте."
    return result


def answer_question(body: Question):
    try:
        doc = find(body.message)
    except (OSError, ValueError, KeyError, TypeError):
        raise HTTPException(
            503, "Ошибка чтения базы знаний"
        ) from None

    if not doc:
        return {
            "answer": (
                "Не удалось найти подходящую памятку. "
                "Попробуй уточнить вопрос."
            ),
            "sources": []
        }

    try:
        answer = generate(body.message, doc)

        if not isinstance(answer, str) or not answer.strip():
            raise ValueError

    except (OSError, ValueError, KeyError, IndexError, TypeError):
        raise HTTPException(
            502, "Ошибка запроса к YandexGPT"
        ) from None

    return {
        "answer": answer,
        "sources": [
            {
                "title": doc["title"],
                "url": doc["source_url"]
            }
        ]
    }
