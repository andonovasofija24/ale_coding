"""
The week of a subject's plan a task belongs to, worked out here without AI (instant, free, no key).

The terms of the task are found in the plan: words of its title and description that a week's title or topics also
use ("рекурзија", "низи", "JOIN"), and the concepts its model solution uses (loops, arrays, a matrix, recursion,
classes, inheritance, pointers, maps, exceptions, SQL joins and grouping, CSS grid…), each looked up by its usual
names. A term belongs to the FIRST week whose title or topics mention it (that is when it is taught); the task is
suggested for the LAST of the weeks its terms belong to: by then everything it needs has been taught.

Only a suggestion: it fills in the week field, and the teacher changes it.
"""
import re
from collections import defaultdict

# Latin letters typed in Cyrillic words and the other way round don't matter: words are compared lower-case, and a
# word is cut to its stem (its first 5 letters) so that "низа", "низи", "низата" are one term.
STEM = 5
_WORD = re.compile(r"[a-zа-яѓќљњџѕјѐѝ0-9_#+]+", re.I)

# Words that say nothing about the material (task wording, generic programming words).
STOP = {s[:STEM] for s in """
и или но а да не на во од со за до по при кон низ над под пред зад меѓу без кај како што кој која кое кои ова тоа
овој оваа овие тие сите секој секоја секое еден една едно два две три прв прва прво втор втора второ дека ако
програма програмата програмски задача задачата напишете напиши напише направете направи креирајте креирај
прочитај прочитајте прочитаат вчитај вчитајте испечати испечатете печати печатење внес внесува излез излезот
влез влезот пример примерот примери резултат резултатот вредност вредноста број броеви бројот цели цел цело
даден дадена дадено дадени враќа врати враќаат функција функцијата метод методот класа класата
текст текстот апликација апликацијата корисник корисникот систем системот страница страницата треба мора
може нов нова ново нови секоја различни потребно потребни
the a an of to in on for with and or by from as is are be that this these those it its into each every one two
write read print output input given return returns example program task value number numbers integer integers
using use uses should must will can which when then than also all any
""".split() if len(s) >= 3}

