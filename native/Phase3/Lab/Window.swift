import AppKit
import SwiftUI

private final class LabState: ObservableObject {
  let renderer: Renderer
  let surface: Surface
  @Published var frame: CGImage?
  @Published var reference: CGImage?
  @Published var wipe: Double = 0.5
  @Published var camera = Camera()
  @Published var playing = false
  @Published var pass = 0
  @Published var samples = 1
  @Published var mode = 6
  @Published var pathPreview = false
  @Published var visibility = 1
  @Published var detail = ""
  var quarry: Quarry?
  func cliff(_ mode: Int) {
    stop()
    do {
      if quarry == nil { quarry = try Quarry(renderer.gpu) }
      let record = try quarry!.frame(
        renderer, surface, x: 0.25, y: 0.41, dist: 3.1, mode: mode == 3 ? 1 : mode, debug: mode == 3
      )
      frame = surface.image()
      pathPreview = true
      detail = "\(record["triangles"]!) triangles · \(record["loaded"]!) new pages"
      message = String(format: "%.2f ms GPU", record["gpu"] as! Double)
    } catch { message = error.localizedDescription }
  }
  let modes = [
    "Phase 1", "Two bounces", "Water and leaves", "Light shafts", "Lens · 36 steps", "Sun only",
    "Lens · 12 steps",
  ]
  func previewPath(_ kind: Int) {
    stop()
    let small = Surface(renderer.gpu, 640, 360)
    do {
      var c = camera
      c.pass = 0
      try renderer.pathStudy(640, 16, kind: kind, camera: c, target: small)
      frame = small.image()
      pathPreview = true
      message = String(format: "640 × 360 · 16 spp · %.0f ms GPU", renderer.times["path"] ?? 0)
    } catch { message = error.localizedDescription }
  }
  @Published var message = ""
  @Published var timings = [Double]()
  @Published var cursor: Float = 0
  private var timer: Timer?
  private var frameID = 0
  init(_ r: Renderer) {
    renderer = r
    visibility = r.visibilityMode
    surface = Surface(r.gpu, 1280, 720)
  }
  func draw() {
    do {
      renderer.mode = mode
      renderer.visibilityMode = visibility
      pathPreview = false
      camera.pass = Float(pass)
      let ms = try renderer.render(surface, camera, samples: playing ? 1 : samples)
      frame = surface.image()
      detail =
        visibility == 0
        ? "\(renderer.count/3) triangles"
        : "\(renderer.visibility!.report()["submitted"]!) / \(renderer.visibility!.clusters) clusters · main"
      timings = Array((timings + [ms]).suffix(50))
      message = String(
        format: "%.2f ms GPU    ·    %.0f MB Metal", ms,
        Double(renderer.gpu.currentAllocatedSize) / 1e6)
    } catch {
      stop()
      message = error.localizedDescription
    }
  }
  func seek(_ id: Int) {
    frameID = id % 120
    cursor = Float(frameID)
    camera = cameraAt(frameID)
    draw()
  }
  func stop() {
    playing = false
    timer?.invalidate()
    timer = nil
  }
  func toggle() {
    if playing {
      stop()
      draw()
      return
    }
    playing = true
    timer = Timer.scheduledTimer(withTimeInterval: 1.0 / 24, repeats: true) { [weak self] _ in
      guard let self else { return }
      self.seek(self.frameID + 1)
    }
  }
  func save() {
    stop()
    let panel = NSSavePanel()
    panel.allowedContentTypes = [.png]
    panel.nameFieldStringValue = "Riverbend-4K.png"
    guard panel.runModal() == .OK, let url = panel.url else { return }
    do {
      let t = uptimeSeconds()
      let large = Surface(renderer.gpu, 3840, 2160)
      _ = try renderer.render(large, camera, samples: samples)
      try large.save(url)
      message = String(format: "4K saved in %.2f s", uptimeSeconds() - t)
    } catch { message = error.localizedDescription }
  }
}
private struct LabPanel: View {
  @ObservedObject var state: LabState
  let passes = ["Beauty", "Base color", "Normals", "Sun visibility", "Depth", "Direct light"]
  func control(_ title: String, _ key: WritableKeyPath<Camera, Float>, _ range: ClosedRange<Float>)
    -> some View
  {
    VStack(spacing: 1) {
      HStack {
        Text(title)
        Spacer()
        Text(String(format: "%.2f", state.camera[keyPath: key])).monospacedDigit().foregroundStyle(
          .secondary)
      }
      Slider(
        value: Binding(
          get: { state.camera[keyPath: key] },
          set: { v in
            state.stop()
            state.camera[keyPath: key] = v
            state.draw()
          }), in: range)
    }
  }
  var body: some View {
    VStack(spacing: 0) {
      HStack {
        Text("EB").bold().foregroundStyle(.mint)
        Text("Geometry Lab").fontWeight(.semibold)
        Divider().frame(height: 16)
        Text("Riverbend  /  Geometry").foregroundStyle(.secondary)
        Spacer()
        Button(state.reference == nil ? "Pin comparison" : "Clear comparison") {
          state.reference = state.reference == nil ? state.frame : nil
        }
        Button(state.pathPreview ? "Back to hybrid" : "Export 4K…") {
          if state.pathPreview { state.draw() } else { state.save() }
        }.buttonStyle(.borderedProminent)
      }.padding(14)
      Divider()
      HStack(spacing: 0) {
        VStack(spacing: 10) {
          Spacer()
          if let frame = state.frame {
            Image(decorative: frame, scale: 1).resizable().aspectRatio(contentMode: .fit)
              .overlay {
                if let ref = state.reference {
                  GeometryReader { g in
                    Image(decorative: ref, scale: 1).resizable()
                      .mask(alignment: .leading) {
                        Rectangle().frame(width: g.size.width * state.wipe)
                      }
                    Rectangle().fill(Color.white).frame(width: 1).offset(
                      x: g.size.width * state.wipe)
                  }
                }
              }
          }
          if state.reference != nil { Slider(value: $state.wipe, in: 0...1).padding(.horizontal) }
          Spacer()
          HStack {
            Button(state.playing ? "Pause" : "Play orbit") { state.toggle() }.keyboardShortcut(
              .space, modifiers: [])
            Slider(
              value: Binding(
                get: { state.cursor },
                set: { v in
                  state.stop()
                  state.seek(Int(v))
                }), in: 0...119, step: 1)
            Text(String(format: "%03d / 120", Int(state.cursor) + 1)).monospacedDigit()
          }.padding()
        }.background(.black)
        Divider()
        ScrollView {
          VStack(alignment: .leading, spacing: 14) {
            Text("GEOMETRY    /    RIVERBEND").font(.caption).foregroundStyle(.mint)
            HStack(spacing: 4) {
              ForEach(frameNames.indices, id: \.self) { i in
                Button(frameNames[i].capitalized) {
                  state.stop()
                  state.camera = shots[i]
                  state.draw()
                }
              }
            }.controlSize(.small)
            Picker(
              "Cull",
              selection: Binding(
                get: { state.visibility },
                set: {
                  state.visibility = $0
                  state.draw()
                })
            ) {
              Text("Off").tag(0)
              Text("Frustum").tag(1)
              Text("Depth test").tag(2)
            }
            Text("CLIFF    /    96 DETAIL PAGES").font(.caption).foregroundStyle(.mint)
            HStack(spacing: 4) {
              ForEach(0..<4, id: \.self) { i in
                Button(["Base", "Auto", "Fine", "LOD"][i]) { state.cliff(i) }
              }
            }.controlSize(.small)
            Text(state.detail).font(.caption).monospacedDigit()
            Divider()
            Text("METAL    /    LIGHTING").font(.caption).foregroundStyle(.mint)
            Picker(
              "Study",
              selection: Binding(
                get: { state.mode },
                set: {
                  state.stop()
                  state.mode = $0
                  state.draw()
                })
            ) {
              ForEach(state.modes.indices, id: \.self) { i in Text(state.modes[i]).tag(i) }
            }
            HStack {
              Button("Trace scene") { state.previewPath(0) }
              Button("Trace glass") { state.previewPath(1) }
            }
            Text("Path previews · 640 × 360 · 16 spp").font(.caption).foregroundStyle(.secondary)
            Picker(
              "Pass",
              selection: Binding(
                get: { state.pass },
                set: {
                  state.pass = $0
                  state.draw()
                })
            ) {
              ForEach(0..<6) { i in Text(passes[i]).tag(i) }
            }
            Picker(
              "Samples",
              selection: Binding(
                get: { state.samples },
                set: {
                  state.stop()
                  state.samples = $0
                  state.draw()
                })
            ) {
              ForEach([1, 4, 8, 16, 32], id: \.self) { n in Text("\(n)×").tag(n) }
            }
            Text("Playback uses one sample. Choose 4× or higher for lens blur.").font(.caption)
              .foregroundStyle(.secondary)
            Divider()
            HStack {
              Text("Camera").bold()
              Spacer()
              Button("Reset") {
                state.stop()
                state.camera = Camera()
                state.draw()
              }
            }
            control("Orbit", \.angle, -0.6...0.6)
            control("Distance", \.distance, 1.5...6)
            control("Height", \.height, 0.12...6)
            control("Aim", \.aim, 0...6)
            control("Truck", \.offset, -2...2)
            Divider()
            Text(state.renderer.gpu.name).bold()
            Text(state.message).font(.caption).monospacedDigit().textSelection(.enabled)
            Canvas { ctx, size in
              let ceiling = max(16.67, state.timings.max() ?? 0)
              for (i, v) in state.timings.enumerated() {
                let h = size.height * v / ceiling
                ctx.fill(
                  Path(
                    CGRect(x: Double(i) * size.width / 50, y: size.height - h, width: 3, height: h)),
                  with: .color(v > 16.67 ? .orange : .mint))
              }
            }.frame(height: 52)
            Button("Load Metal shaders…") {
              state.stop()
              let dialog = NSOpenPanel()
              guard dialog.runModal() == .OK, let file = dialog.url else { return }
              do {
                try state.renderer.reload(file)
                state.draw()
              } catch { state.message = error.localizedDescription }
            }
          }.padding(16)
        }.frame(width: 260)
      }
    }.frame(minWidth: 980, minHeight: 644).background(Color(red: 0.105, green: 0.115, blue: 0.125))
      .accentColor(.mint).preferredColorScheme(.dark)
  }
}

