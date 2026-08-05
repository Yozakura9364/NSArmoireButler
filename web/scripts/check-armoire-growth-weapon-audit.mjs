import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { isArmoireContractSchemaVersion } from './lib/shared.mjs'
import {
  EXPECTED_SERIES_COUNT,
  EXPECTED_STAGE_COUNT,
  SERIES,
  SOURCE_REPOSITORY,
  SOURCE_REVISION
} from './lib/growth-weapon-series.mjs'

/**
 * Check the T1 growth-weapon audit artifact against the shared series spec.
 *
 * The artifact must contain exactly the expected series/stages, every
 * expected achievement must have an entry (and vice versa), the duplicated
 * stage.achievementIds field must agree with entries, achievement categories
 * must belong to the series' category set, item references must be positive
 * integers with names (a missing items array is an error, not an empty list),
 * and the source block must be well-formed: either a local source with a
 * SHA-256 per CSV file (and no revision), or the pinned remote repository
 * with the expected revision (and no per-file hashes).
 *
 * Exit code 1 on any violation. Usage:
 *   node scripts/check-armoire-growth-weapon-audit.mjs [path]
 */

const DEFAULT_PATH = 'data/growth-weapons/audit.json'
const SOURCE_REPOSITORY_LOCAL = 'local'
const EXPECTED_SOURCE_FILES = new Set(['Achievement.csv', 'Item.csv'])
const SHA256_RE = /^[0-9a-f]{64}$/

