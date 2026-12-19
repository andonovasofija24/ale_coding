/**
 * Automatic indentation in the code editor, for every task language.
 *
 * Monaco keeps the indentation of the line above and indents after an open bracket. What it does not know
 * by itself is each language's own habits, so they are added here as "on Enter" rules:
 *   - C, C++, Java, C#, Kotlin, Dart/Flutter, JS/TS, PHP: after `{`, `(` or `[` one level in, a closing bracket
 *     one level out; `if (…)` / `for (…)` / `while (…)` / `else` without braces indent only the next statement:
 *     after its `;` the indentation goes back; `case …:` / `default:` indent their statements.
 *   - Python: after `:` one level in; after `return`, `pass`, `break`, `continue`, `raise` one level out;
 *     typing `else:` / `elif` / `except` / `finally` moves the line back under its `if` / `try`.
 *   - YAML: after `key:` with no value (or `- key:`), `|` and `>` one level in.
 *   - Bash / Git: after `then`, `do`, `else`, `{`, `case … in` in; `fi`, `done`, `esac`, `}` out; `;;` ends a case.
 *   - Dockerfile: a line ending with `\` continues indented; the line that ends the command goes back.
 *   - Terraform (HCL), CSS, JSON: blocks in braces and lists in brackets.
 *   - SQL / PostgreSQL: inside brackets, and the body of BEGIN … END / CASE … END.
 *   - HTML: Monaco's own tag rules (between <div> and </div> one level in) stay; inline CSS/JS as above.
 *   - Lisp: an open bracket at the end of a line; Prolog: the body after `:-`, back after the clause's `.`.
 * Rules are registered after Monaco's own language setup, so they win field by field (brackets, comments and
 * auto-closing pairs stay Monaco's).
 */
import type { BeforeMount } from '@monaco-editor/react'

type Monaco = Parameters<BeforeMount>[0]

/** Spaces per level: Dart/Flutter, YAML, HTML/CSS and Lisp use two by convention, the rest four. */
export function indentSize(monacoLang: string): number {
  return ['dart', 'yaml', 'html', 'css', 'scss', 'json', 'scheme', 'hcl'].includes(monacoLang) ? 2 : 4
}

const BLOCK_COMMENT_RULES = (M: Monaco) => [
  // /** … */ and /* … */: the next line continues the comment with " * "
  { beforeText: /^\s*\/\*\*(?!\/)([^*]|\*(?!\/))*$/, afterText: /^\s*\*\/$/,
    action: { indentAction: M.languages.IndentAction.IndentOutdent, appendText: ' * ' } },
  { beforeText: /^\s*\/\*\*?(?!\/)([^*]|\*(?!\/))*$/, action: { indentAction: M.languages.IndentAction.None, appendText: ' * ' } },
  { beforeText: /^(\t|( {2})+| )\*( ([^*]|\*(?!\/))*)?$/, previousLineText: /^\s*(\/\*\*?|\*)/,
    action: { indentAction: M.languages.IndentAction.None, appendText: '* ' } },
  { beforeText: /^(\t|( {2})+| )\*\/\s*$/, action: { indentAction: M.languages.IndentAction.None, removeText: 1 } },
]

