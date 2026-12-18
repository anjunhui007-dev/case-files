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
