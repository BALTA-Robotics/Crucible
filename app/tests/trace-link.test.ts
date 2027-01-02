// Balta Trace's "Reset pose" (/BaltaTrace/Target and /BaltaTrace/Request) moves the simulated robot, not only the robot code's pose estimate.
import { afterEach, describe, expect, it } from 'vitest'
import { Engine } from '../src/engine/engine'
import { BridgeSession } from '../src/engine/bridge/session'
import { swapOrigin } from '../src/engine/bridge/origin'
import { encodeToApp } from '../src/engine/bridge/frames'
import { MSG_HELLO, MSG_POSE_SEED, MSG_TO_APP } from '../src/engine/bridge/ws-transport'
import { OFFSEASON, OFFSEASON_DRIVETRAIN, OFFSEASON_HALF } from '../src/robots/offseason'
import { createRebuiltGame } from '../src/games/rebuilt'
import { FakeNtServer } from './helpers/fake-nt-server'
import { FakeRobotWs } from './helpers/fake-ws-robot'

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
let robot: FakeRobotWs, nt: FakeNtServer, session: BridgeSession, engine: Engine
afterEach(() => { session?.stop(); robot?.stop(); nt?.stop() })

async function setup(): Promise<void> {
  robot = new FakeRobotWs(); nt = new FakeNtServer()
  await robot.start(); await nt.start()
  engine = await Engine.create({ game: createRebuiltGame(), robot: { half: OFFSEASON_HALF, start: { x: 2, y: 1, yaw: 0 }, script: [], drivetrain: OFFSEASON_DRIVETRAIN, mechanisms: OFFSEASON.mechanisms }, seed: 1 })
  session = new BridgeSession(engine, '127.0.0.1', { ws: robot.port, nt: nt.port }, () => {}, OFFSEASON)
  session.start()
  await expect.poll(() => session.status.connected && nt.subscribed.has('/BaltaTrace/Request')).toBe(true)
}
const ask = (x: number, y: number, deg: number, text: string): void => { nt.sendDoubles('/BaltaTrace/Target', [x, y, deg], 1); nt.sendString('/BaltaTrace/Request', text, 2) }
const said = (): unknown => nt.valuesFor('/BaltaTrace/Sim').at(-1)?.value
const pose = (): number[] => { const p = engine.robotGroundPose(); return [p.x, p.y, (p.yaw * 180) / Math.PI] }
const close = (a: number[], b: number[]): void => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 3))

describe('Balta Trace link', () => {
  it('says that a sim is listening, moves the robot at rest and seeds the robot code from the new place', async () => {
    await setup()
    await expect.poll(said).toBe('ready')
    for (let i = 0; i < 300; i++) { for (const m of OFFSEASON_DRIVETRAIN.modules) engine.setMotorVolts(m.driveId, 6); engine.step() }
    expect(pose()[0]).toBeGreaterThan(2.05) // it was driving
    await wait(350)
    ask(3.5, 4.2, 90, '1700000000001 reset')
    await expect.poll(said).toBe('robot moved to 3.50, 4.20, 90 deg')
    close(pose(), [3.5, 4.2, 90])
    const t = engine.time
    for (const m of OFFSEASON_DRIVETRAIN.modules) engine.setMotorVolts(m.driveId, 0)
    for (let i = 0; i < 100; i++) engine.step()
    close(pose(), [3.5, 4.2, 90]) // it stays there
    expect(engine.time).toBeGreaterThan(t) // the clock went on: not a reset
    const seeds = robot.of(MSG_POSE_SEED).length
    for (let i = 1; i <= 30; i++) { robot.send(MSG_TO_APP, encodeToApp({ seq: BigInt(i), simTime: i * 0.005, batteryVolts: 12, flags: 0, motors: [] })); await wait(2) }
    await expect.poll(() => robot.of(MSG_POSE_SEED).length).toBe(seeds + 1)
    const b = robot.of(MSG_POSE_SEED).at(-1)!
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
    close([v.getFloat64(8, true), v.getFloat64(16, true), v.getFloat64(24, true)], [3.5, 4.2, Math.PI / 2])
  })

  it('ignores the last request the server repeats on connecting, other requests and places outside the field', async () => {
    await setup()
    ask(5, 5, 0, '1 reset') // right after connecting: an old one
    await wait(400)
    close(pose(), [2, 1, 0])
    ask(5, 5, 0, '2 goto')
    await wait(100)
    close(pose(), [2, 1, 0])
    ask(50, 5, 0, '3 reset')
    await expect.poll(() => String(said())).toMatch(/^refused: that is outside the field/)
    close(pose(), [2, 1, 0])
  })

  it('understands WPILib 2027 robot code, which measures from the center of the field', async () => {
    await setup()
    robot.send(MSG_HELLO, new TextEncoder().encode(JSON.stringify({ protocol: 0, fieldOrigin: 'center', mechanisms: [] })))
    await wait(400)
    const c = swapOrigin({ x: 3.5, y: 4.2, yaw: Math.PI / 2 }, engine.game.field())
    ask(c.x, c.y, (c.yaw * 180) / Math.PI, '4 reset')
    await expect.poll(() => String(said())).toMatch(/^robot moved/)
    close(pose(), [3.5, 4.2, 90])
  })
})
