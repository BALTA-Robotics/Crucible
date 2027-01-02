// How another program (the team's desktop app, a shortcut, a script) tells BALTA Crucible what to open:
//   BALTA-Crucible --robot-dir=/path/to/robot-project [--launch-robot]
// Plain Node: no Electron imports, so it can be tested.
import path from 'node:path'

export interface LaunchRequest {
  /** the robot project folder, absolute */
  robotDir?: string
  /** start the robot code (real time) and the sim at once */
  launchRobot?: boolean
}

/** What a start was asked to do, and how it went: handed to the page. */
export interface LaunchResult { dir?: string; error?: string; launchRobot: boolean }

/** Reads the options from a command line; null when there are none. A relative folder is relative to the folder the command was given in. */
export function parseLaunchArgs(argv: readonly string[], cwd: string): LaunchRequest | null {
  const out: LaunchRequest = {}
  for (const a of argv) {
    if (a.startsWith('--robot-dir=')) { const dir = a.slice('--robot-dir='.length).trim(); if (dir) out.robotDir = path.resolve(cwd, dir) }
    else if (a === '--launch-robot') out.launchRobot = true
  }
  return Object.keys(out).length > 0 ? out : null
}

/** A request handed over by a second start of the app (Electron passes it as plain data): only what has the right shape is taken. */
export function cleanLaunchRequest(data: unknown): LaunchRequest | null {
  const d = (data ?? {}) as Record<string, unknown>
  const out: LaunchRequest = {}
  if (typeof d.robotDir === 'string' && path.isAbsolute(d.robotDir)) out.robotDir = d.robotDir
  if (d.launchRobot === true) out.launchRobot = true
  return Object.keys(out).length > 0 ? out : null
}
