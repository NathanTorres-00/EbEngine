
fn current(p:vec3f,t:f32)->vec3f {
 let q=p.xz+vec2f(sin(.82*p.z+t*.35)*.44,t*.39);
 let a=sin(3.3*q.x+11.*q.y+2.3*sin(q.x+.5*q.y));
 let b=cos(1.3*q.x-24.*q.y+sin(q.x*4.+q.y*2.4)+t*3.6);
 let c=sin(7.4*q.x+41.*q.y+sin(q.y*3.1+t*2.3)*2.);
 let roll=sin(q.x*1.1+q.y*2.4+t*.89);
 let chop=sin(17.*q.x-19.*q.y+2.2*sin(q.y*7.+q.x*3.+t));
 let eddy=cos(22.*q.x+31.*q.y+2.*cos(6.*q.x-4.*q.y-t));
 let crossWave=sin(32.*q.x+13.*q.y+1.5*sin(q.x*4.-q.y*6.)+1.3*t);
 let shortWave=sin(39.*q.y-16.*q.x+1.7*cos(q.y*5.+t+.8*q.x));
 return vec3f(.0046*crossWave+.0038*chop+.0034*eddy+.002*(a*.48-b*.41+c*.21),.011*shortWave-.009*chop+.011*eddy+.013*(a*.5+b*.25+c*.17+roll*.24),.52*smoothstep(.79,1.,a*.5+b*.29+c*.21));
}