import ApplicationServices
import CoreGraphics
import Foundation

let sockPath = NSHomeDirectory() + "/Library/Application Support/UlanziMicPad/nodemic.sock"

func isExecutable(_ path: String) -> Bool {
  FileManager.default.isExecutableFile(atPath: path)
}

func resolveNode() -> String {
  let env = ProcessInfo.processInfo.environment
  if let node = env["NODE_BIN"], isExecutable(node) { return node }
  let pathFile = NSHomeDirectory() + "/Library/Application Support/UlanziMicPad/node-path"
  if let raw = try? String(contentsOfFile: pathFile, encoding: .utf8) {
    let node = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    if isExecutable(node) { return node }
  }
  let path = env["PATH"] ?? "/usr/bin:/bin"
  for dir in path.split(separator: ":") {
    let candidate = "\(dir)/node"
    if isExecutable(candidate) { return candidate }
  }
  for candidate in ["/opt/homebrew/bin/node", "/usr/local/bin/node"] where isExecutable(candidate) {
    return candidate
  }
  fputs("NodeMic cannot find node. Run ./install.sh\n", stderr)
  exit(1)
}

let nodePath = resolveNode()

func modifierKey(_ name: String) -> (CGKeyCode, CGEventFlags)? {
  switch name {
  case "command": return (55, .maskCommand)
  case "shift": return (56, .maskShift)
  case "option", "alt": return (58, .maskAlternate)
  case "control": return (59, .maskControl)
  default: return nil
  }
}

func postKey(code: CGKeyCode, mods: [String]) {
  let source = CGEventSource(stateID: .hidSystemState)
  var flags: CGEventFlags = []
  var keys: [CGKeyCode] = []
  for mod in mods {
    guard let mapped = modifierKey(mod) else { continue }
    keys.append(mapped.0)
    flags.insert(mapped.1)
  }
  for key in keys {
    let event = CGEvent(keyboardEventSource: source, virtualKey: key, keyDown: true)
    event?.flags = flags
    event?.post(tap: .cghidEventTap)
  }
  let down = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: true)
  down?.flags = flags
  down?.post(tap: .cghidEventTap)
  let up = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: false)
  up?.flags = flags
  up?.post(tap: .cghidEventTap)
  for key in keys.reversed() {
    let event = CGEvent(keyboardEventSource: source, virtualKey: key, keyDown: false)
    event?.post(tap: .cghidEventTap)
  }
}

func handleLine(_ line: String) -> String {
  let parts = line.split(separator: " ", omittingEmptySubsequences: true).map(String.init)
  guard parts.count >= 2, parts[0] == "KEY", let code = UInt16(parts[1]) else {
    return "ERR bad command"
  }
  let mods = parts.count >= 3 && !parts[2].isEmpty ? parts[2].split(separator: ",").map(String.init) : []
  if !AXIsProcessTrusted() {
    return "ERR accessibility not trusted"
  }
  postKey(code: CGKeyCode(code), mods: mods)
  return "OK"
}

func startKeyServer() {
  unlink(sockPath)
  let fd = socket(AF_UNIX, SOCK_STREAM, 0)
  guard fd >= 0 else {
    fputs("NodeMic socket create failed\n", stderr)
    exit(1)
  }
  var addr = sockaddr_un()
  addr.sun_family = sa_family_t(AF_UNIX)
  sockPath.withCString { src in
    withUnsafeMutablePointer(to: &addr.sun_path) { dest in
      dest.withMemoryRebound(to: CChar.self, capacity: 104) { ptr in
        strncpy(ptr, src, 103)
      }
    }
  }
  let bindOk = withUnsafePointer(to: &addr) { ptr in
    ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockPtr in
      bind(fd, sockPtr, socklen_t(MemoryLayout<sockaddr_un>.size))
    }
  }
  guard bindOk == 0, listen(fd, 8) == 0 else {
    fputs("NodeMic socket bind failed\n", stderr)
    exit(1)
  }
  DispatchQueue.global(qos: .userInitiated).async {
    while true {
      let client = accept(fd, nil, nil)
      if client < 0 { continue }
      var buffer = [UInt8](repeating: 0, count: 256)
      let n = read(client, &buffer, buffer.count - 1)
      var reply = "ERR empty\n"
      if n > 0 {
        let line = String(bytes: buffer[0..<n], encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        reply = handleLine(line) + "\n"
      }
      reply.withCString { ptr in
        _ = write(client, ptr, strlen(ptr))
      }
      close(client)
    }
  }
}

let trusted = AXIsProcessTrustedWithOptions(
  [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
)
fputs("NodeMic accessibility trusted=\(trusted)\n", stderr)

startKeyServer()

let node = Process()
node.executableURL = URL(fileURLWithPath: nodePath)
node.arguments = Array(CommandLine.arguments.dropFirst())
var env = ProcessInfo.processInfo.environment
env["NODEMIC_SOCK"] = sockPath
node.environment = env
node.standardInput = FileHandle.standardInput
node.standardOutput = FileHandle.standardOutput
node.standardError = FileHandle.standardError
do {
  try node.run()
} catch {
  fputs("NodeMic failed to spawn node: \(error)\n", stderr)
  exit(1)
}
node.waitUntilExit()
exit(node.terminationStatus)
