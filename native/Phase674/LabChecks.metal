kernel void interfaces(device float4* out [[buffer(0)]],uint2 p [[thread_position_in_grid]]) {
  const float4 air=float4(0,0,0,1),water=float4(.35,.08,.025,1.333),glass=float4(.6,.15,.08,1.5);
  uint i=(p.y*4096+p.x)*2;
  MediumStack stack={};
  stack.push(0,air);
  bool wet=p.y==1||p.y==2;
  if(wet)stack.push(1,water);
  float mu=(float(p.x)+.5f)/4096.f;
  float3 d=float3(sqrt(1-mu*mu),-mu,0),n=float3(0,1,0),tr=1;
  float weight=1,F=0,prob=1;
  float interior=0;
  int state=1;
  if(p.y==2 || p.y==3){
    state=stack.scatter(1,water,false,n,1,d,weight,F); // underwater exit or invalid air exit
    prob=F;
  }else if(p.y==4){
    stack.push(1,water);
    stack.push(2,glass);
    state=stack.scatter(1,water,false,n,1,d,weight,F); // mismatched medium
  }else if(p.y==5){
    stack.push(1,water);
    stack.push(2,glass);
    stack.push(3,air);
    state=stack.scatter(4,water,true,n,1,d,weight,F); // over capacity
  }else if(p.y==6){
    state=stack.scatter(1,water,true,n,0,d,weight,F); // reflected
    prob=F;
  }else if(p.y==7){
    state=stack.scatter(1,air,true,n,.5,d,weight,F); // equal IOR
    prob=F;
  }else{
    // Follow the transmitted branch through glass in air, glass in water,
    // or an air/water/glass/water/air stack. No internal reflection paths.
    if(p.y==8){
      state=stack.scatter(1,water,true,n,1,d,weight,F);
      prob*=1-F;
      tr*=stack.transmittance(.31f/-d.y);
    }
    state=stack.scatter(2,glass,true,n,1,d,weight,F);
    prob*=1-F;
    interior=weight;
    tr*=stack.transmittance(.17f/-d.y);
    state=stack.scatter(2,glass,false,n,1,d,weight,F);
    prob*=1-F;
    if(p.y==8){
      tr*=stack.transmittance(.23f/-d.y);
      state=stack.scatter(1,water,false,n,1,d,weight,F);
      prob*=1-F;
    }
  }
  out[i]=float4(tr,prob);
  out[i+1]=float4(-d.y,weight,interior,float(10*int(stack.depth)+state));
}

// Isolate angular sampling. White Lambertian receiver, polar symmetry.
// Uniform radiance in a circular window or sun, sky radiance proportional to mu^4.
// The analytic irradiance divided by pi equals one for each fixture.
kernel void lights(device float* out [[buffer(0)]],constant uint& mode [[buffer(1)]],
                   constant uint& salt [[buffer(2)]],uint x [[thread_position_in_grid]]){
  uint subject=mode/3,tech=mode%3;
  float low=subject==0?.82f:(subject==1?0.f:cos(.27f*M_PI_F/180.f));
  float intensity=subject==1?3.f:1.f/(1.f-low*low);
  float sum=0;
  for(uint j=0;j<128;j++){
    uint key=mixbits((x*128+j)^salt);
    // Paired MIS uses two samples per iteration. Cost is timed including both.
    for(uint k=0;k<(tech==2?2u:1u);k++){
      bool light=tech==1||k==1;
      float u=sample1(key,2+k);
      float mu=light?(subject==1?pow(u,.2f):mix(low,1.f,u)):sqrt(u);
      if(mu<low)continue;
      float L=intensity*(subject==1?mu*mu*mu*mu:1.f);
      float pb=2*mu,pl=subject==1?5*mu*mu*mu*mu:1.f/(1-low);
      float pdf=light?pl:pb;
      float w=tech==2?powerWeight(pdf,light?pb:pl):1.f;
      sum+=L*pb*w/pdf;
    }
  }
  out[x]=sum/128;
}
