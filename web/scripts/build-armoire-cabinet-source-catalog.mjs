import { readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { cleanText, loadSheetRows, parseInteger, readJsonFile } from './lib/shared.mjs'

// 收藏柜来源事实表构建：从官方解包 CSV 与自建商城目录提取每件收藏柜物品的
// 商城/成就/兑换命中事实，交给前端多阶段规则引擎分类。
//
// Quest.csv 任务奖励事实默认剔除（2026-08-04 实测结论，见 docs/api/nsarmoire.md）：
// - Item{Reward}[N] 列类型为 Row（跨表链接，裸 row key），全表仅 5 个非零值，
//   既不命中 Item 键空间（chs Item.csv 最大 key 52800）也不命中 EventItem 键空间
//   （2000000-2003843），也无法按 (块索引 << 16) | rowId 还原为有效物品；
// - OptionalItem{Reward}[N] 列虽为 Item 类型但全表为零；
// - 以上 5 个值经逐列对齐核对排除错位，判定为上游导出噪音，不可用。
// 可用 --with-quest-csv 重新启用扫描（供未来数据源修复后复核）。
//
// 版本信息（xivapi ffxiv-datamining-patches）仓库无 LICENSE 文件，默认不接入；
// 需要时通过 --patches-file 传入自行准备的 itemId -> patch 映射。
//
// 网络：远程拉取失败时会给出 --source-dir / HTTPS_PROXY 提示；
// Node 24+ 的 fetch 通过 NODE_USE_ENV_PROXY 环境变量感知代理，脚本默认开启。
const DEFAULT_BASE_URL =
  'https://raw.githubusercontent.com/InfSein/ffxiv-datamining-mixed/master/chs'
const DEFAULT_CATALOG = 'public/data/armoire-catalog.json'
const DEFAULT_STORE_CATALOG = 'public/data/armoire-store-catalog.json'
const DEFAULT_OUTPUT = 'public/data/armoire-cabinet-source-catalog.json'
const SCHEMA_VERSION = 'armoire.cabinetSourceCatalog.v1'
const REQUIRED_FILES = ['Achievement.csv', 'SpecialShop.csv']
const QUEST_FILE = 'Quest.csv'
const QUEST_REWARD_COLUMN_PATTERN = /^(?:Item|OptionalItem)\{Reward\}\[\d+\]$/
const SPECIAL_SHOP_RECEIVE_COLUMN_PATTERN = /^Item\{Receive\}\[\d+\]\[\d+\]$/

process.env.NODE_USE_ENV_PROXY ??= '1'

function parseArgs(argv) {
  const args = {
    baseUrl: DEFAULT_BASE_URL,
    catalog: DEFAULT_CATALOG,
    output: DEFAULT_OUTPUT,
    patchesFile: '',
    sourceDir: '',
    storeCatalog: DEFAULT_STORE_CATALOG,
    strict: false,
    withQuestCsv: false
  }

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

    if (arg === '--catalog') {
      args.catalog = argv[index + 1] ?? DEFAULT_CATALOG
      index += 1
      continue
    }

    if (arg === '--store-catalog') {
      args.storeCatalog = argv[index + 1] ?? DEFAULT_STORE_CATALOG
      index += 1
      continue
    }

    if (arg === '--output') {
      args.output = argv[index + 1] ?? DEFAULT_OUTPUT
      index += 1
      continue
    }

    if (arg === '--patches-file') {
      args.patchesFile = argv[index + 1] ?? ''
      index += 1
      continue
    }

    if (arg === '--base-url') {
      args.baseUrl = (argv[index + 1] ?? DEFAULT_BASE_URL).replace(/\/$/, '')
      index += 1
      continue
    }

    if (arg === '--with-quest-csv') {
      args.withQuestCsv = true
      continue
    }

    if (arg === '--strict') {
      args.strict = true
      continue
    }

    throw new Error(`Unknown argument: ${arg}`)
  }

  return args
}

function printHelp() {
  console.log(`Build NSArmoire cabinet item source facts from FFXIV datamining CSV.

Usage:
  node scripts/build-armoire-cabinet-source-catalog.mjs
  node scripts/build-armoire-cabinet-source-catalog.mjs --source-dir <datamining chs dir>

Options:
  --source-dir <dir>    Read CSV files from a local directory instead of GitHub raw URLs.
  --catalog <file>      Base armoire catalog (cabinet item universe). Default: ${DEFAULT_CATALOG}
  --store-catalog <file> Store catalog for cash-shop hits. Default: ${DEFAULT_STORE_CATALOG}
  --output <file>       Output JSON path. Default: ${DEFAULT_OUTPUT}
  --patches-file <file> Optional JSON mapping itemId -> patch id, merged as patchId.
                        xivapi ffxiv-datamining-patches has no LICENSE and is not fetched.
  --with-quest-csv      Also scan Quest.csv reward columns (disabled by default; see header note).
  --strict              Fail when any promised fact source yields zero hits.
  --base-url <url>      Remote base URL. Default: ${DEFAULT_BASE_URL}
`)
}

