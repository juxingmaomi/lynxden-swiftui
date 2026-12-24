# LynxDen SwiftUI

独立的原生 iPhone 客户端试验工程。保留现有 LynxDen 后端、数据和 PWA。

第一阶段验证：GitHub 云端 Xcode 构建 → Windows 本地免费签名 → iPhone 运行。

当前页面只使用虚构状态，可点击按钮验证界面响应；不连接后端，不读取健康数据。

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
