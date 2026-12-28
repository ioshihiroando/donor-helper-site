import re

TOPICS = {
    2: r"возраст|18 лет|со скольки лет",
    3: r"вес(а|е|ом|ить)?\b|вешу|кг\b|масса тела",
    4: r"документ|паспорт|снилс|взять с собой",
    5: r"другого региона|другого города",
    6: r"прописк|московская регистрац",
    7: r"иностран",
    8: r"запис\w* .*перв|перв\w* .*запис",
    9: r"групп[ауые] крови",
    10: r"простуд|орви|ангин|грипп",
    11: r"привив|вакцин",
    12: r"тату|пирсинг",
    13: r"лекарств|антибиотик|аспирин|таблетк|обезболивающ",
    14: r"месячн|менстру",
    15: r"беремен|грудн\w* вскармлив|кормлю грудью",
    16: r"больно|болезнен",
    17: r"заразит|риск заражения",
    18: r"объем кров|сколько крови|сколько мл",
    19: r"сколько времени|как долго|длится|продолжительность визита",
    20: r"боюсь игл|страх игл",
    21: r"головокруж|кружится голов|закружил",
    22: r"на пары|на учебу",
    23: r"трениров|спортзал|заниматься спортом",
    24: r"на работу|работать",
    25: r"как часто|интервал|через сколько снова",
    26: r"чем отличаются кровь|разница между кровью",
    27: r"сразу сдавать тромбоцит",
    28: r"что дают донор|компенсаци",
    29: r"временный отвод|не допуст",
    30: r"постоянный отвод",
    31: r"не приняли",
    32: r"натощак|голодный желудок",
    33: r"подготов\w* к следующ",
    34: r"первый раз|первое посещение|первый визит",
    35: r"подготов|кофе|завтрак|диет|что (можно )?есть",
    36: r"восстанов|отдых после|что делать после донации",
    37: r"противопоказан|перенести визит",
    38: r"календар|дат[ауые] следующ",
}


def norm(s):
    return " ".join(
        re.findall(r"[а-я0-9]+", s.lower().replace("ё", "е"))
    )


def pick(text, pages):
    q = norm(text)

    for i, title in pages.items():
        if q and q == norm(title):
            return [{"title": title, "url": f"#/info/{i}"}]

    if re.search(r"\b(дневник|истори\w* донац|добавить донац)", q):
        return [{
            "title": "Дневник на главной",
            "url": "#/home"
        }]

    if re.search(
        r"\b(акци[яиюйе]\b|мероприят|где (можно )?сдать кровь|найти центр|поиск центра|центры крови)",
        q
    ):
        return [{
            "title": "Центры и акции",
            "url": "#/offers"
        }]

    hits = {
        i for i, pat in TOPICS.items()
        if re.search(r"\b(" + pat + ")", q)
    }

    if hits == {10, 11} and "грипп" in q:
        hits.remove(10)

    if hits in ({8, 34}, {33, 35}, {13, 35}):
        hits.remove(max(hits))

    if not hits:
        return None

    if len(hits) == 1:
        i = hits.pop()
        if i in pages:
            return [{
                "title": pages[i],
                "url": f"#/info/{i}"
            }]

    return []


def site_links(text, sources):
    from app.database import SessionLocal
    from app.models import DonationRule as R
    from sqlalchemy.exc import SQLAlchemyError

    try:
        with SessionLocal() as db:
            pages = dict(
                db.query(R.id, R.title).filter(
                    R.is_active.is_(True),
                    R.id.between(2, 38),
                    R.category != "Тестирование"
                ).all()
            )
    except SQLAlchemyError:
        pages = {}

    links = pick(text, pages)

    if links is None and sources:
        links = pick(sources[0]["title"], pages)

    return links or []
