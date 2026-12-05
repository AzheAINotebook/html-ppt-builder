# 原文十三张动图，逐个拆解

按正文出现顺序编号。每张动图都解码并抽取了不同时刻的画面。左列可打开原文对应的动态素材；帧数来自本次读取的 GIF。前两项另有长片公开运行代码可核对，后十一项给出独立实现方法。原作的图片和视频保留在作者的展示渠道。

| 动图 | 逐帧能看见的变化 | 用 HTML 实现时要做的事 |
|---|---|---|
| [01　从折线图冲出纸面](https://mmbiz.qpic.cn/sz_mmbiz_gif/IvuTlhgNNs4AVtBeYia36bcMeia0ibmJpTdzSq4QHdMzia2icBpzLOemPbNbaXzBWQu8GLokcet6rLWLGIMtTM1ibvYbZ5YE17V9EZfw7EuQjl3WY/640?wx_fmt=gif)（52 帧） | 起初能看见整块白色图板和贴底的细红线。线头抬起后，视角顺着断续折面上仰，白纸有了厚度与透视。 | 公开长片的入塔转场将退场画面作为纹理贴到新场景四个角；进入后视点随图线抬升。制作者要在切换前后对准纸的四个角。 |
| [02　拉远露出画格](https://mmbiz.qpic.cn/mmbiz_gif/IvuTlhgNNs4icxpsj6ZlexslsBicQ5vXAsEKsQF6FgbcC7aQJZeGB82hJARK1ssHMjSIh4qrMoynk4buHz6T3Lwupv9uTicP7IbgUyrqwickEXQ/640?wx_fmt=gif)（72 帧） | 白色图页占满画面，随后让出天空、弯折的长带、带上的多幅彩色画格，近处还有飘过的纸片。 | 长片在离开各场景时保存渲染纹理。结尾把纹理贴到沿曲线排布的纸面，移动相机。这样同一幅海面或地球能以缩小后的原貌再出现。 |
| [03　扫描环封面](https://mmbiz.qpic.cn/mmbiz_gif/IvuTlhgNNs7DUPXXm3SCZ6cREHBl6ReAy5wLiaGzXJaWFibP5ib4kDqTicmQdVib5s8pLmtodpdRPtX7HLXhVUkkSUfVw7HicGFyibIhgOv7aeKo3s/640?wx_fmt=gif)（36 帧） | 白橙标题基本固定。细环、长短刻度和局部亮弧围绕同一中心改变方位；横向细线穿过标题附近。 | 把标题放在独立 DOM 层。SVG 的每组刻度分别绕同一中心转动，只让亮弧扫过一小段。各层角速度略有差别。 |
| [04　文件进入浏览器](https://mmbiz.qpic.cn/sz_mmbiz_gif/IvuTlhgNNs5UekYkpUVh6l1J4YJYInu0jW675nbMmnNjmE1Ncqib3KHj6TehN1AQDt0FyXicbjPMrNGQ8OlNiav0cTwZVbsmjicWjuDR3kNiaA5g/640?wx_fmt=gif)（30 帧） | 金色文件轮廓、浏览器轮廓先出现；文件与窗口交叠时附近有小亮点，随后浏览器内出现页面骨架，下方补出网址。 | 建立文件、窗口、骨架、粒子四层。以同一进度驱动文件位置和缩放；到达交叠区再启动粒子并淡入内容。录制的动作可用关键帧，实际可拖时加 Pointer Events 和命中检测。 |
| [05　拖动静态与动态分界](https://mmbiz.qpic.cn/mmbiz_gif/IvuTlhgNNs6fIuxtqH7pu6ibrqEibFp0LufvbdDjLWL9HcuJX4618HFZCPUUaFibMhFue15JESkNt2iago85OevjrMVpATzXBEHwm9vWx6lg6Fg/640?wx_fmt=gif)（35 帧） | 分界线左右移动时两边柱子的横坐标连贯；灰柱和彩柱展露的宽度在变，彩色侧还有指标和沿线亮点。 | 把两层图按同一数据坐标铺满。把指针位置换成百分比，裁切上层并同步把手。SVG 曲线上用 getPointAtLength 取亮点。避免调整两张图各自的布局宽度。 |
| [06　轨道上的五个入口](https://mmbiz.qpic.cn/sz_mmbiz_gif/IvuTlhgNNs74QjKjkXF6njTQL4zUia0N1FdpVqa8VZibJFb1FDvE4sORic5mr1POKibTbKkOdRiavmzLUxSrQx7796TFa77o7ruaNVNBecj2jN2c/640?wx_fmt=gif)（50 帧） | 金色半透明叠片处于中央，亮点和标签沿倾斜的椭圆迁移，经过前后方时相互遮挡。 | 令角度随时间变化，用椭圆计算屏幕位置。按深度排序节点和叠片，标签作为独立命中目标。CSS 3D 或 Canvas 投影均可。 |
| [07　可抛掷的字](https://mmbiz.qpic.cn/sz_mmbiz_gif/IvuTlhgNNs4l1FuKicyuENLcrclRjUibibXXCibawOr3UzicKjYPnpicPmibPrOOWxYuHiaj7RLXTvNJuexJsU33HAkNDtTt7UV2GibI9PibkMZIPV3dU/640?wx_fmt=gif)（70 帧） | 红白字符落到下沿，旋转后散落在不同位置；有的仍在弹跳，地面与背景粒子保持稳定。 | 按字建立刚体，逐步更新速度、角度及碰撞。拖动时记录最后几次指针位置，释放时估算抛速；点击空白时给附近字符径向冲量。尾迹由历史位置绘制。 |
| [08　投票柱升起](https://mmbiz.qpic.cn/mmbiz_gif/IvuTlhgNNs75PaHq7UiaU4aI0CicOVBr4jtvMB9L4SEg8jiavnXMjJuAzpEoEGls21b72MeiagfLou9E7IgLBMxZYeMSJSjqib9NFmIPbVvUoZzQ/640?wx_fmt=gif)（36 帧） | 一开始三块金色底座都贴着地面。作出选择后柱体从底座向上长，柱顶亮粒闪动，柱上的百分比一起变化。 | 保存每项票数。每次选择都用新总票数重算全部百分比。以柱底为原点插值高度，柱顶、标签和粒子发射点共用当前高度。单机录屏无法验证联网汇总。 |
| [09　增长率改变整条曲线](https://mmbiz.qpic.cn/sz_mmbiz_gif/IvuTlhgNNs6cibAh2U0QQKPxjZACsGstPLrJkGjCTYjb7sTWA2RnTOXo53mzyHSrFL4iakuIUiaReqVTicZTB3zDY7u00MibeBrlcGkC3hxBxiaAY/640?wx_fmt=gif)（38 帧） | 月数为 12 时，8% 对应 2,332，调高后经过 6,176，到 25% 为 11,642。末柱依然接近同一高度，前几柱显著缩短。 | 从 1,000 起算，按月递推 11 次；用当前序列末值统一归一化柱高，曲线从相同柱顶取点。这样同一动作同时能看见斜率变化与真实用户数。 |
| [10　球体、章节、细节](https://mmbiz.qpic.cn/mmbiz_gif/IvuTlhgNNs7jXZ75icnSM4EjV7cVVo88SNIRiaf53Nl134djMC5bP4yS8JXTDXSbSSlSonMxRs9CvMIs0mAVz2x3nHyvZicbAZ0kGiav1spcnrY/640?wx_fmt=gif)（40 帧） | 开始是带经纬线的球；中段出现一组黄绿亮节点；最后呈现数层线框平面和上方一簇细密亮点。 | 给总览、章节和细节各建一层几何。过渡时插值相机到目标的位置及观察距离，在接近新层时混合两层透明度。这样靠近后能长出新细节。 |
| [11　线框模型换形与换色](https://mmbiz.qpic.cn/sz_mmbiz_gif/IvuTlhgNNs6VJtESvdnnibcib8ThcNW3JfgmRaz6de5X1SExVEkdknsRzSfjMSRmEickW5suAEbY8eic1fZBoDAcsZ3M1Exhic25dFhwicmrPGE18/640?wx_fmt=gif)（46 帧） | 主物体先是橙红色缠结，随后是金色环、紫色球，再到红色结。右侧有独立的小视窗，颜色可以与主物体呼应。 | 将几何、线色、角速度分成三个变量。圆环、球分别采样参数曲面，环面结沿中心线生成管道网格。色彩控制写入共享配色，模型旋转可持续。 |
| [12　一次生成六张小样](https://mmbiz.qpic.cn/mmbiz_gif/IvuTlhgNNs5TrqHuprbGfj4vic2WaETG64NWvZ39nocVfZrZqFrStic9K7slyjtu3pibRjJkWQnZ4ibPnN48lXibZ1fmR2LlFibS5hzmia8pWy9cXE/640?wx_fmt=gif)（16 帧） | 右侧原先留空，后来出现 3×2 的缩略页面，含数字、面积图、文字条等不同构图。 | 先定义六个卡槽，再按短延时依次显示边框、文字和图形。交付视觉示意可用本地确定性数据；要做真实生成则另接异步任务并逐项替换结果。 |
| [13　指针连接点阵](https://mmbiz.qpic.cn/mmbiz_gif/IvuTlhgNNs7OBH5jmOpytyyfb4TpxCialiahfU8ZnZH3lAWNEtGc0iadkjUSeDPNibSdet5PZ5cd17Fby7wsZ5XKLRq495EKeFibdib0ylEBfF42E/640?wx_fmt=gif)（48 帧） | 亮中心沿鼠标移动，周围点阵基本定在原位。靠近的点和中心连线，远处连线变淡或消失。 | 背景节点预计算。每帧只连接半径内的点，线透明度取 (1−距离/半径)²；缓动指针中心并叠加光晕与短脉冲。离开画布时衰减。 |

两段录像里还有图集中看不到的动作，例如锚链入水、骨牌倾倒、世界分屏，以及演示边界页的模型切换。可按时码阅读[201 秒长片技术拆解](./cinema-film.md)和[35 秒演示技术拆解](./cinema-short.md)。

[构建 2.0 互动课件](cinema-authoring.md)使用原生渲染器演示纸带、动力文字、增长、分界和线框。纸带使用作者提供的卡片，长片使用已播放场景的纹理快照。

核对入口包括[微信原文](https://mp.weixin.qq.com/s/uAIxKUZ6vE5D8PbtjpSP_g)、[长片在线演示](https://thelastboringslide.com/)、[长片英文单文件存档](https://github.com/op7418/nexttoken-topics/releases/tag/the-last-boring-slide)及[锐普作品页](https://www.aiyanshi.cn/work/2170)。曲线上取点可查 [MDN 的 SVG 接口说明](https://developer.mozilla.org/en-US/docs/Web/API/SVGGeometryElement/getPointAtLength)。
