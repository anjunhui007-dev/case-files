import Export from 'files/Export';
import MeshStatic from 'mesh/meshStatic/MeshStatic';
import Multimesh from 'mesh/multiresolution/Multimesh';
import {sphere} from './legacy-topology';
import {mat4,quat} from 'gl-matrix';
import ShaderBase from 'render/shaders/ShaderBase';

const DB='case-sculptgl-local-v1',STORE='projects';
const open=(name,create=true)=>new Promise((resolve,reject)=>{
  const r=indexedDB.open(name,1);
  r.onupgradeneeded=()=>{if(!create){r.transaction.abort();return;}r.result.createObjectStore(STORE);};
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
async function read(name,create=true){const d=await open(name,create);try{return await new Promise((resolve,reject)=>{const tx=d.transaction(STORE,'readonly'),r=tx.objectStore(STORE).get('current');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}finally{d.close();}}
async function write(value){const d=await open(DB);try{await new Promise((resolve,reject)=>{const tx=d.transaction(STORE,'readwrite');tx.objectStore(STORE).put(value,'current');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{d.close();}}
function metadata(app){return {axes:app.getMeshes().map(m=>({normal:Array.from(m.getSymmetryNormal()),offset:m.getSymmetryOffset()})),symmetry:app.getSculptManager().getSymmetry(),guide:ShaderBase.showSymmetryLine,selected:app.getMeshes().indexOf(app.getMesh())};}
function applyMetadata(app,meta){
  if(!meta)return;
  for(const [i,m] of app.getMeshes().entries()){const a=meta.axes?.[i];if(a&&Array.isArray(a.normal)&&a.normal.length===3&&a.normal.every(Number.isFinite)){m.getSymmetryNormal().splice(0,3,...a.normal);m.setSymmetryOffset(Number.isFinite(a.offset)?a.offset:0);}}
  const m=app.getMeshes()[meta.selected];if(m)app.setMesh(m);
  app.getGui()._ctrlSculpting._ctrlSymmetry.setValue(!!meta.symmetry);
  ShaderBase.showSymmetryLine=!!meta.guide;app.render();
}
// SGL is the original engine's binary scene format; use local storage only.
export async function restoreProject(app){
  const saved=await read(DB);
  if(saved&&saved.scene instanceof Blob){
    const data=await saved.scene.arrayBuffer();
    const previous=app.getMeshes().slice();
    // Parse and build first; leave the default sphere intact if loading fails.
    const restored=app.loadScene(data,'sgl');if(!restored?.length&&saved.empty!==true)throw Error('저장된 장면을 열 수 없어요.');
    app.removeMeshes(previous);app.getStateManager().reset();app.setMesh(restored?.[0]||null);applyMetadata(app,saved.meta);app.resetCameraMeshes();
    return '기존 장면 복원 완료';
  }
  let legacy;try{legacy=await read('case-sculpt-local-v1',false);}catch{}
  if(legacy){importLegacy(app,legacy,true);return '이전 Case Sculpt 작업을 변환했어요';}
  return '기기에만 저장';
}
function array(v){return Array.isArray(v)||ArrayBuffer.isView(v);}
export function makeLegacyMeshes(app,project){
  const entries=project.version===3?project.objects:[{...project,position:[0,0,0],rotation:[0,0,0],scale:1}];
  if(![1,2,3].includes(project.version)||!Array.isArray(entries)||entries.length<1||entries.length>12)throw Error('지원하지 않는 이전 프로젝트');
  let total=0;const meshes=[];
  for(const o of entries){
    if(!array(o.positions)||o.positions.length%3||o.positions.length<9||(total+=o.positions.length/3)>60000||!Array.from(o.positions).every(x=>Number.isFinite(x)&&Math.abs(x)<=100))throw Error('잘못된 정점 데이터');
    const count=o.positions.length/3;
    let tris;if(o.shape==='joined'){tris=o.indices;}else{if(!Number.isInteger(o.level)||o.level<2||o.level>6)throw Error('잘못된 해상도');const base=sphere(o.level);if(base.positions.length!==o.positions.length)throw Error('정점 개수 불일치');tris=base.indices;}
    if(!array(tris)||!tris.length||tris.length%3||tris.length>360000||!Array.from(tris).every(x=>Number.isInteger(x)&&x>=0&&x<count))throw Error('잘못된 면 데이터');
    const n=new MeshStatic(app._gl),faces=new Uint32Array(tris.length/3*4);
    for(let i=0,j=0;i<tris.length;i+=3,j+=4){faces[j]=tris[i];faces[j+1]=tris[i+1];faces[j+2]=tris[i+2];faces[j+3]=0xffffffff;}
    n.setVertices(Float32Array.from(o.positions));n.setFaces(faces);
    if(o.mask){if(!array(o.mask)||o.mask.length!==count||!Array.from(o.mask).every(x=>Number.isFinite(x)&&x>=0&&x<=1))throw Error('잘못된 마스크');const m=new Float32Array(count*3);for(let i=0;i<count;i++){m[i*3]=.35;m[i*3+1]=0;m[i*3+2]=1-o.mask[i];}n.setMaterials(m);}
    const pos=o.position||[0,0,0],rot=o.rotation||[0,0,0],s=o.scale??1;
    if(!array(pos)||!array(rot)||pos.length!==3||rot.length!==3||!Array.from(pos).every(Number.isFinite)||!Array.from(rot).every(Number.isFinite)||!Number.isFinite(s)||s<=0||s>5)throw Error('잘못된 변형 데이터');
    const q=quat.fromEuler(quat.create(),rot[0],rot[1],rot[2]);
    mat4.fromRotationTranslationScale(n.getMatrix(),q,Array.from(pos,x=>x*45),[s*45,s*45,s*45]);
    const m=new Multimesh(n);m.init();m.initRender();meshes.push(m);
  }
  return meshes;
}
export function importLegacy(app,project,replace=false){
  const meshes=makeLegacyMeshes(app,project);if(replace)app.clearScene();
  for(const m of meshes)app.addNewMesh(m);
  if(replace)app.getStateManager().reset();
  app.resetCameraMeshes();return meshes;
}
export class LocalProject {
  constructor(app,status){this.app=app;this.status=status;this.dirty=false;this.timer=0;this.chain=Promise.resolve();this.lastEdit=0;this.enabled=true;
    const states=app.getStateManager();
    for(const name of ['pushState','undo','redo','reset']){
      const prev=states[name].bind(states);
      states[name]=(...args)=>{const out=prev(...args);this.changed();return out;};
    }
    const up=app.onDeviceUp.bind(app);app.onDeviceUp=()=>{const result=up();if(this.dirty)this.changed();return result;};
    // Page visibility is an additional save opportunity, never a network call.
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.dirty)this.save();});
  }
  changed(){if(!this.enabled)return;this.dirty=true;this.lastEdit=Date.now();this.status.textContent='변경됨 · 자동 저장 대기';clearTimeout(this.timer);this.timer=setTimeout(()=>{if(this.app._action){this.changed();return;}this.save();},1600);}
  save(){
    clearTimeout(this.timer);
    if(!this.enabled)return Promise.resolve();
    if(this.app._action){this.changed();return Promise.resolve();}
    const revision=this.lastEdit;
    try{
      const scene=Export.exportSGL(this.app.getMeshes(),this.app);const value={scene,empty:this.app.getMeshes().length===0,meta:metadata(this.app),savedAt:Date.now()};
      this.status.textContent='기기에 저장 중…';this.chain=this.chain.catch(()=>{}).then(()=>write(value)).then(()=>{if(this.lastEdit===revision){this.dirty=false;this.status.textContent='기기에 저장됨';}}).catch(()=>{this.dirty=true;this.status.textContent='저장 실패 · SGL 파일로 백업하세요';});return this.chain;
    }catch(e){this.status.textContent='저장 실패 · '+e.message;return Promise.resolve();}
  }
}
