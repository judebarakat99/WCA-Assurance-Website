// mux <video.mp4> <narration.wav> <out.mp4>: copies the video track untouched and encodes the narration as
// 192 kbps AAC (the export presets fall to ~60 kbps, which dulls the voice).
import AVFoundation
let a = CommandLine.arguments
let video = AVURLAsset(url: URL(fileURLWithPath: a[1])); let audio = AVURLAsset(url: URL(fileURLWithPath: a[2]))
let out = URL(fileURLWithPath: a[3]); try? FileManager.default.removeItem(at: out)
let sem = DispatchSemaphore(value: 0)
Task {
  let vt = try! await video.loadTracks(withMediaType: .video).first!
  let at = try! await audio.loadTracks(withMediaType: .audio).first!
  let vfmt = try! await vt.load(.formatDescriptions).first!
  let vr = try! AVAssetReader(asset: video); let ar = try! AVAssetReader(asset: audio)
  let vOut = AVAssetReaderTrackOutput(track: vt, outputSettings: nil); vr.add(vOut)
  let aOut = AVAssetReaderTrackOutput(track: at, outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false]); ar.add(aOut)
  let w = try! AVAssetWriter(outputURL: out, fileType: .mp4)
  let vIn = AVAssetWriterInput(mediaType: .video, outputSettings: nil, sourceFormatHint: vfmt); vIn.expectsMediaDataInRealTime = false
  let aIn = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 192_000])
  w.add(vIn); w.add(aIn)
  vr.startReading(); ar.startReading(); w.startWriting(); w.startSession(atSourceTime: .zero)
  let g = DispatchGroup()
  for (input, output, label) in [(vIn, vOut, "v"), (aIn, aOut, "a")] {
    g.enter()
    input.requestMediaDataWhenReady(on: DispatchQueue(label: label)) {
      while input.isReadyForMoreMediaData {
        if let b = output.copyNextSampleBuffer() { input.append(b) } else { input.markAsFinished(); g.leave(); return }
      }
    }
  }
  g.wait()
  await w.finishWriting()
  print(w.status == .completed ? "ok" : "failed \(String(describing: w.error))")
  sem.signal()
}
sem.wait()
