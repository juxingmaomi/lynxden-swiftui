import Combine
import Foundation
import Network

@MainActor
final class LocalPreviewServer: ObservableObject {
    @Published private(set) var pageURL: URL?
    @Published private(set) var errorMessage: String?
    private var listener: NWListener?
    private let queue = DispatchQueue(label: "LynxDen.offline-preview")

    func start() {
        guard listener == nil else { return }
        errorMessage = nil
        guard let root = Bundle.main.url(forResource: "PreviewSite", withExtension: nil) else {
            errorMessage = "离线页面没有装进这个版本，请重新安装。"
            return
        }
        do {
            let parameters = NWParameters.tcp
            parameters.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
            let next = try NWListener(using: parameters)
            let router = PreviewHTTPRouter(root: root)
            let connectionQueue = queue
            next.newConnectionHandler = { connection in
                let client = PreviewHTTPConnection(connection: connection, router: router)
                client.start(on: connectionQueue)
            }
            next.stateUpdateHandler = { [weak self, weak next] state in
                Task { @MainActor [weak self, weak next] in
                    guard let self, self.listener === next else { return }
                    switch state {
                    case .ready:
                        if let port = next?.port {
                            self.pageURL = URL(string: "http://127.0.0.1:\(port.rawValue)/sea-v2/emotion-sea/visual/app.html")
                        }
                    case .failed:
                        self.errorMessage = "离线小窝暂时没能启动，请点重新打开。"
                        self.pageURL = nil
                        self.listener?.cancel()
                        self.listener = nil
                    default: break
                    }
                }
            }
            listener = next
            next.start(queue: queue)
        } catch {
            errorMessage = "离线小窝暂时没能启动，请点重新打开。"
        }
    }
}

private final class PreviewHTTPConnection {
    private let connection: NWConnection
    private let router: PreviewHTTPRouter
    private var buffer = Data()

    init(connection: NWConnection, router: PreviewHTTPRouter) {
        self.connection = connection
        self.router = router
    }

    func start(on queue: DispatchQueue) {
        connection.start(queue: queue)
        receive()
    }

    private func receive() {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 8192) { data, _, complete, error in
            if let data { self.buffer.append(data) }
            guard self.buffer.count <= 16384, error == nil else {
                self.connection.cancel()
                return
            }
            if self.buffer.range(of: Data("\r\n\r\n".utf8)) != nil {
                self.connection.send(content: self.router.response(for: self.buffer),
                                     completion: .contentProcessed { _ in self.connection.cancel() })
            } else if complete {
                self.connection.cancel()
            } else {
                self.receive()
            }
        }
    }
}
