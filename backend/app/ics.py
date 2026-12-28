from datetime import datetime, timezone

from app.models import Center, Event


def format_time(value: datetime) -> str:
    return value.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def escape_text(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    return (text.replace("\\", "\\\\")
            .replace("\n", "\\n")
            .replace(",", "\\,")
            .replace(";", "\\;"))


def fold_line(line: str) -> str:
    # В .ics строка занимает до 75 байт, продолжение начинается с пробела.
    parts = []
    part = ""
    for char in line:
        if len((part + char).encode("utf-8")) > 75:
            parts.append(part)
            part = " "
        part += char
    parts.append(part)
    return "\r\n".join(parts)


def build_ics(event: Event, center: Center | None) -> str:
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Donor Helper//Events//RU",
        "BEGIN:VEVENT",
        f"UID:event-{event.id}@donor-helper",
        f"DTSTAMP:{format_time(datetime.now(timezone.utc))}",
        f"DTSTART:{format_time(event.starts_at)}",
        f"SUMMARY:{escape_text(event.title)}",
    ]
    if event.ends_at:
        lines.append(f"DTEND:{format_time(event.ends_at)}")
    if event.description:
        lines.append(f"DESCRIPTION:{escape_text(event.description)}")
    if center:
        location = f"{center.name}, {center.city}, {center.address}"
        lines.append(f"LOCATION:{escape_text(location)}")

    lines.extend(["END:VEVENT", "END:VCALENDAR"])
    return "\r\n".join(fold_line(line) for line in lines) + "\r\n"
