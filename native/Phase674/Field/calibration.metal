   if(k==c.depth)break;
   // Faceted geometric normal and the same UV coordinates as the Cycles mesh.
   float eta=1.f/1.333f;
   float ci=saturate(-dot(g,d));
   float ct2=1-eta*eta*(1-ci*ci);
   float ct=sqrt(max(ct2,0.f));
   float rs=(eta*ci-ct)/(eta*ci+ct),rp=(ci-eta*ct)/(ci+eta*ct);
   float f=.5f*(rs*rs+rp*rp);
   if(CALIBRATION==1){
     if(sample1(key,dim+4)<f)d=reflect(d,g);
     else{beta*=base*.42;d=cosineRay(g,sample1(key,dim+2),sample1(key,dim+3));}
   }else{
     // Thin, diffuse transmission test for botanical surfaces.
     beta*=base;
     d=cosineRay(-g,sample1(key,dim+2),sample1(key,dim+3));
   }
   o=p+(CALIBRATION==1?1.f:-1.f)*g*.00005;
