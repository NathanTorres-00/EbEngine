// Screen trace the previous resolved radiance and linear eye depth. Use the
// planar camera for misses, silhouettes and rough lobes. Keep the ray above
// the water so a reflection cannot feed back into itself.
fn riverRay(p:vec3f,dir:vec3f,planar:vec3f,prior:texture_2d<f32>,s:sampler,vp:mat4x4f,settings:vec4f)->vec3f{
 if(settings.x<=0.||dir.y<.015||settings.y>=.78){return planar;}
 var earlier=0.;
 for(var i=1;i<=i32(settings.z);i++){
  let fraction=f32(i)/settings.z;
  let t=.23+fraction*fraction*24.;
  let q=vp*vec4f(p+dir*t,1.);
  if(q.w<=.1){break;}
  let st=q.xy/q.w*vec2f(.5,-.5)+.5;
  let edge=min(st,1.-st);
  if(min(edge.x,edge.y)<.002){break;}
  let sample=textureSampleLevel(prior,s,st,0.);
  let gap=q.w-sample.a;
  if(gap>=0. && earlier<0. && gap<settings.w+.045*t && t*dir.y>.11){
    let confidence=smoothstep(.008,.08,min(edge.x,edge.y))*(1.-smoothstep(.12,.78,settings.y));
    return mix(planar,min(sample.rgb,vec3f(2.)),confidence*settings.x);
  }
  earlier=gap;
 }
 return planar;
}
