import { describe, it, expect } from 'vitest'
import { assetRefs, checkRelations, current, removeMessage, type Chat } from '../../src/domain/model'
import { migratePrototypeV1 } from '../../src/domain/migration'
import { parseScript, timeLabel } from '../../src/domain/script'
import sample from '../fixtures/v1.json'
import all from '../fixtures/prototype.json'
import bad from '../fixtures/v99.json'

const art = { camp: '1'.repeat(64), me: '2'.repeat(64), peer: '3'.repeat(64) }
const chat = async () => current(await migratePrototypeV1(sample, art)) as Chat
describe('V1 and scripts', () => {
  it('restores the real prototype and minimal example', async () => {
    const p = await migratePrototypeV1(all, art)
    expect(Object.keys(p.scenes)).toHaveLength(9)
    expect(assetRefs(p).size).toBe(3)
    expect((await chat()).messages[2]).toMatchObject({ kind: 'image', payload: { assetId: art.camp } })
  })
  it('rejects unknown versions, fields, URLs', async () => {
    await expect(migratePrototypeV1(bad, art)).rejects.toThrow('version')
    await expect(migratePrototypeV1({ ...sample, other: 0 }, art)).rejects.toThrow('other')
    await expect(
      migratePrototypeV1(JSON.parse(JSON.stringify(sample).replace('"camp"', '"https://example.com"')), art),
    ).rejects.toThrow('src')
  })
  it('preserves message order, first colon and date rollover', async () => {
    const s = await chat()
    const result = parseScript('我：见 https://example.com/a:b\n23:59 林小满: 时间 10:03\n我:ok', s, false)
    expect(result.errors).toEqual([])
    const [a, b, c] = result.messages
    expect(a).toMatchObject({
      payload: { text: '见 https://example.com/a:b' },
      displayAt: '2026-12-17T10:32:00+08:00',
    })
    expect(timeLabel(c, b)).toBe('2026-12-18 00:00')
    s.messages = Array(499).fill(b)
    expect(parseScript('我:1\n我:2', s, true).errors[0]).toContain('500')
    expect(parseScript('我:1', s, true).messages[0].displayAt).toBe(c.displayAt)
  })
  it('rejects invalid lines and respects code points', async () => {
    const s = await chat()
    expect(parseScript('\nfoo:1\n我: \n24:00 我:2\n我:' + '🪴'.repeat(2001), s, true).errors).toHaveLength(4)
    expect(parseScript('我:' + '🪴'.repeat(2000), s, true).errors).toEqual([])
  })
  it('tombstones deleted quotes; checks local references', async () => {
    const p = await migratePrototypeV1(sample, art),
      s = current(p) as Chat
    s.messages[1].quotedId = 'outside'
    expect(() => checkRelations(p)).toThrow('quotedId')
    s.messages[1].quotedId = 'm1'
    removeMessage(s, 'm1')
    expect(s.messages[0].quote?.state).toBe('deleted')
    expect(() => checkRelations(p)).not.toThrow()
  })
})
