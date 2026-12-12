/**
 * R5: what to show while a job waits in the server's queue. The server's place in line: 0 = running,
 * 1 = next to start, n = n-1 jobs start first.
 */
export function waitingLabel(n: number | null | undefined): string | undefined {
  if (!n || n < 1) return undefined
  return n === 1 ? 'Waiting in line · next' : `Waiting in line · ${n - 1} ahead`
}
