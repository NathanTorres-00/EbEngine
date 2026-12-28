def shading(m):
    # The study pass is always a beauty frame, never a material debug pass.
    s=m['Valley']
    x=s.index(' if(v.params.z==1)col=s.base;')
    y=s.index('#if EB_FEATURES & 16384',x)
    s=s[:x]+s[y:]
    s=s.replace('float3 direct=surfaceDirect(s,L,V)*sun;', 'float3 direct=0.; if(vis>0.)direct=surfaceDirect(s,L,V)*sun;')
    s=s.replace('float net=noise(p.xz*420.+p.y*260.);','float net=detail>0.?noise(p.xz*420.+p.y*260.):0.;')
    m['Valley']=s
    s=m['River']
    x=s.index('fragment half4 resolve(')
    prefix,s=s[:x],s[x:]
    s=s.replace('v.params.z==0','true')
    s=s.replace('float3 col=bg.rgb; if(bg.a==0)col=sky(dir,L);','''float above=v.eye.y-current(flow,v.eye.xz).x;
 float3 col=bg.rgb;
 if(bg.a==0&&above>-.035)col=sky(dir,L);''')
    s=s.replace('if(true&&bg.a>0&&bg.a<48.)','if(above>-.035&&bg.a>0&&bg.a<48.)')
    s=s.replace('float above=v.eye.y-current(flow,v.eye.xz).x;\n if(above<0.)','if(above<0.)')
    m['River']=prefix+s
    s=m['Water']
    a=s.index(' float2 fp=mix(st0')
    b=s.index(' float pool=exp',a)
    c=s.index(' float ribs=',b)
    m['Water']=s[:a]+s[b:c]+' if(amount<=.04)return col;\n'+s[a:b]+s[c:]
