import Foundation

struct PreviewHTTPRouter {
    let root: URL

    func response(for request: Data) -> Data {
        guard let line = String(data: request, encoding: .utf8)?.components(separatedBy: "\r\n").first else {
            return packet(status: "400 Bad Request", type: "text/plain", body: Data())
        }
        let fields = line.split(separator: " ")
        guard fields.count == 3, fields[0] == "GET" || fields[0] == "HEAD" else {
            return packet(status: "405 Method Not Allowed", type: "text/plain", body: Data())
        }
        let target = String(fields[1]).components(separatedBy: "?")[0]
        guard let path = target.removingPercentEncoding,
              path.hasPrefix("/"), !path.contains("\\"), !path.contains("\0"),
              !path.split(separator: "/").contains("..") else {
            return packet(status: "400 Bad Request", type: "text/plain", body: Data())
        }
        if path.hasPrefix("/api/") {
            return packet(status: "403 Forbidden", type: "application/json",
                          body: Data("{\"code\":\"offline_preview\"}".utf8))
        }
        let relative = path == "/" ? "sea-v2/emotion-sea/visual/app.html" : String(path.dropFirst())
        let file = root.appendingPathComponent(relative).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path + "/"),
              let body = try? Data(contentsOf: file) else {
            return packet(status: "404 Not Found", type: "text/plain", body: Data())
        }
        let types = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8",
                     "mjs": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8",
                     "json": "application/json", "webmanifest": "application/manifest+json",
                     "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg",
                     "webp": "image/webp", "svg": "image/svg+xml", "woff": "font/woff",
                     "woff2": "font/woff2", "txt": "text/plain; charset=utf-8"]
        return packet(status: "200 OK", type: types[file.pathExtension] ?? "application/octet-stream",
                      body: body, headOnly: fields[0] == "HEAD")
    }

    private func packet(status: String, type: String, body: Data, headOnly: Bool = false) -> Data {
        let policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
            "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; " +
            "media-src 'self' blob:; worker-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'"
        let headers = "HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\n" +
            "Content-Length: \(body.count)\r\nConnection: close\r\nCache-Control: no-store\r\n" +
            "X-Content-Type-Options: nosniff\r\nContent-Security-Policy: \(policy)\r\n\r\n"
        var result = Data(headers.utf8)
        if !headOnly { result.append(body) }
        return result
    }
}