# Concepts found in a model solution: (name shown to the teacher, a pattern in the code, the names a plan uses for it).
# The pattern is tried on the code with comments and strings left in: a rough sign, never a parser.
CONCEPTS = [
    ("циклуси", r"\bfor\b|\bwhile\b|\bforeach\b", ["циклус", "јамк", "loop", "while", "итерац"]),
    ("низи", r"\w\s*\[\s*\w*\s*\]|\bnew\s+\w+\s*\[|\bvector\s*<|\bArrayList\b|\bList\s*<|=\s*\[", ["низи", "низа", "array", "листи", "листа", "list", "вектор", "vector"]),
    ("матрици", r"\]\s*\[|\bmatrix\b", ["матриц", "matrix", "дводимен", "2d"]),
    ("стрингови", r"\bstring\b|\bString\b|\bstrlen\b|\bstrcpy\b|\.split\(|\bsubstring\b|\bcharAt\b|\.join\(", ["стринг", "string", "знац", "текст", "char"]),
    ("функции", r"^\s*def\s+\w+|^\s*(?:static\s+)?\w[\w<>\[\]]*\s+\w+\s*\([^;{]*\)\s*\{", ["функци", "function", "потпрогр"]),
    ("структури", r"\bstruct\b", ["структур", "struct"]),
    ("покажувачи", r"->|\bmalloc\b|\bcalloc\b|\w\s*\*\s*\w+\s*=|\*\w+\s*=", ["покажув", "pointer", "адрес", "динамичк"]),
    ("датотеки", r"\bfopen\b|\bifstream\b|\bofstream\b|\bopen\(|\bFileReader\b|\bStreamReader\b", ["датотек", "file", "фајл"]),
    ("класи и објекти", r"\bclass\b", ["клас", "class", "објект", "object", "енкапсул"]),
    ("наследување", r"\bextends\b|:\s*public\s+\w|\bclass\s+\w+\s*\(\s*[A-Z]\w*\s*\)|\bclass\s+\w+\s*:\s*\w", ["наследув", "inherit", "изведен"]),
    ("полиморфизам", r"\bvirtual\b|\boverride\b|@Override|\babstract\b|\binterface\b", ["полиморф", "апстракт", "интерфејс", "virtual", "override"]),
    ("генерички типови", r"\btemplate\s*<|\bclass\s+\w+\s*<\s*\w+\s*>|<\s*T\s*>", ["генерич", "шаблон", "template", "generic"]),
    ("исклучоци", r"\btry\b|\bcatch\b|\bexcept\b|\bthrow\b|\braise\b", ["исклуч", "exception", "грешк"]),
    ("мапи и речници", r"\bdict\b|\bHashMap\b|\bTreeMap\b|\bmap\s*<|\bDictionary\s*<|\bdefaultdict\b|\bCounter\b", ["мап", "речник", "map", "dictionary", "хеш", "hash"]),
    ("хеширање", r"\bhashCode\b|\bhash\s*\(|%\s*(?:m|size|capacity|len\(\w+\))\b", ["хеш", "hash", "хешир"]),
    ("множества", r"\bset\s*\(|\bHashSet\b|\bset\s*<|\bTreeSet\b", ["множеств", "set"]),
    ("стек и ред", r"\bstack\b|\bStack\b|\bqueue\b|\bQueue\b|\bdeque\b|\bArrayDeque\b|\.push\(|\.pop\(", ["стек", "stack", "queue", "редица", "редици"]),
    ("сортирање", r"\bsort\b|\bsorted\(|\.sort\(|Arrays\.sort|Collections\.sort", ["сортир", "sort", "подредув"]),
    ("рекурзија", None, ["рекурз", "recurs"]),
    ("ламбда и стримови", r"\blambda\b|\.stream\(\)|\bLINQ\b|\.Select\(|\.Where\(|=>\s*\w", ["ламбд", "lambda", "stream", "стрим", "linq", "функционал"]),
    ("нишки", r"\bThread\b|\bRunnable\b|\bsynchronized\b|\bthreading\b|\bTask\.Run\b|\basync\b", ["нишк", "thread", "паралел", "конкурент", "async"]),
    ("JOIN", r"(?i)\bjoin\b", ["join", "спојув", "поврзув"]),
    ("групирање", r"(?i)\bgroup\s+by\b|\bhaving\b|\bcount\s*\(|\bsum\s*\(|\bavg\s*\(", ["групир", "агрегац", "group", "having"]),
    ("подпрашања", r"(?is)\bselect\b.*\(\s*select\b", ["подпраш", "subquer", "вгнезд"]),
    ("CSS Grid", r"display\s*:\s*grid", ["grid", "мреж"]),
    ("Flexbox", r"display\s*:\s*flex", ["flex"]),
    ("респонзивност", r"@media", ["респонз", "responsive", "media"]),
    ("форми", r"<form\b|<input\b", ["форм", "form"]),
    ("JavaScript и DOM", r"addEventListener|document\.|querySelector", ["javascr", "dom", "настан", "event"]),
    ("pandas", r"\bpandas\b|\bpd\.|DataFrame", ["pandas", "dataframe"]),
    ("numpy", r"\bnumpy\b|\bnp\.", ["numpy"]),
]


# Which concepts mean something in which kind of task (an HTML class="…" is no OOP class, label for="…" no loop).
CODE = {"c", "cpp", "java", "python", "csharp", "kotlin", "dart", "flutter", "javascript", "typescript"}
ONLY = {
    "web": {"CSS Grid", "Flexbox", "респонзивност", "форми", "JavaScript и DOM"},
    "sql": {"JOIN", "групирање", "подпрашања"},
}
# a function of its own is a topic in C, Python and JavaScript; in Java / C# / Kotlin every method lives in a class
FUNCTIONS_IN = {"c", "cpp", "python", "javascript", "typescript"}


def _applies(name: str, language: str) -> bool:
    if language in ("postgresql", "mysql", "sqlite"):
        language = "sql"
    if language in ONLY:
        return name in ONLY[language]
    if language not in CODE:
        return False                   # diagrams and other kinds: only the text decides
    if name in ONLY["web"] - {"JavaScript и DOM"} or name in ONLY["sql"]:
        return False
    if name == "функции":
        return language in FUNCTIONS_IN
    return True


def _norm(w: str) -> str:
    return w.lower().replace("ѐ", "е").replace("ѝ", "и")


def _words(text: str) -> list[str]:
    return [_norm(w) for w in _WORD.findall(text or "")]


