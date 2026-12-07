/** "What does this print?" — one short question a day on the home page: a concept from the first years at FINKI,
 *  a few lines of code, three answers and why. (Every answer is checked by running the code.) */
export interface QuizItem {
  lang: string                       // programming language (colours the card)
  concept: { mk: string; en: string }
  code: string
  options: string[]
  answer: number                     // index in options
  why: { mk: string; en: string }
}

export const QUIZ: QuizItem[] = [
  {
    lang: 'c', concept: { mk: 'Јамка со празно тело', en: 'A loop with an empty body' },
    code: 'int i;\nfor (i = 0; i < 5; i += 2);\nprintf("%d", i);',
    options: ['4', '6', '024'], answer: 1,
    why: { mk: 'Точката-запирка по for е празно тело: јамката само го зголемува i (0, 2, 4, 6) и запира кога 6 < 5 не важи. printf се извршува еднаш, по јамката.',
      en: 'The semicolon after for is an empty body: the loop only raises i (0, 2, 4, 6) and stops when 6 < 5 is false. printf runs once, after the loop.' },
  },
  {
    lang: 'c', concept: { mk: 'Целобројно делење', en: 'Integer division' },
    code: 'int a = 7, b = 2;\nprintf("%d", a / b);',
    options: ['3', '3.5', '4'], answer: 0,
    why: { mk: 'Двата операнди се int, па делењето е целобројно: децималниот дел се отфрла (не се заокружува). За 3.5 треба (double) a / b.',
      en: 'Both operands are int, so the division is integer division: the fraction is dropped (not rounded). For 3.5 you need (double) a / b.' },
  },
  {
    lang: 'c', concept: { mk: 'Пост-инкремент', en: 'Post-increment' },
    code: 'int x = 5;\nint y = x++ + 1;\nprintf("%d %d", x, y);',
    options: ['6 7', '5 6', '6 6'], answer: 2,
    why: { mk: 'x++ ја враќа старата вредност (5), па y = 5 + 1 = 6; потоа x станува 6.',
      en: 'x++ gives the old value (5), so y = 5 + 1 = 6; after that x becomes 6.' },
  },
  {
    lang: 'c', concept: { mk: 'Стринг и \\0', en: 'Strings and \\0' },
    code: 'char s[] = "ALE";\nprintf("%zu", sizeof(s));',
    options: ['3', '4', '8'], answer: 1,
    why: { mk: 'Низата ги содржи трите букви и завршниот знак \\0, вкупно 4 бајти. strlen(s) би вратил 3.',
      en: 'The array holds the three letters and the terminating \\0: 4 bytes. strlen(s) would return 3.' },
  },
  {
    lang: 'c', concept: { mk: 'Рекурзија', en: 'Recursion' },
    code: 'int f(int n) {\n  return n == 0 ? 0 : n + f(n - 1);\n}\nprintf("%d", f(4));',
    options: ['10', '4', '24'], answer: 0,
    why: { mk: 'f(4) = 4 + f(3) = 4 + 3 + 2 + 1 + f(0) = 10. Основниот случај n == 0 ја запира рекурзијата.',
      en: 'f(4) = 4 + f(3) = 4 + 3 + 2 + 1 + f(0) = 10. The base case n == 0 stops the recursion.' },
  },
  {
    lang: 'c', concept: { mk: 'Логаритамска јамка', en: 'A logarithmic loop' },
    code: 'int n = 10, c = 0;\nwhile (n > 1) { n /= 2; c++; }\nprintf("%d", c);',
    options: ['5', '3', '4'], answer: 1,
    why: { mk: 'n оди 10 → 5 → 2 → 1: три преполовувања. Затоа ваквите јамки се O(log n).',
      en: 'n goes 10 → 5 → 2 → 1: three halvings. That is why such loops are O(log n).' },
  },
  {
    lang: 'python', concept: { mk: 'List comprehension', en: 'List comprehensions' },
    code: 'print([i * i for i in range(4)])',
    options: ['[1, 4, 9, 16]', '[0, 1, 2, 3]', '[0, 1, 4, 9]'], answer: 2,
    why: { mk: 'range(4) дава 0, 1, 2, 3 (без 4), а секој број се квадрира.',
      en: 'range(4) gives 0, 1, 2, 3 (without 4), and each number is squared.' },
  },
  {
    lang: 'python', concept: { mk: 'Референци кон листа', en: 'References to a list' },
    code: 'a = [1, 2]\nb = a\nb.append(3)\nprint(a)',
    options: ['[1, 2, 3]', '[1, 2]', '[3]'], answer: 0,
    why: { mk: 'b = a не копира: двете имиња покажуваат на истата листа. За копија: b = a.copy() или a[:].',
      en: 'b = a does not copy: both names point to the same list. To copy: b = a.copy() or a[:].' },
  },
  {
    lang: 'python', concept: { mk: 'Делење и остаток', en: 'Floor division and remainder' },
    code: 'print(7 // 2, 7 % 2, -7 // 2)',
    options: ['3 1 -3', '3 1 -4', '3.5 1 -3.5'], answer: 1,
    why: { mk: '// заокружува надолу (кон −∞), не кон нула: -7 // 2 е -4, бидејќи -3.5 надолу е -4.',
      en: '// rounds down (towards −∞), not towards zero: -7 // 2 is -4, since -3.5 rounded down is -4.' },
  },
  {
    lang: 'python', concept: { mk: 'Сечење стринг', en: 'String slicing' },
    code: 's = "programming"\nprint(s[3:7])',
    options: ['ogra', 'gramm', 'gram'], answer: 2,
    why: { mk: 's[3:7] ги зема индексите 3, 4, 5, 6 (крајот 7 не влегува): g, r, a, m.',
      en: 's[3:7] takes indexes 3, 4, 5, 6 (the end, 7, is left out): g, r, a, m.' },
  },
  {
    lang: 'python', concept: { mk: 'Променлив default аргумент', en: 'A mutable default argument' },
    code: 'def f(x, acc=[]):\n    acc.append(x)\n    return acc\n\nf(1)\nprint(f(2))',
    options: ['[2]', '[1, 2]', '[]'], answer: 1,
    why: { mk: 'Default вредноста се создава еднаш, кога се дефинира функцијата, па истата листа се дели меѓу повиците. Подобро: acc=None и нова листа во функцијата.',
      en: 'The default is created once, when the function is defined, so the same list is shared between calls. Better: acc=None and a new list inside.' },
  },
  {
    lang: 'cpp', concept: { mk: 'Range-based for', en: 'Range-based for' },
    code: 'int a[] = {3, 1, 4};\nint s = 0;\nfor (int x : a) s += x;\nstd::cout << s;',
    options: ['8', '314', '3'], answer: 0,
    why: { mk: 'for (int x : a) поминува низ секој елемент: 3 + 1 + 4 = 8.',
      en: 'for (int x : a) goes through every element: 3 + 1 + 4 = 8.' },
  },
  {
    lang: 'java', concept: { mk: 'Почетни вредности на низа', en: 'Default values of an array' },
    code: 'int[] a = new int[3];\nSystem.out.println(a[1]);',
    options: ['null', 'грешка', '0'], answer: 2,
    why: { mk: 'Во Java нова низа од int е полна со нули (објектите со null). Во C истото би било недефинирано.',
      en: 'In Java a new int array is filled with zeros (objects with null). In C the same would be undefined.' },
  },
  {
    lang: 'java', concept: { mk: 'Спојување со стринг', en: 'Concatenation with a string' },
    code: 'System.out.println(1 + 2 + "3" + 4 + 5);',
    options: ['15', '3345', '12345'], answer: 1,
    why: { mk: 'Се пресметува од лево: 1 + 2 = 3 (броеви), потоа + "3" дава стринг "33", а сè понатаму се додава како текст: "3345".',
      en: 'It is evaluated from the left: 1 + 2 = 3 (numbers), then + "3" makes the string "33", and the rest is appended as text: "3345".' },
  },
  {
    lang: 'sql', concept: { mk: 'COUNT и NULL', en: 'COUNT and NULL' },
    code: '-- t(x): 1, NULL, 3\nSELECT COUNT(x) FROM t;',
    options: ['3', '2', 'NULL'], answer: 1,
    why: { mk: 'COUNT(x) ги брои само редиците каде x не е NULL. COUNT(*) би вратил 3.',
      en: 'COUNT(x) counts only the rows where x is not NULL. COUNT(*) would return 3.' },
  },
]

/** Today's question (the same for everyone on a day), and the next ones on request. */
export function quizIndexFor(date = new Date()): number {
  const start = Date.UTC(date.getFullYear(), 0, 0)
  const day = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 86_400_000)
  return day % QUIZ.length
}
