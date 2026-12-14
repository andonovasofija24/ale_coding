"""Built-in tasks whose visualization comes ready (app/data/viz/<viz>.json, both languages): Алгоритми и податочни
структури, Вовед во науката за податоци, Интегрирани системи and Визуелно програмирање. The traces were made by
running the solution, so every value in them is exact; they show what the visualization prompt asks for in the
critical cases (an array with its sorted part, a hash table's buckets, a graph with its BFS queue, a model fitted
step by step on a plot, a request through the layers of an onion architecture, a GUI scene frame by frame).
A teacher edits these tasks like any other; after a change to the task or the test, its visualization is made again.
"""


def t(code: str, out: str, hidden: bool = False) -> dict:
    return {"type": "code_sample", "test_code": code, "stdin": "", "expected_output": out, "is_hidden": hidden}


APS, DS, IS, VIS = "APS", "F23L3W008", "F23L3S012", "F23L2S082"

VIZ_TASKS = [
    # ============================================================ Алгоритми и податочни структури (Java)
    {
        "subject": APS, "week": 7, "language": "java", "viz": "aps_insertion",
        "title": "Сортирање со вметнување (Java)",
        "description": """Напишете статички метод `insertionSort(int[] a)` во класата `Sorter` што ја сортира низата **во место**,
растечки, со **сортирање со вметнување**: секој следен елемент (клучот) се вметнува на своето место во веќе
сортираниот дел лево од него, така што поголемите елементи се поместуваат за едно место надесно.

Методот враќа колку **поместувања** направил (колку пати елемент е преместен надесно).

**Пример:** за `{5, 2, 4, 6, 1, 3}` низата станува `[1, 2, 3, 4, 5, 6]`, а методот враќа `9`.
""",
        "translations": {"en": {"title": "Insertion sort (Java)", "description": """Write a static method `insertionSort(int[] a)` in the class `Sorter` that sorts the array **in place**,
ascending, with **insertion sort**: each next element (the key) is inserted into its place in the already sorted
part on its left, the larger elements moving one place to the right.

The method returns how many **shifts** it made (how many times an element moved to the right).

**Example:** `{5, 2, 4, 6, 1, 3}` becomes `[1, 2, 3, 4, 5, 6]` and the method returns `9`.
"""}},
        "starter_code": "import java.util.*;\n\nclass Sorter {\n    static int insertionSort(int[] a) {\n        // TODO\n        return 0;\n    }\n}\n",
        "model_solution": """import java.util.*;

class Sorter {
    static int insertionSort(int[] a) {
        int shifts = 0;
        for (int i = 1; i < a.length; i++) {
            int key = a[i];
            int j = i - 1;
            while (j >= 0 && a[j] > key) {
                a[j + 1] = a[j];
                j--;
                shifts++;
            }
            a[j + 1] = key;
        }
        return shifts;
    }
}
""",
        "tests": [
            t("int[] a = {5, 2, 4, 6, 1, 3};\nint s = Sorter.insertionSort(a);\nSystem.out.println(Arrays.toString(a) + \" \" + s);",
              "[1, 2, 3, 4, 5, 6] 9\n"),
            t("int[] a = {1, 2, 3};\nSystem.out.println(Sorter.insertionSort(a) + \" \" + Arrays.toString(a));", "0 [1, 2, 3]\n"),
            t("int[] a = {3, 2, 1};\nSystem.out.println(Sorter.insertionSort(a) + \" \" + Arrays.toString(a));", "3 [1, 2, 3]\n"),
            t("int[] a = {};\nint[] b = {7, 7, 1};\nSystem.out.println(Sorter.insertionSort(a) + \" \" + Sorter.insertionSort(b) + \" \" + Arrays.toString(b));",
              "0 2 [1, 7, 7]\n", hidden=True),
        ],
    },
    {
        "subject": APS, "week": 8, "language": "java", "viz": "aps_hash",
        "title": "Хеш табела со одвојено поврзување (Java)",
        "description": """Напишете класа `HashTable` за цели броеви, со `m` кофички и **одвојено поврзување** (секоја кофичка е листа):

- `HashTable(int m)`;
- `int hash(int key)` — `key % m` (за негативни клучеви: `((key % m) + m) % m`);
- `boolean insert(int key)` — го додава клучот **на крајот** од листата на неговата кофичка; ако клучот веќе
  постои, не го додава и враќа `false`;
- `boolean contains(int key)`;
- `toString()` — секоја кофичка во посебен ред: `индекс: клучеви одделени со празно место` (празна кофичка: `индекс:`).

**Пример:** `m = 5`, вметнување на `12, 7, 22, 15, 7` → `2: 12 7 22` и `0: 15`, а последното `insert(7)` враќа `false`.
""",
        "translations": {"en": {"title": "Hash table with separate chaining (Java)", "description": """Write a class `HashTable` of integers with `m` buckets and **separate chaining** (each bucket is a list):

- `HashTable(int m)`;
- `int hash(int key)`: `key % m` (for negative keys: `((key % m) + m) % m`);
- `boolean insert(int key)` adds the key **at the end** of its bucket's list; if the key is already there, it is not
  added and the method returns `false`;
- `boolean contains(int key)`;
- `toString()`: each bucket on its own line: `index: keys separated by spaces` (an empty bucket: `index:`).

**Example:** `m = 5`, inserting `12, 7, 22, 15, 7` gives `2: 12 7 22` and `0: 15`, and the last `insert(7)` returns `false`.
"""}},
        "starter_code": "import java.util.*;\n\nclass HashTable {\n    // TODO\n}\n",
        "model_solution": """import java.util.*;

class HashTable {
    private final List<List<Integer>> buckets = new ArrayList<>();
    private final int m;

    HashTable(int m) {
        this.m = m;
        for (int i = 0; i < m; i++) buckets.add(new LinkedList<>());
    }

    int hash(int key) {
        return ((key % m) + m) % m;
    }

    boolean insert(int key) {
        List<Integer> b = buckets.get(hash(key));
        if (b.contains(key)) return false;
        b.add(key);
        return true;
    }

    boolean contains(int key) {
        return buckets.get(hash(key)).contains(key);
    }

    @Override
    public String toString() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < m; i++) {
            sb.append(i).append(":");
            for (int k : buckets.get(i)) sb.append(" ").append(k);
            sb.append("\\n");
        }
        return sb.toString();
    }
}
""",
        "tests": [
            t("HashTable h = new HashTable(5);\nfor (int k : new int[]{12, 7, 22, 15}) h.insert(k);\nSystem.out.println(h.insert(7) + \" \" + h.contains(22) + \" \" + h.contains(3));\nSystem.out.print(h);",
              "false true false\n0: 15\n1:\n2: 12 7 22\n3:\n4:\n"),
            t("HashTable h = new HashTable(3);\nSystem.out.println(h.hash(-4) + \" \" + h.insert(-4) + \" \" + h.contains(-4));", "2 true true\n"),
            t("HashTable h = new HashTable(4);\nfor (int k = 0; k < 10; k += 3) h.insert(k);\nSystem.out.print(h);", "0: 0\n1: 9\n2: 6\n3: 3\n", hidden=True),
        ],
    },
    {
        "subject": APS, "week": 12, "language": "java", "viz": "aps_bfs",
        "title": "BFS: најкратки патишта во граф (Java)",
        "description": """Неориентиран граф има `n` темиња означени `0 … n-1`. Напишете класа `Graph` со:

- `Graph(int n)`;
- `void addEdge(int u, int v)` — додава ребро меѓу `u` и `v` (соседите се чуваат по редот на додавање);
- `int[] bfs(int s)` — со **пребарување по широчина** го враќа бројот на ребра на најкраткиот пат од `s` до секое
  теме (`-1` ако темето е недостижно).

**Пример:** ребра `0-1, 0-2, 1-3, 2-3, 3-4` и `bfs(0)` → `[0, 1, 1, 2, 3, -1]` (кога `n = 6`).
""",
        "translations": {"en": {"title": "BFS: shortest paths in a graph (Java)", "description": """An undirected graph has `n` vertices labelled `0 … n-1`. Write a class `Graph` with:

- `Graph(int n)`;
- `void addEdge(int u, int v)` adds an edge between `u` and `v` (neighbours are kept in the order they were added);
- `int[] bfs(int s)` uses **breadth-first search** to return the number of edges on the shortest path from `s` to
  every vertex (`-1` if a vertex can't be reached).

**Example:** edges `0-1, 0-2, 1-3, 2-3, 3-4` and `bfs(0)` → `[0, 1, 1, 2, 3, -1]` (with `n = 6`).
"""}},
        "starter_code": "import java.util.*;\n\nclass Graph {\n    // TODO\n}\n",
        "model_solution": """import java.util.*;

class Graph {
    private final List<List<Integer>> adj = new ArrayList<>();

    Graph(int n) {
        for (int i = 0; i < n; i++) adj.add(new ArrayList<>());
    }

    void addEdge(int u, int v) {
        adj.get(u).add(v);
        adj.get(v).add(u);
    }

    int[] bfs(int s) {
        int[] dist = new int[adj.size()];
        Arrays.fill(dist, -1);
        Deque<Integer> queue = new ArrayDeque<>();
        dist[s] = 0;
        queue.add(s);
        while (!queue.isEmpty()) {
            int u = queue.poll();
            for (int v : adj.get(u)) {
                if (dist[v] == -1) {
                    dist[v] = dist[u] + 1;
                    queue.add(v);
                }
            }
        }
        return dist;
    }
}
""",
        "tests": [
            t("Graph g = new Graph(6);\nint[][] e = {{0, 1}, {0, 2}, {1, 3}, {2, 3}, {3, 4}};\nfor (int[] x : e) g.addEdge(x[0], x[1]);\nSystem.out.println(Arrays.toString(g.bfs(0)));",
              "[0, 1, 1, 2, 3, -1]\n"),
            t("Graph g = new Graph(3);\ng.addEdge(0, 1);\ng.addEdge(1, 2);\nSystem.out.println(Arrays.toString(g.bfs(2)));", "[2, 1, 0]\n"),
            t("Graph g = new Graph(5);\ng.addEdge(0, 4);\ng.addEdge(4, 3);\ng.addEdge(0, 3);\nSystem.out.println(Arrays.toString(g.bfs(3)));", "[1, -1, -1, 0, 1]\n", hidden=True),
        ],
    },
    # ============================================================ Вовед во науката за податоци (Python)
    {
        "subject": DS, "week": 5, "language": "python", "viz": "ds_gradient",
        "title": "Линеарна регресија со градиентно спуштање",
        "description": """Моделот е права `ŷ = w·x + b`. Напишете `fit(xs, ys, lr, epochs)` што ги учи `w` и `b` со **градиентно
спуштање** по средната квадратна грешка, почнувајќи од `w = 0`, `b = 0`. Во секоја епоха:

```
dw = (2/n) · Σ (ŷᵢ − yᵢ) · xᵢ
db = (2/n) · Σ (ŷᵢ − yᵢ)
w = w − lr · dw
b = b − lr · db
```

(двата градиенти се пресметуваат со старите `w` и `b`, па потоа се менуваат двата). Функцијата враќа `(w, b)`
заокружени на 2 децимали. Напишете и `mse(xs, ys, w, b)` — средната квадратна грешка, заокружена на 2 децимали.
""",
        "translations": {"en": {"title": "Linear regression with gradient descent", "description": """The model is a line `ŷ = w·x + b`. Write `fit(xs, ys, lr, epochs)` that learns `w` and `b` with **gradient
descent** on the mean squared error, starting from `w = 0`, `b = 0`. In each epoch:

```
dw = (2/n) · Σ (ŷᵢ − yᵢ) · xᵢ
db = (2/n) · Σ (ŷᵢ − yᵢ)
w = w − lr · dw
b = b − lr · db
```

(both gradients use the old `w` and `b`, then both change). The function returns `(w, b)` rounded to 2 decimals.
Also write `mse(xs, ys, w, b)`: the mean squared error, rounded to 2 decimals.
"""}},
        "starter_code": "def fit(xs, ys, lr, epochs):\n    # TODO\n    pass\n\n\ndef mse(xs, ys, w, b):\n    # TODO\n    pass\n",
        "model_solution": """def fit(xs, ys, lr, epochs):
    n = len(xs)
    w = b = 0.0
    for _ in range(epochs):
        errors = [w * x + b - y for x, y in zip(xs, ys)]
        dw = 2 / n * sum(e * x for e, x in zip(errors, xs))
        db = 2 / n * sum(errors)
        w, b = w - lr * dw, b - lr * db
    return round(w, 2), round(b, 2)


def mse(xs, ys, w, b):
    return round(sum((w * x + b - y) ** 2 for x, y in zip(xs, ys)) / len(xs), 2)
""",
        "tests": [
            t("xs, ys = [1, 2, 3, 4], [3, 5, 7, 9]\nw, b = fit(xs, ys, 0.05, 200)\nprint(w, b, mse(xs, ys, w, b))", "2.0 0.99 0.0\n"),
            t("print(fit([1, 2, 3], [2, 4, 6], 0.1, 1))", "(1.87, 0.8)\n"),
            t("print(mse([0, 1], [1, 3], 0, 0), mse([1, 2], [2, 4], 2, 0))", "5.0 0.0\n"),
            t("print(fit([0, 1, 2], [1, 1, 1], 0.1, 300))", "(0.0, 1.0)\n", hidden=True),
        ],
    },
    # ============================================================ Интегрирани системи (C#)
    {
        "subject": IS, "week": 3, "language": "csharp", "viz": "is_onion",
        "title": "Нарачка низ слоевите на онион архитектура (C#)",
        "description": """Во онион архитектурата контролерот не зборува директно со податоците: барањето оди
**Controller → Service → Repository**. Напишете:

- `class Product { public int Id; public string Name; public int Price; }` (цена во денари) со конструктор
  `Product(int id, string name, int price)`;
- `interface IProductRepository { Product GetById(int id); }` и `class InMemoryProductRepository : IProductRepository`
  со `void Add(Product p)`;
- `class OrderService` со конструктор `OrderService(IProductRepository repo)` и метод
  `int PlaceOrder(Dictionary<int, int> items)` (ид на производ → количина) што го враќа **вкупниот износ**:
  збир од цена × количина, со **10% попуст** (целобројно: `total - total / 10`) кога збирот е барем 1000;
- `class OrdersController` со конструктор `OrdersController(OrderService service)` и метод
  `string Create(Dictionary<int, int> items)` што враќа `"Нарачка: <износ> ден."`, или `"Грешка: празна нарачка"`
  за празна нарачка (без да го повика сервисот).
""",
        "translations": {"en": {"title": "An order through the layers of an onion architecture (C#)", "description": """In an onion architecture the controller does not talk to the data directly: the request goes
**Controller → Service → Repository**. Write:

- `class Product { public int Id; public string Name; public int Price; }` (price in denars) with a constructor
  `Product(int id, string name, int price)`;
- `interface IProductRepository { Product GetById(int id); }` and `class InMemoryProductRepository : IProductRepository`
  with `void Add(Product p)`;
- `class OrderService` with a constructor `OrderService(IProductRepository repo)` and a method
  `int PlaceOrder(Dictionary<int, int> items)` (product id → quantity) returning the **total**: the sum of price ×
  quantity, with a **10% discount** (in integers: `total - total / 10`) when the sum is at least 1000;
- `class OrdersController` with a constructor `OrdersController(OrderService service)` and a method
  `string Create(Dictionary<int, int> items)` returning `"Нарачка: <total> ден."`, or `"Грешка: празна нарачка"`
  for an empty order (without calling the service).
"""}},
        "starter_code": "using System;\nusing System.Collections.Generic;\n\n// TODO: Product, IProductRepository, InMemoryProductRepository, OrderService, OrdersController\n",
        "model_solution": """using System;
using System.Collections.Generic;

public class Product
{
    public int Id;
    public string Name;
    public int Price;

    public Product(int id, string name, int price)
    {
        Id = id;
        Name = name;
        Price = price;
    }
}

public interface IProductRepository
{
    Product GetById(int id);
}

public class InMemoryProductRepository : IProductRepository
{
    private readonly Dictionary<int, Product> products = new Dictionary<int, Product>();

    public void Add(Product p)
    {
        products[p.Id] = p;
    }

    public Product GetById(int id)
    {
        return products[id];
    }
}

public class OrderService
{
    private readonly IProductRepository repo;

    public OrderService(IProductRepository repo)
    {
        this.repo = repo;
    }

    public int PlaceOrder(Dictionary<int, int> items)
    {
        int total = 0;
        foreach (var item in items)
        {
            Product p = repo.GetById(item.Key);
            total += p.Price * item.Value;
        }
        if (total >= 1000)
        {
            total -= total / 10;
        }
        return total;
    }
}

public class OrdersController
{
    private readonly OrderService service;

    public OrdersController(OrderService service)
    {
        this.service = service;
    }

    public string Create(Dictionary<int, int> items)
    {
        if (items.Count == 0)
        {
            return "Грешка: празна нарачка";
        }
        return "Нарачка: " + service.PlaceOrder(items) + " ден.";
    }
}
""",
        "tests": [
            t("var repo = new InMemoryProductRepository();\nrepo.Add(new Product(1, \"Тастатура\", 600));\nrepo.Add(new Product(2, \"Глушец\", 250));\nvar controller = new OrdersController(new OrderService(repo));\nConsole.WriteLine(controller.Create(new Dictionary<int, int> { { 1, 1 }, { 2, 2 } }));",
              "Нарачка: 990 ден.\n"),
            t("var repo = new InMemoryProductRepository();\nrepo.Add(new Product(1, \"Тастатура\", 600));\nvar controller = new OrdersController(new OrderService(repo));\nConsole.WriteLine(controller.Create(new Dictionary<int, int> { { 1, 2 } }));\nConsole.WriteLine(controller.Create(new Dictionary<int, int>()));",
              "Нарачка: 1080 ден.\nГрешка: празна нарачка\n"),
            t("var repo = new InMemoryProductRepository();\nrepo.Add(new Product(3, \"Кабел\", 333));\nConsole.WriteLine(new OrderService(repo).PlaceOrder(new Dictionary<int, int> { { 3, 3 } }));",
              "999\n", hidden=True),
        ],
    },
    # ============================================================ Визуелно програмирање (C#)
    {
        "subject": VIS, "week": 8, "language": "csharp", "viz": "vis_ball",
        "title": "Топче што отскокнува (C#)",
        "description": """Во апликација со `Timer`, на секое отчукување топчето се поместува и отскокнува од рабовите на
формата. Напишете класа `Ball` (без самото цртање):

- полиња `public int X, Y, DX, DY, R` (центар, брзина по оските, радиус) и конструктор `Ball(int x, int y, int dx, int dy, int r)`;
- `void Move(int width, int height)` — едно отчукување: прво `X += DX`, `Y += DY`; потоа, ако топчето излегло
  лево (`X - R < 0`) или десно (`X + R > width`), се враќа точно до работ (`X = R` или `X = width - R`) и `DX`
  го менува знакот; истото за горе и долу со `Y`, `DY` и `height`;
- `override string ToString()` → `"(X, Y)"`.

Координатите се како на формата: `Y` расте надолу.
""",
        "translations": {"en": {"title": "A bouncing ball (C#)", "description": """In an app with a `Timer`, on each tick the ball moves and bounces off the edges of the form. Write a class
`Ball` (without the drawing itself):

- fields `public int X, Y, DX, DY, R` (centre, velocity on the axes, radius) and a constructor `Ball(int x, int y, int dx, int dy, int r)`;
- `void Move(int width, int height)`, one tick: first `X += DX`, `Y += DY`; then, if the ball went out on the left
  (`X - R < 0`) or the right (`X + R > width`), it is put back exactly at the edge (`X = R` or `X = width - R`) and
  `DX` changes sign; the same for the top and bottom with `Y`, `DY` and `height`;
- `override string ToString()` → `"(X, Y)"`.

Coordinates are those of the form: `Y` grows downward.
"""}},
        "starter_code": "using System;\n\npublic class Ball\n{\n    // TODO\n}\n",
        "model_solution": """using System;

public class Ball
{
    public int X, Y, DX, DY, R;

    public Ball(int x, int y, int dx, int dy, int r)
    {
        X = x; Y = y; DX = dx; DY = dy; R = r;
    }

    public void Move(int width, int height)
    {
        X += DX;
        Y += DY;
        if (X - R < 0) { X = R; DX = -DX; }
        else if (X + R > width) { X = width - R; DX = -DX; }
        if (Y - R < 0) { Y = R; DY = -DY; }
        else if (Y + R > height) { Y = height - R; DY = -DY; }
    }

    public override string ToString()
    {
        return "(" + X + ", " + Y + ")";
    }
}
""",
        "tests": [
            t("var b = new Ball(30, 20, 8, 6, 5);\nfor (int t = 0; t < 5; t++)\n{\n    b.Move(60, 40);\n    Console.Write(b + \" \");\n}\nConsole.WriteLine(b.DX + \" \" + b.DY);",
              "(38, 26) (46, 32) (54, 35) (55, 29) (47, 23) -8 -6\n"),
            t("var b = new Ball(5, 5, -3, -3, 4);\nb.Move(100, 100);\nConsole.WriteLine(b + \" \" + b.DX + \" \" + b.DY);", "(4, 4) 3 3\n"),
            t("var b = new Ball(50, 50, 0, 0, 10);\nb.Move(100, 100);\nConsole.WriteLine(b);", "(50, 50)\n", hidden=True),
        ],
    },
]
