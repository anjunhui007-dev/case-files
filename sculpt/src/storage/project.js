import {Scene,SceneObject,MAX_VERTICES,MAX_OBJECTS} from '../scene/scene.js?v=5';
import {SculptMesh} from '../mesh/mesh.js?v=5';
const DB='case-sculpt-local-v1',STORE='projects',KEY='current';
let dbPromise;
function db(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore(STORE);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  return dbPromise;
}
export function normalizeProject(p){
  if(!p||![1,2].includes(p.version)||!Number.isInteger(p.level)||p.level<2||p.level>6)throw Error('지원하지 않는 프로젝트 파일입니다.');
  const count=10*4**p.level+2,isArray=a=>Array.isArray(a)||ArrayBuffer.isView(a);
  if(!isArray(p.positions)||p.positions.length!==count*3)throw Error('프로젝트 정점 개수가 맞지 않습니다.');
  if(p.version===1)return {level:p.level,shape:'sphere',positions:p.positions,mask:null};
  if(!['sphere','cube','cylinder','capsule'].includes(p.shape)||!isArray(p.mask)||p.mask.length!==count)throw Error('프로젝트 도형 또는 마스크가 잘못되었습니다.');
  return {level:p.level,shape:p.shape,positions:p.positions,mask:p.mask};
}
export function snapshotProject(mesh){
  return {version:2,level:mesh.level,shape:mesh.shape,positions:mesh.positions.slice(),mask:mesh.mask.slice(),savedAt:Date.now()};
}
export async function saveLocal(snapshot){
  const database=await db();
  return new Promise((resolve,reject)=>{const tx=database.transaction(STORE,'readwrite');tx.objectStore(STORE).put(snapshot,KEY);tx.oncomplete=()=>resolve(snapshot.savedAt);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
}
export async function loadLocal(){
  const database=await db();return new Promise((resolve,reject)=>{const tx=database.transaction(STORE,'readonly'),req=tx.objectStore(STORE).get(KEY);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});
}
function download(name,data,type){const url=URL.createObjectURL(new Blob([data],{type})),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);}
export function exportProject(mesh){download('case-sculpt.case3d',JSON.stringify({version:2,shape:mesh.shape,level:mesh.level,positions:Array.from(mesh.positions),mask:Array.from(mesh.mask)}),'application/json');}
export async function importProject(file){
  if(file.size>15*1024*1024)throw Error('프로젝트 파일이 너무 큽니다 (최대 15MB).');
  return normalizeProject(JSON.parse(await file.text()));
}
export function exportOBJ(mesh){
  const p=mesh.positions,n=mesh.normals,i=mesh.indices,lines=['# Case Sculpt / local 3D mesh','o Sculpt'];
  for(let v=0;v<p.length;v+=3)lines.push('v '+p[v]+' '+p[v+1]+' '+p[v+2]);
  for(let v=0;v<n.length;v+=3)lines.push('vn '+n[v]+' '+n[v+1]+' '+n[v+2]);
  for(let f=0;f<i.length;f+=3){let a=i[f]+1,b=i[f+1]+1,c=i[f+2]+1;lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);}
  download('case-sculpt.obj',lines.join('\n'),'text/plain');
}

export function snapshotScene(scene){
  return {version:3,activeId:scene.activeId,savedAt:Date.now(),objects:scene.objects.map(o=>({id:o.id,name:o.name,...o.transform(),shape:o.mesh.shape,level:o.mesh.level,positions:o.mesh.positions.slice(),mask:o.mesh.mask.slice(),...(o.mesh.shape==='joined'?{indices:o.mesh.indices.slice()}:{} )}))};
}
export function normalizeScene(p){
  if(p?.version!==3){const m=normalizeProject(p);return new Scene([new SceneObject(new SculptMesh(m.level,m.positions,m.shape,m.mask))]);}
  if(!Array.isArray(p.objects)||!p.objects.length||p.objects.length>MAX_OBJECTS)throw Error('잘못된 오브젝트 개수');
  let count=0;const ids=new Set(),objects=[];
  for(const o of p.objects){
    const vec=(v,min,max)=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&x>=min&&x<=max);
    if(typeof o.id!=='string'||!o.id||ids.has(o.id)||typeof o.name!=='string'||o.name.length>100||!vec(o.position,-20,20)||!vec(o.rotation,-360,360)||!Number.isFinite(o.scale)||o.scale<.1||o.scale>5)throw Error('잘못된 오브젝트 변형');
    if(!o.positions||!Number.isInteger(o.positions.length/3)||(count+=o.positions.length/3)>MAX_VERTICES)throw Error('장면 정점 한도 초과');
    let m;
    if(o.shape==='joined'){if(!o.indices||!o.mask)throw Error('결합 메쉬 데이터 누락');m=new SculptMesh(null,o.positions,'joined',o.mask,o.indices);}
    else{const data=normalizeProject({...o,version:2});m=new SculptMesh(data.level,data.positions,data.shape,data.mask);}
    objects.push(new SceneObject(m,o));ids.add(o.id);
  }
  return new Scene(objects,p.activeId);
}
export function exportScene(scene){
  const data=snapshotScene(scene);for(const o of data.objects){o.positions=Array.from(o.positions);o.mask=Array.from(o.mask);if(o.indices)o.indices=Array.from(o.indices);}
  download('case-sculpt.case3d',JSON.stringify(data),'application/json');
}
export async function importScene(file){if(file.size>15*1024*1024)throw Error('프로젝트 파일이 너무 큽니다 (최대 15MB).');return normalizeScene(JSON.parse(await file.text()));}
export function sceneOBJ(scene){
  const lines=['# Case Sculpt / local 3D scene'];let offset=1;const v=new Float32Array(3);
  for(const o of scene.objects){const m=o.mesh,M=o.model;lines.push('o '+o.id.replace(/[^a-zA-Z0-9_-]/g,'_'));
    for(let i=0;i<m.positions.length;i+=3){o.world(m.positions.subarray(i,i+3),v);lines.push('v '+v.join(' '));}
    for(let i=0;i<m.normals.length;i+=3){const x=m.normals[i],y=m.normals[i+1],z=m.normals[i+2];v[0]=(M[0]*x+M[4]*y+M[8]*z)/o.scale;v[1]=(M[1]*x+M[5]*y+M[9]*z)/o.scale;v[2]=(M[2]*x+M[6]*y+M[10]*z)/o.scale;lines.push('vn '+v.join(' '));}
    for(let f=0;f<m.indices.length;f+=3){const a=m.indices[f]+offset,b=m.indices[f+1]+offset,c=m.indices[f+2]+offset;lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);}offset+=m.count;
  }return lines.join('\n');
}
export function exportSceneOBJ(scene){download('case-sculpt.obj',sceneOBJ(scene),'text/plain');}
