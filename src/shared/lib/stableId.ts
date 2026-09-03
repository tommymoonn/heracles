export function createStableId(
  randomUuid: () => string = () => globalThis.crypto.randomUUID(),
) {
  const id = randomUuid().trim()
  if (!id) {
    throw new Error('Stable identifier cannot be empty')
  }
  return id
}
