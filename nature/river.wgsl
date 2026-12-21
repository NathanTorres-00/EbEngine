// Trace the transmitted ray against the sampled bathymetry. The normalized
// channel texture encodes 1.275 world units. Beyond its bounds use deep water.
fn waterLight(p:vec3f,eye:vec3f,reflected:vec3f,depth:f32,wave:vec3f,sun:f32,strength:f32,bedMap:texture_2d<f32>,filtering:sampler,weight:f32,focus:f32,t:f32,wind:f32,stones:texture_2d<f32>,stoneSampler:sampler,wake:vec4f,field:vec4f,optics:vec4f,settings:vec4f,solar:vec3f,prior:texture_2d<f32>,historyS:sampler,vp:mat4x4f,rayOpts:vec4f,skyMap:texture_2d<f32>,skySampler:sampler)->vec3f{
 let view=normalize(eye-p);
 let n=normalize(vec3f(wave.x*10.,1.,wave.y*3.7));
 if(settings.z>.5){return vec3f(.5+field.x*.4,field.b,.5+field.y*.4);}
 if(eye.y<0.){
   let critical=smoothstep(.62,.69,abs(dot(view,n)));
   let ray=refract(-view,-n,1.333);
   let uv=vec2f(.5+(atan2(ray.x,-ray.z+.000001)+sin(t*.0014)*.18)/6.2831853,(1.570796-asin(clamp(ray.y,0.,1.)))/1.730796);
   let sky=pow(textureSampleLevel(skyMap,skySampler,uv,0.).rgb,vec3f(2.2));
   let window=mix(vec3f(.023,.144,.135),sky,critical);
   return mix(reflected,window,settings.y);
 }
 let f=.021+.979*pow(1.-clamp(dot(n,view),0.,1.),5.);
 let scatter=vec3f(.006,.157,.185);
 let gravel=vec3f(.22,.174,.096)*(.82+.22*sin(p.x*36.+p.z*15.+wave.y*88.));
 let through=exp(-vec3f(6.4,4.7,4.8)*depth*optics.z);
 var bed=mix(scatter,gravel,through)*(.55+.58*sun);
 var bedPoint=p-vec3f(0.,depth*1.275,0.);
 var reflectance=.27+.72*f;
 if(weight>0. && p.z > -96. && abs(p.x)<32.){
    let ray=refract(-view,n,1./1.333);
    var previous=depth*1.275;
    var path=2.;
    for(var i=1;i<=14;i++){
       let d=f32(i)/7.;
       let hit=p+ray*d;
       let st=vec2f(hit.x/64.+.5,-hit.z/96.);
       if(any(st<vec2f(0.))||any(st>vec2f(1.))){break;}
       let delta=hit.y+textureSampleLevel(bedMap,filtering,st,0.).r*1.275;
       if(delta<=0.){
         path=d+delta/max(previous-delta,.00001)/7.;
         break;
       }
       previous=delta;
    }
    let hit=p+ray*path;
    bedPoint=hit;
    let lod=clamp(log2(max(1.,distance(eye,p)*.32)),0.,6.);
    let q=hit.xz+vec2f(sin(hit.z*3.1),cos(hit.x*4.))*.069;
    let coarse=textureSampleLevel(stones,stoneSampler,q*.41,lod).rgb;
    let fine=textureSampleLevel(stones,stoneSampler,q*1.37,lod+.7).rgb;
    let pebbles=mix(fine,coarse,smoothstep(.07,.18,coarse.g));
    let ripple=.65+.31*cos(hit.x*5.+hit.z*6.+wave.y*135.)+.21*sin(hit.z*8.-hit.x*3.);
    let sediment=(pebbles*vec3f(1.43,1.19,.92)+vec3f(.025,.021,.014))*(.87+.13*ripple);
    let transmission=exp(-vec3f(2.57,1.33,1.15)*path*optics.z);
    let refracted=mix(vec3f(.004,.111,.129),sediment,transmission)*(.45+sun*.67);
    bed=mix(bed,refracted,weight);
    reflectance=mix(reflectance,.085+.91*f,weight);
 }
 // Estimate the footprint of a refracted sunlight bundle on the local bed.
 if(focus>0. && wind>0. && bedPoint.y<-.01){
   let h=-bedPoint.y;
   let src=bedPoint.xz-h*(-solar.xz);
   let center=landing(src,h,t,wind,solar);
   let dx=(landing(src+vec2f(.009,0.),h,t,wind,solar)-center)/.009;
   let dz=(landing(src+vec2f(0.,.009),h,t,wind,solar)-center)/.009;
   let area=abs(dx.x*dz.y-dx.y*dz.x);
   let concentration=clamp(1./max(area,.185)-1.,-.45,4.2);
   let flux=focus*sun*.46*exp(-h*1.32)*smoothstep(.01,.11,h)*(1.-smoothstep(18.,63.,distance(eye,p)));
   bed*=max(vec3f(.23),1.+flux*concentration*vec3f(.94,.87,.62));
 }
 let silt=clamp(wake.a*optics.y,0.,1.);
 bed=mix(bed,vec3f(.31,.232,.113)*(.48+sun*.5),silt);
 bed+=vec3f(.005,.062,.071)*optics.w*(1.-exp(-depth*4.))*(.5+.5*sun);
 let gloss=riverRay(p,reflect(-view,n),reflected,prior,historyS,vp,rayOpts);
 let mirror=mix(gloss,vec3f(.21,.39,.59),settings.x*clamp(field.a+abs(wave.y)*6.,0.,1.))*vec3f(.86,.96,1.);
 let shine=wave.z*wave.z*sun*.89;
 let reflectedBed=mix(bed,mirror,clamp(reflectance*strength,0.,1.))+vec3f(shine);
 let foamPattern=.66+.34*sin(p.x*92.+sin(54.*p.z)+t*3.);
 return mix(reflectedBed,vec3f(.67,.79,.76)*(.54+.52*sun),clamp(wake.b*optics.x*foamPattern,0.,1.));
}

fn landing(src:vec2f,h:f32,t:f32,wind:f32,solar:vec3f)->vec2f{
 let w=current(vec3f(src.x,0.,src.y),t)*wind;
 let N=normalize(vec3f(w.x*10.,1.,w.y*3.7));
 let dir=refract(-solar,N,1./1.333);
 return src+dir.xz*h/(-dir.y);
}
