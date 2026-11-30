# Antigravity Pet ✦ 粉金异瞳 Gemini 猫娘桌面宠物

<p align="center">
  <img alt="Platform" src="https://img.shields.io/badge/Platform-Windows%2010%2F11-6366f1">
  <img alt="Antigravity" src="https://img.shields.io/badge/Antigravity-Zero--Invasive%20Plugin-a855f7">
  <img alt="Animation" src="https://img.shields.io/badge/Animation-PNG%20%2B%20VP9--Alpha%20WebM-ec4899">
  <img alt="License" src="https://img.shields.io/badge/License-MIT-34d399">
</p>

一只住在 **Google Antigravity** 桌面上的透明置顶 **粉金异瞳 Gemini 猫娘** 伴生宠物：零侵入 Antigravity 客户端本体（不改 `app.asar`），自带 **反重力星辰拖尾滑行**、**五连戳「老吴撼地掌」**、**24fps 透明视频动画双引擎**、**慢拖停驻 / 快拖甩抛物理**、**定制 WAV 音效包**、**多屏串门**、**额度与思考态实时联动**、**紫水晶待办小窗** 以及 **专注/游戏免打扰模式**。

---

## 📸 实机效果与动图预览

### 透明视频动画预览（VP9-Alpha 24fps）

<p align="center">
  <img src="./docs/preview/idle.gif" width="210" alt="无缝待机呼吸摇尾动画" title="无缝待机呼吸摇尾动画" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="./docs/preview/eat_token.gif" width="210" alt="狂炫 Token 零食动画" title="狂炫 Token 零食动画" />
</p>

### 桌面实机截图

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/01-bubble-idle.png" alt="通透薰衣草紫水晶气泡与待机" /><br />
      <sub><b>通透紫水晶碎碎念气泡</b>：分时段陪伴台词与高分屏锐利立绘</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/04-wu-palm.jpg" alt="五连戳终极奥义：老吴撼地掌" /><br />
      <sub><b>五连戳彩蛋「老吴撼地掌」</b>：连戳 3 下哈气，连戳 5 下震屏冲击波！</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/02-quick-todo.jpg" alt="快捷待办与派活小窗" /><br />
      <sub><b>按 T 键唤出紫水晶小窗</b>：支持倒计时待办提醒与快捷派活给 Antigravity</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/03-context-menu.png" alt="原生右键玩法菜单" /><br />
      <sub><b>完整原生右键菜单</b>：点播动作、查额度、多屏串门、免打扰与开机自启</sub>
    </td>
  </tr>
</table>

---

## ✨ 核心亮点

- **🌌 反重力星辰浮空滑行**：60fps 独立 Canvas 特效层，脚底亮起三层紫金反重力轨道光环 + 绕行双星卫星 + 上升光丝，身后拖出双螺旋星河彩带与发光四角星粒子，完全不干扰立绘本体清晰度。
- **🎬 PNG 帧 & VP9-Alpha `.webm` 透明视频双引擎**：开箱内置高清透明动作帧与 24fps 无缝透明视频（待机呼吸摇尾、狂炫 Token 零食），后续放入任意同名 `.webm` 到 `assets/webm/` 即可自动优先播放，无需改代码。
- **🖐️ 顺手又有梗的桌面物理互动**：
  - **慢拖放哪停哪**：轻拖到任意屏幕/窗口角落松手，猫娘稳稳停驻并自动记住位置；
  - **快拖甩抛反弹**：快速甩手触发重力下落、撞墙与落地 Q 弹反弹；
  - **三连戳哈气 → 五连戳「老吴撼地掌」**：连续猛戳 3 下炸毛哈气，连戳 5 下触发金紫冲击波 + 窗口撼地抖动 + 蓄力震地重击音效！
  - **社区名场面随机表演**：狂炫 Token、吐司鞋垫、BONK 敲头、举「区」牌。
- **⚡ Antigravity 深度实用联动**：
  - 实时联动思考态、等待审批/提问举牌提醒、回合完成庆祝与模型剩余额度分档反应；
  - 支持 **Windows 桌面系统通知**，切去打游戏或看视频也不漏掉审批确认；
  - 随 Antigravity 启动自动拉起，也支持系统托盘一键设置 **Windows 开机自启**。
