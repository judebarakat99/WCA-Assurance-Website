// tempo <in.wav> <out.wav> <rate>: change speed without changing pitch (AVAudioUnitTimePitch), rate 0.8–1.25.
import AVFoundation
// The work runs inside a function so the output file is closed (and written out) when it returns.
func run() {
  let a = CommandLine.arguments
  let file = try! AVAudioFile(forReading: URL(fileURLWithPath: a[1]))
  let fmt = file.processingFormat
  let engine = AVAudioEngine(); let player = AVAudioPlayerNode(); let tp = AVAudioUnitTimePitch()
  tp.rate = Float(a[3])!; tp.overlap = 32
  engine.attach(player); engine.attach(tp)
  engine.connect(player, to: tp, format: fmt); engine.connect(tp, to: engine.mainMixerNode, format: fmt)
  try! engine.enableManualRenderingMode(.offline, format: fmt, maximumFrameCount: 4096)
  try! engine.start(); player.scheduleFile(file, at: nil); player.play()
  let out = try! AVAudioFile(forWriting: URL(fileURLWithPath: a[2]), settings: [AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: fmt.sampleRate, AVNumberOfChannelsKey: fmt.channelCount, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false])
  let buf = AVAudioPCMBuffer(pcmFormat: engine.manualRenderingFormat, frameCapacity: engine.manualRenderingMaximumFrameCount)!
  let total = AVAudioFramePosition(Double(file.length) / Double(tp.rate)) + 4096
  while engine.manualRenderingSampleTime < total {
    let n = min(buf.frameCapacity, AVAudioFrameCount(total - engine.manualRenderingSampleTime))
    switch try! engine.renderOffline(n, to: buf) {
    case .success: try! out.write(from: buf)
    case .insufficientDataFromInputNode, .cannotDoInCurrentContext: continue
    default: fatalError("render failed")
    }
  }
}
run()
print("ok", CommandLine.arguments[2])
