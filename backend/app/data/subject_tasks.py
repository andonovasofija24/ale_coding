"""Built-in tasks for subjects that had (almost) none: Вештачка интелигенција, Вовед во науката за податоци,
Веб програмирање, Напредно програмирање. Each has a model solution and tests (checked on the code-runner); its
teachers edit it like any other task (and make its visualizations in the AI studio). "week" places it in the
subject's built-in plan (app/data/plans.py)."""


def t(code: str, out: str, hidden: bool = False) -> dict:
    return {"type": "code_sample", "test_code": code, "stdin": "", "expected_output": out, "is_hidden": hidden}


SUBJECT_TASKS = [
    # ============================================================ Вештачка интелигенција (Python)
    {
        "subject": "VI", "week": 3, "language": "python",
        "title": "BFS: најкраток пат низ лавиринт",
        "description": """Лавиринтот е листа од стрингови: `S` е почеток, `G` е цел, `#` е ѕид, `.` е слободно поле.
Се движиме **горе, долу, лево и десно** (не дијагонално).

Напишете функција `shortest_path(grid)` која со **пребарување по широчина (BFS)** враќа најмалиот број чекори од
`S` до `G`, или `-1` ако до целта не може да се стигне.

**Пример:**
```
shortest_path(["S.#",
               ".##",
               "..G"])   →  4
```
""",
        "translations": {"en": {"title": "BFS: the shortest path through a maze", "description": """The maze is a list of strings: `S` is the start, `G` the goal, `#` a wall, `.` a free cell.
We move **up, down, left and right** (not diagonally).

Write a function `shortest_path(grid)` that uses **breadth-first search (BFS)** to return the smallest number of steps
from `S` to `G`, or `-1` if the goal can't be reached.

**Example:**
```
shortest_path(["S.#",
               ".##",
               "..G"])   →  4
```
"""}},
        "starter_code": "from collections import deque\n\n\ndef shortest_path(grid):\n    # TODO: најди ги S и G, па BFS\n    pass\n",
        "model_solution": """from collections import deque


def shortest_path(grid):
    rows, cols = len(grid), len(grid[0])
    start = next((r, c) for r in range(rows) for c in range(cols) if grid[r][c] == "S")
    queue = deque([(start, 0)])
    seen = {start}
    while queue:
        (r, c), steps = queue.popleft()
        if grid[r][c] == "G":
            return steps
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] != "#" and (nr, nc) not in seen:
                seen.add((nr, nc))
                queue.append(((nr, nc), steps + 1))
    return -1
""",
        "tests": [
            t('print(shortest_path(["S.#", ".##", "..G"]))', "4\n"),
            t('print(shortest_path(["S#G"]))', "-1\n"),
            t('print(shortest_path(["SG"]))', "1\n"),
            t('print(shortest_path(["S....", "####.", "G....", ".####", "....."]))', "10\n", hidden=True),
        ],
    },
    {
        "subject": "VI", "week": 6, "language": "python",
        "title": "Minimax: игра со стапчиња",
        "description": """На маса има `n` стапчиња. Двајца играчи наизменично земаат **1, 2 или 3** стапчиња. Победува тој што ќе го
земе **последното**.

1. Напишете `minimax(n, maximizing)` што враќа `1` ако **првиот играч** (максимизаторот) победува при совршена игра
   на двајцата, а `-1` ако губи. `maximizing` кажува кој е на потег. Ако `n == 0`, играчот што е на потег веќе
   изгубил (противникот го зел последното стапче).
2. Напишете `best_move(n)` што враќа колку стапчиња треба да земе играчот на потег за да победи (најмалиот таков
   број), или `1` ако нема победнички потег.

**Пример:** `minimax(4, True)` → `-1`, `best_move(5)` → `1`.
""",
        "translations": {"en": {"title": "Minimax: a game with sticks", "description": """There are `n` sticks on the table. Two players take **1, 2 or 3** sticks in turn. Whoever takes the **last**
one wins.

1. Write `minimax(n, maximizing)` returning `1` if the **first player** (the maximizer) wins with perfect play by both,
   and `-1` if they lose. `maximizing` says whose turn it is. If `n == 0`, the player to move has already lost (the
   opponent took the last stick).
2. Write `best_move(n)` returning how many sticks the player to move should take to win (the smallest such number),
   or `1` if there is no winning move.

**Example:** `minimax(4, True)` → `-1`, `best_move(5)` → `1`.
"""}},
        "starter_code": "def minimax(n, maximizing):\n    # TODO\n    pass\n\n\ndef best_move(n):\n    # TODO\n    pass\n",
        "model_solution": """def minimax(n, maximizing):
    if n == 0:
        return -1 if maximizing else 1
    scores = [minimax(n - k, not maximizing) for k in (1, 2, 3) if k <= n]
    return max(scores) if maximizing else min(scores)


def best_move(n):
    for k in (1, 2, 3):
        if k <= n and minimax(n - k, False) == 1:
            return k
    return 1
""",
        "tests": [
            t("print(minimax(4, True), minimax(5, True))", "-1 1\n"),
            t("print(best_move(5), best_move(6), best_move(7))", "1 2 3\n"),
            t("print(best_move(8), minimax(1, True), minimax(1, False))", "1 1 -1\n"),
            t("print([minimax(n, True) for n in range(1, 13)])", "[1, 1, 1, -1, 1, 1, 1, -1, 1, 1, 1, -1]\n", hidden=True),
        ],
    },
    {
        "subject": "VI", "week": 10, "language": "python",
        "title": "k најблиски соседи",
        "description": """Податоците за учење се листа од парови `((x, y), класа)`.

Напишете `knn_predict(train, point, k)` што ја предвидува класата на `point` со **k најблиски соседи**:
- растојанието е **евклидско**;
- се земаат `k` најблиски примери (ако се на исто растојание, по редоследот во `train`);
- победува класата што се појавува **најчесто** меѓу нив; при нерешено — класата на **најблискиот** од
  нерешените.

**Пример:**
```
train = [((1, 1), "A"), ((1, 2), "A"), ((5, 5), "B"), ((6, 5), "B")]
knn_predict(train, (2, 1), 3)   →  "A"
```
""",
        "translations": {"en": {"title": "k nearest neighbours", "description": """The training data is a list of pairs `((x, y), label)`.

Write `knn_predict(train, point, k)` that predicts the label of `point` with **k nearest neighbours**:
- the distance is **Euclidean**;
- take the `k` nearest examples (equal distances in the order of `train`);
- the label that appears **most often** among them wins; on a tie, the label of the **nearest** of the tied ones.

**Example:**
```
train = [((1, 1), "A"), ((1, 2), "A"), ((5, 5), "B"), ((6, 5), "B")]
knn_predict(train, (2, 1), 3)   →  "A"
```
"""}},
        "starter_code": "import math\n\n\ndef knn_predict(train, point, k):\n    # TODO\n    pass\n",
        "model_solution": """import math


def knn_predict(train, point, k):
    near = sorted(train, key=lambda ex: math.dist(ex[0], point))[:k]
    counts = {}
    for _, label in near:
        counts[label] = counts.get(label, 0) + 1
    best = max(counts.values())
    for _, label in near:            # the nearest of the labels with the most votes
        if counts[label] == best:
            return label
""",
        "tests": [
            t('train = [((1, 1), "A"), ((1, 2), "A"), ((5, 5), "B"), ((6, 5), "B")]\nprint(knn_predict(train, (2, 1), 3))', "A\n"),
            t('train = [((1, 1), "A"), ((1, 2), "A"), ((5, 5), "B"), ((6, 5), "B")]\nprint(knn_predict(train, (5, 4), 1))', "B\n"),
            t('train = [((0, 0), "A"), ((3, 0), "B"), ((10, 0), "A"), ((4, 0), "B")]\nprint(knn_predict(train, (2, 0), 2))', "B\n"),
            t('train = [((0, 0), "X"), ((2, 0), "Y"), ((9, 9), "X"), ((9, 8), "Y")]\nprint(knn_predict(train, (1.5, 0), 4))', "Y\n", hidden=True),
        ],
    },
    # ============================================================ Вовед во науката за податоци (Python, SQL)
    {
        "subject": "F23L3W008", "week": 4, "language": "python",
        "title": "Чистење податоци: недостасувачки вредности",
        "description": """Мерењата се листа од броеви во која некои вредности недостасуваат (`None`).

Напишете `fill_missing(values)` што враќа **нова** листа во која секое `None` е заменето со **просекот на
постојните вредности**, заокружен на 2 децимали. Ако сите вредности недостасуваат, заменете ги со `0`.
Оригиналната листа не се менува.

**Пример:** `fill_missing([10, None, 20, None])` → `[10, 15.0, 20, 15.0]`
""",
        "translations": {"en": {"title": "Cleaning data: missing values", "description": """The measurements are a list of numbers where some values are missing (`None`).

Write `fill_missing(values)` returning a **new** list where every `None` is replaced by the **mean of the existing
values**, rounded to 2 decimals. If all values are missing, replace them with `0`. The original list is not changed.

**Example:** `fill_missing([10, None, 20, None])` → `[10, 15.0, 20, 15.0]`
"""}},
        "starter_code": "def fill_missing(values):\n    # TODO\n    pass\n",
        "model_solution": """def fill_missing(values):
    present = [v for v in values if v is not None]
    mean = round(sum(present) / len(present), 2) if present else 0
    return [mean if v is None else v for v in values]
""",
        "tests": [
            t("print(fill_missing([10, None, 20, None]))", "[10, 15.0, 20, 15.0]\n"),
            t("print(fill_missing([1, 2, None]))", "[1, 2, 1.5]\n"),
            t("print(fill_missing([None, None]))", "[0, 0]\n"),
            t("v = [3, None, 4, None, 4]\nprint(fill_missing(v))\nprint(v)", "[3, 3.67, 4, 3.67, 4]\n[3, None, 4, None, 4]\n", hidden=True),
        ],
    },
    {
        "subject": "F23L3W008", "week": 3, "language": "python",
        "title": "Дескриптивна статистика",
        "description": """Без надворешни библиотеки, напишете `describe(values)` што за непразна листа броеви враќа речник:

- `"mean"` — средна вредност,
- `"median"` — медијана (за парен број елементи: просек на двата средни),
- `"std"` — **популациска** стандардна девијација (делење со `n`),
- `"range"` — разлика меѓу најголемата и најмалата вредност.

Сите вредности заокружени на **2 децимали**.

**Пример:** `describe([2, 4, 4, 4, 5, 5, 7, 9])` → `{'mean': 5.0, 'median': 4.5, 'std': 2.0, 'range': 7}`
""",
        "translations": {"en": {"title": "Descriptive statistics", "description": """Without external libraries, write `describe(values)` that returns a dict for a non-empty list of numbers:

- `"mean"`, the average,
- `"median"` (for an even count: the average of the two middle values),
- `"std"`, the **population** standard deviation (divide by `n`),
- `"range"`, the largest minus the smallest value.

All values rounded to **2 decimals**.

**Example:** `describe([2, 4, 4, 4, 5, 5, 7, 9])` → `{'mean': 5.0, 'median': 4.5, 'std': 2.0, 'range': 7}`
"""}},
        "starter_code": "def describe(values):\n    # TODO\n    pass\n",
        "model_solution": """def describe(values):
    n = len(values)
    s = sorted(values)
    mean = sum(values) / n
    median = s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2
    std = (sum((v - mean) ** 2 for v in values) / n) ** 0.5
    return {"mean": round(mean, 2), "median": round(median, 2), "std": round(std, 2), "range": round(s[-1] - s[0], 2)}
""",
        "tests": [
            t("print(describe([2, 4, 4, 4, 5, 5, 7, 9]))", "{'mean': 5.0, 'median': 4.5, 'std': 2.0, 'range': 7}\n"),
            t("print(describe([3, 1, 2]))", "{'mean': 2.0, 'median': 2, 'std': 0.82, 'range': 2}\n"),
            t("print(describe([5]))", "{'mean': 5.0, 'median': 5, 'std': 0.0, 'range': 0}\n"),
            t("print(describe([1.5, 2.5, 10, -4]))", "{'mean': 2.5, 'median': 2.0, 'std': 4.99, 'range': 14}\n", hidden=True),
        ],
    },
    {
        "subject": "F23L3W008", "week": 3, "language": "sql",
        "title": "Продажба по регион (SQL)",
        "description": """Табелата `prodazba(region TEXT, proizvod TEXT, iznos INTEGER)` ги содржи продажбите.

Напишете прашање што за **секој регион** ги враќа **вкупниот износ** и **бројот на продажби**, само за регионите
со вкупен износ **поголем од 100**, подредени од најголемиот кон најмалиот вкупен износ.

Колони во резултатот: `region`, `vkupno`, `broj`.
""",
        "translations": {"en": {"title": "Sales per region (SQL)", "description": """The table `prodazba(region TEXT, proizvod TEXT, iznos INTEGER)` holds the sales.

Write a query that returns, for **each region**, the **total amount** and the **number of sales**, only for regions
whose total is **greater than 100**, ordered from the largest to the smallest total.

Result columns: `region`, `vkupno`, `broj`.
"""}},
        "starter_code": "SELECT\n  -- TODO\n;\n",
        "model_solution": """SELECT region, SUM(iznos) AS vkupno, COUNT(*) AS broj
FROM prodazba
GROUP BY region
HAVING SUM(iznos) > 100
ORDER BY vkupno DESC;
""",
        "tests": [
            t("""CREATE TABLE prodazba (region TEXT, proizvod TEXT, iznos INTEGER);
INSERT INTO prodazba VALUES ('Скопје', 'лаптоп', 120), ('Скопје', 'глушец', 20), ('Битола', 'монитор', 90),
  ('Охрид', 'лаптоп', 150), ('Битола', 'тастатура', 30), ('Штип', 'глушец', 15);
-- ordered""", "region | vkupno | broj\nОхрид | 150 | 1\nСкопје | 140 | 2\nБитола | 120 | 2\n"),
            t("""CREATE TABLE prodazba (region TEXT, proizvod TEXT, iznos INTEGER);
INSERT INTO prodazba VALUES ('А', 'x', 50), ('А', 'y', 50), ('Б', 'x', 101);
-- ordered""", "region | vkupno | broj\nБ | 101 | 1\n", hidden=True),
        ],
    },
    # ============================================================ Веб програмирање (Java, JavaScript, web)
    {
        "subject": "VP", "week": 9, "language": "java",
        "title": "Валидација на корисник (Java)",
        "description": """Пред да се зачува нов корисник, серверот ги проверува податоците. Напишете класа `UserValidator` со
статички метод `List<String> validate(String username, String email, int age)` што враќа **листа од пораки за
грешки** (празна листа ако сè е во ред), по овој редослед:

1. `"username: 3-20 characters"` — ако корисничкото име е `null` или нема 3 до 20 знаци;
2. `"email: invalid"` — ако е-поштата е `null` или не е од облик `нешто@нешто.нешто` (без празни места);
3. `"age: must be 16 or more"` — ако `age < 16`.

**Пример:** `validate("an", "ana@finki.mk", 15)` → `[username: 3-20 characters, age: must be 16 or more]`
""",
        "translations": {"en": {"title": "Validating a user (Java)", "description": """Before saving a new user, the server checks the data. Write a class `UserValidator` with a static method
`List<String> validate(String username, String email, int age)` that returns a **list of error messages** (an empty
list if everything is fine), in this order:

1. `"username: 3-20 characters"` if the username is `null` or not 3 to 20 characters long;
2. `"email: invalid"` if the e-mail is `null` or not of the form `something@something.something` (no spaces);
3. `"age: must be 16 or more"` if `age < 16`.

**Example:** `validate("an", "ana@finki.mk", 15)` → `[username: 3-20 characters, age: must be 16 or more]`
"""}},
        "starter_code": "import java.util.*;\n\npublic class UserValidator {\n    public static List<String> validate(String username, String email, int age) {\n        // TODO\n        return new ArrayList<>();\n    }\n}\n",
        "model_solution": """import java.util.*;

public class UserValidator {
    public static List<String> validate(String username, String email, int age) {
        List<String> errors = new ArrayList<>();
        if (username == null || username.length() < 3 || username.length() > 20) {
            errors.add("username: 3-20 characters");
        }
        if (email == null || !email.matches("[^@\\\\s]+@[^@\\\\s]+\\\\.[^@\\\\s]+")) {
            errors.add("email: invalid");
        }
        if (age < 16) {
            errors.add("age: must be 16 or more");
        }
        return errors;
    }
}
""",
        "tests": [
            t('System.out.println(UserValidator.validate("ana", "ana@finki.mk", 20));', "[]\n"),
            t('System.out.println(UserValidator.validate("an", "ana@finki.mk", 15));', "[username: 3-20 characters, age: must be 16 or more]\n"),
            t('System.out.println(UserValidator.validate("marko", "marko.finki.mk", 18));\nSystem.out.println(UserValidator.validate("marko", "m@ finki.mk", 18));', "[email: invalid]\n[email: invalid]\n"),
            t('System.out.println(UserValidator.validate(null, null, 3));\nSystem.out.println(UserValidator.validate("a".repeat(21), "x@y.z", 16));',
              "[username: 3-20 characters, email: invalid, age: must be 16 or more]\n[username: 3-20 characters]\n", hidden=True),
        ],
    },
    {
        "subject": "VP", "week": 11, "language": "javascript",
        "title": "JSON од API: преглед на нарачки (JavaScript)",
        "description": """API-то враќа нарачки како JSON текст: низа од објекти `{"id", "status", "total"}`.

Напишете функција `summarize(jsonText)` што го парсира текстот и враќа објект:
- `count` — број на нарачки,
- `revenue` — збир на `total` само за нарачките со статус `"paid"`,
- `byStatus` — објект: колку нарачки има со секој статус.

**Пример:**
```js
summarize('[{"id":1,"status":"paid","total":20},{"id":2,"status":"new","total":5}]')
// { count: 2, revenue: 20, byStatus: { paid: 1, new: 1 } }
```
""",
        "translations": {"en": {"title": "JSON from an API: an orders summary (JavaScript)", "description": """The API returns orders as JSON text: an array of objects `{"id", "status", "total"}`.

Write a function `summarize(jsonText)` that parses the text and returns an object:
- `count`, the number of orders,
- `revenue`, the sum of `total` only for orders with the status `"paid"`,
- `byStatus`, an object: how many orders there are with each status.

**Example:**
```js
summarize('[{"id":1,"status":"paid","total":20},{"id":2,"status":"new","total":5}]')
// { count: 2, revenue: 20, byStatus: { paid: 1, new: 1 } }
```
"""}},
        "starter_code": "function summarize(jsonText) {\n  // TODO: JSON.parse, па пресметај\n}\n",
        "model_solution": """function summarize(jsonText) {
  const orders = JSON.parse(jsonText);
  const byStatus = {};
  let revenue = 0;
  for (const o of orders) {
    byStatus[o.status] = (byStatus[o.status] || 0) + 1;
    if (o.status === "paid") revenue += o.total;
  }
  return { count: orders.length, revenue, byStatus };
}
""",
        "tests": [
            t("""console.log(JSON.stringify(summarize('[{"id":1,"status":"paid","total":20},{"id":2,"status":"new","total":5}]')));""",
              '{"count":2,"revenue":20,"byStatus":{"paid":1,"new":1}}\n'),
            t("""console.log(JSON.stringify(summarize('[]')));""", '{"count":0,"revenue":0,"byStatus":{}}\n'),
            t("""const s = summarize('[{"id":1,"status":"paid","total":10.5},{"id":2,"status":"paid","total":4.5},{"id":3,"status":"cancelled","total":99}]');
console.log(s.revenue, s.byStatus.paid, s.byStatus.cancelled);""", "15 2 1\n", hidden=True),
        ],
    },
    {
        "subject": "VP", "week": 11, "language": "web",
        "title": "Листа задачи со JavaScript (HTML/CSS/JS)",
        "description": """Направете мала апликација „Задачи“ во `index.html`, `style.css` и `script.js`.

- Поле `<input id="new-task">` и копче `<button id="add">Додај</button>`.
- Листа `<ul id="tasks">`: со клик на „Додај“ се додава `<li>` со текстот од полето, а полето се празни.
  Празен текст (или само празни места) **не** се додава.
- Клик на некоја `<li>` ја означува како завршена: ја добива/губи класата `done`.
- Бројач `<span id="left">` покажува колку задачи **не се** завршени.
- `.done` е прецртано (`text-decoration: line-through`).
""",
        "translations": {"en": {"title": "A to-do list with JavaScript (HTML/CSS/JS)", "description": """Make a small "Tasks" app in `index.html`, `style.css` and `script.js`.

- A field `<input id="new-task">` and a button `<button id="add">Add</button>`.
- A list `<ul id="tasks">`: clicking "Add" adds an `<li>` with the field's text and empties the field. Empty text
  (or only spaces) is **not** added.
- Clicking an `<li>` marks it done: it gets / loses the class `done`.
- A counter `<span id="left">` shows how many tasks are **not** done.
- `.done` is struck through (`text-decoration: line-through`).
"""}},
        "starter_code": """<!-- file: index.html -->
<!doctype html>
<html lang="mk">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Задачи</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>

  <script src="script.js"></script>
</body>
</html>
<!-- file: style.css -->
body { font-family: system-ui, sans-serif; }
<!-- file: script.js -->
""",
        "model_solution": """<!-- file: index.html -->
<!doctype html>
<html lang="mk">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Задачи</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main class="app">
    <h1>Задачи</h1>
    <div class="row">
      <input id="new-task" placeholder="Нова задача">
      <button id="add">Додај</button>
    </div>
    <ul id="tasks"></ul>
    <p>Преостанати: <span id="left">0</span></p>
  </main>
  <script src="script.js"></script>
</body>
</html>
<!-- file: style.css -->
body { font-family: system-ui, sans-serif; background: #EEF1F5; margin: 0; padding: 40px 16px; }
.app { max-width: 420px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 24px; }
.row { display: flex; gap: 8px; }
#new-task { flex: 1; padding: 8px 10px; border: 1px solid #C9D1DE; border-radius: 8px; }
#add { background: #2747C9; color: #fff; border: 0; border-radius: 8px; padding: 8px 14px; cursor: pointer; }
#tasks { list-style: none; padding: 0; }
#tasks li { padding: 8px 0; border-bottom: 1px solid #E5E9F0; cursor: pointer; }
.done { text-decoration: line-through; color: #8A93A6; }
<!-- file: script.js -->
const input = document.getElementById('new-task');
const list = document.getElementById('tasks');
const left = document.getElementById('left');

function update() {
  left.textContent = list.querySelectorAll('li:not(.done)').length;
}

document.getElementById('add').addEventListener('click', () => {
  const text = input.value.trim();
  if (!text) return;
  const li = document.createElement('li');
  li.textContent = text;
  li.addEventListener('click', () => { li.classList.toggle('done'); update(); });
  list.appendChild(li);
  input.value = '';
  update();
});

update();
""",
        "tests": [
            t("print(exists('#new-task'), exists('#add'), exists('#tasks'), text('#left'))", "true true true 0"),
            t("await type('#new-task', 'Купи леб'); await click('#add')\nprint(count('#tasks li'), text('#tasks li'), $('#new-task').value === '')",
              "1 Купи леб true"),
            t("await type('#new-task', '   '); await click('#add')\nprint(count('#tasks li'))", "0"),
            t("await type('#new-task', 'А'); await click('#add')\nawait type('#new-task', 'Б'); await click('#add')\nprint(text('#left'))\nawait click('#tasks li')\nprint(text('#left'), $('#tasks li').classList.contains('done'), css('#tasks li', 'text-decoration-line'))",
              "2\n1 true line-through"),
            t("await type('#new-task', 'А'); await click('#add')\nawait click('#tasks li'); await click('#tasks li')\nprint(text('#left'), $('#tasks li').classList.contains('done'))",
              "1 false", hidden=True),
        ],
    },
    # ============================================================ Напредно програмирање (Java)
    {
        "subject": "NP", "week": 4, "language": "java",
        "title": "Генерички пар и максимум (Java)",
        "description": """1. Напишете генеричка класа `Pair<A, B>` со:
   - конструктор `Pair(A first, B second)` и методи `getFirst()`, `getSecond()`;
   - `Pair<B, A> swap()` — нов пар со заменети елементи;
   - `toString()` што враќа `(first, second)`.
2. Напишете класа `Util` со генерички статички метод
   `static <T extends Comparable<T>> T max(List<T> items)` што го враќа најголемиот елемент, или `null` за празна листа.

**Пример:**
```java
new Pair<>("Ана", 10).swap()          // (10, Ана)
Util.max(List.of(3, 9, 2))             // 9
```
""",
        "translations": {"en": {"title": "A generic pair and maximum (Java)", "description": """1. Write a generic class `Pair<A, B>` with:
   - a constructor `Pair(A first, B second)` and methods `getFirst()`, `getSecond()`;
   - `Pair<B, A> swap()`, a new pair with the elements swapped;
   - `toString()` returning `(first, second)`.
2. Write a class `Util` with a generic static method
   `static <T extends Comparable<T>> T max(List<T> items)` returning the largest element, or `null` for an empty list.

**Example:**
```java
new Pair<>("Ana", 10).swap()          // (10, Ana)
Util.max(List.of(3, 9, 2))             // 9
```
"""}},
        "starter_code": "import java.util.*;\n\nclass Pair<A, B> {\n    // TODO\n}\n\nclass Util {\n    // TODO: max\n}\n",
        "model_solution": """import java.util.*;

class Pair<A, B> {
    private final A first;
    private final B second;

    public Pair(A first, B second) {
        this.first = first;
        this.second = second;
    }

    public A getFirst() { return first; }
    public B getSecond() { return second; }

    public Pair<B, A> swap() { return new Pair<>(second, first); }

    @Override
    public String toString() { return "(" + first + ", " + second + ")"; }
}

class Util {
    public static <T extends Comparable<T>> T max(List<T> items) {
        T best = null;
        for (T x : items) {
            if (best == null || x.compareTo(best) > 0) best = x;
        }
        return best;
    }
}
""",
        "tests": [
            t('Pair<String, Integer> p = new Pair<>("Ана", 10);\nSystem.out.println(p + " " + p.swap());', "(Ана, 10) (10, Ана)\n"),
            t('System.out.println(Util.max(List.of(3, 9, 2)) + " " + Util.max(List.of("круша", "дуња", "слива")));', "9 слива\n"),
            t('System.out.println(Util.max(new ArrayList<Integer>()));\nPair<Integer, Integer> q = new Pair<>(1, 2);\nSystem.out.println(q.swap().getFirst() + q.getFirst());', "null\n3\n", hidden=True),
        ],
    },
    {
        "subject": "NP", "week": 8, "language": "java",
        "title": "Streams: просек по смер (Java)",
        "description": """Дадена е класата `Student` (име, смер, просек):

```java
record Student(String name, String program, double average) {}
```

Напишете класа `Stats` со два статички методи што користат **Streams API**:
1. `Map<String, Double> averageByProgram(List<Student> students)` — просечниот просек за секој смер, во
   `TreeMap` (смеровите по азбучен ред), заокружен на 2 децимали;
2. `List<String> topNames(List<Student> students, int n)` — имињата на `n` студенти со највисок просек
   (при еднаков просек — по име, азбучно).

**Пример:** `averageByProgram(...)` → `{КНИ=8.5, СИИС=9.0}`
""",
        "translations": {"en": {"title": "Streams: average per programme (Java)", "description": """The class `Student` (name, programme, average) is given:

```java
record Student(String name, String program, double average) {}
```

Write a class `Stats` with two static methods using the **Streams API**:
1. `Map<String, Double> averageByProgram(List<Student> students)`, the mean average of each programme, in a `TreeMap`
   (programmes alphabetically), rounded to 2 decimals;
2. `List<String> topNames(List<Student> students, int n)`, the names of the `n` students with the highest average
   (equal averages: by name, alphabetically).

**Example:** `averageByProgram(...)` → `{КНИ=8.5, СИИС=9.0}`
"""}},
        "starter_code": "import java.util.*;\nimport java.util.stream.*;\n\nrecord Student(String name, String program, double average) {}\n\nclass Stats {\n    // TODO\n}\n",
        "model_solution": """import java.util.*;
import java.util.stream.*;

record Student(String name, String program, double average) {}

class Stats {
    public static Map<String, Double> averageByProgram(List<Student> students) {
        return students.stream().collect(Collectors.groupingBy(Student::program, TreeMap::new,
                Collectors.collectingAndThen(Collectors.averagingDouble(Student::average),
                        a -> Math.round(a * 100) / 100.0)));
    }

    public static List<String> topNames(List<Student> students, int n) {
        return students.stream()
                .sorted(Comparator.comparingDouble(Student::average).reversed().thenComparing(Student::name))
                .limit(n)
                .map(Student::name)
                .collect(Collectors.toList());
    }
}
""",
        "tests": [
            t('List<Student> s = List.of(new Student("Ана", "СИИС", 9.5), new Student("Марко", "КНИ", 8.0), new Student("Ива", "СИИС", 8.5), new Student("Петар", "КНИ", 9.0));\nSystem.out.println(Stats.averageByProgram(s));',
              "{КНИ=8.5, СИИС=9.0}\n"),
            t('List<Student> s = List.of(new Student("Ана", "СИИС", 9.5), new Student("Марко", "КНИ", 8.0), new Student("Ива", "СИИС", 8.5), new Student("Петар", "КНИ", 9.0));\nSystem.out.println(Stats.topNames(s, 2));',
              "[Ана, Петар]\n"),
            t('List<Student> s = List.of(new Student("Ема", "ПИТ", 7.333), new Student("Бојан", "ПИТ", 9.0), new Student("Алек", "ПИТ", 9.0));\nSystem.out.println(Stats.averageByProgram(s) + " " + Stats.topNames(s, 5));',
              "{ПИТ=8.44} [Алек, Бојан, Ема]\n", hidden=True),
        ],
    },
]