- **📌 紫水晶快捷待办 & 专注免打扰**：
  - 点猫娘按 **`T` 键**（或右键）唤出半透明紫水晶输入框，支持倒计时待办（如 `30m 交报告`，挂头顶点击划掉，到点举牌+系统通知催促）及快捷派活；
  - 按 **`D` 键**（或右键/托盘）一键开启 **专注 / 游戏免打扰**（静音、停漫游、降至半透明静默陪伴）；
  - 分时段陪伴台词（早安 / 饭点 / 下午茶 / 晚间 / 深夜护肝催睡）。
- **🎛️ 控制台实时热更新**：访问 `http://127.0.0.1:17340` 或右键打开控制台，实时拖动气泡透明度、字号、立绘大小与 WAV 音效音量，无需重启即刻生效。

---

## 🚀 快速开始（Windows 小白一键版）

### 前置要求
- Windows 10 / 11
- 已安装 [Node.js 18+](https://nodejs.org/)

### 安装与运行
1. 下载或克隆本仓库到本地：
   ```bash
   git clone https://github.com/oliverpan0755/antigravity-pet.git
   cd antigravity-pet
   ```
2. **直接双击根目录的 `一键安装并启动.bat`**（自动通过国内高速镜像安装 Electron、注册 Antigravity 插件并拉起桌宠）。
3. 以后每次打开 Antigravity 时猫娘会自动出现；也可以随时双击 `启动Gemini猫娘桌宠.bat` 单独运行。

---

## 🎮 常用交互速查

| 操作 | 效果 |
| --- | --- |
| 左键单击 | 摸头 Q 弹 + 软萌喵呜 + 碎碎念气泡 |
| 连续猛戳 3 下 | 炸毛「哈——！」警告 |
| 连续猛戳 5 下 | 终极奥义 **「老吴撼地掌」**（震屏 + 冲击波 + 爆裂粒子） |
| 慢速拖拽松手 | 停留在任意屏幕/角落并自动记住位置 |
| 快速拖拽甩手 | 触发重力飞出、撞墙与落地反弹 |
| 右键点击猫娘 | 点播动作 / 查额度 / 记待办 / 开关漫游、多屏、通知、免打扰、开机自启 |
| 快捷键 `T` / `S` / `D` | 打开待办与派活小窗 / 睡觉唤醒 / 专注免打扰 |

---

## 🎥 自己制作更多透明视频动画（`.webm` 管线）

本项目内置完整的「绿幕视频 → 自动去双角水印 → 透明 VP9-Alpha `.webm`」转换管线：
1. 参考 `prompts/gemini-neko-10s-prompts.md`，在即梦 / 豆包 / 可灵等工具中用「首尾帧 = `idle.jpg`」生成 `#00FF00` 纯绿幕 `.mp4`；
2. 将视频命名对应状态（如 `think.mp4`、`sleep.mp4`、`happy.mp4`）放入 `raw_videos/`；
3. 安装轻量转码依赖并一键转换：
   ```bash
   pip install imageio-ffmpeg
   python scripts/video_to_webm.py
   # 若需制作绝对零跳帧的待机/睡觉回环，加上 --pingpong：
   python scripts/video_to_webm.py --pingpong
   ```
4. 右键猫娘点击「🔄 重新扫描素材」即可立即生效！

---

## 🔌 对外 HTTP API（默认 `http://127.0.0.1:17340`）

- `GET /api/state`：查询桌宠状态、Antigravity 运行态、剩余额度与上下文占比
- `POST /api/say`：`{"text": "主人辛苦啦！", "durationMs": 5000}` 让桌宠冒泡说话
- `POST /api/action`：`{"action": "wu_palm", "durationMs": 4500}` 远程点播动作
- `GET/POST /api/config`：读写配置并实时热推给运行中的桌宠
- `GET/POST /api/todos`：查询与添加悬浮待办

---

## 🙏 致谢与声明

- **代码许可**：本项目代码采用 [MIT License](./LICENSE) 开源。
- **架构致谢**：桌面透明置顶物理交互思路与绿幕转透明 `.webm` 动画管线借鉴自优秀开源项目 **[dsh-pet](https://github.com/PC2005-cloud/dsh-pet)**，特此致谢。
- **形象声明**：本项目中的「粉金异瞳 Gemini 猫娘」为社区二次创作形象，**非 Google / Gemini 官方形象**；所有素材仅用于开源社区非商业交流与个人桌面美化，请勿用于任何商业用途。
