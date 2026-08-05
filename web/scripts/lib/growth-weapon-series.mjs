/**
 * Shared series/stage specification for the growth-weapon audit.
 *
 * Single source of truth consumed by both the audit builder and the
 * audit checker so the checker can detect incomplete artifacts (missing
 * series, missing stages, missing achievement entries, wrong categories)
 * instead of only structural issues.
 */

export const GAME_VERSION = '2026.07.16'

export const SOURCE_REPOSITORY = 'InfSein/ffxiv-datamining-mixed'
export const SOURCE_FOLDER = 'chs'
// Pin the remote URL to this commit so re-runs cannot silently drift to a
// newer master. Bump deliberately when re-auditing against a newer source.
export const SOURCE_REVISION = '1c60a8bd7f27683593066ccb4536f2531a4f2159'
export const SOURCE_COMMIT_DATE = '2026-07-28T07:27:29Z'
export const SOURCE_BASE_URL =
  `https://raw.githubusercontent.com/${SOURCE_REPOSITORY}/${SOURCE_REVISION}/${SOURCE_FOLDER}`

export const EXPECTED_SERIES_COUNT = 6
export const EXPECTED_STAGE_COUNT = 28

/** Per-series spec: id -> { cats, name, note, stages: { stageId -> achievementIds } } */
export const SERIES = {
  zodiac: {
    cats: new Set(['62', '63']),
    name: 'Zodiac 古武',
    note: '初始(完成任务“复苏的上古武器”)→ 魂灵 → 新星 → 镇魂 → 黄道武器 → 本我;136 为汇总成就',
    stages: {
      base: [129, 130, 131, 132, 133, 134, 135, 597, 598, 1053],
      soul: [925],
      nova: [926],
      zodiac: [1028],
      weapon: [1054],
      anima_self: [1081]
    }
  },
  anima: {
    cats: new Set(['64']),
    name: 'Anima 魂武/元灵武器',
    note: '初始 → 超导 → 领主 → 灵慧 → 血族 → 灵光;任务成就 1394(元灵武器研究者)',
    stages: {
      base: [1406, 1407, 1408, 1409, 1410, 1411, 1412, 1413, 1414, 1415, 1416, 1417, 1418],
      hyper: [1499, 1500, 1501, 1502, 1503, 1504, 1505, 1506, 1507, 1508, 1509, 1510, 1511],
      lord: [1605, 1606, 1607, 1608, 1609, 1610, 1611, 1612, 1613, 1614, 1615, 1616, 1617],
      wisdom: [1667, 1668, 1669, 1670, 1671, 1672, 1673, 1674, 1675, 1676, 1677, 1678, 1679],
      vampire: [1695, 1696, 1697, 1698, 1699, 1700, 1701, 1702, 1703, 1704, 1705, 1706, 1707],
      light: [1708, 1709, 1710, 1711, 1712, 1713, 1714, 1715, 1716, 1717, 1718, 1719, 1720]
    }
  },
  eureka: {
    cats: new Set(['66']),
    name: 'Eureka 优雷卡',
    note: '常风 → 元素 → 涌火 → 优雷卡(丰水);区域探索/剧情成就(cat49)不可自动证明,另列',
    stages: {
      anemos: [2030, 2031, 2032, 2033, 2034, 2035, 2036, 2037, 2038, 2039, 2040, 2041, 2042, 2043, 2044],
      element: [2082, 2083, 2084, 2085, 2086, 2087, 2088, 2089, 2090, 2091, 2092, 2093, 2094, 2095, 2096],
      pyros: [2143, 2144, 2145, 2146, 2147, 2148, 2149, 2150, 2151, 2152, 2153, 2154, 2155, 2156, 2157],
      hydatos: [2212, 2213, 2214, 2215, 2216, 2217, 2218, 2219, 2220, 2221, 2222, 2223, 2224, 2225, 2226]
    }
  },
  resistance: {
    cats: new Set(['68']),
    name: 'Resistance 义武/义军',
    note: '义军 → 回忆 → 裁决 → 女王麾下;任务成就 2670/2760/2884;区域成就(cat49/71)不可自动证明',
    stages: {
      base: [2569, 2570, 2571, 2572, 2573, 2574, 2575, 2576, 2577, 2578, 2579, 2580, 2581, 2582, 2583, 2584, 2585],
      memory: [2694, 2695, 2696, 2697, 2698, 2699, 2700, 2701, 2702, 2703, 2704, 2705, 2706, 2707, 2708, 2709, 2710],
      judgment: [2768, 2769, 2770, 2771, 2772, 2773, 2774, 2775, 2776, 2777, 2778, 2779, 2780, 2781, 2782, 2783, 2784],
      queen: [2857, 2858, 2859, 2860, 2861, 2862, 2863, 2864, 2865, 2866, 2867, 2868, 2869, 2870, 2871, 2872, 2873]
    }
  },
  manderville: {
    cats: new Set(['75']),
    name: 'Manderville 曼德维尔',
    note: '基础 → 惊异 → 威严 → 盈满;任务成就 3127(曼工出希货)',
    stages: {
      base: [3128, 3129, 3130, 3131, 3132, 3133, 3134, 3135, 3136, 3137, 3138, 3139, 3140, 3141, 3142, 3143, 3144, 3145, 3146],
      wonder: [3224, 3225, 3226, 3227, 3228, 3229, 3230, 3231, 3232, 3233, 3234, 3235, 3236, 3237, 3238, 3239, 3240, 3241, 3242],
      majestic: [3285, 3286, 3287, 3288, 3289, 3290, 3291, 3292, 3293, 3294, 3295, 3296, 3297, 3298, 3299, 3300, 3301, 3302, 3303],
      full: [3380, 3381, 3382, 3383, 3384, 3385, 3386, 3387, 3388, 3389, 3390, 3391, 3392, 3393, 3394, 3395, 3396, 3397, 3398]
    }
  },
  phantom: {
    cats: new Set(['81']),
    name: 'Phantom 幻境武器',
    note: '半影 → 本影 → 黯影 → 秘影;21 职业各一成就,骑士为剑+盾两件;任务成就 3938(幻境菜刀锻造师)',
    stages: {
      penumbra: [3638, 3639, 3640, 3641, 3642, 3643, 3644, 3645, 3646, 3647, 3648, 3649, 3650, 3651, 3652, 3653, 3654, 3655, 3656, 3657, 3658],
      umbra: [3752, 3753, 3754, 3755, 3756, 3757, 3758, 3759, 3760, 3761, 3762, 3763, 3764, 3765, 3766, 3767, 3768, 3769, 3770, 3771, 3772],
      shadow: [3842, 3843, 3844, 3845, 3846, 3847, 3848, 3849, 3850, 3851, 3852, 3853, 3854, 3855, 3856, 3857, 3858, 3859, 3860, 3861, 3862],
      secret: [3949, 3950, 3951, 3952, 3953, 3954, 3955, 3956, 3957, 3958, 3959, 3960, 3961, 3962, 3963, 3964, 3965, 3966, 3967, 3968, 3969]
    }
  }
}

/** Flattened list of { seriesId, stageId, achievementIds } for iteration. */
export function listStages() {
  const stages = []
  for (const [seriesId, spec] of Object.entries(SERIES)) {
    for (const [stageId, achievementIds] of Object.entries(spec.stages)) {
      stages.push({ seriesId, stageId, achievementIds })
    }
  }
  return stages
}
