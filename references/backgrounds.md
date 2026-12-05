# 背景素材与选择

## 从一套汇报开始

用户说「做五页经营汇报，开场有一点动感，数据页要能打印」，可在新作者稿顶层写入下面的策略，沿用已有的 `slides`、`theme` 和 `tokens`。

```json
{
  "backgroundPolicy": {
    "mode": "auto",
    "style": "business",
    "brief": "开场有一点动感，数据页要能打印"
  }
}
```

`style` 支持 `business`（经营汇报）、`editorial`（叙事或战略报告）、`technical`（技术说明）、`launch`（发布演示）。`brief` 记录与背景有关的用户原意。遇到「只用品牌色」「首页用我附的照片」等具体要求，由制作者将偏好落实到主题或对应页面。新稿可启用 `auto`，旧稿未填写全局或逐页背景字段时，继续使用原主题。

整套希望沿用主题、仅在指定几页加背景时，使用 `"mode":"off"` 并在目标页指定预设。整套背景需要静止时，在策略内加 `"motion":"still"`。逐页明确的选择优先于整套策略。

## 选用哪一款

| 页面任务 | 可选预设 | 适合怎样放内容 |
|---|---|---|
| 年度战略封面、叙事开场 | `granite-ridges` 山脊摄影 | 让山体落在画面下方，标题压在留白区。 |
| 财务、经营数据、表格 | `saint-petersburg` 雾蓝、`cloudy-knoxville` 灰白 | 配深色坐标、数值和图例。同组数据页沿用一种底色。 |
| 主题引入、技术方法、流程 | `topography` 等高线、`circuit-board` 电路纹 | 纹理占侧边，给文本、结构图中心留白。图或截图已经很密时，选静态浅底。 |
| 从一个问题转入下一章 | `fractal-mountains` 分形山脊 | 保留山形轮廓，配一句提问或结论。 |
| 发布会、技术开场 | `aurora-mesh` 光场、`blueprint-grid` 扫描蓝图 | 光场适合产品开场，蓝图用于明确的工程主题。减少动态和打印时使用静态画面。 |

如果页内已经有翻卡、参数推演或连续步骤，把听众的注意力留给主要动作。用户说「背景别动」，在背景字段设置 `motion: "still"`。用户明确要求所有动画都关时，还要相应调整标题入场与内容动画。

## 局部改稿

| 请求 | 作者稿修改 |
|---|---|
| 「只把第 3 页换成灰白」 | 找到当前第 3 页的 `id`，仅在该对象填写 `"background": "cloudy-knoxville"`。 |
| 「保留光场配色，但背景静止」 | `"background": {"preset":"aurora-mesh","motion":"still"}`。 |
| 「用我的车间照片做封面」 | 在封面写 `"background": {"src":"images/workshop.webp","alt":"生产车间全景"}`。路径相对作者稿；生成时嵌入，发送成品前检查所用照片与授权。 |
| 「这页保留主题底色」 | `"background": "none"`。 |

先运行 `python scripts/build_deck.py deck.json --outline`，再运行 `python scripts/build_deck.py deck.json report.html`。查看选型时可生成 `python scripts/build_background_gallery.py 背景选型.html`。在选型页输入自己的标题、切换背景，或关掉文字检查原图的主体位置。

用户确认一版视觉后，把大纲里选中的预设 ID 写回对应作者页的 `background`；选用主题底的页记为 `none`。这样即使调换章节、增减图表，已确认的构图仍跟随原页面。用户要求重新自动选材时，将该页改回 `auto`。

## 素材和署名

每个预设在 [registry.json](../assets/backgrounds/registry.json) 登记原作、作者、逐项许可、改动和构图建议。新增条目时核对具体作品的许可，保留对应声明。构建只嵌入用到的素材和署名。用户本次提供的图片只随相应课件使用；公开素材库由明确入选、可分发的作品组成。
