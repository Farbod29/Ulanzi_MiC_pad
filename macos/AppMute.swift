import AppKit
import CoreAudio
import Foundation

let sockPath = NSHomeDirectory() + "/Library/Application Support/UlanziMicPad/appmute.sock"

struct MuteSession {
  var tapID: AudioObjectID
  var aggregateID: AudioObjectID
  var ioProcID: AudioDeviceIOProcID?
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

func tapUID(_ tapID: AudioObjectID) -> String {
  var addr = address(kAudioTapPropertyUID)
  var value: Unmanaged<CFString>?
  var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
  let status = withUnsafeMutablePointer(to: &value) { ptr in
    AudioObjectGetPropertyData(tapID, &addr, 0, nil, &size, ptr)
  }
  guard status == noErr, let value else { return "" }
  return value.takeUnretainedValue() as String
}

func stopIO(_ session: MuteSession) {
  guard let procID = session.ioProcID, session.aggregateID != kAudioObjectUnknown else { return }
  AudioDeviceStop(session.aggregateID, procID)
  AudioDeviceDestroyIOProcID(session.aggregateID, procID)
}

func teardown(_ bundle: String) {
  guard let session = sessions.removeValue(forKey: bundle) else { return }
  stopIO(session)
  if session.aggregateID != kAudioObjectUnknown {
    AudioHardwareDestroyAggregateDevice(session.aggregateID)
  }
  if session.tapID != kAudioObjectUnknown {
    AudioHardwareDestroyProcessTap(session.tapID)
  }
}

func streamCount(_ deviceID: AudioObjectID, scope: AudioObjectPropertyScope) -> Int {
  var addr = AudioObjectPropertyAddress(
    mSelector: kAudioDevicePropertyStreamConfiguration,
    mScope: scope,
    mElement: kAudioObjectPropertyElementMain
  )
  var size: UInt32 = 0
  guard AudioObjectGetPropertyDataSize(deviceID, &addr, 0, nil, &size) == noErr, size > 0 else { return 0 }
  let raw = UnsafeMutableRawPointer.allocate(byteCount: Int(size), alignment: MemoryLayout<AudioBufferList>.alignment)
  defer { raw.deallocate() }
  guard AudioObjectGetPropertyData(deviceID, &addr, 0, nil, &size, raw) == noErr else { return 0 }
  return Int(raw.bindMemory(to: AudioBufferList.self, capacity: 1).pointee.mNumberBuffers)
}

func enableOnlyTapInput(_ aggregateID: AudioObjectID, _ procID: AudioDeviceIOProcID) {
  let inputCount = streamCount(aggregateID, scope: kAudioObjectPropertyScopeInput)
  let outputCount = streamCount(aggregateID, scope: kAudioObjectPropertyScopeOutput)
  guard inputCount > 0, outputCount > 0, inputCount > outputCount else { return }
  let headerSize = MemoryLayout<UnsafeMutableRawPointer>.size + MemoryLayout<UInt32>.size
  let totalSize = headerSize + inputCount * MemoryLayout<UInt32>.size
  let raw = UnsafeMutableRawPointer.allocate(byteCount: totalSize, alignment: MemoryLayout<UnsafeMutableRawPointer>.alignment)
  defer { raw.deallocate() }
  raw.storeBytes(of: unsafeBitCast(procID, to: UnsafeMutableRawPointer.self), as: UnsafeMutableRawPointer.self)
  raw.storeBytes(of: UInt32(inputCount), toByteOffset: MemoryLayout<UnsafeMutableRawPointer>.size, as: UInt32.self)
  let flags = raw.advanced(by: headerSize)
  for i in 0..<inputCount {
    let used: UInt32 = i >= inputCount - outputCount ? 1 : 0
    flags.advanced(by: i * MemoryLayout<UInt32>.size).storeBytes(of: used, as: UInt32.self)
  }
  var addr = AudioObjectPropertyAddress(
    mSelector: kAudioDevicePropertyIOProcStreamUsage,
    mScope: kAudioObjectPropertyScopeInput,
    mElement: kAudioObjectPropertyElementMain
  )
  let status = AudioObjectSetPropertyData(aggregateID, &addr, 0, nil, UInt32(totalSize), raw)
  if status != noErr {
    fputs("AppMute stream usage failed \(status)\n", stderr)
  }
}

func startTapIO(_ aggregateID: AudioObjectID) -> AudioDeviceIOProcID? {
  var procID: AudioDeviceIOProcID?
  let created = AudioDeviceCreateIOProcIDWithBlock(&procID, aggregateID, nil) { _, input, _, output, _ in
    // Reading the tap is what actually engages mute. Never replay it.
    let inputs = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: input))
    for buffer in inputs {
      if let data = buffer.mData, buffer.mDataByteSize > 0 {
        _ = data.load(as: UInt8.self)
      }
    }
    let buffers = UnsafeMutableAudioBufferListPointer(output)
    for buffer in buffers {
      if let data = buffer.mData {
        memset(data, 0, Int(buffer.mDataByteSize))
      }
    }
  }
  guard created == noErr, let procID else {
    fputs("AppMute IOProc create failed \(created)\n", stderr)
    return nil
  }
  enableOnlyTapInput(aggregateID, procID)
  let started = AudioDeviceStart(aggregateID, procID)
  guard started == noErr else {
    fputs("AppMute IOProc start failed \(started)\n", stderr)
    AudioDeviceDestroyIOProcID(aggregateID, procID)
    return nil
  }
  return procID
}

