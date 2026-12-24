import Foundation

@main
struct RouterTests {
    static func main() {
        let root = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
        let router = PreviewHTTPRouter(root: root)
        var checks = 0
        func request(_ method: String = "GET", _ path: String) -> String {
            String(decoding: router.response(for: Data("\(method) \(path) HTTP/1.1\r\nHost: localhost\r\n\r\n".utf8)), as: UTF8.self)
        }
        func check(_ description: String, _ valid: Bool) {
            precondition(valid, description)
            checks += 1
            print("PASS \(description)")
        }
        let home = request("GET", "/")
        check("bundled offline entry", home.contains("HTTP/1.1 200 OK") && home.contains("/preview/app.mjs"))
        check("local-only browser policy", home.contains("connect-src 'self'") && home.contains("frame-src 'none'"))
        let head = request("HEAD", "/")
        check("HEAD has no body", head.hasSuffix("\r\n\r\n") && !head.contains("<!doctype"))
        check("module MIME type", request("GET", "/preview/app.mjs?v=2").contains("Content-Type: text/javascript"))
        check("CSS MIME type", request("GET", "/preview/preview.css").contains("Content-Type: text/css"))
        check("production API never handled", request("GET", "/api/ui-state").contains("403 Forbidden"))
        check("unsupported request methods", request("POST", "/api/turns").contains("405 Method Not Allowed"))
        check("encoded traversal rejected", request("GET", "/%2e%2e/Info.plist").contains("400 Bad Request"))
        check("Windows path rejected", request("GET", "/sea-v2%5c..%5cInfo.plist").contains("400 Bad Request"))
        check("unknown assets remain missing", request("GET", "/unknown.js").contains("404 Not Found"))
        print("\(checks) router checks passed")
    }
}
