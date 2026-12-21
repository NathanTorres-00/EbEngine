fn atmosphere(uv:vec2f, field:texture_3d<f32>, filtering:sampler, dim:vec3f, params:vec4f,hdr:f32,solar:vec3f,style:vec4f)->vec4f{
 let theta=(uv.x-.5)*6.2831853;
 let h=1.570796-uv.y*1.730796;
 let ray=vec3f(sin(theta)*cos(h),sin(h),-cos(theta)*cos(h));
 let sun=mix(normalize(vec3f(-.86,.66,.22)),solar,hdr);
 let mu=dot(ray,sun);
 let anime=params.x;
 let up=max(0.,ray.y);
 let airmass=1./(up+.055);
 let transmit=exp(-vec3f(.058,.118,.225)*airmass);
 let rayleigh=(1.+mu*mu)*.5;
 let mie=.07/pow(1.64-1.6*min(mu,.91),1.5);
 let zenith=mix(vec3f(.017,.232,.519),vec3f(.003,.30,.722),anime);
 let horizon=mix(vec3f(.91,.95,.99),vec3f(.81,1.,1.),anime);
 var sky=mix(horizon,zenith,exp(-.121/(.009+up)));
 sky+=transmit*vec3f(.16,.31,.52)*rayleigh*.31+mie*vec3f(1.,.87,.75)*.33;
 let wisps=skyNoise(vec2f(ray.x*4.,h*44.)+3.*skyNoise(ray.xz*5.))*.68+skyNoise(vec2f(ray.z*9.,h*105.))*.32;
 sky=mix(sky,vec3f(.95,.99,1.),smoothstep(.55,.94,wisps)*.115);
 let low=1.-smoothstep(.05,.37,solar.y);
 sky*=mix(vec3f(1.),vec3f(.55,.86,1.08),style.z*hdr*smoothstep(.02,.51,up));
 sky+=hdr*vec3f(1.,.72,.36)*smoothstep(.9996,.99996,mu)*1.9;
 sky=mix(sky,vec3f(.58,.65,.74),style.w*hdr*.8);
 // Ray-box intersections in the individual cloud's rotated local frame.
 // Centers: azimuth, elevation, projected extent and orientation.
 let cells=array<vec4f,19>(
   vec4f(-1.03,.22,.72,.75), vec4f(1.17,.18,.63,-.55),
   vec4f(-.072,.143,.214,1.12),vec4f(.15,.081,.16,-1.85),
   vec4f(-.73,.36,.56,-.78),vec4f(.75,.28,.57,1.15),
   vec4f(-.42,.335,.742,.09),vec4f(.56,.272,.64,-2.48),
   vec4f(-.16,.135,.29,-1.77),vec4f(.286,.12,.31,.83),
   vec4f(.265,.421,.073,-2.95),vec4f(.062,.236,.114,1.75),
   vec4f(-.62,.149,.32,2.2),vec4f(-2.18,.32,.81,1.1),vec4f(2.32,.25,.61,-.75),
   vec4f(3.02,.22,.54,-1.2),vec4f(-2.7,.16,.43,.91),vec4f(1.83,.13,.36,.4),vec4f(-1.66,.21,.49,.73));
 for(var i=0;i<19;i++){
   let c=cells[i];
   let width=c.z*params.y;
   let y=c.y+(params.y-1.)*c.z*.17;
   let slope=theta-c.x-6.2831853*round((theta-c.x)/6.2831853);
   if(abs(h-y)>width*.55 || abs(slope)>width*1.15){continue;}
   let dir=vec3f(sin(slope)*cos(h),sin(h),cos(slope)*cos(h));
   let ca=cos(c.w);let sa=sin(c.w);
   let rot=mat3x3f(vec3f(ca,0,-sa),vec3f(0,1,0),vec3f(sa,0,ca));
   let extent=width*dim;
   let org=vec3f(.5)-rot*vec3f(0.,sin(y),cos(y))/extent;
   let d=(rot*dir)/extent;
   let inv=1./(d+vec3f(.000001));
   let r0=-org*inv;let r1=(1.-org)*inv;
   let lo=min(r0,r1);let hi=max(r0,r1);
   let enter=max(lo.x,max(lo.y,lo.z));let leave=min(hi.x,min(hi.y,hi.z));
   if(leave<=enter){continue;}
   let stepLength=width/params.w;
   let count=i32(ceil((leave-enter)/stepLength));
   var trans=1.;var color=vec3f(0.);
   for(var j=0;j<count;j++){
     let pos=org+(enter+(f32(j)+.45)*stepLength)*d;
     let sampleRG=textureSampleLevel(field,filtering,pos,0.).rg;
     if(sampleRG.x<.02){continue;}
     let opacity=1.-exp(-sampleRG.x*sampleRG.x*params.z*108./params.w);
     let brightness=clamp(sampleRG.y*1.08+.24*pos.y-.092,0.,1.);
     let band=.09+.38*smoothstep(.255,.29,brightness)+.31*smoothstep(.45,.51,brightness)+.23*smoothstep(.66,.76,brightness);
     let lit=mix(pow(brightness,.85),band,anime);
     let shade=mix(vec3f(.485,.565,.68),vec3f(.335,.54,.84),anime);
     let white=mix(vec3f(1.025,1.017,1.01),vec3f(1.043,1.054,1.07),anime);
     let multi=style.x*hdr*vec3f(.095,.114,.135)*(1.-lit)*(.45+.55*pos.y);
     let edge=pow(max(mu,0.),8.)*pow(sampleRG.y,3.)*(1.-sampleRG.x);
     let rim=style.y*hdr*vec3f(1.,.89,.76)*edge*.69;
     let sunlight=mix(shade,white,lit)+multi+rim+hdr*.08*pow(lit,7.);
     color+=trans*opacity*sunlight*(1.-style.w*hdr*.31);
     trans*=1.-opacity;
     if(trans<.009){break;}
   }
   let haze=(1.-smoothstep(.005,.29,h))*.46;
   let v=color/max(.001,1.-trans);
   let grouped=floor(v*8.)/8.+smoothstep(vec3f(.26),vec3f(.74),fract(v*8.))/8.;
   sky=mix(sky,sky*trans+mix(v,grouped,anime*.62)*(1.-trans),1.-haze);
 }
 sky=mix(sky,sky*vec3f(1.09,.73,.59)+vec3f(.15,.04,.006)*pow(max(0.,mu),3.),hdr*low);
 return vec4f(clamp(sky,vec3f(0.),vec3f(1.+hdr)),1.);
}
fn skyHash(p:vec2f)->f32{
 let q=fract(vec3f(p.xyx)*vec3f(.1471,.1813,.1527));
 let b=q+dot(q,q.zyx+21.17);
 return fract((b.x+b.y)*b.z);
}
fn skyNoise(p:vec2f)->f32{
 let c=floor(p);let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
 return mix(mix(skyHash(c),skyHash(c+vec2f(1,0)),f.x),mix(skyHash(c+vec2f(0,1)),skyHash(c+vec2f(1,1)),f.x),f.y);
}
