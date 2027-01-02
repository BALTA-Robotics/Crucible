// Small NetworkTables 4 client. The bridge frames do not use it (they travel on the bridge WebSocket, see ws-transport.ts); it listens for the
// robot's own logged component poses and for Balta Trace's requests (trace-link.ts), and can publish text. Uses the global WebSocket (browser,
// worker, Node 22+) and reconnects by itself.
import { decodeMulti, encode } from '@msgpack/msgpack'

const PROTOCOL = 'v4.1.networktables.first.wpi.edu'
const TYPE_STRING = 4

type Handler = (value: unknown) => void

export class Nt4Raw {
  private ws: WebSocket | null = null
  private uid = 1
  private subs = new Map<string, Handler>() // topic -> handler
  private idToName = new Map<number, string>()
  private pubs = new Map<string, { uid: number; value: string }>() // text topics this client publishes
  /** called on every connect, before anything arrives */
  onOpen: () => void = () => {}
  private stopped = false
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(private host: string, private port: number, private clientName = 'crucible-bridge') {}

  start(): void { this.stopped = false; this.open() }

  stop(): void {
    this.stopped = true
    if (this.timer) clearTimeout(this.timer)
    this.ws?.close()
    this.ws = null
  }

  /** Subscribes to a raw topic; the handler gets every update. */
  subscribeRaw(topic: string, handler: (value: Uint8Array) => void): void {
    this.subscribe(topic, (v) => { if (v instanceof Uint8Array) handler(v) })
  }

  /** Subscribes to a topic of any type; the handler gets every update as it was decoded. */
  subscribe(topic: string, handler: Handler): void {
    this.subs.set(topic, handler)
    if (this.ws?.readyState === WebSocket.OPEN) this.sendSubscribe(topic)
  }

  /** Publishes a text value, and again after every reconnect. */
  publishString(topic: string, value: string): void {
    const known = this.pubs.get(topic)
    const pub = { uid: known?.uid ?? this.uid++, value }
    this.pubs.set(topic, pub)
    if (this.ws?.readyState !== WebSocket.OPEN) return
    if (!known) this.sendPublish(topic, pub.uid)
    this.sendText(pub)
  }

  private sendPublish(topic: string, uid: number): void {
    this.ws!.send(JSON.stringify([{ method: 'publish', params: { name: topic, pubuid: uid, type: 'string', properties: {} } }]))
  }

  private sendText(pub: { uid: number; value: string }): void { this.ws!.send(encode([pub.uid, 0, TYPE_STRING, pub.value])) }

  private open(): void {
    let ws: WebSocket
    try { ws = new WebSocket(`ws://${this.host}:${this.port}/nt/${this.clientName}`, PROTOCOL) } catch { this.retry(); return }
    ws.binaryType = 'arraybuffer'
    this.ws = ws
    ws.onopen = () => {
      this.idToName.clear()
      this.onOpen()
      for (const [t, p] of this.pubs) { this.sendPublish(t, p.uid); this.sendText(p) }
      for (const t of this.subs.keys()) this.sendSubscribe(t)
    }
    ws.onmessage = (ev) => (typeof ev.data === 'string' ? this.onText(ev.data) : this.onBinary(new Uint8Array(ev.data as ArrayBuffer)))
    ws.onclose = () => { if (!this.stopped) this.retry() }
    ws.onerror = () => { /* onclose follows */ }
  }

  private retry(): void {
    if (this.stopped) return
    this.timer = setTimeout(() => this.open(), 500)
  }

  private sendSubscribe(topic: string): void {
    this.ws!.send(JSON.stringify([{ method: 'subscribe', params: { topics: [topic], subuid: this.uid++, options: { all: true, periodic: 0.01 } } }]))
  }

  private onText(text: string): void {
    for (const m of JSON.parse(text) as { method: string; params: { id: number; name: string } }[]) {
      if (m.method === 'announce') this.idToName.set(m.params.id, m.params.name)
      else if (m.method === 'unannounce') this.idToName.delete(m.params.id)
    }
  }

  private onBinary(bytes: Uint8Array): void {
    for (const msg of decodeMulti(bytes)) {
      const [id, , , value] = msg as [number, number, number, unknown]
      if (id < 0) continue
      const name = this.idToName.get(id)
      if (name) this.subs.get(name)?.(value)
    }
  }
}