function isNetworkError(error) {
  return (
    error?.cause?.code === 'ENOENT' ||
    error?.cause?.code === 'ENOTFOUND' ||
    error?.cause?.code === 'EAI_AGAIN' ||
    error?.cause?.code === 'ECONNREFUSED' ||
    error?.cause?.code === 'ETIMEDOUT' ||
    error?.code === 'ENOENT' ||
    error?.code === 'ENOTFOUND' ||
    error?.code === 'EAI_AGAIN'
  )
}

async function readSourceFile(fileName, args) {
  if (args.sourceDir) {
    return readFile(join(args.sourceDir, fileName), 'utf8')
  }

  const url = `${args.baseUrl}/${fileName}`

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'NightingaleSilence NSArmoire catalog builder'
      }
    })

    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`)
    }

    return await response.text()
  } catch (error) {
    if (isNetworkError(error)) {
      console.error(`无法下载 ${url}`)
      console.error('网络/DNS 解析失败，可选处理方式：')
      console.error('  1. 手动下载 CSV 后用 --source-dir <本地 chs 目录> 重跑；')
      console.error(
        '  2. 走代理：设置 HTTPS_PROXY（Node 24+ 需 NODE_USE_ENV_PROXY=1，本脚本已默认开启）。'
      )
    }

    throw new Error(`${fileName}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

function createFacts(itemId) {
  return {
    itemId,
    storeOutfits: [],
    achievementIds: [],
    achievementNames: [],
    questIds: [],
    questNames: [],
    shopNames: []
  }
}

function pushUnique(list, value) {
  if (value && !list.includes(value)) {
    list.push(value)
  }
}

function buildStoreOutfitHits(storeCatalog, cabinetItemIds) {
  const hits = new Map()

  for (const outfit of storeCatalog.outfits ?? []) {
    const outfitName = cleanText(outfit.localizedNames?.['zh-CN'] ?? '') || cleanText(outfit.name)

    for (const itemId of outfit.itemIds ?? []) {
      if (!cabinetItemIds.has(itemId)) {
        continue
      }

      const outfits = hits.get(itemId) ?? []

      if (!outfits.some((entry) => entry.id === outfit.id)) {
        outfits.push({ id: outfit.id, name: outfitName })
      }

      hits.set(itemId, outfits)
    }
  }

  return hits
}

function collectAchievementFacts(achievementRows, cabinetItemIds, factsByItemId) {
  for (const row of achievementRows) {
    const itemId = parseInteger(row.Item)

    if (!cabinetItemIds.has(itemId)) {
      continue
    }

    const facts = factsByItemId.get(itemId) ?? createFacts(itemId)
    pushUnique(facts.achievementIds, parseInteger(row['#']))
    pushUnique(facts.achievementNames, cleanText(row.Name))
    factsByItemId.set(itemId, facts)
  }
}

function collectQuestFacts(questRows, cabinetItemIds, factsByItemId) {
  for (const row of questRows) {
    const questId = parseInteger(row['#'])
    const questName = cleanText(row.Name)
    const rewardItemIds = Object.entries(row)
      .filter(([column]) => QUEST_REWARD_COLUMN_PATTERN.test(column))
      .map(([, value]) => parseInteger(value))
      .filter((itemId) => cabinetItemIds.has(itemId))

    for (const itemId of rewardItemIds) {
      const facts = factsByItemId.get(itemId) ?? createFacts(itemId)
      pushUnique(facts.questIds, questId)
      pushUnique(facts.questNames, questName)
      factsByItemId.set(itemId, facts)
    }
  }
}

function collectSpecialShopFacts(specialShopRows, cabinetItemIds, factsByItemId) {
  for (const row of specialShopRows) {
    const shopName = cleanText(row.Name)
    const receiveItemIds = Object.entries(row)
      .filter(([column]) => SPECIAL_SHOP_RECEIVE_COLUMN_PATTERN.test(column))
      .map(([, value]) => parseInteger(value))
      .filter((itemId) => cabinetItemIds.has(itemId))

    for (const itemId of receiveItemIds) {
      const facts = factsByItemId.get(itemId) ?? createFacts(itemId)
      pushUnique(facts.shopNames, shopName)
      factsByItemId.set(itemId, facts)
    }
  }
}

