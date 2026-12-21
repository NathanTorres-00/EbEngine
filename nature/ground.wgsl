fn soil(p:vec3f,n:vec3f,visibility:f32,power:f32,detail:f32,alpine:f32,bounceLight:vec3f,openness:f32,eye:vec3f,texel:vec4f,blendPBR:f32,wetness:f32,roughness:f32,base:vec4f,fiber:vec4f,soilArm:vec4f,granite:vec4f,ridge:vec4f,rockArm:vec4f,scan:f32,soilShade:f32,sun:vec3f,bedding:f32,snowfall:f32)->vec3f{
 let q=p.xz+vec2f(.38,.7)*p.y;
 let dist=max(.001,length(p-eye));
 let fieldLarge=field(q*.047);
 let m=field(q*.19+fieldLarge*1.4);
 let tuft=field(q*1.63+vec2f(m));
 let grain=field(q*vec2f(12.,6.));
 let grit=field(q*41.);
 let detailN=(tuft-.5)*.5+(grain-.5)*.4+(grit-.5)*.32;
 let breakup=detailN*detail*(1.-smoothstep(80.,220.,dist));
 let normal=normalize(n+vec3f(breakup*.51,0.,.26*breakup));
 let slope=1.-max(normal.y,0.);

 let diffuse=max(0.,dot(normal,sun));
 let cloud=smoothstep(.24,.62,field(q*.026+vec2f(.25,.18))+.12*m);
 let key=power*visibility*mix(1.,.36+.53*cloud,alpine);
 let sky=vec3f(.21,.34,.56)*(.38+.62*normal.y);
 let irradiance=bounceLight+sky*openness*(.59+.41*visibility)+vec3f(2.32,1.88,1.21)*key*(diffuse+.18);
 let baseSoil=mix(vec3f(.024,.069,.014),vec3f(.255,.319,.082),smoothstep(.17,.96,.48*fieldLarge+.37*m+.15*tuft+breakup));
 let straw=smoothstep(.55,.88,.45*m+.22*fieldLarge+.33*tuft+breakup*.56);
 let herb=mix(baseSoil,vec3f(.43,.32,.112),straw*.65);
 let shale=vec3f(.21,.19,.163)*(.35+.82*m+.31*grain);
 let stone=smoothstep(.11,.36,slope+breakup*.28+.085*(m-.5));
 let gravel=mix(vec3f(.056,.045,.026),vec3f(.27,.21,.15),smoothstep(.03,.31,p.y+breakup*.22));
 var material=mix(gravel,mix(herb,shale,stone),smoothstep(.12,.5,p.y+.25*breakup));
 if(alpine>.5){
   let h=p.y/max(1.,length(p));
   let beds=sin(.93*p.y+.105*p.x+.46*sin(.13*p.x)+.52*m);
   let strata=mix(.52,.67*field(vec2f(p.x*.19,p.y*.13)+m)+.33*smoothstep(-.7,.43,beds),bedding);
   let fir=vec3f(.024,.055,.038)*(.4+tuft);
   let ridgeColor=mix(fir,shale*(.35+.65*strata),smoothstep(.073,.17,h+slope*.023+m*.013));
   let snow=smoothstep(.191,.218,h+.065*snowfall+.032*(m-.5)+.024*(tuft-.5)-slope*.046);
   material=mix(ridgeColor,vec3f(.88,.91,.96),snow);
 }
 let old=material*irradiance*(1.+breakup*.95);
 let damp=(1.-smoothstep(.01,.17,p.y+.17*(texel.a-.5)))*wetness*(1.-alpine);
 let stoneMix=clamp(stone+alpine*.7,0.,1.);
 let gritN=vec3f(texel.x-.5,0.,texel.y-.5);
 let perturbed=normalize(normal+(gritN-normal*dot(normal,gritN))*(.75+.38*stoneMix)*detail);
 let cavity=smoothstep(.14,.77,texel.b);
 let occlusion=(.69+.43*cavity)*(1.-soilShade*(1.-cavity)*.55*(1.-alpine));
 let variation=1.+.69*(texel.a-.5)+.42*(texel.b-.5)+breakup*.64;
 let baseMaterial=mix(material,herb,(1.-alpine)*smoothstep(.04,.2,p.y)*(1.-stone));
 let pigment=baseMaterial*variation*mix(1.,.43,damp);
 let micro=roughness*mix(.9,.65,stoneMix)+.36*(texel.b-.5)-damp*.54;
 let ambient=(sky*openness*(.58+.42*visibility)+bounceLight)*occlusion;
 let mineral=max(stone,1.-smoothstep(.08,.39,p.y+breakup*.31));
 let amount=scan*(1.-alpine)*(1.-smoothstep(34.,90.,dist));
 let arm=mix(soilArm.rg,rockArm.rg,mineral);
 let slopeRG=mix(fiber.rg,ridge.rg,mineral)-.5;
 let grad=vec3f(slopeRG.x,0.,slopeRG.y);
 let mapped=normalize(perturbed+(grad-normal*dot(grad,normal))*1.8*amount*detail);
 let grass=base.rgb*mix(vec3f(.39,.81,.27),vec3f(.9,1.3,.63),tuft);
 let scanned=mix(grass,granite.rgb*.78,mineral)*mix(1.,.41,damp);
 let surface=mix(pigment,scanned,amount*.82);
 let result=dielectric(surface,mapped,normalize(eye-p),mix(micro,roughness*arm.g-damp*.54,amount),key,ambient*mix(1.,arm.r,amount),sun);
 return max(vec3f(.001),mix(old,result,blendPBR*(1.-.73*alpine)));
}
fn field(p:vec2f)->f32{
 let g=floor(p);let t=smoothstep(vec2f(0.),vec2f(1.),fract(p));
 let v=vec4f(g.x,g.x+1.,g.x,g.x+1.)*0.1031+vec4f(g.y,g.y,g.y+1.,g.y+1.)*.3771;
 let r=fract(v);let h=fract(r*(r+33.33)*(r+r+1.));
 return mix(mix(h.x,h.y,t.x),mix(h.z,h.w,t.x),t.y);
}
