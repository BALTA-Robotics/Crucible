// --live[=<robot address>] opens the app in the live view: for starting it next to another program that runs the robot (Balta Trace, the Balta desktop app).
export function liveHost(argv: readonly string[]): string | null {
  const arg = [...argv].reverse().find((a) => a === '--live' || a.startsWith('--live='))
  if (arg === undefined) return null
  const host = arg === '--live' ? '127.0.0.1' : arg.slice('--live='.length)
  return /^[\w.-]+$/.test(host) ? host : null
}
