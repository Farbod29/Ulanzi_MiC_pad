import AppKit
import CoreAudio
import Foundation

let sockPath = NSHomeDirectory() + "/Library/Application Support/UlanziMicPad/appmute.sock"

struct MuteSession {
  var tapID: AudioObjectID
  var aggregateID: AudioObjectID
  var processes: [AudioObjectID]
}

var sessions: [String: MuteSession] = [:]
var wanted: Set<String> = []
let muteLock = NSLock()

func address(_ selector: AudioObjectPropertySelector, scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> AudioObjectPropertyAddress {
  AudioObjectPropertyAddress(mSelector: selector, mScope: scope, mElement: kAudioObjectPropertyElementMain)
}

func processObjects() -> [AudioObjectID] {
  var addr = address(kAudioHardwarePropertyProcessObjectList)
  var size: UInt32 = 0
  guard AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &size) == noErr else { return [] }
  let count = Int(size) / MemoryLayout<AudioObjectID>.size
  var ids = [AudioObjectID](repeating: 0, count: count)
  guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &size, &ids) == noErr else { return [] }
  return ids
}

func processPID(_ id: AudioObjectID) -> pid_t {
  var addr = address(kAudioProcessPropertyPID)
  var pid: pid_t = 0
  var size = UInt32(MemoryLayout<pid_t>.size)
  _ = AudioObjectGetPropertyData(id, &addr, 0, nil, &size, &pid)
  return pid
}

func processBundle(_ id: AudioObjectID) -> String {
  var addr = address(kAudioProcessPropertyBundleID)
  var value: Unmanaged<CFString>?
  var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
  let status = withUnsafeMutablePointer(to: &value) { ptr in
    AudioObjectGetPropertyData(id, &addr, 0, nil, &size, ptr)
  }
  guard status == noErr, let value else { return "" }
  return value.takeUnretainedValue() as String
}

func parentPID(_ pid: pid_t) -> pid_t {
  var info = kinfo_proc()
  var size = MemoryLayout<kinfo_proc>.stride
  var mib: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_PID, pid]
  guard sysctl(&mib, 4, &info, &size, nil, 0) == 0 else { return 0 }
  return info.kp_eproc.e_ppid
}

func belongs(_ pid: pid_t, bundle: String) -> Bool {
  var current = pid
  for _ in 0..<10 {
    if current <= 1 { return false }
    if let app = NSRunningApplication(processIdentifier: current), app.bundleIdentifier == bundle {
      return true
    }
    current = parentPID(current)
  }
  return false
}

func matchingProcesses(_ bundle: String) -> [AudioObjectID] {
  processObjects().filter { id in
    let procBundle = processBundle(id)
    if procBundle == bundle || procBundle.hasPrefix(bundle + ".") { return true }
    let pid = processPID(id)
    if let app = NSRunningApplication(processIdentifier: pid), app.bundleIdentifier == bundle {
      return true
    }
    return belongs(pid, bundle: bundle)
  }.sorted()
}

func defaultOutputUID() -> String {
  var deviceAddr = address(kAudioHardwarePropertyDefaultOutputDevice)
  var deviceID = AudioObjectID(kAudioObjectUnknown)
  var size = UInt32(MemoryLayout<AudioObjectID>.size)
  guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &deviceAddr, 0, nil, &size, &deviceID) == noErr else {
    return ""
  }
  var uidAddr = address(kAudioDevicePropertyDeviceUID)
  var uid: Unmanaged<CFString>?
  var uidSize = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
  let status = withUnsafeMutablePointer(to: &uid) { ptr in
    AudioObjectGetPropertyData(deviceID, &uidAddr, 0, nil, &uidSize, ptr)
  }
  guard status == noErr, let uid else { return "" }
  return uid.takeUnretainedValue() as String
}

func teardown(_ bundle: String) {
  guard let session = sessions.removeValue(forKey: bundle) else { return }
  if session.aggregateID != kAudioObjectUnknown {
    AudioHardwareDestroyAggregateDevice(session.aggregateID)
  }
  if session.tapID != kAudioObjectUnknown {
    AudioHardwareDestroyProcessTap(session.tapID)
  }
}

func applyMute(_ bundle: String) -> String {
  let processes = matchingProcesses(bundle)
  if processes.isEmpty {
    teardown(bundle)
    return "OK pending"
  }
  if let session = sessions[bundle], session.processes == processes {
    return "OK muted \(processes.count)"
  }
  teardown(bundle)
  let description = CATapDescription(stereoMixdownOfProcesses: processes)
  description.name = "UlanziMute \(bundle)"
  description.isPrivate = true
  description.muteBehavior = .muted
  var tapID = AudioObjectID(kAudioObjectUnknown)
  let tapStatus = AudioHardwareCreateProcessTap(description, &tapID)
  guard tapStatus == noErr else { return "ERR tap \(tapStatus)" }
  let outputUID = defaultOutputUID()
  var aggregate: [String: Any] = [
    kAudioAggregateDeviceNameKey: "UlanziMute \(bundle)",
    kAudioAggregateDeviceUIDKey: "com.ulanzi.appmute.\(UUID().uuidString)",
    kAudioAggregateDeviceIsPrivateKey: true,
    kAudioAggregateDeviceIsStackedKey: false,
    kAudioAggregateDeviceTapAutoStartKey: true,
    kAudioAggregateDeviceTapListKey: [[
      kAudioSubTapUIDKey: description.uuid.uuidString,
      kAudioSubTapDriftCompensationKey: true,
    ]],
  ]
  if !outputUID.isEmpty {
    aggregate[kAudioAggregateDeviceMainSubDeviceKey] = outputUID
    aggregate[kAudioAggregateDeviceSubDeviceListKey] = [[kAudioSubDeviceUIDKey: outputUID]]
  }
  var aggregateID = AudioObjectID(kAudioObjectUnknown)
  let aggStatus = AudioHardwareCreateAggregateDevice(aggregate as CFDictionary, &aggregateID)
  guard aggStatus == noErr else {
    AudioHardwareDestroyProcessTap(tapID)
    return "ERR aggregate \(aggStatus)"
  }
  sessions[bundle] = MuteSession(tapID: tapID, aggregateID: aggregateID, processes: processes)
  return "OK muted \(processes.count)"
}

func handleLine(_ line: String) -> String {
  let parts = line.split(separator: " ", omittingEmptySubsequences: true).map(String.init)
  guard parts.count >= 2 else { return "ERR bad command" }
  muteLock.lock()
  defer { muteLock.unlock() }
  if parts[0] == "MUTE" {
    wanted.insert(parts[1])
    return applyMute(parts[1])
  }
  if parts[0] == "UNMUTE" {
    wanted.remove(parts[1])
    teardown(parts[1])
    return "OK unmuted"
  }
  return "ERR bad command"
}

func refreshWanted() {
  muteLock.lock()
  defer { muteLock.unlock() }
  for bundle in wanted {
    _ = applyMute(bundle)
  }
}

func startServer() {
  unlink(sockPath)
  let fd = socket(AF_UNIX, SOCK_STREAM, 0)
  guard fd >= 0 else { exit(1) }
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
  guard bindOk == 0, listen(fd, 8) == 0 else { exit(1) }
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

startServer()
Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { _ in
  refreshWanted()
}
RunLoop.main.run()
