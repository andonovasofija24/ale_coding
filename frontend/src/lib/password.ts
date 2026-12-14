/** Strong passwords — the same rules as the server (backend/app/core/passwords.py), shown live while typing, and a
 *  generator. The admin's password comes from .env and isn't checked. */
export const MIN_LENGTH = 12

export type Problem = 'length' | 'lower' | 'upper' | 'digit' | 'symbol' | 'personal' | 'common'
export const RULES: Problem[] = ['length', 'lower', 'upper', 'digit', 'symbol', 'personal', 'common']

const COMMON = new Set([
  'password', 'passw0rd', 'pass', 'qwerty', 'qwertz', 'azerty', 'asdf', 'asdfgh', 'zxcvbn', 'abc', 'abcd', 'abcdef',
  'admin', 'administrator', 'root', 'user', 'guest', 'test', 'demo', 'login', 'welcome', 'letmein', 'changeme',
  'iloveyou', 'love', 'monkey', 'dragon', 'sunshine', 'princess', 'football', 'baseball', 'soccer', 'master',
  'shadow', 'superman', 'batman', 'trustno', 'hello', 'freedom', 'whatever', 'starwars', 'secret', 'default',
  'finki', 'ukim', 'student', 'students', 'profesor', 'professor', 'skopje', 'makedonija', 'macedonia', 'lozinka',
  'fakultet', 'ale', 'google', 'github', 'microsoft', 'apple', 'samsung', 'facebook', 'instagram',
])

export function problems(password: string, email = '', name = ''): Problem[] {
  const p = password || ''
  const out: Problem[] = []
  if (p.length < MIN_LENGTH) out.push('length')
  if (!/[a-zа-шѓѕјљњќџ]/.test(p)) out.push('lower')
  if (!/[A-ZА-ШЃЅЈЉЊЌЏ]/.test(p)) out.push('upper')
  if (!/\d/.test(p)) out.push('digit')
  if (!/[^\w\s]|_/.test(p)) out.push('symbol')
  const low = p.toLowerCase()
  const local = email.includes('@') ? email.split('@')[0].toLowerCase() : ''
  const personal = [local, ...local.split(/[.\-_+]+/), ...name.split(/[\s.\-_]+/).map((w) => w.toLowerCase())]
    .filter((w) => w.length >= 3)
  if (personal.some((w) => low.includes(w))) out.push('personal')
  const core = low.replace(/[\d\W_]+/g, '')
  const common = COMMON.has(core) || [...COMMON].some((w) => w.length >= 5 && core.startsWith(w) && core.length - w.length <= 2)
  if (common || /(.)\1{3,}/.test(p) || /(0123|1234|2345|3456|4567|5678|6789|abcd|qwer)/.test(low)) out.push('common')
  return out
}

/** 0..4 for the meter: how many of the rules hold, scaled, and only "4" when all of them do. */
export function score(password: string, email = '', name = ''): number {
  if (!password) return 0
  const bad = problems(password, email, name).length
  if (bad === 0) return password.length >= 16 ? 4 : 3
  return bad >= 4 ? 0 : bad >= 2 ? 1 : 2
}

/** A random strong password (crypto): 16 characters with every kind, no look-alikes (0/O, 1/l/I). */
export function generate(length = 16): string {
  const sets = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!#$%&*+-.=?@_~']
  const all = sets.join('')
  const pick = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length]
  for (;;) {
    const chars = [...sets.map(pick), ...Array.from({ length: length - sets.length }, () => pick(all))]
    for (let i = chars.length - 1; i > 0; i--) {   // shuffle
      const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]]
    }
    const p = chars.join('')
    if (problems(p).length === 0) return p
  }
}
