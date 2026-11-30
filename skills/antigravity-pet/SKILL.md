---
name: antigravity-pet
description: 打开或控制透明置顶 Gemini 猫娘桌面宠物（启动/关闭桌宠、切换动作、让猫娘说指定台词、调整物理与状态联动）。
---

# Gemini 猫娘桌宠 (Antigravity Pet)

当用户想要打开桌宠控制台、让桌面上的 Gemini 猫娘说话、切换动作或启停透明置顶桌宠时：

1. 在回复中提供侧边栏控制台链接：
   `[打开桌宠控制台](sidecar://antigravity-pet/pet-bridge/ui.html)`
2. 也可以通过本地 HTTP API（默认 `http://127.0.0.1:17340`）直接驱动桌宠：
   - `GET /api/state`：查询当前桌宠与 Antigravity 会话状态
   - `POST /api/say`：`{"text": "主人辛苦啦！", "durationMs": 5000}` 让桌宠冒泡说话
   - `POST /api/action`：`{"action": "happy", "durationMs": 4000}` 点播动作（`idle` / `walk` / `think` / `wait` / `happy` / `angry` / `drag` / `sleep`）
   - `POST /api/pet/launch`：启动透明置顶桌宠窗口
   - `POST /api/pet/stop`：关闭桌宠窗口