private class LabDelegate: NSObject, NSApplicationDelegate {
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}
func launchLab(_ r: Renderer) {
  let app = NSApplication.shared
  let delegate = LabDelegate()
  app.delegate = delegate
  app.setActivationPolicy(.regular)
  let menu = NSMenu()
  let item = NSMenuItem()
  menu.addItem(item)
  item.submenu = NSMenu()
  item.submenu?.addItem(
    withTitle: "Quit EB Geometry Lab", action: #selector(NSApplication.terminate(_:)),
    keyEquivalent: "q")
  app.mainMenu = menu
  let state = LabState(r)
  let window = NSWindow(
    contentRect: NSRect(x: 0, y: 0, width: 1250, height: 745),
    styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false)
  window.appearance = NSAppearance(named: .darkAqua)
  window.title = "EB Geometry Lab"
  window.isReleasedWhenClosed = false
  let view = NSHostingView(rootView: LabPanel(state: state))
  window.contentView = view
  window.center()
  window.makeKeyAndOrderFront(nil)
  state.draw()
  if args.first == "smoke" {
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
      state.previewPath(1)
      guard state.pathPreview else { fail(state.message) }
      state.cliff(1)
      guard state.pathPreview && state.detail.contains("triangles") else { fail(state.message) }
      state.cliff(0)
      state.reference = state.frame
      state.mode = 6
      state.samples = 8
      state.cliff(1)
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
        guard state.frame != nil, let bitmap = view.bitmapImageRepForCachingDisplay(in: view.bounds)
        else { fail("Missing lab preview") }
        view.cacheDisplay(in: view.bounds, to: bitmap)
        guard let png = bitmap.representation(using: .png, properties: [:]) else {
          fail("Preview capture failed")
        }
        do { try png.write(to: path("lab.png")) } catch { fail(error.localizedDescription) }
        app.terminate(nil)
      }
    }
  } else {
    app.activate(ignoringOtherApps: true)
  }
  withExtendedLifetime(delegate) { app.run() }
}