function compactFacts(facts) {
  return Object.fromEntries(
    Object.entries(facts).filter(
      ([key, value]) => key === 'itemId' || (Array.isArray(value) && value.length > 0)
    )
  )
}

// 承诺的事实来源 0 命中时必须显式告警，不允许静默通过。
function reportSourceHitCounts(items, args) {
  const hitCountBy = (selector) => Object.values(items).filter(selector).length
  const counts = [
    ['store', hitCountBy((facts) => facts.storeOutfits)],
    ['achievement', hitCountBy((facts) => facts.achievementIds)],
    ['exchange', hitCountBy((facts) => facts.shopNames)]
  ]

  if (args.withQuestCsv) {
    counts.push(['quest', hitCountBy((facts) => facts.questIds)])
  }

  console.log(`hits: ${counts.map(([name, count]) => `${name}=${count}`).join(' ')}`)

  const emptySources = counts.filter(([, count]) => count === 0).map(([name]) => name)

  if (emptySources.length > 0) {
    console.warn(`⚠ 警告：以下承诺的事实来源 0 命中，请检查数据源或解析逻辑: ${emptySources.join(', ')}`)

    if (args.strict) {
      throw new Error(`zero-hit fact sources in --strict mode: ${emptySources.join(', ')}`)
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))

  if (args.help) {
    printHelp()
    return
  }

  const catalog = await readJsonFile(args.catalog)
  const storeCatalog = await readJsonFile(args.storeCatalog)
  const cabinetItemIds = new Set(
    (catalog.cabinetItemIds ?? []).filter((itemId) => Number.isInteger(itemId) && itemId > 0)
  )

  if (cabinetItemIds.size === 0) {
    throw new Error('Base catalog has no cabinet item ids')
  }

  const csvByFileName = {}

  for (const fileName of REQUIRED_FILES) {
    csvByFileName[fileName] = await readSourceFile(fileName, args)
  }

  const factsByItemId = new Map()
  const storeOutfitHits = buildStoreOutfitHits(storeCatalog, cabinetItemIds)

  for (const [itemId, outfits] of storeOutfitHits) {
    const facts = factsByItemId.get(itemId) ?? createFacts(itemId)
    facts.storeOutfits = outfits
    factsByItemId.set(itemId, facts)
  }

  collectAchievementFacts(
    loadSheetRows(csvByFileName['Achievement.csv']),
    cabinetItemIds,
    factsByItemId
  )
  collectSpecialShopFacts(
    loadSheetRows(csvByFileName['SpecialShop.csv']),
    cabinetItemIds,
    factsByItemId
  )

  if (args.withQuestCsv) {
    collectQuestFacts(
      loadSheetRows(await readSourceFile(QUEST_FILE, args)),
      cabinetItemIds,
      factsByItemId
    )
  }

  if (args.patchesFile) {
    const patches = await readJsonFile(args.patchesFile)

    for (const [rawItemId, patchId] of Object.entries(patches)) {
      const itemId = parseInteger(rawItemId)

      if (!cabinetItemIds.has(itemId) || typeof patchId !== 'string' || !patchId.trim()) {
        continue
      }

      const facts = factsByItemId.get(itemId) ?? createFacts(itemId)
      facts.patchId = patchId.trim()
      factsByItemId.set(itemId, facts)
    }
  }

  const items = Object.fromEntries(
    Array.from(factsByItemId.entries())
      .sort(([left], [right]) => left - right)
      .map(([itemId, facts]) => [itemId, compactFacts(facts)])
  )

  const sources = [
    {
      name: 'ffxiv-datamining-mixed (chs)',
      url: 'https://github.com/InfSein/ffxiv-datamining-mixed',
      note: 'Achievement.csv / SpecialShop.csv 官方解包数据'
    },
    {
      name: 'armoire-store-catalog',
      url: 'https://github.com/Yozakura9364/NSArmoireButler',
      note: '自建国服+国际服商城目录；不使用 GPL-3.0 的 LuminaSupplemental'
    },
    {
      name: 'xivapi ffxiv-datamining-patches',
      url: 'https://github.com/xivapi/ffxiv-datamining-patches',
      note: '仓库未提供 LICENSE，默认不接入；版本信息仅通过 --patches-file 外部注入'
    }
  ]

  if (args.withQuestCsv) {
    sources[0].note = 'Achievement.csv / SpecialShop.csv / Quest.csv 官方解包数据'
  }

  const output = {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    sources,
    items
  }

  await writeFile(args.output, `${JSON.stringify(output, null, 2)}\n`, 'utf8')

  console.log(`Wrote ${Object.keys(items).length} cabinet source facts to ${args.output}`)
  reportSourceHitCounts(items, args)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
