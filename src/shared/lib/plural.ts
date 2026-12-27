/** "No sets", "1 set", "2 sets". */
export function plural(count: number, noun: string) {
  return `${count || 'No'} ${noun}${count === 1 ? '' : 's'}`
}
