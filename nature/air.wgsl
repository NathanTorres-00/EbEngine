// Trace a finite segment in world space, ending at the first visible surface.
// Radiance is integrated front-to-back in a height-dependent aerosol layer.
fn aerial(uv:vec2f,viewZ:f32,world:mat4x4f,inv:mat4x4f,weather:texture_2d<f32>,s:sampler,clock:f32,size:f32,amount:f32,sun:f32,count:f32,solar:vec3f,mist:f32,weatherLevel:f32)->vec4f{
 let v=inv*vec4f(uv.x*2.-1.,1.-uv.y*2.,1.,1.);
 let dir=(world*vec4f(normalize(v.xyz),0.)).xyz;
 let eye=world[3].xyz;
 let dist=min(210.,-viewZ*length(v.xyz)/abs(v.z));
 let ds=dist/count;
 let mu=dot(dir,solar);
 let phase=.27+.29/pow(max(.13,1.36-1.2*mu),1.5);
 var energy=0.;var trans=1.;
 let offset=fract(52.982*fract(dot(floor(uv*vec2f(1340.,840.)),vec2f(.06711,.005837))));
 for(var i=0;i<i32(count);i++){
   let pos=eye+dir*ds*(f32(i)+.18+.64*offset);
   let density=exp(-max(pos.y,0.)*.061)*.00184*amount*(1.+weatherLevel+mist*4.*exp(-abs(pos.y)*.8));
   let a=1.-exp(-density*ds);
   let flux=beam(pos,clock,size,weather,s,solar)*(1.-.7*weatherLevel);
   energy+=trans*a*max(0.,flux-.24)*(.48+.48*flux);
   trans*=1.-a;
 }
 let glow=energy*phase*sun*vec3f(1.66,1.32,.86);
 return vec4f(glow+(1.-trans)*vec3f(.084,.139,.229),trans);
}