/** C-like languages: braces, brackets, braceless if/for/while/else, switch cases. */
function cLike(M: Monaco) {
  const I = M.languages.IndentAction
  const braceless = /^\s*((}\s*)?else\s+if\s*\(.*\)|if\s*\(.*\)|for\s*\(.*\)|foreach\s*\(.*\)|while\s*\(.*\)|(}\s*)?else|do)\s*$/
  return {
    indentationRules: {
      // a line that opens a block or a bracket that it doesn't close
      increaseIndentPattern: /^((?!\/\/).)*(\{[^}"'`]*|\([^)"'`]*|\[[^\]"'`]*)$/,
      // a line that starts by closing one
      decreaseIndentPattern: /^\s*[}\])]/,
      // `case x:` / `default:` under a switch
      indentNextLinePattern: braceless,
      unIndentedLinePattern: /^(\t|[ ])*[ ]\*[^/]*\*\/\s*$|^(\t|[ ])*[ ]\*\/\s*$|^(\t|[ ])*[ ]\*([ ]([^*]|\*(?!\/))*)?$/,
    },
    onEnterRules: [
      ...BLOCK_COMMENT_RULES(M),
      // {|}  (|)  [|]  → the cursor one level in, the closing bracket on its own line
      { beforeText: /[{([]\s*$/, afterText: /^\s*[})\]]/, action: { indentAction: I.IndentOutdent } },
      // if (x)  /  for (…)  /  while (…)  /  else  without a brace → only the next statement is indented
      { beforeText: braceless, action: { indentAction: I.Indent } },
      // that statement ends with ; → back to the level of the if / for / while
      { beforeText: /^\s+[^\s{}].*;\s*(\/\/.*)?$/, previousLineText: braceless, action: { indentAction: I.Outdent } },
      // case 1:  /  default:  → its statements one level in
      { beforeText: /^\s*(case\s+.+|default)\s*:\s*(\/\/.*)?$/, action: { indentAction: I.Indent } },
      // break; ends a case → the next case goes back under the switch
      { beforeText: /^\s+break;\s*(\/\/.*)?$/, action: { indentAction: I.Outdent } },
      // a line ending with an open bracket → one level in
      { beforeText: /[{([]\s*(\/\/.*)?$/, action: { indentAction: I.Indent } },
    ],
  }
}

function python(M: Monaco) {
  const I = M.languages.IndentAction
  return {
    indentationRules: {
      increaseIndentPattern: /^\s*(class|def|async\s+def|elif|else|except|finally|for|async\s+for|if|try|while|with|async\s+with|match|case)\b.*:\s*(#.*)?$|[([{]\s*$/,
      decreaseIndentPattern: /^\s*(elif|else|except|finally)\b.*:\s*(#.*)?$|^\s*[)\]}]/,
    },
    onEnterRules: [
      // ():  []:  {}  with the cursor in between
      { beforeText: /[([{]\s*$/, afterText: /^\s*[)\]}]/, action: { indentAction: I.IndentOutdent } },
      // any line ending with ":" (outside a comment) opens a block
      { beforeText: /^[^#]*:\s*(#.*)?$/, action: { indentAction: I.Indent } },
      // an open bracket at the end continues the expression one level in
      { beforeText: /[([{]\s*(#.*)?$/, action: { indentAction: I.Indent } },
      // after return / pass / break / continue / raise the block is over
      { beforeText: /^\s+(return\b.*|pass|break|continue|raise\b.*)\s*(#.*)?$/, action: { indentAction: I.Outdent } },
    ],
  }
}

function yaml(M: Monaco) {
  const I = M.languages.IndentAction
  return {
    indentationRules: {
      increaseIndentPattern: /^\s*(-\s+)?[^#\s][^#]*:\s*(#.*)?$|[|>][-+]?\s*$/,
      decreaseIndentPattern: /^\s*[\]}]\s*$/,
    },
    onEnterRules: [
      // key:        - key:       script: |       → one level in
      { beforeText: /^\s*(-\s+)?[^#\s][^#]*:\s*(#.*)?$/, action: { indentAction: I.Indent } },
      { beforeText: /:\s*[|>][-+]?\s*$/, action: { indentAction: I.Indent } },
      // - item  → the next line continues the same list item's keys: keep the "- " column + 2
      { beforeText: /^\s*-\s+[^:]+:\s*\S.*$/, action: { indentAction: I.None, appendText: '  ' } },
    ],
  }
}

function shell(M: Monaco) {
  const I = M.languages.IndentAction
  const opens = /(\bthen|\bdo|\belse|\{|\bin)\s*(#.*)?$/
  return {
    indentationRules: {
      increaseIndentPattern: /(\bthen|\bdo|\belse|\{|\bcase\b.*\bin|\)\s*)\s*$/,
      decreaseIndentPattern: /^\s*(fi|done|esac|else|elif|\})\b/,
    },
    onEnterRules: [
      { beforeText: /\{\s*$/, afterText: /^\s*\}/, action: { indentAction: I.IndentOutdent } },
      { beforeText: opens, action: { indentAction: I.Indent } },
      // a case pattern:  start)
      { beforeText: /^\s*[^()#]+\)\s*$/, action: { indentAction: I.Indent } },
      // ;; ends the pattern
      { beforeText: /;;\s*$/, action: { indentAction: I.Outdent } },
      ...continuation(M),
    ],
  }
}

/** a command that continues on the next line with "\" (shell, Dockerfile) */
function continuation(M: Monaco) {
  const I = M.languages.IndentAction
  return [
    { beforeText: /\\\s*$/, previousLineText: /\\\s*$/, action: { indentAction: I.None } },
    { beforeText: /\\\s*$/, action: { indentAction: I.Indent } },
    { beforeText: /^\s+.*[^\\\s]\s*$/, previousLineText: /\\\s*$/, action: { indentAction: I.Outdent } },
  ]
}

function dockerfile(M: Monaco) {
  return { onEnterRules: continuation(M), indentationRules: { increaseIndentPattern: /\\\s*$/, decreaseIndentPattern: /^\s*(FROM|RUN|COPY|ADD|CMD|ENTRYPOINT|ENV|ARG|WORKDIR|USER|EXPOSE|LABEL|HEALTHCHECK)\b/i } }
}

function sql(M: Monaco) {
  const I = M.languages.IndentAction
  return {
    indentationRules: {
      increaseIndentPattern: /(\(|\bBEGIN|\bCASE|\bLOOP|\bTHEN|\bELSE|\bDECLARE)\s*$/i,
      decreaseIndentPattern: /^\s*(\)|END\b|ELSE\b|ELSIF\b|WHEN\b(?!.*\bTHEN\b.*\S))/i,
    },
    onEnterRules: [
      { beforeText: /\(\s*$/, afterText: /^\s*\)/, action: { indentAction: I.IndentOutdent } },
      { beforeText: /(\(|\bBEGIN|\bCASE|\bLOOP|\bTHEN|\bELSE|\bDECLARE|\bAS\s+\$\$)\s*$/i, action: { indentAction: I.Indent } },
    ],
  }
}

function braces(M: Monaco) {
  const I = M.languages.IndentAction
  return {
    indentationRules: { increaseIndentPattern: /[{[(]\s*$/, decreaseIndentPattern: /^\s*[}\])]/ },
    onEnterRules: [
      ...BLOCK_COMMENT_RULES(M),
      { beforeText: /[{[(]\s*$/, afterText: /^\s*[}\])]/, action: { indentAction: I.IndentOutdent } },
      { beforeText: /[{[(]\s*$/, action: { indentAction: I.Indent } },
    ],
  }
}

function lisp(M: Monaco) {
  const I = M.languages.IndentAction
  return {
    // more "(" than ")" on the line → the form goes on, one level in
    onEnterRules: [
      { beforeText: /^[^;]*\([^()]*$/, action: { indentAction: I.Indent } },
      { beforeText: /^\s*\(\s*(defun|defmacro|let\*?|lambda|cond|when|unless|dolist|dotimes|loop|if|define)\b[^()]*(\([^()]*\))*[^()]*$/i,
        action: { indentAction: I.Indent } },
    ],
  }
}

/** Prolog and assembly have no Monaco language (plain text): clause bodies and labels. */
function plain(M: Monaco) {
  const I = M.languages.IndentAction
  return {
    onEnterRules: [
      // Prolog: head :-   → the body one level in; the clause's final "." → back to the left edge
      { beforeText: /:-\s*$/, action: { indentAction: I.Indent } },
      { beforeText: /^\s+.*[^.]\.\s*(%.*)?$/, action: { indentAction: I.Outdent } },
      // assembly: a label on its own line → the instructions under it one level in
      { beforeText: /^[A-Za-z_.$][\w.$]*:\s*(;.*)?$/, action: { indentAction: I.Indent } },
      { beforeText: /[{([]\s*$/, action: { indentAction: I.Indent } },
    ],
  }
}

const RULES: Record<string, (M: Monaco) => object> = {
  c: cLike, cpp: cLike, java: cLike, csharp: cLike, kotlin: cLike, dart: cLike, javascript: cLike, typescript: cLike, php: cLike,
  python, yaml, shell, dockerfile, sql, pgsql: sql, mysql: sql,
  hcl: braces, css: braces, scss: braces, less: braces, json: braces,
  scheme: lisp, plaintext: plain,
}

let installed = false

/** Register the rules once; call from the editor's beforeMount. */
export function installAutoIndent(monaco: Monaco) {
  if (installed) return
  installed = true
  const apply = (id: string) => {
    const make = RULES[id]
    if (make) monaco.languages.setLanguageConfiguration(id, make(monaco) as any)
  }
  for (const id of Object.keys(RULES)) {
    apply(id)
    // Monaco loads a language's own configuration the first time it is used, after which ours is set again
    monaco.languages.onLanguage(id, () => { for (const ms of [0, 200, 1000]) setTimeout(() => apply(id), ms) })
  }
}

/** Editor options that make the rules work while typing (re-indent on `}`, `else:`, paste). */
export const AUTO_INDENT_OPTIONS = {
  autoIndent: 'full' as const,
  formatOnPaste: false,
  detectIndentation: false,
  insertSpaces: true,
}
