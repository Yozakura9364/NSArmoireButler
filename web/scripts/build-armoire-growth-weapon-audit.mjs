import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { loadSheetRows, parseInteger } from './lib/shared.mjs'
import {
  GAME_VERSION,
  SERIES,
  SOURCE_BASE_URL,
  SOURCE_COMMIT_DATE,
  SOURCE_FOLDER,
  SOURCE_REPOSITORY,
  SOURCE_REVISION
} from './lib/growth-weapon-series.mjs'

/**
 * Build the T1 growth-weapon series audit from FFXIV datamining CSV.
 *
 * Input:  Achievement.csv + Item.csv (chs locale) — either from a local
 *         --source-dir or fetched from the InfSein/ffxiv-datamining-mixed
 *         raw GitHub URL pinned to SOURCE_REVISION.
 * Output: web/data/growth-weapons/audit.json
 *
 * Provenance is never claimed blindly:
 *   - Remote mode: the URL is pinned to SOURCE_REVISION and that revision is
 *     written to audit.source.
 *   - Local mode (--source-dir): the SHA-256 of each CSV is recorded instead;
 *     audit.source.revision is omitted so the artifact does not pretend to
 *     come from the pinned commit.
 *
 * Missing achievement rows are a hard error (not silently skipped) so an
 * outdated/incomplete CSV cannot produce a "complete-looking" audit.
 *
 * Matching rule: for every achievement in the five series categories, the
 * description is stripped of quest names (quoted text) and leading verbs
 * ("完成任务"/"获得"/"装备"), then split on 和/与/、/及. Each fragment that
 * exactly matches an Item.csv Name is recorded with its ItemId.
 *
 * The audit is a research artifact: it lists stage achievements + stage
 * weapon items parsed from achievement text. It does NOT claim material
 * requirements or quest-state evidence — those are T4+ work.
 */

const DEFAULT_OUTPUT = 'data/growth-weapons/audit.json'

function parseArgs(argv) {
  const args = { output: DEFAULT_OUTPUT, sourceDir: '' }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help' || arg === '-h') {
      args.help = true
      continue
    }
    if (arg === '--source-dir') {
      args.sourceDir = resolve(argv[index + 1] ?? '')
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
  console.log(`Build the T1 growth-weapon series audit from FFXIV datamining CSV.

Usage: node scripts/build-armoire-growth-weapon-audit.mjs [options]

Options:
  --source-dir <dir>  Local dir containing Achievement.csv + Item.csv (chs).
                      When omitted, CSV is fetched from the raw GitHub URL
                      pinned to revision ${SOURCE_REVISION}.
  --output <file>     Output JSON path. Default: ${DEFAULT_OUTPUT}
  -h, --help          Show this help.

Remote source (pinned): ${SOURCE_REPOSITORY}@${SOURCE_REVISION}
  (${SOURCE_COMMIT_DATE}), folder ${SOURCE_FOLDER}.
`)
}

