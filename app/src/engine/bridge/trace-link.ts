// Balta Trace (the path recording app) asks the robot over NetworkTables to stand at the start of a path: /BaltaTrace/Target (x, y, heading in
// degrees, in the robot code's field coordinates) and /BaltaTrace/Request ("<n> reset"). The robot code can only move its pose estimate. In the sim
// the robot itself has to move too, or the next pose message puts the estimate back where the robot really stands. This link listens to the same
// two topics and moves the simulated robot. /BaltaTrace/Sim tells Balta Trace that a sim is listening, and what it did.
import type { Nt4Raw } from './nt4raw'

const TARGET = '/BaltaTrace/Target'
const REQUEST = '/BaltaTrace/Request'
const SIM = '/BaltaTrace/Sim'
/** The server repeats the last request to everyone who connects: what arrives this soon after connecting is old. */
const RETAINED_MS = 300
/** The target is sent just before the request, on another topic: give it a moment to arrive. */
const SETTLE_MS = 50

export class TraceLink {
  private target: number[] = []
  private last = ''
  private openedAt = -Infinity
  private timer: ReturnType<typeof setTimeout> | null = null

  /** place: moves the robot (robot code's field coordinates, heading in degrees) and returns null, or says why it cannot. */
  constructor(private nt: Nt4Raw, private place: (x: number, y: number, headingDeg: number) => string | null) {
    nt.onOpen = () => { this.openedAt = performance.now() }
    nt.subscribe(TARGET, (v) => { if (Array.isArray(v)) this.target = v as number[] })
    nt.subscribe(REQUEST, (v) => this.onRequest(v))
    nt.publishString(SIM, 'ready')
  }

  stop(): void { if (this.timer) clearTimeout(this.timer) }

  private onRequest(v: unknown): void {
    if (typeof v !== 'string' || v === this.last) return
    this.last = v
    if (performance.now() - this.openedAt < RETAINED_MS || !/^\d+ reset$/.test(v.trim())) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => this.move(), SETTLE_MS)
  }

  private move(): void {
    const [x, y, deg] = this.target
    if (![x, y, deg].every((n) => typeof n === 'number' && Number.isFinite(n))) { this.nt.publishString(SIM, 'refused: no target'); return }
    const why = this.place(x, y, deg)
    this.nt.publishString(SIM, why ? `refused: ${why}` : `robot moved to ${x.toFixed(2)}, ${y.toFixed(2)}, ${deg.toFixed(0)} deg`)
  }
}
