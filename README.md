# FakeScene

中文社交场景模拟编辑器。选择虚构案例，在浏览器里修改人物、文字、配图和时间，实时预览并下载作品。保存和渲染均在本地完成，聊天、来电和邮件只作模拟。每张成品和每帧视频底部都保留「模拟内容 · FakeScene」。

![编辑器工作台](tests/visual/workbench/ui-1440.png)

## 一键启动

Windows 安装 Node.js 22.12 或更高版本后，在项目根目录或完整解压的 [发行包](release/FakeScene-1.0.0.zip) 中双击 **[Start-FakeScene.cmd](Start-FakeScene.cmd)**，浏览器会自动打开编辑器。保持窗口运行，按 Ctrl+C 停止。重复双击可复用当前服务。启动器仅监听本机。

- 在源码目录也可以运行 `npm start`。缺少构建产物或源码已更新时会自动构建，未安装依赖时先执行 `npm ci`。首次安装依赖需要 npm 软件源。开发时可继续使用 `npm run dev`。
- 解压后的发行包直接运行 `node scripts/start.mjs` 即可，无需安装 npm 依赖。添加 `--no-open` 可关闭自动打开浏览器。发布至 Nginx 时只需部署 dist 中的站点文件。
- 首次运行自动选择可用端口并记入当前目录的 `.fakescene-port.local`，请保留该文件。要迁移到新的解压目录，可以一并复制它。如果端口被其他程序占用，启动器会提示处理，避免换端口后看不到已有数据。可通过环境变量 `FAKESCENE_PORT` 显式指定端口。

没有 Node.js 时，可在已解压的发行包目录用 Python 3 启动静态服务。

```sh
python -m http.server 0 --bind 127.0.0.1
```

用浏览器打开终端显示的地址，保持终端运行。离线使用只需要解压的文件、浏览器和本机 HTTP 服务。不需要 npm、网络连接、FFmpeg 或账号。直接双击 index.html 可能因浏览器模块加载限制而失败。再次启动时可把 0 换为上次端口，避免因来源改变而看不到原有草稿。

1. 在微信示例中点消息卡片编辑，拖动手柄或打开更多菜单排序。对话名称旁的成员按钮可以换头像、改名和创建群聊。
2. 点「批量导入」，选择追加或替换。每行输入一条，默认北京时间，省略时间则在上一条基础上加一分钟。未知角色需先创建，群聊可勾选确认新增。单场景最多 500 条。
3. 在预览内滚动查看长内容。点「导出作品」，选择范围与倍率，先生成，再下载。可另存不含正文的校验清单。浏览器发起下载后请核对下载记录。
4. 在「项目」中管理本地项目、下载 JSON 或导入旧备份。导入通过校验后创建独立项目。键盘在输入框外可使用 Ctrl / ⌘ + Z、Shift + Ctrl / ⌘ + Z、Ctrl / ⌘ + S。

```text
10:24 林小满：这周末去露营吧？
10:27 我：好呀，几点出发？
10:30 林小满：八点，在公园门口见。
我：收到，我带相机。
```

## 预置用户

左侧「预置用户」可以新增、编辑、删除人物，支持按名称或备注搜索。在手机上打开「模板」即可找到该入口。首次进入有林小满、江远、小程三位虚构用户。可上传本地头像，名称最多 50 字，备注最多 200 字。

- 点「内容编辑」右上角的「选择预置用户」，单聊会替换对方的名称和头像，原消息和顺序保持不变。微信群聊会新增成员。点对话名称旁的成员按钮，可给自己或指定成员选用预置资料，或点击「从预置用户添加」创建群聊。
- 朋友圈和 Instagram 可替换发布人，评论可以选用昵称。邮件可替换发件人，来电可替换联系人。邮箱地址、文案和通话状态独立保留。
- 用户库在当前浏览器同一站点下跨项目共用。选用时复制资料，后续修改或删除预置用户不影响旧场景。项目 JSON 只包含实际选入场景的名称和头像，不含用户备注和完整用户库。清除站点数据也会清除用户库。

## 模板与输出

| 模板 | 模拟设备 | 下载 |
| --- | --- | --- |
| 微信单聊与群聊、WhatsApp、Telegram | iOS、Android | 屏幕、长图、视频 |
| iMessage、ChatGPT | iOS | 屏幕、长图、视频 |
| 朋友圈、Instagram | iOS | 屏幕、长图 |
| 邮件 | iOS、Android | 屏幕、长图 |
| 来电 | iOS | 屏幕 |

