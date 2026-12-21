// Run against the same Vite preview as the CLI benchmark.
import Cocoa
import WebKit
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let frame = NSRect(x:0,y:0,width:1512,height:940)
let window = NSWindow(contentRect:frame,styleMask:[.titled,.closable],backing:.buffered,defer:false)
let browser = WKWebView(frame:frame)
window.contentView = browser
window.makeKeyAndOrderFront(nil)
app.activate(ignoringOtherApps:true)
browser.load(URLRequest(url:URL(string:"http://127.0.0.1:5198/valley.html")!))
var started=false
Timer.scheduledTimer(withTimeInterval:1,repeats:true){ t in
 guard !started else {return}
 browser.evaluateJavaScript("JSON.stringify({ready:!!window.eb?.studio && document.querySelector('#loading').hidden, message:document.querySelector('#loading')?.textContent,webgpu:!!navigator.gpu})"){value,error in
 guard let s=value as? String else {return}
 print(s.prefix(200))
 if !started && s.contains("\"ready\":true"){
 started=true
 browser.callAsyncJavaScript("document.querySelector('main').style.width='2418px';document.querySelector('main').style.height='1191px';await new Promise(r=>setTimeout(r,4000));const canvas=document.querySelector('#view canvas');const s=await eb.hold(10000);return [canvas.width,canvas.height,s.fps,s.over25,s.frame.gpu?.p95??null]",arguments:[:],in:nil,in:.page){print($0);exit(0)}
 }
 }
}
Timer.scheduledTimer(withTimeInterval:48,repeats:false){_ in exit(1)}
app.run()
