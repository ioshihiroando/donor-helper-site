import json
import os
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

DATA = Path(__file__).resolve().parents[2] / "datasets"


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
    path = os.getenv("DONOR_RAG_PATH", "").strip()
    if path:
        files = [Path(path).expanduser()]
    elif DATA.is_dir():
        files = sorted(DATA.glob("[0-9][0-9]_*.json"))
        if len(files) != 7:
            raise ValueError("Проверьте набор данных")
    else:
        files = [Path.home() / "donor-rag-170.json"]
    rows = []
    for file in files:
        rows.extend(json.loads(file.read_text(encoding="utf-8-sig")))
    return [
        d for d in rows
        if d["is_active"] is True and d["source_url"]
    ]


def find(text):
    q = terms(text)
    hints = set()
    for pattern, word in (
        (r"\b(?:вес|вешу|весом|весить)\b", "весе"),
        (r"\bтату\b", "татуировки"),
        (r"\bпростуд", "орви"),
        (r"\bголодн", "натощак"),
        (r"\bкури(?:л[аи]?|т|шь|ть)\b", "курение"),
        (r"\bкаш[ауеи]\b", "пример завтрака"),
    ):
        if re.search(pattern, text, re.I):
            hints.update(terms(word))
    q.update(hints)

    def score(d):
        return (
            3 * len(q & terms(d["title"]))
            + 2 * len(hints & terms(d["title"]))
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
    folder = os.getenv("YC_FOLDER_ID", "").strip()
    key = os.getenv("YC_API_KEY", "").strip()

    if key or folder:
        if not (key and folder):
            raise HTTPException(503, "Не настроен доступ к YandexGPT")
        auth = f"Api-Key {key}"
    else:
        folder = meta("vendor/folder-id")
        token = json.loads(meta("service-accounts/default/token"))["access_token"]
        auth = f"Bearer {token}"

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
            "Authorization": auth
        }
    )

    with urlopen(req, timeout=30) as r:
        return json.load(r)["choices"][0]["message"]["content"]


@router.post("/chat")
def chat(body: Question):
    result = _chat_full(body)
    return {**result, "sources": [
        x for x in result.get("sources", [])
        if not _github_url(x.get("url"))
    ]}


def _github_url(url):
    from urllib.parse import urlsplit
    url = (url or "").strip()

    if "://" not in url:
        url = "//" + url.lstrip("/")

    try:
        host = (urlsplit(url).hostname or "").lower().rstrip(".")
    except ValueError:
        return False

    return any(
        host == name or host.endswith("." + name)
        for name in (
            "github.com",
            "githubusercontent.com",
            "github.io"
        )
    )


def _chat_full(body: Question):
    result = official_reply(body.message) or who_reply(body.message) or donor_extra(body.message)
    if result:
        return result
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
                "В памятках нет точного ответа. "
                "Что уточнить — первый визит, подготовку или поиск центра?"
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


