# AI Builders Digest - GitHub Actions

自动运行 follow-builders 并推送到钉钉。

## 设置步骤

### 1. 创建 GitHub 仓库
已在 GitHub 创建仓库：`AI builder zara`

### 2. 添加钉钉 Webhook Secret
1. 进入仓库 Settings → Secrets and variables → Actions
2. 点击 "New repository secret"
3. Name: `DINGTALK_WEBHOOK`
4. Value: 复制下面的值：
```
https://oapi.dingtalk.com/robot/send?access_token=a0a14730b35a99323456fa30966de17e62052cefa5de1d36219f20d15e372f45
```

### 3. 推送代码
```bash
cd /tmp/ai-digest-runner
git remote add origin https://github.com/carrieputao-prog/AI-builder-zara.git
git branch -M main
git push -u origin main
```

### 4. 验证
- 推送后进入 Actions 页面
- 手动运行一次 workflow 确认推送成功

### 定时
每天 8:00 北京时间自动运行