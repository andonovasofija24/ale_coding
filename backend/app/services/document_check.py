"""
Reading a verification document (an index, a staff or an academy document) with the AI and comparing it with what
the person typed at sign-up.

The AI only READS: what kind of document it is, which institution, whether there is a stamp, a photo and a signature,
signs of editing, and the fields. The comparison is done here, in code, field by field, so the result does not depend
on how generous the model is. The admin sees the result next to the picture and decides; the picture, the values that
were read and the ЕМБГ are not kept after that (the ЕМБГ is not kept at all: only whether it matched).

No AI can prove that a stamp is genuine — this is a careful first look that saves the admin time, not a decision.
"""
import io
import json
import logging
import re
import unicodedata
from datetime import date
from difflib import SequenceMatcher


log = logging.getLogger("ale.verification")

MAX_BYTES = 10 * 1024 * 1024
MAX_SIDE = 2000

# Study programmes of FINKI (KN23 / SIIS23 and the older ones), with the abbreviations written in indexes
FINKI_PROGRAMMES = {
    "КН": "Компјутерски науки",
    "СИИС": "Софтверско инженерство и информациски системи",
    "КИ": "Компјутерско инженерство",
    "ИМБ": "Интернет, мрежи и безбедност",
    "ПИТ": "Примена на информациски технологии",
    "ИЕ": "Информатичка едукација",
    "ПИ": "Примена на е-технологии",
}

PROMPT = """You check a document that a person uploaded to prove who they are on a university e-learning platform.
Look at the picture carefully (it may be rotated or photographed at an angle) and report ONLY what you can see.

Return one JSON object:
{
  "document_type": "student_index" | "staff_document" | "academy_document" | "other" | "unreadable",
  "institution": "the faculty / university / academy written on it, as written",
  "is_finki": true if it is issued by the Faculty of Computer Science and Engineering (ФИНКИ / ФИНКИ, Факултет за
              информатички науки и компјутерско инженерство), Ss. Cyril and Methodius University in Skopje,
  "has_stamp": true if an official round stamp (печат) is visible,
  "stamp_text": "what can be read on the stamp",
  "has_photo": true if a photo of the holder is glued/printed on it,
  "has_signature": true if signatures are visible,
  "tampering_signs": ["anything that looks edited: different fonts in one field, pasted text, a stamp that does not
                      overlap the photo/paper naturally, a screenshot of a template, ..."],
  "fields": {
    "name": "full name of the holder as written",
    "index_no": "the index / file number (Досие бр. / број на индекс)",
    "embg": "the 13-digit personal number (Матичен број / ЕМБГ), digits only",
    "parent_name": "name of one parent (Име на еден родител)",
    "birth_date": "YYYY-MM-DD",
    "birth_place": "place and municipality of birth",
    "citizenship": "citizenship",
    "program": "study programme as written (may be an abbreviation, e.g. СИИС)",
    "enrolled": "YYYY-MM-DD, date of enrolment",
    "position": "job title (staff documents)",
    "course": "course / programme (academy documents)"
  },
  "notes": "one or two sentences for the reviewer"
}
Use null for a field you can't read; never guess. Handwriting in Macedonian Cyrillic is common: transcribe it exactly."""


def prepare(data: bytes, content_type: str) -> tuple[bytes, str]:
    """A clean JPEG of the document (upright, at most MAX_SIDE px, no EXIF — so no GPS position is kept). PDF: the
    first page. Raises ValueError for anything that is not a picture or a PDF."""
    from PIL import Image, ImageOps
    if len(data) > MAX_BYTES:
        raise ValueError("too big")
    if data[:5] == b"%PDF-":
        from app.services.pdfread import pdf_pages
        pages = pdf_pages(data, max_pages=1)
        if not pages:
            raise ValueError("empty pdf")
        data = pages[0]
    try:
        im = Image.open(io.BytesIO(data))
        im = ImageOps.exif_transpose(im).convert("RGB")
    except Exception:
        raise ValueError("not an image")
    if max(im.size) > MAX_SIDE:
        r = MAX_SIDE / max(im.size)
        im = im.resize((round(im.width * r), round(im.height * r)))
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=88)
    return buf.getvalue(), "image/jpeg"


# ---------------------------------------------------------------------------
# comparing
# ---------------------------------------------------------------------------

_CYR = dict(zip("абвгдѓежзѕијклљмнњопрстќуфхцчџш",
                ["a", "b", "v", "g", "d", "gj", "e", "zh", "z", "dz", "i", "j", "k", "l", "lj", "m", "n", "nj", "o", "p",
                 "r", "s", "t", "kj", "u", "f", "h", "c", "ch", "dzh", "sh"]))


def _norm(text) -> str:
    t = unicodedata.normalize("NFKC", str(text or "")).lower()
    t = "".join(_CYR.get(ch, ch) for ch in t)
    t = unicodedata.normalize("NFKD", t)
    t = "".join(ch for ch in t if not unicodedata.combining(ch))
    t = t.replace("ð", "dj").replace("w", "v").replace("y", "j").replace("x", "ks")
    return " ".join(re.sub(r"[^a-z0-9 ]", " ", t).split())


def _similar(a, b) -> float:
    a, b = _norm(a), _norm(b)
    if not a or not b:
        return 0.0
    if sorted(a.split()) == sorted(b.split()):
        return 1.0
    return SequenceMatcher(None, a, b).ratio()


