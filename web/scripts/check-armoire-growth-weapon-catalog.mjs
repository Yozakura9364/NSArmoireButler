import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { isArmoireContractSchemaVersion } from './lib/shared.mjs'

/**
 * Check the growth-weapon catalog artifact.
 *
 * Verifies:
 *   1. schemaVersion / generatedAt / gameVersion / source / contentHash shape
 *   2. contentHash matches a re-hash of the canonical series payload
 *   3. per-line: no duplicate stage ids, strictly increasing unique orders,
 *      no empty stages, positive integer achievementIds / itemIds
 *   4. materials: positive itemId and positive quantity (no zero/negative)
 *
 * Exit code 1 on any violation. Usage:
 *   node scripts/check-armoire-growth-weapon-catalog.mjs [path]
 */

const DEFAULT_PATH = 'public/data/armoire-growth-weapon-catalog.json'
const SCHEMA_VERSION = 'armoire.growthWeaponCatalog.v1'

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function positiveIntegerArray(value, label, errors) {
  if (!Array.isArray(value) || value.some((item) => !Number.isInteger(item) || item <= 0)) {
    errors.push(`${label} 应为正整数数组`)
    return false
  }
  return true
}

function canonicalJson(series) {
  return `${JSON.stringify(series, null, 1)}\n`
}

