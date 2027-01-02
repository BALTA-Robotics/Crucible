import { describe, expect, it } from 'vitest'
import { liveHost } from '../src/main/liveoption'

describe('the --live start option', () => {
  it('opens the live view on this computer without a value', () => expect(liveHost(['/app', '--no-sandbox', '--live'])).toBe('127.0.0.1'))
  it('takes a robot address', () => {
    expect(liveHost(['/app', '--live=10.2.13.2'])).toBe('10.2.13.2')
    expect(liveHost(['/app', '--live=roborio-10213-frc.local'])).toBe('roborio-10213-frc.local')
  })
  it('is off when missing or not a host name', () => {
    expect(liveHost(['/app', '.'])).toBeNull()
    expect(liveHost(['/app', '--live=http://x/y'])).toBeNull()
    expect(liveHost(['/app', '--live='])).toBeNull()
  })
})
