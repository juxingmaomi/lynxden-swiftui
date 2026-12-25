# LynxDen SwiftUI

独立的原生 iPhone 客户端试验工程。保留现有 LynxDen 后端、数据和 PWA。

第一阶段验证：GitHub 云端 Xcode 构建 → Windows 本地免费签名 → iPhone 运行。

当前页面只使用虚构状态，可点击按钮验证界面响应；不连接后端，不读取健康数据。

## 离线原生外壳（版本 0.2.1 / 构建 3）

本版本将已核对的情绪海 2.0 前端打包到 App，SwiftUI 入口通过 WKWebView 显示离线页面。内置静态资源服务仅监听手机自身的 127.0.0.1；API 请求在页面中返回离线提示，静态服务也拒绝 API，浏览器策略和导航限制只允许本地页面。

海面、聊天样例、日夜切换、此刻、日历和更多沿用现有界面；发送及设置使用独立的模拟数据，不调用模型或生产后端。启动时显示海面。页面标有“离线预览”，重开 App 后不保留这份模拟状态。

这一版是原生安装包里的网页外壳，网页控件与玻璃效果来自现有前端，不是将前端转换成 SwiftUI 控件或苹果原生 Liquid Glass。

键盘适配隐藏 WebKit 的表单辅助栏，作用于本 App 的 WebView 内容视图。参考 Capacitor Keyboard 的成熟处理方式，使用实例级子类覆盖辅助视图，不改变 WebKit 全局类。网页输入、发送与系统输入法照常使用；没有禁用输入法候选词。相关许可保留在打包资源中。是否在当前 iPhone 系统上消失，以真机确认结果为准。

`Preview/` 是离线接线与示例数据的维护入口，构建时 `scripts/sync-preview.py` 同步到打包资源。`Resources/PreviewSite/sea-v2` 是审查过的前端快照，来源与原 SHA-256 记录在 `SOURCE.json`；保留原第三方许可与字体许可。SwiftUI 外壳、WebView、静态服务与路由按职责拆分。

构建先运行静态路由的十项检查，再编译手机包。手机上的真实显示与交互仍须真机验收。

## 构建

公开仓库的 GitHub Actions 使用标准 `macos-15-intel` 机器，运行 XcodeGen 生成工程，再通过 Xcode 构建。显式指定机器类型，避免默认标签切换。

每次提交和手动运行都会生成待本地签名的 `LynxDenProbe.ipa` 和工具版本记录。构建包只带供本地重签名使用的临时自签名，不含开发者证书或描述文件；必须在本地完成开发签名后才能安装。

模拟器启动检查是手动运行时可选的检查，最多运行八分钟；成功时额外生成启动截图。首次测试中这一阶段长时间未完成，因此初始验证优先使用真实 iPhone。构建通过不代表模拟器或真机运行已经通过。

本地 Mac 可以使用 `xcodegen generate` 生成工程，然后打开 `LynxDenProbe.xcodeproj`。最低部署版本是 iOS 17。

## 文件职责

- `Sources/App/`：App 入口。
- `Sources/Features/Probe/`：独立的构建与交互试验页面。
- `Sources/Core/`：共享的构建信息。
- `project.yml`：Xcode 工程配置。
- `scripts/`：构建和模拟器启动检查。

初始包标识为 `dev.weiwei.lynxdenprobe`。在确认手机现有测试 App 的处理方式前，不覆盖或卸载任何 App。
