# 配乐来源记录（本机 Suno）

三首游戏配乐由本机 `suno-cli`（`D:\works\gospace\suno\suno-cli.exe`，apiframe 的 Suno 接口，模型 `V4_5PLUS`，Instrumental）于 2026-12-26 生成；每次请求返回两个候选，各选用其中一首转为 `public/audio/` 下的运行时曲目。原始候选、封面与 API 清单保留在 `.suno/`（已加入 `.gitignore`，不进入版本库）。CDN 链接 90 天后失效，本项目只使用本地 MP3，不依赖 CDN。

| 游戏时段 | 运行时文件 | 选用曲目 | 原始标题 | 时长 | 生成任务 ID |
|---|---|---|---|---|---|
| 清晨 / 白天 | `public/audio/day.mp3` | track_02 | Hand-Valley Morning | 164.6 s | `cca5779b-9297-4ffe-aa94-ef770052e7cc` |
| 黄昏 | `public/audio/dusk.mp3` | track_01 | Golden Hour Valley | 153.2 s | `800af416-0c00-4e9e-9b2e-d35705931736` |
| 夜晚 | `public/audio/night.mp3` | track_01 | Lakeside Station | 163.2 s | `cbb78a85-53d6-486b-ae8d-dd2913e1dcbc` |

## 生成提示词（摘要）

**白天 · 晨风邮差**

- Prompt：Warm gentle instrumental cozy open-world game music for a hand-painted pastoral valley. Bright morning sunlight, soft felt piano and kalimba melody, plucked acoustic guitar, airy strings, light glockenspiel sparkles, subtle wooden flute, gentle 4/4 bounce, 84 BPM, peaceful, hopeful, seamless background loop, no vocals.
- Style：cozy pastoral game soundtrack, ghibli-inspired, acoustic, felt piano, kalimba, soft strings, acoustic guitar, gentle, instrumental, loop-friendly
- Negative：vocals, singing, choir, harsh distortion, edm, heavy drums, loud brass, epic trailer
- style_weight 0.65 · weirdness 0.25

**黄昏 · 湖畔黄昏**

- Prompt：Warm nostalgic instrumental music for a hand-painted valley at golden hour. Soft felt piano, warm strings, gentle acoustic guitar harmonics, distant accordion swell, slow 72 BPM waltz-like sway, amber sunset mood, tender and bittersweet, seamless background loop, no vocals.
- Style：pastoral game soundtrack, ghibli-inspired, acoustic, felt piano, warm strings, accordion, gentle waltz, nostalgic, instrumental, loop-friendly

**夜晚 · 月下归信**

- Prompt：Quiet dreamy instrumental lullaby for a moonlit valley and lakeside station. Music box and celesta, soft felt piano, warm sustained pads, faint upright bass, gentle night breeze, 64 BPM, sparse, intimate, starry, seamless background loop, no vocals.
- Style：gentle night game soundtrack, ghibli-inspired, music box, celesta, felt piano, warm pads, upright bass, sparse, dreamy, instrumental, loop-friendly

## 游戏内播放

- `src/gameplay/audio.ts`：按 `phaseOf(minutes)` 将 清晨/白天 → day、黄昏 → dusk、夜晚 → night；切歌以 2.6 秒线性交叉淡化，循环播放；音量由设置里的「总音量 × 配乐」实时控制。
- 环境声（风、鸟、虫）与全部交互音效由 Web Audio 实时合成，不含外部音频文件。

## 其它声音

- 风铃、脚步、盖章、纸页、开锁提示音、慢车汽笛、站台铜铃、雷声、雨声层与风暴风声等均为运行时代码合成（`src/gameplay/audio.ts`），无额外音频文件。
