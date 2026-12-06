// mix <video.mp4> <out.mp4> <start:clip>... : one audio track with each clip at its start time
import AVFoundation
let a = CommandLine.arguments
let video = AVURLAsset(url: URL(fileURLWithPath: a[1])); let out = URL(fileURLWithPath: a[2]); try? FileManager.default.removeItem(at: out)
let comp = AVMutableComposition(); let sem = DispatchSemaphore(value: 0)
Task {
  do {
    let vt = try await video.loadTracks(withMediaType: .video).first!; let vd = try await video.load(.duration)
    let cv = comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
    try cv.insertTimeRange(CMTimeRange(start: .zero, duration: vd), of: vt, at: .zero)
    let ca = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
    for arg in a.dropFirst(3) {
      let p = arg.split(separator: ":", maxSplits: 1); let at = CMTime(seconds: Double(p[0])!, preferredTimescale: 44100)
      let clip = AVURLAsset(url: URL(fileURLWithPath: String(p[1]))); let t = try await clip.loadTracks(withMediaType: .audio).first!; let d = try await clip.load(.duration)
      try ca.insertTimeRange(CMTimeRange(start: .zero, duration: CMTimeMinimum(d, CMTimeSubtract(vd, at))), of: t, at: at)
    }
    let ex = AVAssetExportSession(asset: comp, presetName: AVAssetExportPresetHighestQuality)!
    ex.outputURL = out; ex.outputFileType = .mp4; await ex.export()
    print(ex.status == .completed ? "ok \(String(format: "%.2f", vd.seconds)) s" : "failed")
  } catch { print("error", error) }
  sem.signal()
}
sem.wait()
