"""Landscape 99014 label for home-made food in the fridge or freezer."""

import io
from datetime import date, timedelta
from pathlib import Path

from reportlab.lib.colors import black, white
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

FONT = "Plex"
BOLD = "Plex-SemiBold"
FONTS = Path(__file__).parent / "static" / "fonts"
pdfmetrics.registerFont(TTFont(FONT, FONTS / "IBMPlexSans-Regular.ttf"))
pdfmetrics.registerFont(TTFont(BOLD, FONTS / "IBMPlexSans-SemiBold.ttf"))
PAGE = (154, 286)  # the roll as CUPS sees it: portrait
WIDTH, HEIGHT = 286, 154  # the label as you read it: landscape

STORAGE = {"freezer": "VRIEZER", "fridge": "KOELKAST"}
# id: (name, days in the freezer, days in the fridge). Guidance only; the date stays editable.
CATEGORIES = {
    "meal": ("Maaltijd / restje", 90, 7),
    "soup": ("Soep of saus", 90, 7),
    "meat": ("Vlees of vis", 90, 7),
    "vegetables": ("Groente", 90, 7),
    "bakery": ("Brood of gebak", 30, 7),
    "other": ("Overig", 90, 7),
}
WEEKDAYS = ("ma", "di", "wo", "do", "vr", "za", "zo")
MONTHS = ("jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec")


def options():
    return [{"id": key, "name": name, "freezer": freezer, "fridge": fridge}
            for key, (name, freezer, fridge) in CATEGORIES.items()]


def _date(value, message):
    try:
        parsed = date.fromisoformat(str(value))
    except ValueError:
        raise ValueError(message) from None
    if not 2000 <= parsed.year <= 2100:
        raise ValueError(message)
    return parsed


def validate(payload):
    name = " ".join(str(payload.get("title", "") or "").split())
    if not name:
        raise ValueError("Vul de naam van het gerecht in.")
    if len(name) > 60:
        raise ValueError("De naam mag maximaal 60 tekens bevatten.")
    storage = str(payload.get("storage", "freezer"))
    if storage not in STORAGE:
        raise ValueError("Kies vriezer of koelkast.")
    category = str(payload.get("category", "meal"))
    if category not in CATEGORIES:
        raise ValueError("Onbekende soort.")
    amount = str(payload.get("amount", "") or "").strip()
    if len(amount) > 20:
        raise ValueError("Porties of gewicht mag maximaal 20 tekens bevatten.")
    made = _date(payload.get("made"), "Vul in wanneer het gemaakt is.")
    if payload.get("until"):
        until = _date(payload["until"], "Vul een geldige houdbaarheidsdatum in.")
    else:
        days = CATEGORIES[category][1 if storage == "freezer" else 2]
        until = made + timedelta(days=days)
    if until < made:
        raise ValueError("‘Op vóór’ kan niet vóór de dag van maken liggen.")
    try:
        copies = int(payload.get("copies", 1))
    except (TypeError, ValueError):
        copies = 0
    if not 1 <= copies <= 10:
        raise ValueError("Het aantal exemplaren moet tussen 1 en 10 liggen.")
    return {"kind": "food", "title": name, "storage": storage, "category": category, "amount": amount,
            "made": made.isoformat(), "until": until.isoformat(), "copies": copies}


def _width(text, size, font=BOLD):
    return pdfmetrics.stringWidth(text, font, size)


def _fit(text, size, width):
    while size > 6 and _width(text, size) > width:
        size -= 0.5
    return size


def _name_lines(name, width, height):
    """Largest size at which the name fits on one or two lines without splitting words."""
    words = name.split()
    for size in range(32, 12, -1):
        if _width(name, size) <= width:
            # A single line may be large; prefer it unless two lines are clearly bigger.
            if size >= 22:
                return size, [name]
        for cut in range(1, len(words)):
            lines = [" ".join(words[:cut]), " ".join(words[cut:])]
            if 2 * size * 1.15 <= height and all(_width(line, size) <= width for line in lines):
                return size, lines
        if _width(name, size) <= width:
            return size, [name]
    raise ValueError("De naam past niet op het label. Gebruik een kortere naam.")


def _day(value):
    return f"{value.day} {MONTHS[value.month - 1]}"


def make_pdf(note):
    size, lines = _name_lines(note["title"], WIDTH - 24, 52)
    made, until = date.fromisoformat(note["made"]), date.fromisoformat(note["until"])
    buf = io.BytesIO()
    pdf = canvas.Canvas(buf, pagesize=PAGE, pageCompression=1)
    pdf.setTitle(note["title"])
    pdf.translate(PAGE[0], 0)
    pdf.rotate(90)

    pdf.setFillColor(black)
    pdf.rect(12, 123, WIDTH - 24, 23, stroke=0, fill=1)
    pdf.setFillColor(white)
    pdf.setFont(BOLD, 12)
    pdf.drawString(19, 130.3, STORAGE[note["storage"]], charSpace=1.6)
    if note["amount"]:
        pdf.setFont(BOLD, _fit(note["amount"], 12, 140))
        pdf.drawRightString(WIDTH - 19, 130.3, note["amount"])

    pdf.setFillColor(black)
    pdf.setFont(BOLD, size)
    leading = size * 1.15
    baseline = 90 + (len(lines) - 1) * leading / 2 - size * 0.34
    for line in lines:
        pdf.drawString(12, baseline, line)
        baseline -= leading

    pdf.setStrokeColor(black)
    pdf.setLineWidth(1.5)
    pdf.line(12, 61, WIDTH - 12, 61)
    pdf.setLineWidth(0.75)
    pdf.line(104, 8, 104, 61)

    pdf.setFont(BOLD, 7.5)
    pdf.drawString(12, 49, "GEMAAKT", charSpace=0.8)
    pdf.drawString(114, 49, "OP VÓÓR", charSpace=0.8)
    pdf.setFont(FONT, _fit(_day(made), 17, 86))
    pdf.drawString(12, 27, _day(made))
    pdf.setFont(FONT, 8.5)
    pdf.drawString(12, 11, f"{WEEKDAYS[made.weekday()]} · {made.year}")
    pdf.drawRightString(WIDTH - 12, 49, f"{WEEKDAYS[until.weekday()]} · {until.year}")
    pdf.setFont(BOLD, _fit(_day(until), 36, WIDTH - 126))
    pdf.drawString(113, 14, _day(until))

    pdf.showPage()
    pdf.save()
    buf.seek(0)
    return buf