def _date(v) -> date | None:
    s = str(v or "").strip()
    for pat in (r"(\d{4})-(\d{1,2})-(\d{1,2})", r"(\d{1,2})[./-](\d{1,2})[./-](\d{4})"):
        m = re.search(pat, s)
        if m:
            g = [int(x) for x in m.groups()]
            y, mo, d = (g[0], g[1], g[2]) if g[0] > 31 else (g[2], g[1], g[0])
            try:
                return date(y, mo, d)
            except ValueError:
                return None
    return None


def _programme_match(claimed: str, read: str) -> bool:
    c, r = _norm(claimed), _norm(read)
    if not c or not r:
        return False
    if _similar(c, r) >= 0.8:
        return True
    abbr = {_norm(k): _norm(v) for k, v in FINKI_PROGRAMMES.items()}
    full = {v: k for k, v in abbr.items()}
    # an abbreviation on one side, the full name on the other
    return abbr.get(r.replace(" ", "")) == c or abbr.get(c.replace(" ", "")) == r or full.get(c) == r.replace(" ", "") \
        or full.get(r) == c.replace(" ", "")


def compare(claimed: dict, read: dict) -> dict:
    """field -> "match" | "mismatch" | "unread" for every field the person typed."""
    out = {}
    for key, value in claimed.items():
        if value in (None, "") or key in ("institution",):
            continue
        got = read.get(key)
        if got in (None, ""):
            out[key] = "unread"
        elif key == "embg":
            out[key] = "match" if re.sub(r"\D", "", str(got)) == value else "mismatch"
        elif key in ("birth_date", "enrolled"):
            a, b = _date(value), _date(got)
            out[key] = "unread" if b is None else ("match" if a == b else "mismatch")
        elif key == "index_no":
            out[key] = "match" if re.sub(r"\D", "", str(got)) == re.sub(r"\D", "", str(value)) else "mismatch"
        elif key == "program":
            out[key] = "match" if _programme_match(value, got) else "mismatch"
        else:
            out[key] = "match" if _similar(value, got) >= 0.82 else "mismatch"
    return out


def summarize(kind: str, claimed: dict, ai: dict) -> dict:
    """The result kept for the admin: what kind of document, the checks, field by field, a recommendation."""
    fields = ai.get("fields") or {}
    statuses = compare(claimed, fields)
    doc_type = ai.get("document_type") or "unreadable"
    expected = {"finki_index": "student_index", "other_index": "student_index", "staff_doc": "staff_document",
                "academy_doc": "academy_document"}[kind]
    problems = []
    if doc_type != expected:
        problems.append("document_type")
    if kind == "finki_index" and not ai.get("is_finki"):
        problems.append("not_finki")
    if kind in ("finki_index", "other_index"):
        if not ai.get("has_stamp"):
            problems.append("no_stamp")
        if not ai.get("has_photo"):
            problems.append("no_photo")
    tampering = [str(x)[:200] for x in (ai.get("tampering_signs") or []) if str(x).strip()][:5]
    if tampering:
        problems.append("tampering")
    mism = [k for k, v in statuses.items() if v == "mismatch"]
    unread = [k for k, v in statuses.items() if v == "unread"]
    if doc_type in ("other", "unreadable") or "not_finki" in problems:
        recommendation = "reject"
    elif not problems and not mism and not unread:
        recommendation = "approve"
    else:
        recommendation = "review"
    # what was read, for the admin to compare — without the ЕМБГ (deleted with the picture after the decision)
    shown = {k: v for k, v in fields.items() if k != "embg" and v not in (None, "")}
    return {"document_type": doc_type, "institution": str(ai.get("institution") or "")[:200],
            "is_finki": bool(ai.get("is_finki")), "has_stamp": bool(ai.get("has_stamp")),
            "stamp_text": str(ai.get("stamp_text") or "")[:200], "has_photo": bool(ai.get("has_photo")),
            "has_signature": bool(ai.get("has_signature")), "tampering_signs": tampering,
            "fields": statuses, "read": shown, "problems": problems, "recommendation": recommendation,
            "notes": str(ai.get("notes") or "")[:500]}


async def check(kind: str, claimed: dict, image: bytes, media_type: str) -> dict:
    """Read the document with the AI and compare. Never raises: on an AI error the admin just checks by hand."""
    from app.services import agent_service
    wanted = ", ".join(k for k, v in claimed.items() if v not in (None, "")) or "name"
    try:
        raw = await agent_service._vision(PROMPT, f"Document kind expected: {kind}. Fields the person typed: {wanted}.",
                                          [image], "verification_document", media_type=media_type, max_tokens=1500)
        ai = agent_service._parse_json_object(raw)
    except Exception as e:  # no AI key, the provider is down, unreadable JSON…
        log.warning("Document check failed: %s", type(e).__name__)
        return {"error": "ai_unavailable", "recommendation": "review", "fields": {k: "unread" for k, v in claimed.items()
                                                                                    if v not in (None, "") and k != "institution"}}
    if not isinstance(ai, dict):
        ai = {}
    return summarize(kind, claimed, ai)


def public_claimed(claimed: dict) -> dict:
    """What is kept of the typed data: everything but the ЕМБГ (only whether it was given)."""
    out = {k: v for k, v in claimed.items() if k != "embg" and v not in (None, "")}
    if claimed.get("embg"):
        out["embg_given"] = True
    return out


def dumps(x) -> str:
    return json.dumps(x, ensure_ascii=False)