_SUFFIXES = ("овите", "ата", "ите", "ото", "ови", "от", "та", "те", "то")


def _stem(w: str) -> str:
    """Macedonian words lose their article and plural endings first ("листата", "листи" → "лист"), then all words are
    cut to their first 5 letters."""
    if re.match(r"[а-яѓќљњџѕј]", w):
        for suf in _SUFFIXES:
            if w.endswith(suf) and len(w) - len(suf) >= 3:
                w = w[:-len(suf)]
                break
        w = w.rstrip("аеиоу") if len(w.rstrip("аеиоу")) >= 3 else w
    return w[:STEM]


def _recursive(code: str) -> bool:
    """A function that calls itself: its name appears again inside its own body (Python by indentation, the C family
    up to the next function at the same level — rough, but rarely wrong for course tasks)."""
    for m in re.finditer(r"^(\s*)def\s+(\w+)\s*\(", code, re.M):
        indent, name = len(m.group(1)), m.group(2)
        body = []
        for line in code[m.end():].split("\n")[1:]:
            if line.strip() and len(line) - len(line.lstrip()) <= indent:
                break
            body.append(line)
        if re.search(rf"(?<![\w.]){name}\s*\(|\bself\.{name}\s*\(", "\n".join(body)):
            return True
    for m in re.finditer(r"\b(\w+)\s*\([^;{}()]*\)\s*(?:const\s*)?\{", code):
        name = m.group(1)
        if name in ("if", "for", "while", "switch", "catch", "main", "return", "sizeof"):
            continue
        depth, i = 1, m.end()
        while i < len(code) and depth:
            depth += {"{": 1, "}": -1}.get(code[i], 0)
            i += 1
        if re.search(rf"(?<![\w.]){name}\s*\(|\bthis\.{name}\s*\(", code[m.end():i]):
            return True
    return False


def guess(plan: list[tuple[int, str, str]], title: str, description: str, solution: str = "", language: str = "") -> dict:
    """plan: [(week, title, topics)]. → {"week": the last week among the terms' weeks, or None; "terms": [{"term",
    "week"}] (what was found, by week)}."""
    # each stem of the plan: the first week it appears in, and the word as the plan writes it
    first: dict[str, int] = {}
    shown: dict[str, str] = {}
    word_week: dict[str, int] = {}
    weeks_of: dict[str, set] = defaultdict(set)
    for week, wtitle, topics in sorted(plan):
        for w in _words(f"{wtitle}\n{topics}"):
            if len(w) < 3:
                continue
            st = _stem(w)
            weeks_of[st].add(week)
            word_week.setdefault(w, week)
            if st not in first:
                first[st], shown[st] = week, w
    found: dict[str, int] = {}

    def week_for(names: list[str]):
        best = None
        for n in names:
            n = _norm(n)
            sn = _stem(n)
            if len(sn) < 4:                # a short name ("set", "map", "dom") only as a whole word
                wk = word_week.get(n)
            else:
                wk = min((w for st, w in first.items() if st.startswith(sn)), default=None)
            if wk is not None:
                best = wk if best is None else min(best, wk)
        return best

    # 1. words of the task that the plan uses: those of its title, and those its description repeats (a passing word
    # of the text, or a word the plan uses in more than 2 weeks, says nothing about when)
    counts: dict[str, int] = defaultdict(int)
    for w in _words(description):
        counts[_stem(w)] += 1
    in_title = {_stem(w) for w in _words(title)}
    for st in sorted(in_title | {k for k, n in counts.items() if n >= 2}):
        if len(st) < (3 if st in in_title else 4) or st in STOP or st.isdigit() or st not in first or len(weeks_of[st]) > 2:
            continue
        found.setdefault(shown[st], first[st])
    # 2. what the model solution uses
    code = solution or ""
    for name, pattern, names in CONCEPTS:
        if not _applies(name, language):
            continue
        hit = _recursive(code) if pattern is None else bool(code and re.search(pattern, code, re.M))
        if hit:
            wk = week_for(names)
            if wk is not None:
                found.setdefault(name, wk)
    terms = sorted(({"term": t, "week": w} for t, w in found.items()), key=lambda x: (x["week"], x["term"]))
    return {"week": max((t["week"] for t in terms), default=None), "terms": terms}
