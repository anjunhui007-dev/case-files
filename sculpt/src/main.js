import {Renderer} from './core/renderer.js?v=4';
import {SculptMesh} from './mesh/mesh.js?v=4';
import {resampleMesh} from './mesh/resample.js?v=4';
import {History} from './mesh/history.js?v=4';
import {BrushEngine} from './brushes/brush.js?v=4';
import {OrbitCamera} from './camera/orbit.js?v=4';
import {PointerInput} from './input/pointers.js?v=4';
import {Metrics} from './performance/metrics.js?v=4';
import {snapshotProject,normalizeProject,saveLocal,loadLocal,exportProject,exportOBJ,importProject} from './storage/project.js?v=4';
import {$,connectUI,stats} from './ui/controls.js?v=4';
class SculptApp{
  constructor(mesh){
    this.canvas=$('canvas');this.renderer=new Renderer(this.canvas);this.mesh=mesh||(new SculptMesh(this.renderer.mode==='CPU 호환'?3:5));this.renderer.setMesh(this.mesh);this.camera=new OrbitCamera();
    this.history=new History();this.brush=new BrushEngine(this.history);this.metrics=new Metrics();
    this.settings={mode:'clay',radius:.25,strength:.35,frontOnly:true,symmetry:'none'};this.adaptive=true;this.lastAffected=0;this.frame=0;this.lastUI=0;this.idleTimer=0;this.saveTimer=0;this.revision=0;this.savedRevision=0;this.saveChain=Promise.resolve();this.busy=false;
    this.input=new PointerInput(this.canvas,this);connectUI(this);new ResizeObserver(()=>{this.prepareCamera();this.request();}).observe(this.canvas);
    this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.notify('그래픽 메모리 한도에 도달했습니다. 복구를 기다리는 중…',true);});
    this.canvas.addEventListener('webglcontextrestored',()=>{try{const {color,wire,showMask,scale}=this.renderer;this.renderer=new Renderer(this.canvas);Object.assign(this.renderer,{color,wire,showMask,scale:Math.min(scale,1)});this.renderer.setMesh(this.mesh);$('error').hidden=true;this.request();}catch(e){this.notify(e.message,true);}});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.savedRevision!==this.revision)this.save();});
    window.addEventListener('pagehide',()=>{if(this.savedRevision!==this.revision)this.save();});
    this.prepareCamera();this.request();stats(this);
  }
  prepareCamera(){this.camera.update(this.renderer.resize());}
  request(){if(!this.frame)this.frame=requestAnimationFrame(t=>this.render(t));}
  render(t){
    this.frame=0;const start=performance.now();this.prepareCamera();this.input.process();this.renderer.draw(this.camera);
    this.metrics.frame(start,t,this.renderer,this.adaptive&&this.input.state!=='idle');
    if(t-this.lastUI>180){stats(this);this.lastUI=t;}
    clearTimeout(this.idleTimer);this.idleTimer=setTimeout(()=>{this.metrics.samples=0;stats(this);},320);
  }
  showCursor(p){const el=$('cursor');if(!p){el.style.display='none';return;}const size=Math.max(5,Math.min(1200,p.r*2));el.style.display='block';el.style.width=el.style.height=size+'px';el.style.left=p.x+'px';el.style.top=p.y+'px';}
  changed(){this.revision++;stats(this);$('save-status').textContent='변경됨 · 자동 저장 대기';clearTimeout(this.saveTimer);this.saveTimer=setTimeout(()=>this.save(),420);}
  save(manual=false){
    clearTimeout(this.saveTimer);const rev=this.revision;
    $('save-status').textContent='기기에 저장 중…';
    // One serialized write queue; snapshot is captured before storage I/O.
    const snapshot=snapshotProject(this.mesh);
    this.saveChain=this.saveChain.catch(()=>{}).then(()=>saveLocal(snapshot)).then(()=>{
      this.savedRevision=Math.max(this.savedRevision,rev);$('save-status').textContent=this.savedRevision===this.revision?'기기에 저장됨':'변경됨 · 자동 저장 대기';
    }).catch(e=>{$('save-status').textContent='저장 실패 · 파일로 내보내기';if(manual)this.notify('기기 저장 공간을 확인하고 프로젝트 파일로 내보내세요.');});
    return this.saveChain;
  }
  replace(mesh){this.mesh=mesh;this.history.clear();this.renderer.setMesh(mesh);$('primitive').value=mesh.shape;this.lastAffected=0;this.showCursor(null);this.changed();this.request();}
  async changeResolution(level){
    if(level===this.mesh.level||this.busy)return;
    if(this.renderer.mode==='CPU 호환'&&level>4&&!confirm('GPU를 사용할 수 없는 환경에서는 높은 해상도가 매우 느릴 수 있습니다. 계속할까요?')){stats(this);return;}
    this.busy=true;const el=$('resolution');el.disabled=true;$('save-status').textContent='메쉬 해상도 변경 중…';this.input.finish();
    await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
    try{const p=resampleMesh(this.mesh,level);this.replace(new SculptMesh(level,p.positions,this.mesh.shape,p.mask));}catch(e){this.notify(e.message);}finally{this.busy=false;el.disabled=false;stats(this);}
  }
  reset(shape=this.mesh.shape){this.input.finish();this.replace(new SculptMesh(this.mesh.level,null,shape));this.camera.preset('home');this.prepareCamera();}
  maskAll(invert=false){
    if(this.busy||this.input.state==='sculpt')return;
    const m=this.mesh;this.history.begin();let changed=0;
    for(let v=0;v<m.count;v++){const next=invert?1-m.mask[v]:0;if(next===m.mask[v])continue;this.history.record(m,v);if(m.setMask(v,next))changed++;}
    if(this.history.end(m)){this.lastAffected=changed;this.changed();this.request();}
  }
  undo(){if(this.input.state==='sculpt')return;if(this.history.undo(this.mesh)){this.changed();this.request();}}
  redo(){if(this.input.state==='sculpt')return;if(this.history.redo(this.mesh)){this.changed();this.request();}}
  exportProject(){exportProject(this.mesh);}
  exportOBJ(){exportOBJ(this.mesh);}
  async importProject(file){try{const p=await importProject(file);this.input.finish();this.replace(new SculptMesh(p.level,p.positions,p.shape,p.mask));}catch(e){this.notify(e.message);}}
  notify(msg,persist=false){const e=$('error');e.textContent=msg;e.hidden=false;if(!persist)setTimeout(()=>e.hidden=true,4500);}
}
async function boot(){
  let mesh,loaded=false;
  try{const p=await loadLocal();if(p){const data=normalizeProject(p);mesh=new SculptMesh(data.level,data.positions,data.shape,data.mask);loaded=true;}}catch(e){console.warn('local project:',e);}
  try{
    const app=new SculptApp(mesh);$('save-status').textContent=loaded?'로컬 작업 복원됨':'로컬 작업 · 미저장';
    if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js?v=4',{scope:'./',updateViaCache:'none'}).catch(e=>console.warn('offline cache:',e));
  }catch(e){$('error').textContent=e.message;$('error').hidden=false;console.error(e);}
}
boot();
