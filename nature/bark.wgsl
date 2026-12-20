fn barkSurface(p:vec3f,eye:vec3f,n:vec3f,axis:vec3f,map:vec4f,lichenMap:vec4f,strength:f32,light:f32,indirect:vec3f,openSky:f32,old:vec3f,base:vec4f,relief:vec4f,arm:vec4f,scan:f32,solar:vec3f,weathering:f32)->vec3f{
 let across=normalize(cross(axis,n));
 let bumps=normalize(n+(.5-map.r)*across*1.85+(.5-map.g)*axis);
 let crevice=smoothstep(.18,.62,map.b);
 let moss=smoothstep(.56,.71,lichenMap.a+.13*(map.a-.5)+.06*max(0.,n.y));
 let lichen=smoothstep(.645,.7,map.a+.08*lichenMap.g);
 let wood=mix(vec3f(.054,.031,.019),vec3f(.31,.223,.15),crevice*lichenMap.b*1.42);
 let patina=mix(mix(wood,vec3f(.082,.116,.031),moss),vec3f(.36,.38,.248),lichen);
 let ambient=(indirect+vec3f(.22,.29,.4)*openSky)*(.51+.49*crevice);
 let fiber=normalize(n*max(.1,relief.b*2.-1.)+((relief.r-.5)*across+(relief.g-.5)*axis)*2.75);
 let color=mix(base.rgb*vec3f(.93,.84,.76),patina,weathering*.6*max(moss,lichen));
 let lit=dielectric(mix(patina,color,scan),normalize(mix(bumps,fiber,scan)),normalize(eye-p),mix(.92-.24*crevice,arm.g,scan),light,ambient*mix(1.,arm.r,scan),solar);
 return mix(old,lit,strength);
}
