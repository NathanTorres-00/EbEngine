import Foundation
import simd

/// A versioned, raster-independent snapshot for the R01 adapter. Values in meters and seconds.
enum SceneContract {
  static let version = 1
  static func snapshot(_ c: Camera, sampleCount: Int, w:Int, h:Int) -> [String:Any] {
    let u = c.uniforms(Float(w)/Float(h),.zero,1,mirror:false)
    let tick = FilmFrame(time:c.time).index
    let directions = [SIMD2<Float>(0,0), SIMD2(-1,1), SIMD2(1,-1)].map { point -> [Float] in
      let ray = u[1] + u[2]*(point.x/u[2].w) + u[3]*(point.y/u[3].w)
      let dir = normalize(SIMD3(ray.x,ray.y,ray.z))
      return [dir.x,dir.y,dir.z]
    }
    return ["version":version,"time":c.time,"tick":tick,"route":c.route,"size":[w,h],
            "focus":c.focus,"apertureRadius":c.aperture,"samples":sampleCount,
            "camera":u.map {[$0.x,$0.y,$0.z,$0.w]},"probeDirections":directions,
            "flowByteOffset":tick*192*256*16,"units":"m","up":"Y","linearPrimaries":"Rec.709",
            "vertexStride":32,"shutterSeconds":0,"seedBase":tick*8,
            "unsupported":["dynamic ray geometry","shutter integration","nested volume IDs"]]
  }
}