def donor_extra(text):
    import re
    import os
    from datetime import datetime, timezone, timedelta
    from app.database import SessionLocal
    from app.models import Center, Event, DonationRule
    from sqlalchemy.exc import SQLAlchemyError

    q = " ".join(re.findall(r"[а-я0-9]+", text.lower().replace("ё", "е")))

    def reply(answer, links=()):
        base = os.getenv("PUBLIC_SITE_URL", "https://donor.pimstech.de").rstrip("/")
        sources = [
            dict(title=x["title"], url=base + "/" + x["url"])
            for x in links if not x["url"].startswith("#/info/")
        ]
        return dict(answer=answer, links=list(links), sources=sources)

    if q in ("привет", "привет что ты умеешь", "здравствуйте", "что ты умеешь", "кто ты", "помощь"):
        return reply(
            "Помогу подготовиться к первой донации, найти центр "
            "или ближайшую акцию. С чего начнём?"
        )

    if re.search(r"\b(костного мозга|органов|если|после|при\b|могу ли|можно ли мне|диагноз|вес|кг|допуск|противопоказ|боле|лекарств|тату|пирсинг|привив|беремен|простуд|орви|антибиотик)", q):
        return

    events = re.search(r"\b(акци[яиюей]|мероприяти\w*)\b", q)

    centers = re.search(
        r"\b(какие (есть )?центры|где (в москве )?(можно )?сдать кровь|найти центр|центры крови|центры без записи)\b", q
    )

    ids = set()

    if q == "с чего начать" or re.search(r"как стать донором|как начать сдавать кровь|что нужно для сдачи крови|хочу (стать донором|сдать кровь)|перв\w* (сдач|донац|визит)|первый раз .*кровь|как проходит (сдача|донация)", q):
        ids.update([34, 4])

    if re.search(r"подготов\w* (к |перед )?(перв\w* )?(сдач|донац|визит)|как подготовиться$", q):
        ids.add(35)

    if re.search(r"что такое (донорство|донация)|о донорстве|кто такой донор", q):
        ids.update([26, 34])

    if not (ids or events or centers):
        return

    try:
        with SessionLocal() as db:
            if events:
                now = datetime.now(timezone.utc)
                msk = timezone(timedelta(hours=3))

                items = db.query(Event).filter(
                    Event.starts_at >= now
                ).order_by(Event.starts_at)

                items = [
                    e for e in items
                    if not re.search(r"\bтестов|\bтест\b", e.title, re.I)
                ][:3]

                if not items:
                    return reply("В календаре пока нет предстоящих донорских акций.")

                return reply(
                    "\n".join(
                        f"{e.starts_at.astimezone(msk):%d.%m.%Y %H:%M} мск — {e.title}"
                        for e in items
                    ),
                    [dict(title=e.title, url=f"#/events/{e.id}") for e in items]
                )

            if centers:
                rows = db.query(Center).order_by(Center.id).all()

                if re.search(r"\bщукин[оаеу]\b", q):
                    rows = [
                        c for c in rows
                        if c.city == "Москва" and
                        re.search(r"\b(Щукинская|Пехотная)\b", c.address, re.I)
                    ]
                else:
                    place = re.search(
                        r"\b(?:в районе|у метро|на улице|на|в|около|возле|у) (\w+)", q
                    )
                    if place and place[1] != "москве":
                        key = place[1][:5]
                        rows = [
                            c for c in rows
                            if len(key) >= 4 and key in
                            (c.name + " " + c.address).lower().replace("ё", "е")
                        ]

                if "без записи" in q:
                    rows = [c for c in rows if c.appointment_required is False]

                if not rows:
                    return reply(
                        "По этому запросу нет подтверждённых совпадений. Уточни условия приёма в центре.",
                        [dict(title="Все центры", url="#/centers")]
                    )

                return reply(
                    "\n".join(
                        f"{c.name} — {c.city}, {c.address}" for c in rows
                    ) + "\nПеред поездкой уточни часы приёма и запись.",
                    [dict(title=c.name, url=f"#/centers/{c.id}") for c in rows]
                )

            R = DonationRule
            docs = db.query(R).filter(
                R.id.in_(ids),
                R.is_active.is_(True),
                R.category != "Тестирование"
            ).all()

            if not docs:
                return

            content = "\n\n".join(d.title + "\n" + d.content for d in docs)
            links = [
                dict(title=d.title, url=f"#/info/{d.id}") for d in docs
            ]

    except SQLAlchemyError:
        return reply("Сейчас не получается открыть каталог. Попробуй ещё раз чуть позже.")

    try:
        answer = generate(text, {"content": content}).strip()
    except (OSError, ValueError, KeyError, IndexError, TypeError, AttributeError):
        answer = ""

    return reply(answer or "Ответ можно посмотреть в памятках ниже.", links)


from functools import lru_cache

WHO_URL = "https://www.who.int/ru/news-room/questions-and-answers/item/blood-products-why-should-i-donate-blood"

@lru_cache(maxsize=1)
def who_faq(day):
    import html
    import re
    from urllib.request import Request, urlopen
    from http.client import HTTPException as HTTPError

    try:
        req = Request(WHO_URL, headers={"User-Agent": "Mozilla/5.0"})
        with urlopen(req, timeout=5) as r:
            if r.geturl() != WHO_URL:
                return {}
            page = r.read(800000).decode("utf-8")
    except (OSError, HTTPError, ValueError):
        return {}

    def clean(x):
        return " ".join(
            html.unescape(re.sub(r"<[^>]*>", " ", x)).split()
        )

    docs = {}

    for part in page.split('itemprop="name">')[1:]:
        title, _, data = part.partition("</span>")
        body = data.partition('itemprop="text">')[2].partition(
            "<!-- end:sf accordion panel -->"
        )[0]

        if body:
            docs[clean(title)] = clean(body)

    return docs


