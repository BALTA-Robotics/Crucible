// The live view opened from outside: --live starts in it, a second start with --live switches a running app to it, and the robot moves as the data says.
// A small NetworkTables 4 server on port 5810 plays Balta Trace's practice robot, which publishes only /DriveState/Pose (struct:Pose2d).
const crypto = require('crypto')
const http = require('http')
const { spawn } = require('child_process')
const { encode } = require('@msgpack/msgpack')
const { check, expect, eq, sleep, summary, launch, APP } = require('./lib')

let pose = [3, 2, 0]
const frame = (opcode, data) => { const n = data.length; return Buffer.concat([n < 126 ? Buffer.from([0x80 | opcode, n]) : Buffer.from([0x80 | opcode, 126, n >> 8, n & 255]), data]) }
const server = http.createServer().on('upgrade', (req, sock) => {
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\nSec-WebSocket-Protocol: ${req.headers['sec-websocket-protocol']}\r\n\r\n`)
  sock.on('error', () => {})
  let timer = null
  sock.once('data', (d) => {
    // the subscribe message (masked, short): the pose is announced only to a client that asked for its name
    const len = d[1] & 127, at = len === 126 ? 4 : 2, mask = d.subarray(at, at + 4), text = Buffer.from(d.subarray(at + 4).map((b, i) => b ^ mask[i % 4])).toString()
    if (!text.includes('/DriveState/Pose')) return
    sock.write(frame(1, Buffer.from(JSON.stringify([{ method: 'announce', params: { name: '/DriveState/Pose', id: 1, type: 'struct:Pose2d', properties: {} } }]))))
    timer = setInterval(() => { const b = Buffer.alloc(24); pose.forEach((v, i) => b.writeDoubleLE(v, i * 8)); sock.write(frame(2, Buffer.from(encode([1, Date.now() * 1000, 5, new Uint8Array(b)])))) }, 20)
  })
  sock.on('close', () => clearInterval(timer))
})

;(async () => {
  await new Promise((r) => server.listen(5810, '127.0.0.1', r))
  let { app, page, errors, userData } = await launch({ CRUCIBLE_MODEL_DIR: '' }, { args: ['--live'] })
  const robotAt = () => page.evaluate(() => { const p = crucible.view.robotObject.position; return [p.x, p.y].map((v) => Math.round(v * 10) / 10) })
  const isLive = () => page.waitForFunction(() => document.body.classList.contains('live-view') && document.getElementById('lh-conn').textContent === 'LIVE', null, { timeout: 15000 })

  await check('L1 --live starts in the live view, connected to this computer', async () => { await isLive(); eq(await page.inputValue('#host'), '127.0.0.1') })
  await check('L2 the robot is where the practice robot says, and follows it', async () => {
    await sleep(700); eq(await robotAt(), [3, 2])
    pose = [3.6, 2.5, 1]; await sleep(700); eq(await robotAt(), [3.6, 2.5])
  })
  await check('L3 without a robot model a box stands in for the robot, and it goes away with the live view', async () => {
    const shown = () => page.evaluate(() => crucible.view.robotObject.children.some((c) => c.name === 'stand-in' && c.visible))
    expect(await shown(), 'box shown'); await page.click('#live-exit'); expect(!(await shown()), 'box gone')
  })
  await check('L4 a second start with --live switches the running app to the live view', async () => {
    spawn(APP + '/node_modules/electron/dist/electron', ['--no-sandbox', '--user-data-dir=' + userData, APP, '--live=localhost'], { stdio: 'ignore' })
    await isLive(); eq(await page.inputValue('#host'), 'localhost')
  })
  await check('L5 no page errors', async () => { eq(errors, []) })
  await app.close(); server.close()
  process.exit(summary() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
