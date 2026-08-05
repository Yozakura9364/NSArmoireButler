import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Long-lived tests for the growth-weapon catalog builder/checker scripts.
 *
 * Script-level tests (spawn node), covering the T4 acceptance rules:
 *   - builder rejects empty stages / achievement ids outside the audit /
 *     negative material quantities
 *   - checker passes the committed artifact and rejects duplicate orders,
 *     empty stages, invalid ids, negative quantities, hash mismatch
 *   - reproducibility: consecutive builds produce identical contentHash
 */

const HERE = dirname(fileURLToPath(import.meta.url))
// HERE = web/tests/content/armoire → web/scripts needs ../../..
const SCRIPTS_DIR = resolve(HERE, '../../../scripts')
const WEB_ROOT = resolve(HERE, '../../..')
const SOURCES_DIR = resolve(WEB_ROOT, 'data/growth-weapons/sources')
const AUDIT_PATH = resolve(WEB_ROOT, 'data/growth-weapons/audit.json')
const CATALOG_ARTIFACT = resolve(WEB_ROOT, 'public/data/armoire-growth-weapon-catalog.json')

const BUILDER = join(SCRIPTS_DIR, 'build-armoire-growth-weapon-catalog.mjs')
const CHECKER = join(SCRIPTS_DIR, 'check-armoire-growth-weapon-catalog.mjs')

function runNode(args, cwd = WEB_ROOT) {
  return execFileSync(process.execPath, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  })
}

function runNodeExpectFail(args, cwd = WEB_ROOT) {
  try {
    runNode(args, cwd)
  } catch (error) {
    return error
  }
  throw new Error(`expected non-zero exit for: ${args.join(' ')}`)
}

function loadJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

function makeTempDir(prefix) {
  return mkdtempSync(join(tmpdir(), prefix))
}

function withTempSources(mutator) {
  const dir = makeTempDir('armoire-cat-build-')
  try {
    const source = loadJson(join(SOURCES_DIR, 'anima.json'))
    mutator(source)
    writeFileSync(join(dir, 'anima.json'), JSON.stringify(source))
    return dir
  } catch (error) {
    rmSync(dir, { recursive: true, force: true })
    throw error
  }
}

function runBuilderOn(dir) {
  return runNodeExpectFail(
    [BUILDER, '--sources-dir', dir, '--audit', AUDIT_PATH, '--output', join(dir, 'out.json')],
    WEB_ROOT
  )
}

function withBrokenCatalog(mutator) {
  const dir = makeTempDir('armoire-cat-check-')
  try {
    const catalog = loadJson(CATALOG_ARTIFACT)
    mutator(catalog)
    const path = join(dir, 'broken.json')
    writeFileSync(path, JSON.stringify(catalog))
    return { dir, path }
  } catch (error) {
    rmSync(dir, { recursive: true, force: true })
    throw error
  }
}

function expectCheckerRejects(path, pattern) {
  expect(() => runNode([CHECKER, path], WEB_ROOT)).toThrow(pattern)
}

describe('armoire growth-weapon catalog scripts', () => {
  it('builder rejects an empty stage (no achievements, no items)', () => {
    const dir = withTempSources((source) => {
      source.weaponLines[0].stages.push({
        id: 'empty',
        order: 99,
        achievementIds: [],
        itemIds: [],
        materials: []
      })
    })
    try {
      expect(runBuilderOn(dir).stderr).toMatch(/空阶段/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('builder rejects an achievement id outside the T1 audit', () => {
    const dir = withTempSources((source) => {
      source.weaponLines[0].stages[0].achievementIds = [1]
    })
    try {
      expect(runBuilderOn(dir).stderr).toMatch(/不在 T1 审计产物中/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('builder rejects negative material quantities', () => {
    const dir = withTempSources((source) => {
      source.weaponLines[0].stages[0].materials = [{ itemId: 13223, quantity: -5 }]
    })
    try {
      expect(runBuilderOn(dir).stderr).toMatch(/负数量/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('builder rejects duplicate weapon line ids', () => {
    const dir = withTempSources((source) => {
      source.weaponLines.push({ ...source.weaponLines[0], id: source.weaponLines[0].id })
    })
    try {
      expect(runBuilderOn(dir).stderr).toMatch(/weaponLine\.id 重复/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker passes the committed catalog artifact', () => {
    const output = runNode([CHECKER, CATALOG_ARTIFACT], WEB_ROOT)
    expect(output).toContain('OK:')
    expect(output).toContain('anima: 13 线, 78 阶段')
  })

  it('checker rejects duplicate stage orders', () => {
    const { dir, path } = withBrokenCatalog((catalog) => {
      // Make stage[1] share stage[0]'s order to create a real duplicate.
      catalog.series[0].weaponLines[0].stages[1].order = 1
    })
    try {
      expectCheckerRejects(path, /重复 order/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects an empty stage', () => {
    const { dir, path } = withBrokenCatalog((catalog) => {
      catalog.series[0].weaponLines[0].stages.push({
        id: 'empty',
        order: 9,
        achievementIds: [],
        itemIds: [],
        materials: []
      })
    })
    try {
      expectCheckerRejects(path, /空阶段/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects an invalid itemId', () => {
    const { dir, path } = withBrokenCatalog((catalog) => {
      catalog.series[0].weaponLines[0].stages[0].itemIds = [0]
    })
    try {
      expectCheckerRejects(path, /itemIds 应为正整数数组/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects an invalid achievementId', () => {
    const { dir, path } = withBrokenCatalog((catalog) => {
      catalog.series[0].weaponLines[0].stages[0].achievementIds = [-1]
    })
    try {
      expectCheckerRejects(path, /achievementIds 应为正整数数组/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects negative material quantities', () => {
    const { dir, path } = withBrokenCatalog((catalog) => {
      catalog.series[0].weaponLines[0].stages[0].materials = [
        { itemId: 13223, quantity: -3 }
      ]
    })
    try {
      expectCheckerRejects(path, /负数量/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('checker rejects a mismatched contentHash', () => {
    const { dir, path } = withBrokenCatalog((catalog) => {
      catalog.contentHash = 'a'.repeat(64)
    })
    try {
      expectCheckerRejects(path, /contentHash 与 series 内容不符/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('is reproducible: consecutive builds produce identical contentHash', () => {
    const dir = makeTempDir('armoire-cat-repro-')
    try {
      const firstOut = join(dir, 'first.json')
      const secondOut = join(dir, 'second.json')
      runNode([BUILDER, '--output', firstOut], WEB_ROOT)
      runNode([BUILDER, '--output', secondOut], WEB_ROOT)
      const first = loadJson(firstOut)
      const second = loadJson(secondOut)
      expect(first.contentHash).toBe(second.contentHash)
      expect(JSON.stringify(first.series)).toBe(JSON.stringify(second.series))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
