// encode <frames.json> <out.mp4>: { frames: [{file, t}], cuts: [[a, b]], end } → constant 30 fps H.264, skipping cut time.
import AVFoundation
import CoreImage
struct Frame: Decodable { let file: String; let t: Double }
struct Spec: Decodable { let frames: [Frame]; let cuts: [[Double]]; let end: Double }
let args = CommandLine.arguments
let spec = try! JSONDecoder().decode(Spec.self, from: Data(contentsOf: URL(fileURLWithPath: args[1])))
let out = URL(fileURLWithPath: args[2]); try? FileManager.default.removeItem(at: out)
let W = 1920, H = 1080, FPS = 30.0
let writer = try! AVAssetWriter(outputURL: out, fileType: .mp4)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: W, AVVideoHeightKey: H,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 16_000_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoMaxKeyFrameIntervalKey: 60],
])
input.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: W, kCVPixelBufferHeightKey as String: H])
writer.add(input); writer.startWriting(); writer.startSession(atSourceTime: .zero)
let start = spec.frames.first!.t
let cuts = spec.cuts.sorted { $0[0] < $1[0] }
func source(_ o: Double) -> Double { var s = start + o; for c in cuts where c[0] < s { s += max(0, c[1] - c[0]) }; return s }
var total = spec.end - start; for c in cuts { total -= max(0, c[1] - c[0]) }
let ctx = CIContext(); var idx = 0; var cached: (Int, CVPixelBuffer)? = nil
func buffer(_ i: Int) -> CVPixelBuffer {
  if let c = cached, c.0 == i { return c.1 }
  var pb: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &pb)
  let img = CIImage(contentsOf: URL(fileURLWithPath: spec.frames[i].file))!
  ctx.render(img.transformed(by: CGAffineTransform(scaleX: CGFloat(W) / img.extent.width, y: CGFloat(H) / img.extent.height)), to: pb!)
  cached = (i, pb!); return pb!
}
let n = Int(total * FPS)
for k in 0..<n {
  let s = source(Double(k) / FPS)
  while idx + 1 < spec.frames.count && spec.frames[idx + 1].t <= s { idx += 1 }
  while !input.isReadyForMoreMediaData { usleep(2000) }
  adaptor.append(buffer(idx), withPresentationTime: CMTime(value: CMTimeValue(k), timescale: CMTimeScale(FPS)))
}
input.markAsFinished(); let done = DispatchSemaphore(value: 0); writer.finishWriting { done.signal() }; done.wait()
print("wrote", n, "frames,", String(format: "%.1f", total), "s", writer.status == .completed ? "ok" : "failed")