async function main() {
  const path = resolve(process.argv[2] ?? DEFAULT_PATH)
  const text = await readFile(path, 'utf8')
  const audit = JSON.parse(text)

  const errors = []

  if (!isArmoireContractSchemaVersion(audit.schemaVersion, 'armoire.growthWeaponAudit.v1')) {
    errors.push(`schemaVersion 应为 armoire.growthWeaponAudit.v1,实际: ${audit.schemaVersion}`)
  }

  // 0. Source block: local (per-file SHA-256, no revision) or pinned remote
  //    (revision, no per-file hashes). Anything else is malformed.
  {
    const source = audit.source
    if (!source || typeof source !== 'object') {
      errors.push('source 缺失或不是对象')
    } else {
      const repository = source.repository
      if (repository !== SOURCE_REPOSITORY_LOCAL && repository !== SOURCE_REPOSITORY) {
        errors.push(`source.repository 应为 ${SOURCE_REPOSITORY_LOCAL} 或 ${SOURCE_REPOSITORY},实际: ${repository}`)
      }

      const files = source.files
      if (!Array.isArray(files) || files.length === 0) {
        errors.push('source.files 应为非空数组')
      } else if (repository === SOURCE_REPOSITORY_LOCAL) {
        if (source.revision !== undefined) {
          errors.push('本地来源(source.repository=local)不应声明 revision')
        }
        const seen = new Map()
        for (const file of files) {
          if (!file || typeof file !== 'object') {
            errors.push('本地来源的 files 每项应为对象')
            continue
          }
          if (!EXPECTED_SOURCE_FILES.has(file.name)) {
            errors.push(`本地来源文件应为 Achievement.csv / Item.csv,实际: ${JSON.stringify(file.name)}`)
          } else {
            seen.set(file.name, (seen.get(file.name) ?? 0) + 1)
          }
          if (typeof file.sha256 !== 'string' || !SHA256_RE.test(file.sha256)) {
            errors.push(`本地来源文件 ${file.name ?? '?'} 的 sha256 缺失或不是 64 位 hex`)
          }
        }
        for (const expected of EXPECTED_SOURCE_FILES) {
          const count = seen.get(expected) ?? 0
          if (count === 0) {
            errors.push(`本地来源缺少文件: ${expected}`)
          } else if (count > 1) {
            errors.push(`本地来源文件重复出现: ${expected}(${count} 次)`)
          }
        }
      } else {
        if (source.revision !== SOURCE_REVISION) {
          errors.push(`远程来源 revision 应为 ${SOURCE_REVISION},实际: ${source.revision}`)
        }
        const seen = new Map()
        for (const file of files) {
          if (!EXPECTED_SOURCE_FILES.has(file)) {
            errors.push(`远程来源 files 应为 Achievement.csv / Item.csv,实际项: ${JSON.stringify(file)}`)
          } else {
            seen.set(file, (seen.get(file) ?? 0) + 1)
          }
        }
        for (const expected of EXPECTED_SOURCE_FILES) {
          const count = seen.get(expected) ?? 0
          if (count === 0) {
            errors.push(`远程来源缺少文件: ${expected}`)
          } else if (count > 1) {
            errors.push(`远程来源文件重复出现: ${expected}(${count} 次)`)
          }
        }
        if (source.files && source.files.some((file) => typeof file === 'object')) {
          errors.push('远程来源不应包含按文件 sha256(请改用本地模式或统一 revision)')
        }
      }
    }
  }

  if (!Array.isArray(audit.series)) {
    errors.push('series 应为数组')
  } else {
    const seriesIds = new Set(Object.keys(SERIES))

    // 1. Series coverage: exactly the expected ids, no duplicates.
    const seenSeries = new Set()
    for (const series of audit.series) {
      if (!seriesIds.has(series.id)) {
        errors.push(`未知系列 id: ${series.id}`)
      }
      if (seenSeries.has(series.id)) {
        errors.push(`系列 id 重复: ${series.id}`)
      }
      seenSeries.add(series.id)
    }
    for (const expected of seriesIds) {
      if (!seenSeries.has(expected)) {
        errors.push(`缺少系列: ${expected}`)
      }
    }
    if (audit.series.length !== EXPECTED_SERIES_COUNT) {
      errors.push(`系列数量应为 ${EXPECTED_SERIES_COUNT},实际: ${audit.series.length}`)
    }

    let totalStages = 0
    let achievementRefCount = 0
    let itemRefCount = 0
    const seenAchievementIds = new Set()

    for (const series of audit.series) {
      const spec = SERIES[series.id]
      if (!spec) {
        continue
      }

      // 2. Stage coverage: exactly the expected stage ids for this series.
      const stageIds = new Set(Object.keys(spec.stages))
      const seenStages = new Set()
      for (const stage of series.stages ?? []) {
        if (!stageIds.has(stage.id)) {
          errors.push(`系列 ${series.id} 未知阶段: ${stage.id}`)
        }
        if (seenStages.has(stage.id)) {
          errors.push(`系列 ${series.id} 阶段重复: ${stage.id}`)
        }
        seenStages.add(stage.id)
      }
      for (const expected of stageIds) {
        if (!seenStages.has(expected)) {
          errors.push(`系列 ${series.id} 缺少阶段: ${expected}`)
        }
      }

      for (const stage of series.stages ?? []) {
        totalStages += 1
        const expectedIds = spec.stages[stage.id]
        if (!expectedIds) {
          continue
        }

        // 3. The duplicated stage.achievementIds field must agree with the
        //    shared spec (and, via the entries check below, with entries).
        if (!Array.isArray(stage.achievementIds)) {
          errors.push(`系列 ${series.id}/${stage.id} 缺少 achievementIds 数组`)
        } else if (stage.achievementIds.length !== expectedIds.length) {
          errors.push(
            `系列 ${series.id}/${stage.id} achievementIds 长度 ${stage.achievementIds.length} 与规格 ${expectedIds.length} 不符`
          )
        } else {
          for (let index = 0; index < expectedIds.length; index += 1) {
            if (stage.achievementIds[index] !== expectedIds[index]) {
              errors.push(
                `系列 ${series.id}/${stage.id} achievementIds[${index}] ${stage.achievementIds[index]} 与规格 ${expectedIds[index]} 不符`
              )
            }
          }
        }

        // 4. Entries exactly match the expected achievement ids, in order.
        const entryIds = (stage.entries ?? []).map((entry) => entry.achievementId)
        if (entryIds.length !== expectedIds.length) {
          errors.push(
            `系列 ${series.id}/${stage.id} 成就条目数 ${entryIds.length} 与规格 ${expectedIds.length} 不符`
          )
        }
        for (let index = 0; index < Math.min(entryIds.length, expectedIds.length); index += 1) {
          if (entryIds[index] !== expectedIds[index]) {
            errors.push(
              `系列 ${series.id}/${stage.id} 第 ${index} 条成就 ${entryIds[index]} 与规格 ${expectedIds[index]} 不符`
            )
          }
        }

        for (const entry of stage.entries ?? []) {
          achievementRefCount += 1
          const achId = entry.achievementId
          if (!Number.isInteger(achId) || achId <= 0) {
            errors.push(`无效成就 ID: ${achId} (${entry.achievementName ?? ''})`)
          }
          if (seenAchievementIds.has(achId)) {
            errors.push(`成就 ID 重复: ${achId} (${entry.achievementName ?? ''})`)
          }
          seenAchievementIds.add(achId)

          // 5. Achievement category must belong to the series' category set.
          const category = entry.achievementCategory
          if (category === undefined || category === null || category === '') {
            errors.push(`成就 ${achId} 缺少 achievementCategory`)
          } else if (!spec.cats.has(String(category))) {
            errors.push(
              `成就 ${achId} 类别 ${category} 不属于系列 ${series.id} 的类别集合 [${[...spec.cats].join(', ')}]`
            )
          }

          // 6. items must be present and an array; a missing array is an
          //    error (an empty list is fine, but absence means the builder
          //    changed its shape and the checker must not silently accept it).
          if (!Array.isArray(entry.items)) {
            errors.push(`成就 ${achId} 缺少 items 数组`)
            continue
          }
          for (const item of entry.items) {
            itemRefCount += 1
            if (!Number.isInteger(item.itemId) || item.itemId <= 0) {
              errors.push(`无效物品 ID: ${item.itemId} (${item.name ?? ''})`)
            }
            if (!item.name) {
              errors.push(`物品名称为空: ${item.itemId}`)
            }
          }
        }
      }
    }

    if (totalStages !== EXPECTED_STAGE_COUNT) {
      errors.push(`阶段总数应为 ${EXPECTED_STAGE_COUNT},实际: ${totalStages}`)
    }

    if (audit.achievementRefCount !== achievementRefCount) {
      errors.push(
        `achievementRefCount 声明 ${audit.achievementRefCount} 与实际 ${achievementRefCount} 不符`
      )
    }

    console.log(
      `系列: ${audit.series.length}, 阶段: ${totalStages}, 成就引用: ${achievementRefCount}, 物品引用: ${itemRefCount}`
    )
  }

  if (errors.length > 0) {
    console.error(`发现 ${errors.length} 个问题:`)
    for (const error of errors) {
      console.error(`  - ${error}`)
    }
    process.exitCode = 1
    return
  }

  console.log(`OK: ${path}`)
}

main().catch((error) => {
  console.error(String(error))
  process.exitCode = 1
})
