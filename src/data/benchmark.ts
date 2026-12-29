import type { Assessment, Grades, Review } from '../lib/games/benchmark'

export const reviewDate = '2026-12-29'
const text = (zh: string, en: string) => ({ 'zh-CN': zh, 'en-US': en })

function sample(
  version: string,
  grades: Grades,
  loadMs: number,
  minTarget: number,
  maxTarget: number,
  zh: string,
  en: string
): Assessment {
  return { version, grades, loadMs, minTarget, maxTarget, observation: text(zh, en) }
}

export const reviews: Record<string, Review> = {
  'overloaded-delivery': {
    task: text(
      '核对至少 12 个餐盒、路程、倒计时和车速。接单后加速、转向，再刹车。',
      'Check for 12 or more boxes, distance, a timer and speed. Start a delivery, accelerate, steer and brake.'
    ),
    results: {
      'gpt-6-3-astra': sample(
        'fe74d1e58e56',
        [4, 4, 4, 4, 4],
        1258,
        42,
        58,
        '路程从 320 米降到 307 米，刹车后车速从 33 降到 10 km/h，12 盒都在。',
        'Distance fell from 320 to 307 m. Braking cut speed from 33 to 10 km/h. All 12 boxes stayed on.'
      ),
      'claude-sonnet-5-6': sample(
        '64bc1fbc24da',
        [4, 4, 4, 4, 4],
        1306,
        60.3,
        60.3,
        '接单后再点「出发」。路程从 300 米降到 290 米，刹车后车速从 29 降到 13 km/h，剩余 14 盒。',
        'A second Start button launched the order. Distance fell from 300 to 290 m and speed from 29 to 13 km/h, with 14 boxes left.'
      ),
      'deepseek-v4-1-flash': sample(
        'd39675f41ae9',
        [4, 4, 4, 4, 2],
        4367,
        56,
        56,
        '转弯时出现「盒子在晃」，12 盒都在。刹车后车速从 23 降到 4 km/h。首次加载超过 3 秒。',
        'The boxes wobbled during the turn. All 12 stayed on. Speed fell from 23 to 4 km/h. The first load took over 3 s.'
      )
    }
  },
  'reverse-mini-golf': {
    task: text(
      '核对洞号、至少三种机关、球手视线和起疑值。盯防时尝试转风车和放香蕉皮，观察球手是否发现。',
      'Check the hole number, three or more traps, the gaze cue and suspicion. Try the windmill and banana while watched and look for a detection penalty.'
    ),
    results: {
      'gpt-6-3-astra': sample(
        '17216dab8d84',
        [4, 4, 4, 4, 4],
        1293,
        38,
        70.2,
        '转动风车，起疑值从 0% 升到 40%。再放香蕉皮，升到 80%。',
        'Suspicion rose from 0% to 40% with the windmill and to 80% with the banana.'
      ),
      'claude-sonnet-5-6': sample(
        '8597dc38d05f',
        [4, 4, 4, 3, 3],
        2203,
        42,
        42,
        '风车进入冷却，球手发觉了动静。选择香蕉皮后，界面提示再点地面放置。',
        'The windmill entered cooldown and the golfer noticed. Selecting the banana prompted a second click on the ground.'
      ),
      'deepseek-v4-1-flash': sample(
        '2cd4d2a578a3',
        [4, 3, 4, 4, 4],
        1268,
        32,
        66,
        '三个机关都显示「被盯着」，起疑值保持为 0。看到了警告，未触发被发现后的惩罚。',
        'All three traps said the golfer was watching. Suspicion stayed at zero. The warning appeared but the penalty did not trigger.'
      )
    }
  },
  'ten-second-clone': {
    task: text(
      '核对十秒倒计时、轮次、分身和重录入口。移动后留下一次回放，再按 R 重录。',
      'Check the ten-second timer, round, ghost and rerecord control. Move, leave a replay and try R.'
    ),
    results: {
      'gpt-6-3-astra': sample(
        '8056f5101023',
        [4, 4, 4, 3, 4],
        1059,
        20,
        45,
        '按空格进入第二轮，幽灵数为 1。按 R 重录时，第一轮的分身仍在。手机选关控件短边为 20 px。',
        'Space started round two with one ghost. R kept the first ghost. The mobile level selector measured 20 px on its short side.'
      ),
      'claude-sonnet-5-6': sample(
        'e54c68e00c91',
        [4, 4, 4, 3, 3],
        1803,
        32.4,
        32.4,
        '按空格后提示「第 1 个分身已留下」，轮次变为 2。按 R 出现「重录本轮」。',
        'Space confirmed the first ghost and advanced to round two. R displayed a rerecord message.'
      ),
      'deepseek-v4-1-flash': sample(
        'eb7bdd1750a5',
        [4, 4, 3, 4, 4],
        1445,
        38,
        46,
        '倒计时结束后第一轮封存，进入第二轮。另一次按 R 恢复到 10 秒。手机首屏抽到的具名控件字号均小于 14 px。',
        'The timer expired and round two began. In a separate run R restored 10 s. Sampled mobile controls used text under 14 px.'
      )
    }
  },
  'echo-field': {
    task: text(
      '核对三天日程、舞台信息、地图和语言入口。打开时间表与场地地图，再切到英文。',
      'Check the three-day schedule, stage information, map and language control. Visit the schedule and map, then switch to English.'
    ),
    results: {
      'gpt-6-3-astra': sample(
        'dc581aec77a2',
        [4, 4, 4, 3, 4],
        668,
        16.8,
        48,
        '地图显示四个舞台。切换后导航显示 Schedule 和 Map。语言按钮短边约 17 px。',
        'The map showed four stages. Navigation changed to Schedule and Map. The language control measured about 17 px on its short side.'
      ),
      'claude-sonnet-5-6': sample(
        '147e04c9a273',
        [4, 4, 4, 3, 3],
        1520,
        38,
        38,
        '日程中可见四个舞台。打开地图再切换语言，标题和日期都变成英文。',
        'The schedule listed four stages. Switching languages on the map changed both headings and dates.'
      ),
      'deepseek-v4-1-flash': sample(
        '62876b190a74',
        [4, 4, 4, 4, 3],
        1877,
        30,
        48.2,
        '阵容页标注 48 场。切换语言后，场地页显示英文舞台名和正在演出的节目。',
        'The lineup listed 48 shows. After the switch the venue page showed English stage names and current performances.'
      )
    }
  },
  obsidian: {
    task: text(
      '核对 3D 车、爆炸视图、部件说明和配置器。打开拆解与定制，选择加价 8,000 元的车漆。',
      'Check the 3D car, exploded view, part descriptions and configurator. Inspect the parts and select an ¥8,000 paint upgrade.'
    ),
    results: {
      'gpt-6-3-astra': sample(
        '5e36f600ecdf',
        [4, 4, 4, 4, 3],
        1864,
        28,
        44,
        '从爆炸视图进入个性定制。选深海蓝后，价格从 319,800 元变成 327,800 元。',
        'The exploded view led to the configurator. Deep blue raised the price from ¥319,800 to ¥327,800.'
      ),
      'claude-sonnet-5-6': sample(
        'a00611488a51',
        [4, 4, 4, 2, 3],
        1765,
        18,
        18,
        '爆炸视图列出八个部件。熔岩红使总价从 259,800 元变成 267,800 元。手机首屏抽到的三个导航控件高 18 px。',
        'The exploded view listed eight parts. Red raised the price from ¥259,800 to ¥267,800. Three sampled mobile links were 18 px tall.'
      ),
      'deepseek-v4-1-flash': sample(
        '57aa5a3729bf',
        [4, 4, 4, 4, 3],
        1526,
        27.2,
        44,
        '解构区可见七个部件的说明。选深海蓝后，价格从 368,000 元变成 376,000 元。',
        'The breakdown described seven parts. Deep blue raised the price from ¥368,000 to ¥376,000.'
      )
    }
  }
}
