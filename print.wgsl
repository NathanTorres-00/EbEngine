fn illustrate(
 beauty:vec4f, coord:vec2f, world:vec3f, eye:vec3f,
 geometry:texture_2d<f32>, depths:texture_depth_2d,
 paletteA:vec3f,paletteB:vec3f,paletteC:vec3f,paletteD:vec3f,
 tone:vec4f, marks:vec4f, finish:vec4f, optics:vec4f,
 scales:vec4f, axis:vec4f, settings:vec4f, extras:vec4f, motion:vec4f, action:vec4f
)->vec4f {
 let size=vec2f(textureDimensions(geometry));
 let px=vec2i(coord*size);
 let upper=vec2i(size)-1;
 let raw=textureLoad(geometry,px,0);
 let z=textureLoad(depths,px,0);
 let sky=z>=0.999999;
 let actor=select(0.,smoothstep(.2,.9,raw.w),!sky);
 let ray=world-eye;
 let distanceM=length(ray);
 let sight=normalize(ray);
 let n=normalize(raw.xyz+vec3f(.00001));
 let original=clamp(beauty.rgb,vec3f(0.),vec3f(1.));
 let value=dot(original,vec3f(.25,.62,.13));
 let chroma=original-vec3f(value);
 let lightDir=normalize(vec3f(-.7,.7,.6));
 let sun=max(0.,dot(lightDir,n));
 let facing=abs(dot(n,sight));

 // Bring points back to the subject's pose at rest for animated turntables.
 let a=actor*axis.x;
 let ca=cos(a);let sa=sin(a);
 let anchored=mat3x3f(vec3f(ca,0,sa),vec3f(0,1,0),vec3f(-sa,0,ca));
 let p=anchored*world;
 let nn=abs(anchored*n);
 let weight=pow(nn,vec3f(6.));
 let w=weight/max(.0001,weight.x+weight.y+weight.z);
 let wash=ebNoise(p.xz*vec2f(5.,23.)+p.y*vec2f(1.2,13.))-.5;
 let streak=ebNoise(vec2f(p.x+p.z,p.y)*vec2f(52.,3.)+wash*.54)-.5;
 let bristle=ebNoise(vec2f(p.x-p.z,p.y)*vec2f(7.,116.)+streak*.55)-.5;
 let pigment=(wash*.15+streak*.13+bristle*.19)*marks.w;
 let lightness=clamp((value-.5)*tone.w+.49+pigment+actor*.09,0.,1.);
 let count=scales.w;
 let q=lightness*count;
 let bands=(floor(q)+smoothstep(.39,.61,fract(q)))/count;
 let v=mix(lightness,bands,tone.y);
 let shade=mix(paletteA,paletteB,smoothstep(.04,.52,v));
 let hot=mix(paletteC,paletteD,smoothstep(.66,.98,v));
 let tint=mix(shade,hot,smoothstep(.39,.82,v));
 let varnish=original+vec3f(pigment);
 var col=mix(varnish,tint+chroma*(.38+actor*extras.x*.76),tone.x);
 col+=chroma*(tone.z-1.);
 col=mix(col,col*vec3f(.95,.92,.98)+vec3f(.062,.012,.002),sun*.56*tone.x);
 let mid=4.*v*(1.-v);

 // Select two adjacent world-space pitches. The smaller marks fade before
 // their projected size falls below a few pixels.
 let footprint=max(.0001,distanceM*axis.y/size.y);
 let level=log2(max(.25,distanceM*axis.y/900.*scales.x*32.));
 let cell=exp2(floor(level))/32.;
 let d=vec3f(ebScreen(p.zy,cell,footprint,fract(level),v),
             ebScreen(p.xz,cell,footprint,fract(level),v),
             ebScreen(p.xy,cell,footprint,fract(level),v));
 let dotted=dot(w,d);
 let inkLine=dot(w,vec3f(ebCut(p.zy,scales.y,footprint,scales.z,v),
                          ebCut(p.xz,scales.y,footprint,scales.z,v),
                          ebCut(p.xy,scales.y,footprint,scales.z,v)));
 let ragged=wash*marks.w;
 let dots=dotted*mid*marks.x*(.16+.78*(1.-facing)+.24*(1.-sun))*(1.-.42*actor);
 let hatch=inkLine*(1.-.62*actor)*(1.-smoothstep(.26,.61,v+ragged*.14))*marks.y;
 col=mix(col,paletteA,clamp(dots+hatch,0.,.95));

 // Compare neighbors at a width measured relative to a 1080-line frame.
 let penWidth=optics.w*size.y/900.;
 let radius=max(1.,round(penWidth+ragged));
 var outline=0.;var fold=0.;var red=0.;var blue=0.;
 let taps=array<vec2f,4>(vec2f(1,0),vec2f(-1,0),vec2f(0,1),vec2f(0,-1));
 for(var i=0;i<4;i++){
   let at=clamp(px+vec2i(taps[i]*radius),vec2i(0),upper);
   let nearZ=textureLoad(depths,at,0);
   let neighbor=textureLoad(geometry,at,0);
   let separation=abs(z-nearZ)/max(.00035,1.00167-z);
   outline=max(outline,smoothstep(.021,.12,separation));
   fold=max(fold,smoothstep(.1,.65,1.-dot(n,neighbor.xyz)));
   let offset=clamp(px+vec2i(taps[i]*max(1.,round(extras.y*size.y/1080.))),vec2i(0),upper);
   let dz=abs(textureLoad(depths,offset,0)-z)/max(.00035,1.00167-z);
   let displaced=smoothstep(.04,.18,dz);
   if(i==0){red=displaced;}
   if(i==1){blue=displaced;}
 }
 let edge=max(outline*optics.x,fold*optics.y*.65)*min(1.,penWidth);
 // Catch the lit side of a contour with a short, warm keyline.
 let glint=red*max(0.,sun-.04)*smoothstep(.2,.75,v)*axis.z;
 col+=paletteD*(glint*.69+axis.w*smoothstep(.72,.95,v)*.30);
 let rim=pow(1.-smoothstep(0.,.56,facing),1.6)*(.24+.76*sun)*optics.z;
 col+=paletteD*rim*(.4+actor*.6);
 col=mix(col,paletteA*.59,min(.98,edge*(.95+ragged*.32)));
 let dusk=pow(max(0.,dot(sight,normalize(vec3f(-.92,.15,-.39)))),6.);
 let atmosphere=mix(paletteB,paletteC,clamp(.36+dusk*.36+sight.y*.28,0.,1.));
 let air=1.-exp(-max(0.,distanceM-extras.z)*.027*finish.x);
 col=mix(col,atmosphere,air*(1.-actor*.85)*(1.-.5*smoothstep(.62,.95,v)));
 let solar=length(sight-normalize(vec3f(-.695,.062,-.716)));
 let bleed=exp(-solar*5.)*finish.w;
 if(sky){
   let clouds=ebNoise(sight.xz*vec2f(4.,11.)+sight.y*vec2f(3.,46.));
   let horizon=mix(paletteD,paletteC,smoothstep(-.14,.23,sight.y+clouds*.07));
   let skyCol=mix(horizon,paletteB,smoothstep(.12,.55,sight.y+clouds*.065));
   let disc=1.-smoothstep(.057,.059,solar);
   col=mix(original,skyCol+paletteD*dusk*.13,marks.z);
   col+=paletteD*disc*finish.w*.83;
 }
 col+=paletteC*bleed*.56*(1.-.62*actor);
 col+=vec3f(red*.28-blue*.12,-.09*(red+blue),blue*.27-red*.09)*finish.y;
 // Offset impressions of the subject silhouette along a chosen print direction.
 if(action.x>.001 && actor<.5){
   let dir=vec2f(cos(action.y),sin(action.y))*action.z*size.y/900.;
   let echo1=textureLoad(geometry,clamp(px+vec2i(dir),vec2i(0),upper),0).a;
   let echo2=textureLoad(geometry,clamp(px+vec2i(dir*2.3),vec2i(0),upper),0).a;
   let cut1=textureLoad(depths,clamp(px+vec2i(dir),vec2i(0),upper),0);
   let cut2=textureLoad(depths,clamp(px+vec2i(dir*2.3),vec2i(0),upper),0);
   col=mix(col,paletteB,select(0.,action.x*.52,cut2<z && echo2>.5));
   col=mix(col,paletteC,select(0.,action.x*.72,cut1<z && echo1>.5));
 }
 // A polar screen of tapered marks, retimed on integer output frames.
 if(motion.x>.001){
   let offset=(coord-.5)*vec2f(size.x/size.y,1.);
   let angle=atan2(offset.y,offset.x+.000001);
   let line=(angle/6.2831853+.5)*motion.y;
   let id=floor(line);
   let seed=ebHash(vec2f(id,floor(motion.w*12.)));
   let dist=length(offset);
   let start=.65-motion.z*(.18+seed*.38);
   let t=smoothstep(start,start+.25,dist);
   let stripe=1.-smoothstep(.005,.025+.14*t,abs(fract(line)-.5));
   let stroke=select(paletteA,paletteD,seed>.57);
   col=mix(col,stroke,stripe*t*motion.x*(1.-actor)*(.33+.66*seed));
 }
 let grain=ebHash(floor(coord*size/extras.w))-.5;
 col+=grain*finish.z*.18*(.7+mid*.3);
 let split=select(1.,step(settings.y,coord.x),settings.z>.5);
 let inked=mix(original,col,settings.x*split);
 return vec4f(inked,1.);
}

