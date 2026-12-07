/** Crop the middle square of a picture and shrink it to 256×256 JPEG in the browser (small upload, no EXIF). */
export async function squareJpeg(file: File, size = 256): Promise<Blob> {
  const img = await createImageBitmap(file)
  const side = Math.min(img.width, img.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  canvas.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size)
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('encode'))), 'image/jpeg', 0.88))
}

/** What the e-mail makes the account: students.finki.ukim.mk → student, finki.ukim.mk → teacher, else nothing. */
export function accountOf(email: string): 'student' | 'teacher' | null {
  const d = email.trim().toLowerCase().split('@')[1] ?? ''
  if (d === 'students.finki.ukim.mk') return 'student'
  if (d === 'finki.ukim.mk') return 'teacher'
  return null
}

/** Suggested teacher titles (any other may be typed). */
export const TITLES_MK = ['редовен професор', 'вонреден професор', 'доцент', 'асистент', 'лаборант', 'демонстратор']
export const TITLES_EN = ['Full professor', 'Associate professor', 'Assistant professor', 'Teaching assistant', 'Lab assistant', 'Demonstrator']
