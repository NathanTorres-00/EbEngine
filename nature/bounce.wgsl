// One diffuse bounce per probe. Coordinates are east, height, south (-depth).
// The two channels of the field store the ground and crown envelope in metres.
fn bounce(uv:vec2f,fieldMap:texture_2d<f32>,filt:sampler,weatherMap:texture_2d<f32>,ws:sampler,clock:f32,size:f32,rays:f32,cover:f32)->vec4f{
 let center=textureSampleLevel(fieldMap,filt,uv,0.).rg;
 let origin=vec3f((uv.x-.5)*128.,center.x+1.38,-uv.y*128.);
 var radiance=vec3f(0.);
 var blocked=0.;
 for(var i=0;i<i32(rays);i++){
   let a=f32(i)*2.3999632;
   let v=(f32(i)+.5)/rays*1.53-1.;
   let dir=vec3f(cos(a)*sqrt(1.-v*v),v,sin(a)*sqrt(1.-v*v));
   for(var j=1;j<=10;j++){
     let t=.31*f32(j)+.12*f32(j*j);
     let p=origin+dir*t;
     let st=vec2f(.5+p.x/128.,-p.z/128.);
     if(any(st<vec2f(0.))||any(st>vec2f(1.))){break;}
     let hit=textureSampleLevel(fieldMap,filt,st,0.).rg;
     let leaf=hit.y>hit.x+.35 && p.y<hit.y && p.y>hit.x+.34*(hit.y-hit.x);
     if(p.y>hit.x && !leaf){continue;}
     let h=select(hit.x,p.y,leaf);
     let surface=vec3f(p.x,h,p.z);
     let delta=surface-origin;
     let near=1./(1.+.026*dot(delta,delta));
     let albedo=select(select(vec3f(.22,.274,.067),vec3f(.018,.098,.132),h<.09),vec3f(.075,.159,.034),leaf);
     var sun=mix(1.,beam(surface,clock,size,weatherMap,ws),cover);
     for(var k=1;k<=4;k++){
       let stepUp=f32(k*k)*.46;
       let caster=textureSampleLevel(fieldMap,filt,st+vec2f(-.86,2.1)*stepUp/128.,0.).y;
       if(caster>h+stepUp+.15){sun*=.20;break;}
     }
     if(leaf||v>0.){blocked+=near;}
     radiance+=albedo*near*(.12+sun*select(max(.24,-v),.52,leaf));
     break;
   }
 }
 return vec4f(radiance*vec3f(2.32,1.88,1.21),blocked)/rays;
}
