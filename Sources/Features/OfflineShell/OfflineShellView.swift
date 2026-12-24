import SwiftUI

struct OfflineShellView: View {
    @StateObject private var server = LocalPreviewServer()

    var body: some View {
        Group {
            if let url = server.pageURL {
                PreviewWebView(url: url)
                    .ignoresSafeArea(.container)
            } else if let error = server.errorMessage {
                VStack(spacing: 18) {
                    Image(systemName: "water.waves")
                        .font(.largeTitle)
                    Text("小窝还没打开")
                        .font(.title2)
                    Text(error)
                        .multilineTextAlignment(.center)
                    Button("重新打开") { server.start() }
                        .buttonStyle(.borderedProminent)
                }
                .padding(28)
            } else {
                ProgressView("正在打开离线小窝…")
            }
        }
        .task { server.start() }
    }
}