屏幕支持 1×、2×、3×，长图超过任一边 8192 像素或面积 2400 万像素时按内容边界分段。压缩包附页序和逐页 SHA-256，外部清单另含整包 SHA-256。视频为无声 30 fps，最多 60 秒，优先使用 WebCodecs 逐帧编码 MP4 或 WebM，必要时探测 MediaRecorder 实时 WebM。实际格式受浏览器和硬件支持限制。

## 开发和验证

验证环境使用 Windows、Node 22.22.3、npm 10.9.8、Playwright 1.58.2 的 Chromium 145.0.7632.6。安装依赖和首次安装 Chromium 需要可用的软件源。视频验收要求 PATH 中有 ffmpeg 和 ffprobe。

```sh
npm ci
npx playwright install chromium
npm run dev
```

开发服务按终端给出的本地地址打开。构建与回归按下面顺序运行，确保浏览器验收包含静态发行包。

```sh
npm run typecheck
npm run lint
npm test
npm run schema
npm run build
npm run test:e2e
npm run package
npm run preview
```

- `dist/` 为相对路径静态站点，构建时生成运行依赖许可和完整的 [依赖列表](docs/dependency-licenses.tsv)。打包命令将其写入 `release/` 并解压回读核对。
- `node scripts/benchmark.mjs` 在全新 Chromium 上测量本地构建，写入 `docs/benchmark.json`。使用虚构数据，耗时随机器、字体、浏览器和硬件加速状态变化。
- 领域模型、脚本和迁移在 `src/domain/`，能力矩阵位于 `model.ts`。命令、撤销和事务在 `src/state/` 与 `src/storage/`。预览、静态图和视频共用 `src/render/` 中的布局与时间轴。导出在 `src/export/`，组件在 `src/ui/`。品牌名和渲染版本由 `app` 配置管理。
- 视觉比较要求与参考机相同的系统字体与浏览器。测试只读已有 PNG，缺少或不匹配时应逐张审查。跨系统运行时须另行核对字形和截图。详见 [验收记录](docs/ACCEPTANCE.md)。

## 私有部署、备份与回滚

- 将整个 dist 复制到站点目录，确保服务器发送正确的 JS、CSS、JPEG MIME 类型。Nginx 可在已有 server 中引用 [配置片段](deploy/nginx.conf)，上级 http 中需启用 mime.types。优先 HTTPS 或本机环回地址，以便启用浏览器编码能力。不要发布仓库根目录、原型或测试样本。
- 只要所有静态资源在本机，就可离线冷启动。远端站点可在加载完后断网继续编辑，重新加载依赖站点可用性。当前版本没有 Service Worker。
- IndexedDB 以站点来源和浏览器配置隔离。改协议、主机或端口会切换存储空间。清除站点数据、退出隐私窗口或删除浏览器配置可能永久丢失草稿。更换设备、升级、清理缓存前应先下载 JSON 并妥善保存。备份包含原文和图片，最多 50 MiB。
- 空间不足时先备份，再清理不需要的项目或换小图。遇到版本冲突，可另存本标签页的副本，或加载另一标签页的新版本。恢复失败时查看具体字段路径，外链图片需先通过文件选择器导入。单图限 PNG/JPEG/WebP、8 MiB、1600 万像素，入库时长边最多 2048 像素。
- 升级前保留旧版整个目录和各项目 JSON。部署到新目录，验证相对路径与导出后再切换静态根目录。回滚时切回旧目录并刷新入口，使用对应版本备份。V1 原型不能读 V2，保留原始文件。升级或回滚无需清除浏览器数据。

## 仓库约定

本项目使用已有的 Git 仓库，只在 `main` 主分支开发。每次完成修改后，核对新增、更新和删除的文件，提交并推送到 `origin/main`。所有 Markdown 文件统一使用 LF 换行。

## 样例和交付

[规格](docs/FakeScene_Development_SPEC_v1.0.md) · [V2 Schema](docs/project-v2.schema.json) · [V1 最小示例](tests/fixtures/v1.json) · [原型全场景](tests/fixtures/prototype.json) · [V2 图文备份](tests/fixtures/all-v2.json) · [错误版本](tests/fixtures/v99.json)

[微信 PNG](samples/wechat.png) · [分页 ZIP](samples/conversation.zip) · [10 秒 MP4](samples/ten-seconds.mp4) · [清单](samples/) · [许可](THIRD_PARTY_NOTICES) · [验收与已知限制](docs/ACCEPTANCE.md)
