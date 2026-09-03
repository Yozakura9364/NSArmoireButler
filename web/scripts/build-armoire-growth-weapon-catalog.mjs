import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { isArmoireContractSchemaVersion } from './lib/shared.mjs'

/**
 * Build the growth-weapon catalog from per-series source files.
 *
 * Input:  web/data/growth-weapons/sources/<seriesId>.json
 * Output: web/public/data/armoire-growth-weapon-catalog.json
 *
 * The generated artifact carries:
 *   - generatedAt (ISO timestamp of the build)
 *   - gameVersion (from sources; all sources must agree)
 *   - source (audit revision + source file names)
 *   - contentHash (SHA-256 over the canonical series payload only, so
 *     re-running the generator on identical sources yields an identical
 *     hash — content stability is verifiable even though generatedAt moves)
 *
 * The builder cross-checks every stage achievementId against the T1 audit
 * artifact so a source file can never reference an achievement the audit
 * does not cover.
 *
 * Usage:
 *   node scripts/build-armoire-growth-weapon-catalog.mjs [--output <file>]
 */

const DEFAULT_SOURCES_DIR = 'data/growth-weapons/sources'
const DEFAULT_AUDIT_PATH = 'data/growth-weapons/audit.json'
const DEFAULT_OUTPUT = 'public/data/armoire-growth-weapon-catalog.json'
const SCHEMA_VERSION = 'armoire.growthWeaponCatalog.v1'
const SOURCE_SCHEMA_VERSION = 'armoire.growthWeaponSource.v1'

function parseArgs(argv) {
  const args = {
    sourcesDir: resolve(DEFAULT_SOURCES_DIR),
    auditPath: resolve(DEFAULT_AUDIT_PATH),
    output: DEFAULT_OUTPUT
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help' || arg === '-h') {
      args.help = true
      continue
    }
    if (arg === '--sources-dir') {
      args.sourcesDir = resolve(argv[index + 1] ?? '')
      index += 1
      continue
    }
    if (arg === '--audit') {
      args.auditPath = resolve(argv[index + 1] ?? '')
      index += 1
      continue
    }
    if (arg === '--output') {
      args.output = argv[index + 1] ?? DEFAULT_OUTPUT
      index += 1
      continue
    }
    throw new Error(`Unknown argument: ${arg}`)
  }
  return args
}

