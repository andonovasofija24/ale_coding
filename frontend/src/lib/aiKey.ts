/** Which AI key a teacher's requests use: their own (saved in the profile) or the platform's. Kept per account in
 *  this browser; the API client sends `X-AI-Key: platform` when the platform's key is chosen. Without a choice the
 *  own key is used if there is one (and the platform's otherwise). */
export type KeyChoice = 'own' | 'platform'

const name = (uid?: string) => `ale_ai_key_pref:${uid ?? ''}`

function currentUserId(): string | undefined {
  try { return JSON.parse(localStorage.getItem('ale_user') || 'null')?.id } catch { return undefined }
}

export function getKeyChoice(uid = currentUserId()): KeyChoice {
  try { return localStorage.getItem(name(uid)) === 'platform' ? 'platform' : 'own' } catch { return 'own' }
}

export function setKeyChoice(choice: KeyChoice, uid = currentUserId()) {
  try { localStorage.setItem(name(uid), choice) } catch { /* private mode: the default stays */ }
  window.dispatchEvent(new Event('ale-key-choice'))
}
