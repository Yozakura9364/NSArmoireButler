import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Long-lived tests for the growth-weapon audit builder/checker scripts.
 *
 * These are script-level tests (spawn node), not unit tests of the TS lib:
 *   - builder must hard-fail on an incomplete CSV (missing achievement row)
 *   - checker must pass on the committed artifact
 *   - checker must reject missing series / missing stage / missing entry /
 *     wrong category / wrong refCount / wrong source shape / missing items /
 *     disagreement between stage.achievementIds and entries
 */

const HERE = dirname(fileURLToPath(import.meta.url))
// HERE = web/tests/content/armoire → web/scripts needs ../../.. 
const SCRIPTS_DIR = resolve(HERE, '../../../scripts')
const AUDIT_ARTIFACT = resolve(HERE, '../../../data/growth-weapons/audit.json')
const FIXTURES_DIR = resolve(HERE, '../../fixtures/growth-weapons')

const CHECKER = join(SCRIPTS_DIR, 'check-armoire-growth-weapon-audit.mjs')
const BUILDER = join(SCRIPTS_DIR, 'build-armoire-growth-weapon-audit.mjs')
const WEB_ROOT = resolve(HERE, '../../..')

function runNode(args, cwd) {
  return execFileSync(process.execPath, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  })
}

function runNodeExpectFail(args, cwd) {
  try {
    runNode(args, cwd)
  } catch (error) {
    return error
  }
  throw new Error(`expected non-zero exit for: ${args.join(' ')}`)
}

function loadAudit() {
  return JSON.parse(readFileSync(AUDIT_ARTIFACT, 'utf8'))
}

function mutateAudit(mutator) {
  const audit = loadAudit()
  mutator(audit)
  const dir = mkdtempSync(join(tmpdir(), 'armoire-audit-check-'))
  const path = join(dir, 'broken.json')
  writeFileSync(path, JSON.stringify(audit))
  return { dir, path }
}

describe('armoire growth-weapon audit scripts', () => {
  it('builder hard-fails when the CSV misses an expected achievement row', () => {
    const dir = mkdtempSync(join(tmpdir(), 'armoire-audit-build-'))
    try {
      const csv = readFileSync(join(FIXTURES_DIR, 'achievements-incomplete.csv'), 'utf8')
      writeFileSync(join(dir, 'Achievement.csv'), csv)
      writeFileSync(
        join(dir, 'Item.csv'),
        'key,0,1,2,3,4,5,6,7,8,9,10\n#,,,,,,,,,,\nint32,,,,,,,,,,\n1675,0,"无锋剑柯塔纳",0,0,0,0,0,0,0,0\n'
      )
      const error = runNodeExpectFail(
        [BUILDER, '--source-dir', dir, '--output', join(dir, 'out.json')],
        WEB_ROOT
      )
      expect(error.stderr).toContain('129')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker passes the committed audit artifact', () => {
    const output = runNode([CHECKER, AUDIT_ARTIFACT], WEB_ROOT)
    expect(output).toContain('OK:')
    expect(output).toContain('系列: 6')
    expect(output).toContain('阶段: 28')
  })

  it('checker rejects a missing series', () => {
    const { dir, path } = mutateAudit((audit) => {
      audit.series = audit.series.filter((s) => s.id !== 'anima')
    })
    try {
      expect(() => runNode([CHECKER, path], WEB_ROOT)).toThrow(/缺少系列|系列数量/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects a missing stage', () => {
    const { dir, path } = mutateAudit((audit) => {
      for (const s of audit.series) {
        if (s.id === 'zodiac') {
          s.stages = s.stages.filter((st) => st.id !== 'soul')
        }
      }
    })
    try {
      expect(() => runNode([CHECKER, path], WEB_ROOT)).toThrow(/缺少阶段|阶段总数/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects a missing achievement entry', () => {
    const { dir, path } = mutateAudit((audit) => {
      for (const s of audit.series) {
        if (s.id === 'zodiac') {
          for (const st of s.stages) {
            if (st.id === 'base') {
              st.entries = st.entries.slice(0, -1)
            }
          }
        }
      }
    })
    try {
      expect(() => runNode([CHECKER, path], WEB_ROOT)).toThrow(/成就条目数/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects a wrong achievement category', () => {
    const { dir, path } = mutateAudit((audit) => {
      audit.series[0].stages[0].entries[0].achievementCategory = '99'
    })
    try {
      expect(() => runNode([CHECKER, path], WEB_ROOT)).toThrow(/类别/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects a mismatched achievementRefCount', () => {
    const { dir, path } = mutateAudit((audit) => {
      audit.achievementRefCount = 999
    })
    try {
      expect(() => runNode([CHECKER, path], WEB_ROOT)).toThrow(/achievementRefCount/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects a malformed source block (local source with revision)', () => {
    const { dir, path } = mutateAudit((audit) => {
      audit.source = {
        repository: 'local',
        revision: 'abc',
        files: [
          { name: 'Achievement.csv', sha256: 'a'.repeat(64) },
          { name: 'Item.csv', sha256: 'b'.repeat(64) }
        ]
      }
    })
    try {
      expect(() => runNode([CHECKER, path], WEB_ROOT)).toThrow(/revision/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects a local source missing Item.csv', () => {
    const { dir, path } = mutateAudit((audit) => {
      audit.source = {
        repository: 'local',
        files: [{ name: 'Achievement.csv', sha256: 'a'.repeat(64) }]
      }
    })
    try {
      expect(() => runNode([CHECKER, path], WEB_ROOT)).toThrow(/缺少文件: Item\.csv/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects a local source with duplicate Achievement.csv', () => {
    const { dir, path } = mutateAudit((audit) => {
      audit.source = {
        repository: 'local',
        files: [
          { name: 'Achievement.csv', sha256: 'a'.repeat(64) },
          { name: 'Achievement.csv', sha256: 'a'.repeat(64) },
          { name: 'Item.csv', sha256: 'b'.repeat(64) }
        ]
      }
    })
    try {
      expect(() => runNode([CHECKER, path], WEB_ROOT)).toThrow(/重复出现: Achievement\.csv/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects a remote source missing Item.csv', () => {
    const { dir, path } = mutateAudit((audit) => {
      audit.source = {
        repository: 'InfSein/ffxiv-datamining-mixed',
        revision: '1c60a8bd7f27683593066ccb4536f2531a4f2159',
        files: ['Achievement.csv']
      }
    })
    try {
      expect(() => runNode([CHECKER, path], WEB_ROOT)).toThrow(/缺少文件: Item\.csv/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects an entry missing the items array', () => {
    const { dir, path } = mutateAudit((audit) => {
      delete audit.series[0].stages[0].entries[0].items
    })
    try {
      expect(() => runNode([CHECKER, path], WEB_ROOT)).toThrow(/items/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects stage.achievementIds disagreeing with entries', () => {
    const { dir, path } = mutateAudit((audit) => {
      const stage = audit.series[0].stages[0]
      stage.achievementIds = [stage.achievementIds[0] + 1, ...stage.achievementIds.slice(1)]
    })
    try {
      expect(() => runNode([CHECKER, path], WEB_ROOT)).toThrow(/achievementIds/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
