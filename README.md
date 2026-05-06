# status-line-combiner

整合 ccstatusline metrics 和 claude-buddy ASCII art 的薄層協調器。

在一個狀態列中同時顯示 token 用量、git 狀訊和可愛伴侶。

## 顯示效果

```
Model: claude-sonnet-4-6 | Ctx: 0% | ⎇ main +2 | Tokens: 12k/200k
                                                             .-------.
                                                             | (°°) |-- that error handler needs a finally block
                                                             `-------'
                                                             Nugget
```

## 原理

- 接收 Claude Code 傳入的 StatusJSON （via stdin）
- 轉送給 `ccstatusline`（npm 依賴）→ 得到 metrics 行
- 呼叫 `buddy-status.sh`（外部 shell 腳本）→ 得到多行 ASCII art
- 串接兩者輸出

**不重新實作任何邏輯** — 兩個上游專案各自負責渲染，此專案只負責整合。

## 設定步驟

### 1. 安裝依賴

```bash
cd /Users/tpmedia238/Desktop/projects/others/status-line-combiner
bun install
```

### 2. 建立設定檔

```bash
mkdir -p ~/.config/status-line-combiner
cat > ~/.config/status-line-combiner/config.json << 'EOF'
{
  "buddyStatusSh": "/Users/tpmedia238/Desktop/projects/others/claude-buddy/statusline/buddy-status.sh"
}
EOF
```

（`buddyStatusSh` 必須指向 claude-buddy 安裝目錄下的 `buddy-status.sh`）

### 3. 更新 Claude Code settings.json

```json
{
  "statusLine": {
    "type": "command",
    "command": "bun /Users/tpmedia238/Desktop/projects/others/status-line-combiner/src/index.ts",
    "refreshInterval": 1
  }
}
```

或使用 ccstatusline 的 TUI 安裝功能（`bun run src/ccstatusline.ts`），再手動改 command 路徑。

## 手動測試

```bash
cd /Users/tpmedia238/Desktop/projects/others/status-line-combiner

# 驗證依賴
ls node_modules/.bin/ccstatusline

# 測試整合
echo '{"model":{"id":"claude-sonnet-4-6"},"transcript_path":"test.jsonl"}' \
  | bun src/index.ts
```

## 日後更新

- **ccstatusline 更新**：`bun update ccstatusline`
- **claude-buddy 更新**：去 claude-buddy 目錄 `git pull`
- **status-line-combiner 自身**：通常不需更新，除非要調整拼接邏輯

## 故障排除

- **config.json 未找到**：檢查路徑 `~/.config/status-line-combiner/config.json` 是否存在
- **buddy 不顯示**：檢查 config.json 中的 `buddyStatusSh` 路徑是否正確且檔案可執行
- **ccstatusline 不顯示**：檢查 `node_modules/.bin/ccstatusline` 是否存在
