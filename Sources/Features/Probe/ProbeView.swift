import SwiftUI

struct ProbeView: View {
    @State private var tapCount = 0

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 28) {
                    Image(systemName: "leaf.fill")
                        .font(.system(size: 54))
                        .foregroundStyle(.teal)
                        .accessibilityHidden(true)

                    VStack(spacing: 10) {
                        Text("LynxDen")
                            .font(.largeTitle.bold())
                        Text("我们的原生小窝，从这里开始。")
                            .font(.body)
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.center)
                    }

                    VStack(alignment: .leading, spacing: 16) {
                        Label("SwiftUI 原生界面", systemImage: "iphone")
                        Label("独立试验，暂未连接聊天", systemImage: "bubble.left.and.bubble.right")
                        Label("版本 \(BuildInfo.version) · 构建 \(BuildInfo.build)", systemImage: "hammer")
                    }
                    .font(.subheadline)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(20)
                    .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 24))

                    Button {
                        tapCount += 1
                    } label: {
                        Text(tapCount == 0 ? "点一下，打个招呼" : "已打招呼 \(tapCount) 次")
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 8)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(.teal)
                    .accessibilityIdentifier("probeGreetingButton")
                }
                .padding(24)
                .padding(.top, 36)
            }
            .navigationTitle("LynxDen 试验")
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}