fn ebHash(p:vec2f)->f32{
 let h=fract(vec3f(p.xyx)*vec3f(.1471,.1813,.1527));
 let b=h+dot(h,h.zyx+21.17);
 return fract((b.x+b.y)*b.z);
}
fn ebNoise(p:vec2f)->f32{
 let c=floor(p);let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
 return mix(mix(ebHash(c),ebHash(c+vec2f(1,0)),f.x),mix(ebHash(c+vec2f(0,1)),ebHash(c+vec2f(1,1)),f.x),f.y);
}
fn ebScreen(p:vec2f,cell:f32,foot:f32,fade:f32,v:f32)->f32{
 let g=vec2f(p.x+p.y,p.x-p.y)*.707107/cell;
 let rad=.38-.24*v;
 let aa=clamp(.49*foot/cell,.017,.28);
 let fine=length(fract(g+.5)-.5);
 let coarse=length(fract(g*.5+.5)-.5);
 return 1.-mix(smoothstep(rad-aa,rad+aa,fine),smoothstep(rad-aa*.5,rad+aa*.5,coarse),smoothstep(.08,.92,fade));
}
fn ebCut(p:vec2f,frequency:f32,foot:f32,angle:f32,v:f32)->f32{
 let dir=vec2f(cos(angle),sin(angle));
 let lines=abs(fract(vec2f(dot(p,dir),dot(p,vec2f(-dir.y,dir.x)))*frequency)-.5);
 let aa=clamp(.55*foot*frequency,.018,.36);
 let strokes=vec2f(1.)-smoothstep(vec2f(.11-aa),vec2f(.11+aa),lines);
 return max(strokes.x,strokes.y*(1.-smoothstep(.12,.38,v)))*(1.-smoothstep(.22,.54,foot*frequency));
}
