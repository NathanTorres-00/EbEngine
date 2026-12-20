// Sun-aligned optical depth of one overhead VDB cell, repeated by the weather layer.
// The traced field is separate from the art-directed horizon cloud placements.
fn transmission(uv:vec2f,cloud:texture_3d<f32>,filtering:sampler,dim:vec3f,settings:vec4f)->vec4f{
 var tau=0.;
 for(var i=0;i<64;i++){
    let h=(f32(i)+.5)/64.;
    let offset=(h-.5)*dim.y*vec2f(-.86,-2.1);
    let q=fract(uv+offset/vec2f(1.,dim.z));
    let density=textureSampleLevel(cloud,filtering,vec3f(q.x,h,q.y),0.).r;
    tau+=density*density;
 }
 let flux=exp(-tau*settings.z*.69);
 return vec4f(flux,flux,flux,1.);
}
