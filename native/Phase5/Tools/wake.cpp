// Use the production step and replace only the driver trajectory.
#define main water_bake_entry
#include "water.cpp"
#undef main
int main(){
 prepareBed("build");
 Basin control,driven;
 double initial=driven.volume();
 cout<<"[";
 for(int i=0;i<384;i++){
  control.step(100,true,6);
  driven.step(i<288?(i-192)*dt:100,true,6);
  if(i!=287&&i!=311&&i!=335&&i!=383)continue;
  float peak=0,foam=0;
  ofstream image("build/wake"+to_string(i)+".ppm",ios::binary);
  image<<"P6\n"<<W<<" "<<H<<"\n255\n";
  for(int k=0;k<N;k++){
    float delta=driven.g[k].h-control.g[k].h;
    peak=max(peak,abs(delta));foam=max(foam,abs(driven.g[k].foam-control.g[k].foam));
    unsigned char rgb[3]={19,28,30};
    if(driven.g[k].h>0){
      float a=min(1.f,abs(delta)*48);
      rgb[0]=delta>0?37+210*a:37;
      rgb[1]=66+126*a;rgb[2]=delta<0?84+160*a:84;
    }
    image.write((char*)rgb,3);
  }
  double drift=driven.volume()-initial-driven.input+driven.output;
  if(i>287)cout<<",";
  cout<<"{\"secondsAfterPass\":"<<(i-287)*dt<<",\"peak\":"<<peak<<",\"foam\":"<<foam<<",\"volumeError\":"<<drift<<"}";
  if(peak<=0||abs(drift)>.001)return 1;
 }
 cout<<"]\n";
}
