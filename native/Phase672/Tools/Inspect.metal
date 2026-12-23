#include <metal_stdlib>
using namespace metal;
struct Vertex {float4 p,n,c;};
struct Raster {float4 pos [[position]];float3 n;float2 uv;float4 c;float3 world;};
vertex Raster projectAsset(uint id [[vertex_id]],device const Vertex *v [[buffer(0)]],constant float4 *camera [[buffer(1)]]) {
    Vertex a=v[id];
    float3 p=(a.p.xyz-camera[0].xyz)*camera[0].w;
    float2 angle=camera[1].xy;
    float3 x=float3(cos(angle.x),0,-sin(angle.x));
    float3 z=float3(sin(angle.x),0,cos(angle.x));
    float3 y=float3(0,cos(angle.y),0)-sin(angle.y)*z;
    return {float4(.75*dot(x,p),dot(y,p),.5-.22*dot(cross(x,y),p),1),a.n.xyz,float2(a.p.w,a.n.w),a.c,a.p.xyz};
}
fragment float4 shadeAsset(Raster a [[stage_in]],texture2d<float> tex [[texture(0)]],texture2d<float> normal [[texture(1)]],texture2d<float> alpha [[texture(2)]]) {
    constexpr sampler s(address::repeat,filter::linear,mip_filter::linear);
    float3 albedo=a.c.w==1?a.c.rgb:tex.sample(s,a.uv).rgb;
    float3 N=normalize(a.n);
    if(a.c.w>=2) {
        float3 dx=dfdx(a.world),dy=dfdy(a.world);
        float2 u=dfdx(a.uv),v=dfdy(a.uv);
        float det=u.x*v.y-u.y*v.x;
        float3 map=normal.sample(s,a.uv).xyz*2-1;
        float3 tangent=dx*v.y-dy*u.y;
        float3 bitangent=dy*u.x-dx*v.x;
        if(abs(det)>1e-13 && dot(tangent,tangent)>1e-24 && dot(bitangent,bitangent)>1e-24) {
            N=normalize(N*map.z+sign(det)*(normalize(tangent)*map.x-normalize(bitangent)*map.y));
        }
        if(a.c.w==3 && alpha.sample(s,a.uv).r<.48)discard_fragment();
    }
    if(N.z<0)N=-N;
    float key=saturate(dot(N,normalize(float3(-.55,.85,.45))));
    float3 lit=albedo*(float3(.23,.29,.36)+key*float3(1.05,.96,.76));
    return float4(lit+.025*pow(1-abs(N.z),3.f),1);
}
