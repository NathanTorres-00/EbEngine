// Single scattering along a finite view ray, with an exponential atmosphere.
// Integrate density analytically rather than walking a second volume.
fn atmosphere(color:vec3f,uv:vec2f,z:f32,world:mat4x4f,inv:mat4x4f,strength:f32,sun:f32,water:f32,blend:f32,solar:vec3f,hour:f32,weather:f32)->vec3f{
 if(world[3].y<.06*blend){
 let tint=exp(-vec3f(1.76,.72,.59)*abs(z)*water);
 let edge=max(.0001,blend*.06);return mix(mix(vec3f(.01,.13,.15),color,tint),color,smoothstep(-edge,edge,world[3].y));
 }
 if(strength<=0.){return color;}
 let v=inv*vec4f(uv.x*2.-1.,1.-uv.y*2.,1.,1.);
 let dir=(world*vec4f(normalize(v.xyz),0.)).xyz;
 let mu=clamp(dot(dir,solar),-1.,1.);
 let lengthRay=min(-z*length(v.xyz)/abs(v.z),560.);
 let eye=max(0.,world[3].y);
 let altitude=max(0.,eye+lengthRay*dir.y);
 let dh=(altitude-eye)/vec2f(440.,48.);
 let integral=exp(-eye/vec2f(440.,48.))*lengthRay*select((1.-exp(-dh))/select(dh,vec2f(1.),abs(dh)<vec2f(.001)),vec2f(1.),abs(dh)<vec2f(.001));
 let rayleigh=vec3f(.00021,.00049,.00119)*integral.x;
 let mie=vec3f(.00064)*integral.y;
 let g=.66;
 let phaseR=.75*(1.+mu*mu);
 let phaseM=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);
 let extinction=rayleigh+mie;
 let inscatter=(rayleigh*phaseR*.65+mie*phaseM*.145)*vec3f(1.08,.98,.83)*sun/max(extinction,vec3f(.00001));
 let fade=exp(-extinction*strength);
 let dusk=smoothstep(2.,5.5,abs(hour-12.));
 let graded=color*mix(vec3f(1.),vec3f(1.13,.88,.71),dusk);
 let air=graded*fade+(1.-fade)*(inscatter+vec3f(.055,.082,.145));
 return mix(air,vec3f(dot(air,vec3f(.2126,.7152,.0722))),weather*.38);
}
