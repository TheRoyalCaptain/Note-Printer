"""Landscape 99014 label for home-made food in the fridge or freezer."""

import io
import math
from datetime import date, timedelta

from reportlab.lib.colors import black, white
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfgen import canvas

FONT = "DejaVu"
BOLD = "DejaVu-Bold"
PAGE = (154, 286)  # the roll as CUPS sees it: portrait
WIDTH, HEIGHT = 286, 154  # the label as you read it: landscape

STORAGE = {"freezer": "VRIEZER", "fridge": "KOELKAST"}
# id: (name, days in the freezer, days in the fridge). Guidance only; the date stays editable.
CATEGORIES = {
    "meal": ("Maaltijd / restje", 90, 2),
    "soup": ("Soep of saus", 90, 2),
    "meat": ("Vlees of vis", 90, 2),
    "vegetables": ("Groente", 90, 2),
    "bakery": ("Brood of gebak", 30, 3),
    "other": ("Overig", 90, 2),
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


def _snowflake(pdf, x, y):
    pdf.setStrokeColor(white)
    pdf.setLineWidth(1.4)
    pdf.setLineCap(1)
    for index in range(6):
        angle = index * math.pi / 3
        dx, dy = math.cos(angle), math.sin(angle)
        pdf.line(x, y, x + 9 * dx, y + 9 * dy)
        for side in (-1, 1):
            branch = angle + side * math.pi / 4
            pdf.line(x + 5 * dx, y + 5 * dy, x + 5 * dx + 3.2 * math.cos(branch), y + 5 * dy + 3.2 * math.sin(branch))


def _fridge(pdf, x, y):
    pdf.setStrokeColor(white)
    pdf.setLineWidth(1.4)
    pdf.roundRect(x - 6, y - 9, 12, 18, 2, stroke=1, fill=0)
    pdf.line(x - 6, y + 2, x + 6, y + 2)
    pdf.line(x - 3, y + 4, x - 3, y + 6)
    pdf.line(x - 3, y - 4, x - 3, y)


def _day(value):
    return f"{WEEKDAYS[value.weekday()]} {value.day} {MONTHS[value.month - 1]}"


def make_pdf(note):
    size, lines = _name_lines(note["title"], WIDTH - 24, 50)
    made, until = date.fromisoformat(note["made"]), date.fromisoformat(note["until"])
    buf = io.BytesIO()
    pdf = canvas.Canvas(buf, pagesize=PAGE, pageCompression=1)
    pdf.setTitle(note["title"])
    pdf.translate(PAGE[0], 0)
    pdf.rotate(90)

    pdf.setFillColor(black)
    pdf.roundRect(10, 118, WIDTH - 20, 28, 5, stroke=0, fill=1)
    (_snowflake if note["storage"] == "freezer" else _fridge)(pdf, 26, 132)
    pdf.setFillColor(white)
    pdf.setFont(BOLD, 15)
    pdf.drawString(42, 126.5, STORAGE[note["storage"]])
    if note["amount"]:
        pdf.setFont(BOLD, _fit(note["amount"], 14, 128))
        pdf.drawRightString(WIDTH - 19, 127, note["amount"])

    pdf.setFillColor(black)
    pdf.setFont(BOLD, size)
    middle, leading = 89, size * 1.15
    baseline = middle + (len(lines) - 1) * leading / 2 - size * 0.34
    for line in lines:
        pdf.drawCentredString(WIDTH / 2, baseline, line)
        baseline -= leading

    pdf.setFont(BOLD, 8)
    pdf.drawString(12, 46, "GEMAAKT")
    pdf.setFont(BOLD, _fit(_day(made), 15, 98))
    pdf.drawString(12, 27, _day(made))
    pdf.setFont(FONT, 8)
    pdf.drawString(12, 13, str(made.year))

    pdf.setStrokeColor(black)
    pdf.setLineWidth(2.5)
    pdf.roundRect(118, 9, 158, 52, 6, stroke=1, fill=0)
    pdf.setFont(BOLD, 8)
    pdf.drawString(126, 48, "OP VÓÓR")
    pdf.setFont(FONT, 8)
    pdf.drawRightString(268, 48, str(until.year))
    pdf.setFont(BOLD, _fit(_day(until), 27, 142))
    pdf.drawCentredString(197, 18, _day(until))

    pdf.showPage()
    pdf.save()
    buf.seek(0)
    return buf
