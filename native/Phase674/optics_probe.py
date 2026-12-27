"""Compare the actual Metal visible-normal sampler and dielectric function with quadrature."""
from pathlib import Path
import json,math,struct,subprocess as sp,sys
fixture=json.loads(Path('Evidence/boundaries.json').read_text())
source=Path('../Phase6731/Metal/Transport.metal').read_text()
fresnel=source[source.index('float dielectric('):source.index('float ball(')]
prefix=Path('Trace.metal').read_text().split('kernel void trace(')[0].replace('#include "Conductor.metal"',Path('Conductor.metal').read_text())
kernel=prefix+fresnel+'''
kernel void probe(device float4* dst [[buffer(0)]],uint2 p [[thread_position_in_grid]]){
 uint i=p.x+4096*p.y;
 float a[5]={.10,.18,.38,.65,1.};
 float alpha=a[p.y/9],theta=float(p.y%9)*M_PI_F/18;
 float3 wo=float3(sin(theta),0,cos(theta));
 float sum=0,red=0;
 for(uint j=0;j<64;j++){
  uint key=mixbits(i*64+j);
  float3 h=ggxVisible(wo,alpha,sample1(key,2),sample1(key,3));
  float3 wi=reflect(-wo,h);
  if(wi.z>0){
   float g=ggxG1(wi.z,alpha);
   sum+=g;
   red+=g*(.95+.05*pow(1-saturate(dot(wo,h)),5.f));
  }
 }
 float mu=(float(p.x)+.5f)/4096;
 float eta=p.y%3==0?1.333f:(p.y%3==1?1.5f:1.333f/1.5f);
 float3 ray=float3(sqrt(1-mu*mu),-mu,0);
 float3 refracted=refract(ray,float3(0,1,0),eta);
 dst[i]=float4(sum/64,red/64,dielectric(mu,eta),-refracted.y);
}
'''
swift='''import Foundation
import Metal
let dev=MTLCreateSystemDefaultDevice()!
let queue=dev.makeCommandQueue()!
let command=queue.makeCommandBuffer()!
let opt=MTLCompileOptions()
opt.mathMode = .safe
let library=try dev.makeLibrary(source:try String(contentsOfFile:"build/probe.metal",encoding:.utf8),options:opt)
let pipeline=try dev.makeComputePipelineState(function:library.makeFunction(name:"probe")!)
let buf=dev.makeBuffer(length:45*4096*16,options:.storageModeShared)!
let e=command.makeComputeCommandEncoder()!
e.setComputePipelineState(pipeline)
e.setBuffer(buf,offset:0,index:0)
e.dispatchThreads(MTLSize(width:4096,height:45,depth:1),threadsPerThreadgroup:MTLSize(width:64,height:1,depth:1))
e.endEncoding()
command.commit()
command.waitUntilCompleted()
if let error=command.error {throw error}
try Data(bytes:buf.contents(),count:buf.length).write(to:URL(fileURLWithPath:CommandLine.arguments[1]),options:.withoutOverwriting)
print((command.gpuEndTime-command.gpuStartTime)*1000)
'''
Path('build/probe.metal').write_text(kernel)
Path('build/probe.swift').write_text(swift)
sp.run('swiftc -O -module-cache-path build/modules build/probe.swift -o build/opticprobe'.split(),check=True)
sp.run(['python3','../Phase6731/Tools/guard.py','.02'],check=True)
assert sys.argv[1].isalnum()
f=Path('Results',sys.argv[1]+'.bin')
ms=float(sp.check_output(['build/opticprobe',f]))
data=list(struct.iter_unpack('<ffff',f.read_bytes()))
assert len(data)==4096*45
report=dict(ms=ms,paths=len(data)*64,furnace=[],interfaces=[])
for i,r in enumerate(fixture['furnace']):
 a,b,c,d=zip(*data[4096*i:4096*(i+1)])
 mean=sum(a)/4096
 copper=sum(b)/4096
 assert 0<=copper<=mean<=1
 report['furnace'].append(dict(alpha=r['alpha'],degrees=r['degrees'],unit=mean,copper=copper,error=mean-r['unit'],redError=copper-r['copperRed']))
 if i<3:
  eta=[1.333,1.5,1.333/1.5][i]
  ef=er=0
  for j,(f0,ct) in enumerate(zip(c,d)):
   ci=(j+.5)/4096
   y=math.sqrt(max(0,1-eta**2*(1-ci*ci)))
   expected=.5*(((eta*ci-y)/(eta*ci+y))**2+((ci-eta*y)/(ci+eta*y))**2)
   ef=max(ef,abs(expected-f0));er=max(er,abs(y-ct))
   assert (y==0)==(ct==0)
  report['interfaces'].append(dict(eta=eta,maxFresnelError=ef,maxTransmittedCosineError=er))
report['worst']=max(abs(x['error']) for x in report['furnace'])
print(report['worst'],report['interfaces'])
Path('Evidence/probe.json').write_text(json.dumps(report,indent=2))
assert report['worst']<.01 and max(x['maxFresnelError'] for x in report['interfaces'])<.0001