async function main() {
  const path = resolve(process.argv[2] ?? DEFAULT_PATH)
  const text = await readFile(path, 'utf8')
  const catalog = JSON.parse(text)

  const errors = []

  if (!isArmoireContractSchemaVersion(catalog.schemaVersion, SCHEMA_VERSION)) {
    errors.push(`schemaVersion 应为 ${SCHEMA_VERSION},实际: ${catalog.schemaVersion}`)
  }
  if (typeof catalog.generatedAt !== 'string' || Number.isNaN(Date.parse(catalog.generatedAt))) {
    errors.push('generatedAt 缺失或不是合法 ISO 时间')
  }
  if (typeof catalog.gameVersion !== 'string' || catalog.gameVersion.length === 0) {
    errors.push('gameVersion 缺失')
  }

  const source = catalog.source
  if (!isRecord(source)) {
    errors.push('source 缺失或不是对象')
  } else {
    if (typeof source.auditRevision !== 'string' || source.auditRevision.length === 0) {
      errors.push('source.auditRevision 缺失')
    }
    if (
      !Array.isArray(source.sourceFiles) ||
      source.sourceFiles.some((name) => typeof name !== 'string' || !name.endsWith('.json'))
    ) {
      errors.push('source.sourceFiles 应为 JSON 文件名数组')
    }
  }

  if (typeof catalog.contentHash !== 'string' || !/^[0-9a-f]{64}$/.test(catalog.contentHash)) {
    errors.push('contentHash 缺失或不是 64 位 hex')
  }

  if (!Array.isArray(catalog.series) || catalog.series.length === 0) {
    errors.push('series 应为非空数组')
  } else {
    const expectedHash = createHash('sha256')
      .update(canonicalJson(catalog.series), 'utf8')
      .digest('hex')
    if (catalog.contentHash !== expectedHash) {
      errors.push(`contentHash 与 series 内容不符(声明 ${catalog.contentHash},实测 ${expectedHash})`)
    }

    const seenSeriesIds = new Set()
    for (const series of catalog.series) {
      if (typeof series.id !== 'string' || series.id.length === 0) {
        errors.push('series.id 缺失')
      } else if (seenSeriesIds.has(series.id)) {
        errors.push(`series.id 重复: ${series.id}`)
      } else {
        seenSeriesIds.add(series.id)
      }

      if (!Array.isArray(series.weaponLines) || series.weaponLines.length === 0) {
        errors.push(`系列 ${series.id ?? '?'} weaponLines 应为非空数组`)
        continue
      }

      const seenLineIds = new Set()
      for (const line of series.weaponLines) {
        if (typeof line.id !== 'string' || line.id.length === 0) {
          errors.push(`系列 ${series.id ?? '?'} 存在无 id 的武器线`)
        } else if (seenLineIds.has(line.id)) {
          errors.push(`武器线 id 重复: ${series.id}/${line.id}`)
        } else {
          seenLineIds.add(line.id)
        }

        if (!Array.isArray(line.stages) || line.stages.length === 0) {
          errors.push(`武器线 ${series.id}/${line.id ?? '?'} stages 应为非空数组`)
          continue
        }

        const seenStageIds = new Set()
        const orders = []
        for (const stage of line.stages) {
          if (!isRecord(stage)) {
            errors.push(`武器线 ${series.id}/${line.id ?? '?'} stages 含非对象项`)
            continue
          }
          if (typeof stage.id !== 'string' || stage.id.length === 0) {
            errors.push(`武器线 ${series.id}/${line.id ?? '?'} 存在无 id 的阶段`)
          } else if (seenStageIds.has(stage.id)) {
            errors.push(`阶段 id 重复: ${series.id}/${line.id}/${stage.id}`)
          } else {
            seenStageIds.add(stage.id)
          }

          if (!Number.isInteger(stage.order) || stage.order <= 0) {
            errors.push(`阶段 ${series.id}/${line.id}/${stage.id ?? '?'} order 应为正整数`)
          } else {
            orders.push(stage.order)
          }

          const hasContent =
            (Array.isArray(stage.achievementIds) && stage.achievementIds.length > 0) ||
            (Array.isArray(stage.itemIds) && stage.itemIds.length > 0)
          if (!hasContent) {
            errors.push(`空阶段: ${series.id}/${line.id}/${stage.id ?? '?'}(既无 achievementIds 也无 itemIds)`)
          }

          positiveIntegerArray(stage.achievementIds, `阶段 ${series.id}/${line.id}/${stage.id ?? '?'} achievementIds`, errors)
          positiveIntegerArray(stage.itemIds, `阶段 ${series.id}/${line.id}/${stage.id ?? '?'} itemIds`, errors)

          if (stage.materials !== undefined && stage.materials !== null) {
            if (!Array.isArray(stage.materials)) {
              errors.push(`阶段 ${series.id}/${line.id}/${stage.id ?? '?'} materials 应为数组`)
            } else {
              for (const material of stage.materials) {
                if (!isRecord(material)) {
                  errors.push(`阶段 ${series.id}/${line.id}/${stage.id ?? '?'} materials 含非对象项`)
                  continue
                }
                if (!Number.isInteger(material.itemId) || material.itemId <= 0) {
                  errors.push(`阶段 ${series.id}/${line.id}/${stage.id ?? '?'} 素材 itemId 应为正整数`)
                }
                if (!Number.isInteger(material.quantity) || material.quantity <= 0) {
                  errors.push(`阶段 ${series.id}/${line.id}/${stage.id ?? '?'} 素材 quantity 应为正整数(拒绝零/负数量)`)
                }
                if (
                  material.scope !== undefined &&
                  material.scope !== 'perWeapon' &&
                  material.scope !== 'once'
                ) {
                  errors.push(`阶段 ${series.id}/${line.id}/${stage.id ?? '?'} 素材 scope 应为 perWeapon 或 once`)
                }
              }
            }
          }
        }

        const uniqueOrders = new Set(orders)
        if (orders.length !== uniqueOrders.size) {
          errors.push(`武器线 ${series.id}/${line.id ?? '?'} 存在重复 order: ${[...orders].sort((a, b) => a - b)}`)
        } else {
          const sorted = [...orders].sort((a, b) => a - b)
          for (let index = 1; index < sorted.length; index += 1) {
            if (sorted[index] <= sorted[index - 1]) {
              errors.push(`武器线 ${series.id}/${line.id ?? '?'} order 未严格递增`)
              break
            }
          }
        }
      }
    }
  }

  if (errors.length > 0) {
    console.error(`发现 ${errors.length} 个问题:`)
    for (const error of errors) {
      console.error(`  - ${error}`)
    }
    process.exitCode = 1
    return
  }

  const seriesStats = catalog.series
    .map(
      (series) =>
        `${series.id}: ${series.weaponLines.length} 线, ${series.weaponLines.reduce(
          (sum, line) => sum + line.stages.length,
          0
        )} 阶段`
    )
    .join('; ')
  console.log(`OK: ${path}`)
  console.log(`  ${seriesStats}`)
  console.log(`  contentHash: ${catalog.contentHash}`)
}

main().catch((error) => {
  console.error(String(error))
  process.exitCode = 1
})