# The built-in tasks that existed before the plans, by title -> the week of their subject's plan (set only where a
# task has no week yet).
WEEK_OF = {
    "Reverse Array (C)": 8,
    "Hello World Function": 1, "Stack Implementation": 4, "Shape Hierarchy (OOP)": 9,
    "Use case дијаграм — студентски сервис": 2, "UML класен дијаграм — библиотека": 5,
    "Sequence дијаграм — најава": 7, "State дијаграм — нарачка": 8, "Activity дијаграм — банкомат": 9,
    "Компонентен дијаграм — онлајн продавница": 10, "Пакетен дијаграм — слоевита апликација": 10,
    "Deployment дијаграм — веб систем": 11,
    "Форма за регистрација (HTML/CSS)": 3, "Навигациско мени (HTML/CSS)": 6, "Ценовник со CSS Grid (HTML/CSS)": 7,
    "Profile Card (HTML/CSS)": 11,
    "ER дијаграм — база за факултет": 2, "Релациона шема — библиотека": 4,
    "Enrolments per Course (PostgreSQL)": 7, "Average Grade per Student (SQL)": 8,
    "Bank Account (Java)": 1,
    "Git: прво складиште и commit": 1, "Git: гранка за нова функционалност и merge": 2,
    "Git: решавање конфликт при merge": 2, "Bash: анализа на лог од веб-сервер": 3, "Bash: функција за health check": 3,
    "Dockerfile за Python веб-апликација": 5, "Повеќестепен Dockerfile за фронтенд": 5,
    "docker-compose: апликација и база": 6, "GitHub Actions: CI за Python проект": 7, "Git: таг за издание и revert": 9,
    "Terraform: S3 bucket со верзии": 10, "Terraform: EC2 инстанца со security group": 10,
    "Terraform: модул за мрежа и заеднички ознаки": 10, "Kubernetes: Deployment и Service": 11,
}