function printHelp() {
  console.log(`Build the growth-weapon catalog from per-series sources.

Usage: node scripts/build-armoire-growth-weapon-catalog.mjs [options]

Options:
  --sources-dir <dir>  Directory of <seriesId>.json source files.
                       Default: ${DEFAULT_SOURCES_DIR}
  --audit <file>       T1 audit artifact used for achievement cross-check.
                       Default: ${DEFAULT_AUDIT_PATH}
  --output <file>      Output JSON path. Default: ${DEFAULT_OUTPUT}
  -h, --help           Show this help.
`)
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function positiveIntegers(value, label, errors) {
  if (!Array.isArray(value) || value.some((item) => !Number.isInteger(item) || item <= 0)) {
    errors.push(`${label} 应为正整数数组`)
    return false
  }
  return true
}

function validateSource(source, errors) {
  if (!isRecord(source)) {
    errors.push('源文件不是对象')
    return
  }
  if (!isArmoireContractSchemaVersion(source.schemaVersion, SOURCE_SCHEMA_VERSION)) {
    errors.push(`schemaVersion 应为 ${SOURCE_SCHEMA_VERSION},实际: ${source.schemaVersion}`)
  }
  if (typeof source.seriesId !== 'string' || source.seriesId.length === 0) {
    errors.push('seriesId 缺失')
  }
  if (typeof source.gameVersion !== 'string' || source.gameVersion.length === 0) {
    errors.push('gameVersion 缺失')
  }
  if (typeof source.auditRevision !== 'string' || source.auditRevision.length === 0) {
    errors.push('auditRevision 缺失(应记录 audit.json 来源 revision)')
  }
  if (!Array.isArray(source.weaponLines) || source.weaponLines.length === 0) {
    errors.push('weaponLines 应为非空数组')
    return
  }

  const seenLineIds = new Set()
  for (const line of source.weaponLines) {
    if (!isRecord(line)) {
      errors.push('weaponLines 含非对象项')
      continue
    }
    if (typeof line.id !== 'string' || line.id.length === 0) {
      errors.push('weaponLine.id 缺失')
    } else if (seenLineIds.has(line.id)) {
      errors.push(`weaponLine.id 重复: ${line.id}`)
    } else {
      seenLineIds.add(line.id)
    }

    if (!Array.isArray(line.stages) || line.stages.length === 0) {
      errors.push(`武器线 ${line.id ?? '?'} stages 应为非空数组`)
      continue
    }

    const seenStageIds = new Set()
    const seenOrders = new Set()
    for (const stage of line.stages) {
      if (!isRecord(stage)) {
        errors.push(`武器线 ${line.id ?? '?'} stages 含非对象项`)
        continue
      }
      if (typeof stage.id !== 'string' || stage.id.length === 0) {
        errors.push(`武器线 ${line.id ?? '?'} 存在无 id 的阶段`)
      } else if (seenStageIds.has(stage.id)) {
        errors.push(`阶段 id 重复: ${line.id}/${stage.id}`)
      } else {
        seenStageIds.add(stage.id)
      }

      if (!Number.isInteger(stage.order) || stage.order <= 0) {
        errors.push(`阶段 ${line.id}/${stage.id ?? '?'} order 应为正整数`)
      } else if (seenOrders.has(stage.order)) {
        errors.push(`阶段 order 重复: ${line.id}/${stage.id ?? '?'} (order=${stage.order})`)
      } else {
        seenOrders.add(stage.order)
      }

      const hasContent =
        (Array.isArray(stage.achievementIds) && stage.achievementIds.length > 0) ||
        (Array.isArray(stage.itemIds) && stage.itemIds.length > 0)
      if (!hasContent) {
        errors.push(`空阶段: ${line.id}/${stage.id ?? '?'}(既无 achievementIds 也无 itemIds)`)
      }

      positiveIntegers(stage.achievementIds, `阶段 ${line.id}/${stage.id ?? '?'} achievementIds`, errors)
      positiveIntegers(stage.itemIds, `阶段 ${line.id}/${stage.id ?? '?'} itemIds`, errors)

      if (stage.materials !== undefined && stage.materials !== null) {
        if (!Array.isArray(stage.materials)) {
          errors.push(`阶段 ${line.id}/${stage.id ?? '?'} materials 应为数组`)
        } else {
          for (const material of stage.materials) {
            if (!isRecord(material)) {
              errors.push(`阶段 ${line.id}/${stage.id ?? '?'} materials 含非对象项`)
              continue
            }
            if (!Number.isInteger(material.itemId) || material.itemId <= 0) {
              errors.push(`阶段 ${line.id}/${stage.id ?? '?'} 素材 itemId 应为正整数`)
            }
            if (!Number.isInteger(material.quantity) || material.quantity <= 0) {
              errors.push(`阶段 ${line.id}/${stage.id ?? '?'} 素材 quantity 应为正整数(拒绝负数量/零)`)
            }
            if (
              material.scope !== undefined &&
              material.scope !== 'perWeapon' &&
              material.scope !== 'once'
            ) {
              errors.push(`阶段 ${line.id}/${stage.id ?? '?'} 素材 scope 应为 perWeapon 或 once`)
            }
          }
        }
      }
    }
  }
}

/** Build the canonical (sorted) series payload used for hashing and output. */
function buildSeriesPayload(sources) {
  return sources
    .slice()
    .sort((left, right) => left.seriesId.localeCompare(right.seriesId))
    .map((source) => ({
      id: source.seriesId,
      name: source.name,
      note: source.note,
      weaponLines: source.weaponLines
    }))
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    printHelp()
    return
  }

  const errors = []

  const audit = JSON.parse(await readFile(args.auditPath, 'utf8'))
  if (!isArmoireContractSchemaVersion(audit.schemaVersion, 'armoire.growthWeaponAudit.v1')) {
    throw new Error(`audit 产物 schema 不匹配: ${audit.schemaVersion}`)
  }
  const auditAchievementIds = new Set()
  for (const series of audit.series) {
    for (const stage of series.stages) {
      for (const entry of stage.entries) {
        auditAchievementIds.add(entry.achievementId)
      }
    }
  }

  const sourceFiles = (await readdir(args.sourcesDir))
    .filter((name) => name.endsWith('.json'))
    .sort()

  if (sourceFiles.length === 0) {
    throw new Error(`源目录中没有 JSON 文件: ${args.sourcesDir}`)
  }

  const sources = []
  let gameVersion = null
  let auditRevision = null
  for (const fileName of sourceFiles) {
    const source = JSON.parse(await readFile(join(args.sourcesDir, fileName), 'utf8'))
    validateSource(source, errors)

    if (gameVersion === null) {
      gameVersion = source.gameVersion
    } else if (source.gameVersion !== gameVersion) {
      errors.push(`源文件 gameVersion 不一致: ${fileName}`)
    }
    if (auditRevision === null) {
      auditRevision = source.auditRevision
    } else if (source.auditRevision !== auditRevision) {
      errors.push(`源文件 auditRevision 不一致: ${fileName}`)
    }

    // Cross-check achievement ids against the audit.
    for (const line of source.weaponLines ?? []) {
      for (const stage of line.stages ?? []) {
        for (const achievementId of stage.achievementIds ?? []) {
          if (!auditAchievementIds.has(achievementId)) {
            errors.push(
              `成就 ${achievementId} (${source.seriesId}/${line.id}/${stage.id}) 不在 T1 审计产物中`
            )
          }
        }
      }
    }

    sources.push(source)
  }

  if (errors.length > 0) {
    console.error(`源数据校验失败(${errors.length} 个问题):`)
    for (const error of errors) {
      console.error(`  - ${error}`)
    }
    process.exitCode = 1
    return
  }

  const series = buildSeriesPayload(sources)
  const canonicalJson = `${JSON.stringify(series, null, 1)}\n`
  const contentHash = createHash('sha256').update(canonicalJson, 'utf8').digest('hex')

  const result = {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    gameVersion,
    source: {
      auditRevision,
      sourceFiles: sourceFiles.map((name) => `sources/${name}`)
    },
    contentHash,
    series
  }

  const outputPath = resolve(args.output)
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(result, null, 1)}\n`, 'utf8')

  const lineStats = series
    .map(
      (entry) =>
        `${entry.id}: ${entry.weaponLines.length} 武器线, ${entry.weaponLines.reduce(
          (sum, line) => sum + line.stages.length,
          0
        )} 阶段`
    )
    .join('; ')
  console.log(`已写入 ${outputPath}`)
  console.log(`  ${lineStats}`)
  console.log(`  contentHash: ${contentHash}`)
}

main().catch((error) => {
  console.error(String(error))
  process.exitCode = 1
})
