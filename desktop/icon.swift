import AppKit
let output = URL(fileURLWithPath:CommandLine.arguments[1])
for size in [16,32,128,256,512] {
 for multiple in 1...2 {
   let n = size * multiple
   let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
   let context = NSGraphicsContext(bitmapImageRep:bitmap)!
   NSGraphicsContext.current = context
   let scale=CGFloat(n)/1024
   context.cgContext.scaleBy(x:scale,y:scale)
   let shape=NSBezierPath(roundedRect:NSRect(x:64,y:64,width:896,height:896),xRadius:205,yRadius:205)
   NSGradient(starting:NSColor(srgbRed:0.20,green:0.22,blue:0.24,alpha:1),ending:NSColor(srgbRed:0.055,green:0.065,blue:0.075,alpha:1))!.draw(in:shape,angle:-90)
   for i in 0...2 {
     let y=CGFloat(665-208*i),x=CGFloat(390-92*i)
     let path=NSBezierPath()
     path.move(to:NSPoint(x:x,y:y+120))
     path.line(to:NSPoint(x:870-95*i,y:Int(y)+120))
     path.line(to:NSPoint(x:805-95*i,y:Int(y)))
     path.line(to:NSPoint(x:x-65,y:y))
     path.close()
     NSColor(srgbRed:1,green:0.60-0.1*CGFloat(i),blue:0.3,alpha:1).setFill()
     path.fill()
   }
   let name="icon_\(size)x\(size)"+(multiple==2 ? "@2x":"")+".png"
   try bitmap.representation(using:.png,properties:[:])!.write(to:output.appendingPathComponent(name))
 }
}
