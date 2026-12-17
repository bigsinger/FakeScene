# FakeScene 素材与依赖

- 营地插画和双人头像来自本仓库提供的 docs/FakeScene_Prototype.html 中的 EMBEDDED_ASSETS。原型将它们标为演示用原创插画。src/art/camp.jpg、faces.jpg 保留原始 JPEG，应用在本地解码、分割头像、重新编码并计算散列。
- 品牌图形和九个模板导航图标取自同一份交互稿内的 SVG。仅作为模拟模板的入口。画布的状态栏、气泡、按钮等均由本项目绘制。工具栏使用 lucide-react，许可文本包含 Feather 的署名。
- 字体使用浏览器本机的 Segoe UI、PingFang SC、Microsoft YaHei、Noto Sans CJK SC、Arial 或 sans-serif 回退。没有打包或在线加载字体文件。
- 仅将规格第 13 节的开源项目作为设计和结构参考。没有引入这些项目的代码、网页脚本或远程服务。FFmpeg 和 Chromium 用于测试，未随网页分发。
- 运行依赖的许可原文位于 THIRD_PARTY_NOTICES。Mediabunny 以未修改的源包参与构建，MPL-2.0 对应源码可通过 https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz 取得。锁文件中的开发与运行依赖另列于 docs/dependency-licenses.tsv。
- 用户添加的素材由用户管理。公开分发前仍需项目方核实所提供原型中插画、图标、各品牌标识和名称的使用授权。项目中没有附带品牌方授权证明。