func applyMute(_ bundle: String) -> String {
  let processes = matchingProcesses(bundle)
  if processes.isEmpty {
    teardown(bundle)
    return "OK pending"
  }
  if let session = sessions[bundle], session.processes == processes, session.ioProcID != nil {
    return "OK muted \(processes.count)"
  }
  teardown(bundle)
  let description = CATapDescription(stereoMixdownOfProcesses: processes)
  description.name = "UlanziMute \(bundle)"
  description.uuid = UUID()
  description.isPrivate = true
  description.muteBehavior = .mutedWhenTapped
  var tapID = AudioObjectID(kAudioObjectUnknown)
  let tapStatus = AudioHardwareCreateProcessTap(description, &tapID)
  guard tapStatus == noErr else { return "ERR tap \(tapStatus)" }
  let uid = tapUID(tapID)
  let tapKey = uid.isEmpty ? description.uuid.uuidString : uid
  let outputUID = defaultOutputUID()
  var aggregate: [String: Any] = [
    kAudioAggregateDeviceNameKey: "UlanziMute \(bundle)",
    kAudioAggregateDeviceUIDKey: "com.ulanzi.appmute.\(UUID().uuidString)",
    kAudioAggregateDeviceIsPrivateKey: true,
    kAudioAggregateDeviceIsStackedKey: false,
    kAudioAggregateDeviceTapAutoStartKey: true,
    kAudioAggregateDeviceTapListKey: [[
      kAudioSubTapUIDKey: tapKey,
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
  guard let ioProcID = startTapIO(aggregateID) else {
    AudioHardwareDestroyAggregateDevice(aggregateID)
    AudioHardwareDestroyProcessTap(tapID)
    return "ERR ioproc"
  }
  sessions[bundle] = MuteSession(tapID: tapID, aggregateID: aggregateID, ioProcID: ioProcID, processes: processes)
  fputs("AppMute muted \(bundle) procs=\(processes.count) tap=\(tapKey)\n", stderr)
  return "OK muted \(processes.count)"
}

func onMain(_ work: () -> String) -> String {
  if Thread.isMainThread { return work() }
  var reply = "ERR main"
  DispatchQueue.main.sync { reply = work() }
  return reply
}

func handleLine(_ line: String) -> String {
  let parts = line.split(separator: " ", omittingEmptySubsequences: true).map(String.init)
  guard parts.count >= 2 else { return "ERR bad command" }
  return onMain {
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