async function readSourceFile(fileName, args) {
  if (args.sourceDir) {
    return readFile(join(args.sourceDir, fileName), 'utf8')
  }
  const url = `${SOURCE_BASE_URL}/${fileName}`
  const response = await fetch(url, {
    headers: { 'User-Agent': 'NightingaleSilence NSArmoire audit builder' }
  })
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`)
  }
  return response.text()
}

function sha256Hex(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

const SPLIT_RE = /[和与、及]/
const LEAD_RE = /^[，,]?(获得|持有或装备|装备|完成任务)/

function stripLead(text) {
  let current = text
  for (;;) {
    const next = current.replace(LEAD_RE, '')
    if (next === current) {
      return current
    }
    current = next
  }
}

function extractItemNames(desc) {
  // Remove quoted quest/series names first, then strip leading verbs,
  // then split on conjunctions. Fragments that exactly match Item.csv
  // Name become item candidates.
  const text = stripLead(desc.replace(/“([^”]+)”/g, ''))
    .replace(/。|：|，/g, '')
    .trim()
  return text.split(SPLIT_RE).map((part) => part.trim()).filter(Boolean)
}

function buildAudit({ achievementRows, itemRows, source }) {
  const achievements = new Map()
  for (const row of achievementRows) {
    const key = parseInteger(row['#'])
    if (key > 0) {
      achievements.set(key, {
        key,
        category: String(row.AchievementCategory ?? ''),
        name: String(row.Name ?? ''),
        desc: String(row.Description ?? '')
      })
    }
  }

  const itemNameToId = new Map()
  for (const row of itemRows) {
    const key = parseInteger(row['#'])
    const name = String(row.Name ?? '').trim()
    if (key > 0 && name && !itemNameToId.has(name)) {
      itemNameToId.set(name, key)
    }
  }

  const result = {
    schemaVersion: 'armoire.growthWeaponAudit.v1',
    generatedAt: new Date().toISOString(),
    gameVersion: GAME_VERSION,
    source,
    series: []
  }

  let achievementRefCount = 0

  for (const [seriesId, spec] of Object.entries(SERIES)) {
    const seriesOut = { id: seriesId, name: spec.name, note: spec.note, stages: [] }
    for (const [stageId, achievementIds] of Object.entries(spec.stages)) {
      const entries = []
      for (const achievementId of achievementIds) {
        const ach = achievements.get(achievementId)
        if (!ach) {
          throw new Error(
            `成就 ${achievementId} 在 ${seriesId}/${stageId} 中缺失:CSV 未包含该行(源可能过期或规格错误)`
          )
        }
        const items = []
        for (const name of extractItemNames(ach.desc)) {
          const itemId = itemNameToId.get(name)
          if (itemId !== undefined) {
            items.push({ name, itemId })
          }
        }
        entries.push({
          achievementId: ach.key,
          achievementName: ach.name,
          achievementCategory: ach.category,
          desc: ach.desc,
          items
        })
        achievementRefCount += 1
      }
      seriesOut.stages.push({ id: stageId, achievementIds, entries })
    }
    result.series.push(seriesOut)
  }

  result.achievementRefCount = achievementRefCount
  return result
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    printHelp()
    return
  }

  const [achievementCsv, itemCsv] = await Promise.all([
    readSourceFile('Achievement.csv', args),
    readSourceFile('Item.csv', args)
  ])

  const source = args.sourceDir
    ? {
        repository: 'local',
        files: [
          { name: 'Achievement.csv', sha256: sha256Hex(achievementCsv) },
          { name: 'Item.csv', sha256: sha256Hex(itemCsv) }
        ]
      }
    : {
        repository: SOURCE_REPOSITORY,
        folder: SOURCE_FOLDER,
        revision: SOURCE_REVISION,
        commitDate: SOURCE_COMMIT_DATE,
        files: ['Achievement.csv', 'Item.csv']
      }

  const audit = buildAudit({
    achievementRows: loadSheetRows(achievementCsv),
    itemRows: loadSheetRows(itemCsv),
    source
  })

  const outputPath = resolve(args.output)
  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(audit, null, 1)}\n`, 'utf8')

  const stats = audit.series.map((series) => {
    const achievements = series.stages.reduce(
      (sum, stage) => sum + stage.entries.length,
      0
    )
    const items = series.stages.reduce(
      (sum, stage) => sum + stage.entries.reduce((s, e) => s + e.items.length, 0),
      0
    )
    return `${series.id}: ${series.stages.length} 阶段, ${achievements} 成就, ${items} 物品`
  })
  console.log(`已写入 ${outputPath}`)
  for (const line of stats) {
    console.log(`  ${line}`)
  }
  console.log(`来源: ${args.sourceDir ? '本地 CSV(SHA-256 已记录)' : `${SOURCE_REPOSITORY}@${SOURCE_REVISION}`}`)
}

main().catch((error) => {
  console.error(String(error))
  process.exitCode = 1
})
