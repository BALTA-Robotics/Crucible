// Starting the app from another program: --robot-dir and --launch-robot.
import { afterAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { cleanLaunchRequest, parseLaunchArgs } from '../src/main/launchargs'
import { chooseRobotDir, projectIn, readConfig } from '../src/main/robot'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crucible-launch-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))
const project = (...p: string[]): string => {
  const dir = path.join(tmp, ...p)
  fs.mkdirSync(dir, { recursive: true })
  for (const f of ['gradlew', 'gradlew.bat']) fs.writeFileSync(path.join(dir, f), '')
  return dir
}

describe('command line', () => {
  it('reads the folder and the start switch, and is null without them', () => {
    expect(parseLaunchArgs(['crucible', '--no-sandbox', '.'], tmp)).toBeNull()
    expect(parseLaunchArgs(['crucible', `--robot-dir=${path.join(tmp, 'my robot')}`, '--launch-robot'], '/')).toEqual({ robotDir: path.join(tmp, 'my robot'), launchRobot: true })
    expect(parseLaunchArgs(['crucible', '--robot-dir=code'], tmp)).toEqual({ robotDir: path.join(tmp, 'code') })
    expect(parseLaunchArgs(['crucible', '--robot-dir='], tmp)).toBeNull()
  })
  it('takes only what has the right shape from a second start', () => {
    expect(cleanLaunchRequest(undefined)).toBeNull()
    expect(cleanLaunchRequest({ robotDir: 5, launchRobot: 'yes' })).toBeNull()
    expect(cleanLaunchRequest({ robotDir: 'relative' })).toBeNull()
    expect(cleanLaunchRequest({ robotDir: tmp, launchRobot: true, other: 1 })).toEqual({ robotDir: tmp, launchRobot: true })
  })
})

describe('the robot project in a folder', () => {
  it('is the folder itself, or the only project one level down', () => {
    const inner = project('repo', 'Robot')
    expect(projectIn(inner)).toBe(inner)
    expect(projectIn(path.join(tmp, 'repo'))).toBe(inner)
    expect(chooseRobotDir(path.join(tmp, 'settings'), path.join(tmp, 'repo'))).toEqual({ ok: true, dir: inner })
    expect(readConfig(path.join(tmp, 'settings')).robotDir).toBe(inner)
  })
  it('does not guess between two', () => {
    project('two', 'A'); project('two', 'B')
    expect(projectIn(path.join(tmp, 'two'))).toBe(path.join(tmp, 'two'))
    expect(chooseRobotDir(path.join(tmp, 'settings'), path.join(tmp, 'two')).ok).toBe(false)
  })
})
