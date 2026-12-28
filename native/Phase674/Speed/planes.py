def planes(m):
    s=m['Visibility']
    old='if(z+r<.035 || any(abs(q)-reach>z+r+.03*max(z,0.f)) || (v.eye.w<0&&b.y+r<0))'
    assert old in s
    m['Visibility']=s.replace(old,'''// Support of the original bounding sphere along each side plane.
 // Include 5.5 cm of displacement and 4 percent projection shear
 // (largest lens shift .008 * 2.45 / .57 plus subpixel jitter).
 float support=b.w+.055f;
 float2 extent=support*sqrt(float2(v.right.w*v.right.w,v.up.w*v.up.w)+1.f);
 bool outside=any(abs(q)>z+extent+.04f*(max(0.f,z)+support));
 if(z+r<.035 || outside || any(abs(q)-reach>z+r+.03*max(z,0.f)) || (v.eye.w<0&&b.y+r<0))''')
