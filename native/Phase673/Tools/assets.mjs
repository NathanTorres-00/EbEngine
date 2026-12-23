import {readFileSync,writeFileSync} from 'node:fs'
import {solar} from '../../../nature/erosion.js'
import {sample,fov} from '../../../engine/cinema.js'
const src=readFileSync('../../nature/valley.js','utf8')
const section=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)))
// Execute only the project's CPU terrain builder, stopping before material setup.
const make=new Function('light',section('const { sin','const groundShade')+
section('  const ground = light','  const create =')+
section('  const positions =','  function geoFor')+'return {positions,ids}')
const {positions,ids}=make(true)
const {film,controls}=JSON.parse(readFileSync('../../examples/River-Light.ebproject'))
const [sx,sy,sz]=solar(controls.hour)
writeFileSync('build/sun.json',JSON.stringify([sx,sy,-sz]))
const cameras=[]
for(let i=0;i<384;i++){
 const {pose,lens}=sample(film.shots,i/24)
 const [x,y,z,yaw,pitch,zoom]=pose
 const scale=1/Math.tan((lens.enabled?fov(lens):zoom)*Math.PI/360)
 cameras.push(x,y,-z,yaw,pitch*Math.PI/180,scale)
}
const pack=v=>Buffer.from(new Float32Array(v).buffer)
writeFileSync('build/legacy.bin',Buffer.concat([pack(cameras),pack(positions),Buffer.from(new Uint32Array(ids).buffer)]))
console.log('Valley terrain',positions.length/3,ids.length/3,'frames',cameras.length/6)
