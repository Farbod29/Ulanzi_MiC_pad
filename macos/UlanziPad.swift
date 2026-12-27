import AppKit
import WebKit

let settingsURL = URL(string: "http://127.0.0.1:17321")!

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {
  var window: NSWindow!
  var webView: WKWebView!
  var retry: Timer?

  func applicationDidFinishLaunching(_ notification: Notification) {
    let screen = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 800)
    let size = NSSize(width: 980, height: 740)
    let origin = NSPoint(
      x: screen.midX - size.width / 2,
      y: screen.midY - size.height / 2
    )
    window = NSWindow(
      contentRect: NSRect(origin: origin, size: size),
      styleMask: [.titled, .closable, .miniaturizable, .resizable],
      backing: .buffered,
      defer: false
    )
    window.title = "Ulanzi Mic Pad"
    window.minSize = NSSize(width: 820, height: 620)

    webView = WKWebView(frame: window.contentView!.bounds)
    webView.autoresizingMask = [.width, .height]
    webView.navigationDelegate = self
    window.contentView = webView
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
    loadSettings()
  }

  func loadSettings() {
    webView.load(URLRequest(url: settingsURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 2))
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    showOffline()
  }

  func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
    showOffline()
  }

  func showOffline() {
    let html = """
    <html><body style="margin:0;background:#111;color:#eee;font:16px -apple-system;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center">
    <div><h1>Ulanzi Mic Pad</h1><p>Driver is not running.<br>Start it with ./install.sh</p></div>
    </body></html>
    """
    webView.loadHTMLString(html, baseURL: nil)
    retry?.invalidate()
    retry = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: true) { [weak self] _ in
      self?.loadSettings()
    }
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    guard webView.url?.host == "127.0.0.1" else { return }
    retry?.invalidate()
    retry = nil
  }

  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
    true
  }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