def who_reply(text):
    import re
    import time

    words = re.findall(r"\w+", text.lower().replace("ё", "е"))
    q = " ".join(
        w for w in words
        if w not in ("вообще", "условно", "пожалуйста")
    )

    if re.fullmatch(
        r"(зачем|почему( нужно| стоит)?|стоит ли|есть ли смысл|для чего) "
        r"(сдавать кровь|сдать кровь|становиться донором( крови)?|быть донором( крови)?)"
        r"|кому (помогает|нужна) донорская кровь", q
    ):
        title = "Почему нужно сдавать кровь?"
        link = {
            "title": "Первое посещение",
            "url": "#/info/34"
        }
        fallback = (
            "Донорская кровь нужна при операциях, травмах "
            "и осложнениях родов. Запасы приходится регулярно пополнять."
        )

    elif re.fullmatch(
        r"(безопасно ли сдавать кровь|сдавать кровь безопасно|безопасно ли донорство крови)", q
    ):
        title = "Безопасно ли сдавать кровь?"
        link = {
            "title": "Безопасность сдачи крови",
            "url": "#/info/17"
        }
        fallback = (
            "При сдаче крови используют стерильные одноразовые материалы."
        )

    else:
        return None

    body = who_faq(int(time.time() // 86400)).get(title, "")
    parts = re.split(r"(?<=\.)\s+", body)

    answer = " ".join(parts[:3]) if link["url"] == "#/info/34" else body

    if not 100 < len(answer) < 750 or not answer.endswith("."):
        answer = fallback

    return {
        "answer": answer + "\n\nРешение о допуске принимает врач центра крови.",
        "sources": [
            {"title": "ВОЗ — " + title, "url": WHO_URL}
        ],
        "links": [link]
    }


@lru_cache(maxsize=2)
def official_excerpt(food, day):
    import re, html
    from urllib.request import Request, build_opener, HTTPRedirectHandler

    class Direct(HTTPRedirectHandler):
        def redirect_request(self, *args):
            return None

    url = DONOR_FOOD if food else DONOR_ROUTE
    req = Request(url, headers={"User-Agent": "Mozilla/5.0"})

    with build_opener(Direct).open(req, timeout=5) as r:
        page = r.read(500000).decode()

    page = re.sub(
        r"<(script|style|head)\b[^>]*>.*?</\1>",
        " ", page, flags=re.I|re.S
    )
    page = " ".join(
        html.unescape(re.sub(r"<[^>]+>", " ", page)).split()
    )

    if food:
        part = page.partition(
            "Рацион питания ДО ДОНАЦИИ"
        )[2].partition("Рацион питания ПОСЛЕ ДОНАЦИИ")[0]

        m = re.search(
            r"Самый идеальный завтрак — (каша на воде[^.]{1,140}\.)",
            part
        )

        if m:
            return (
                "Пример завтрака от НМИЦ гематологии — "
                + m[1]
                + " Сверься с памяткой своего центра."
            )
    else:
        m = re.search(
            r"Как к нам добраться: (До станции метро «Щукинская» [^.]{30,360}\.)",
            page
        )

        if m and "Курчатова" in m[1]:
            return (
                "Маршрут с сайта Центра крови ФМБА. "
                + m[1]
                + " Перед выездом проверь движение транспорта."
            )

    raise ValueError("Структура страницы изменилась")


DONOR_FOOD = "https://donor.blood.ru/how-donor/pitanie-donora.php"
DONOR_ROUTE = "https://bloodfmba.ru/contacts"


def official_reply(text):
    import re, time
    from http.client import HTTPException as NetworkError

    q = " ".join(
        re.findall(r"\w+", text.lower().replace("ё", "е"))
    )

    meal = r"(?:что (?:можно |лучше )?(?:поесть|съесть|есть)(?: на завтрак)?|чем позавтракать|какой завтрак) перед (?:сдачей (?:донорской )?крови|донацией)"

    start = r"от (?:станции )?(?:метро )?щукинск(?:ой|ая)"
    dest = r"(?:до центра крови|в центр крови) фмба(?: россии)?"
    route = rf"как (?:доехать|добраться|проехать) (?:{start} {dest}|{dest}(?: {start})?)"

    food = bool(re.fullmatch(meal, q))

    if food:
        title = "НМИЦ гематологии — питание донора"
        url = DONOR_FOOD
        links = [
            dict(title="Подготовка к донации", url="#/info/35")
        ]

    elif re.fullmatch(route, q):
        title = "Центр крови ФМБА — схема проезда"
        url = DONOR_ROUTE
        links = [
            dict(title="Центр крови ФМБА", url="#/centers/4")
        ]

    else:
        return None

    try:
        answer = official_excerpt(food, int(time.time() // 86400))
    except (OSError, ValueError, NetworkError):
        answer = (
            "Сейчас не удалось проверить сведения. "
            "Открой официальный сайт по ссылке ниже."
        )

    sources = [dict(title=title, url=url)]

    if not food:
        sources.append(dict(
            title=links[0]["title"],
            url="https://donor.pimstech.de/" + links[0]["url"]
        ))

    return dict(answer=answer, sources=sources, links=links)
