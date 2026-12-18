import {Renderer} from './core/renderer.js?v=5';
import {SculptMesh} from './mesh/mesh.js?v=5';
import {resampleMesh} from './mesh/resample.js?v=5';
import {Scene,SceneObject,SceneHistory,joinObjects,MAX_VERTICES,MAX_OBJECTS} from './scene/scene.js?v=5';
import {SymmetryGuide} from './scene/guide.js?v=5';
import {relaxSeam} from './brushes/seam.js?v=5';
import {BrushEngine} from './brushes/brush.js?v=5';
import {OrbitCamera} from './camera/orbit.js?v=5';
import {PointerInput} from './input/pointers.js?v=5';
import {Metrics} from './performance/metrics.js?v=5';
import {snapshotScene,normalizeScene,saveLocal,loadLocal,exportScene,exportSceneOBJ,importScene} from './storage/project.js?v=5';
import {$,connectUI,stats,sceneUI} from './ui/controls.js?v=5';
class SculptApp{
  constructor(scene){
    this.canvas=$('canvas');this.renderer=new Renderer(this.canvas);this.scene=scene||new Scene([new SceneObject(new SculptMesh(this.renderer.mode==='CPU 호환'?3:5))]);this.renderer.setScene(this.scene.objects);this.guide=new SymmetryGuide($('guide'));this.camera=new OrbitCamera();if(scene){this.camera.target.set(scene.active.position);this.camera.distance=4.1*Math.max(1,scene.active.scale);}
    this.history=new SceneHistory(this.scene);this.brush=new BrushEngine(this.history);this.metrics=new Metrics();
    this.settings={mode:'clay',radius:.25,strength:.35,frontOnly:true,symmetry:'none',guide:true};this.adaptive=true;this.lastAffected=0;this.frame=0;this.lastUI=0;this.idleTimer=0;this.saveTimer=0;this.revision=0;this.savedRevision=0;this.saveChain=Promise.resolve();this.busy=false;
    this.input=new PointerInput(this.canvas,this);connectUI(this);new ResizeObserver(()=>{this.prepareCamera();this.request();}).observe(this.canvas);
    this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.notify('그래픽 메모리 한도에 도달했습니다. 복구를 기다리는 중…',true);});
    this.canvas.addEventListener('webglcontextrestored',()=>{try{const {color,wire,showMask,scale}=this.renderer;this.renderer=new Renderer(this.canvas);Object.assign(this.renderer,{color,wire,showMask,scale:Math.min(scale,1)});this.renderer.setScene(this.scene.objects);$('error').hidden=true;this.request();}catch(e){this.notify(e.message,true);}});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.savedRevision!==this.revision)this.save();});
    window.addEventListener('pagehide',()=>{if(this.savedRevision!==this.revision)this.save();});
    this.prepareCamera();this.request();stats(this);
  }
  prepareCamera(){this.camera.update(this.renderer.resize());}
  request(){if(!this.frame)this.frame=requestAnimationFrame(t=>this.render(t));}
  render(t){
    this.frame=0;const start=performance.now();this.prepareCamera();this.input.process();this.renderer.draw(this.camera,this.scene.active);this.guide.draw(this.camera,this.scene.active,this.settings.symmetry,this.settings.guide);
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
    const snapshot=snapshotScene(this.scene);
    this.saveChain=this.saveChain.catch(()=>{}).then(()=>saveLocal(snapshot)).then(()=>{
      this.savedRevision=Math.max(this.savedRevision,rev);$('save-status').textContent=this.savedRevision===this.revision?'기기에 저장됨':'변경됨 · 자동 저장 대기';
    }).catch(e=>{$('save-status').textContent='저장 실패 · 파일로 내보내기';if(manual)this.notify('기기 저장 공간을 확인하고 프로젝트 파일로 내보내세요.');});
    return this.saveChain;
  }
  get mesh(){return this.scene.active.mesh;}
  sync(){this.renderer.setScene(this.scene.objects);sceneUI(this);this.lastAffected=0;this.showCursor(null);this.request();}
  select(o){if(!this.busy&&o&&o.id!==this.scene.activeId){this.scene.activeId=o.id;this.sync();this.changed();}}
  replace(mesh){const before=this.scene.snapshot(),old=this.scene.active,next=new SceneObject(mesh,{id:old.id,name:old.name,...old.transform()});this.scene.objects=this.scene.objects.map(o=>o===old?next:o);this.history.sceneAction(before);this.sync();this.changed();}
  add(shape){
    if(this.busy)return;this.input.finish();if(this.scene.objects.length>=MAX_OBJECTS)return this.notify('최대 12개 오브젝트까지 추가할 수 있어요.');
    let level=this.mesh.level||3;while(level>2&&this.scene.count+10*4**level+2>MAX_VERTICES)level--;
    if(this.scene.count+10*4**level+2>MAX_VERTICES)return this.notify('장면 정점 한도에 도달했어요.');
    const before=this.scene.snapshot(),old=this.scene.active,p=old.position.slice();p[0]=Math.min(20,p[0]+1.7*old.scale);
    const o=new SceneObject(new SculptMesh(level,null,shape),{position:p});this.scene.objects=[...this.scene.objects,o];this.scene.activeId=o.id;this.history.sceneAction(before);this.camera.target.set(p.map((x,i)=>(x+old.position[i])*.5));this.camera.distance=Math.max(this.camera.distance,5);this.sync();this.changed();
  }
  remove(){if(this.busy||this.scene.objects.length<=1)return;this.input.finish();const before=this.scene.snapshot();this.scene.objects=this.scene.objects.filter(o=>o!==this.scene.active);this.scene.activeId=this.scene.objects[0].id;this.history.sceneAction(before);this.sync();this.changed();}
  join(){if(this.busy||this.scene.objects.length<2)return;this.input.finish();try{const before=this.scene.snapshot(),o=joinObjects(this.scene.objects,this.scene.active.position);this.scene.restore({objects:[o],activeId:o.id});this.history.sceneAction(before);this.sync();this.changed();}catch(e){this.notify(e.message);}}
  transform(key,axis,value){if(this.busy||!Number.isFinite(value))return;this.input.finish();const o=this.scene.active,before=o.transform();if(key==='scale')o.scale=Math.min(5,Math.max(.1,value));else o[key][axis]=Math.max(key==='position'?-20:-360,Math.min(key==='position'?20:360,value));o.update();this.history.transformAction(o,before);this.sync();this.changed();}
  async changeResolution(level){
    if(level===this.mesh.level||this.busy||this.mesh.shape==='joined')return;
    if(this.scene.count-this.mesh.count+10*4**level+2>MAX_VERTICES){this.notify('장면 정점 한도(60,000)를 초과합니다.');stats(this);return;}
    if(this.renderer.mode==='CPU 호환'&&level>4&&!confirm('GPU를 사용할 수 없는 환경에서는 높은 해상도가 매우 느릴 수 있습니다. 계속할까요?')){stats(this);return;}
    this.busy=true;const el=$('resolution');el.disabled=true;$('save-status').textContent='메쉬 해상도 변경 중…';this.input.finish();
    await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
    try{const p=resampleMesh(this.mesh,level);this.replace(new SculptMesh(level,p.positions,this.mesh.shape,p.mask));}catch(e){this.notify(e.message);}finally{this.busy=false;el.disabled=false;stats(this);}
  }
  repairSeam(){if(this.settings.symmetry==='none'||this.busy)return;this.input.finish();this.history.begin();this.lastAffected=relaxSeam(this.mesh,this.settings.symmetry,this.history);if(this.history.end(this.mesh)){this.changed();this.request();}}
  maskAll(invert=false){
    if(this.busy||this.input.state==='sculpt')return;
    const m=this.mesh;this.history.begin();let changed=0;
    for(let v=0;v<m.count;v++){const next=invert?1-m.mask[v]:0;if(next===m.mask[v])continue;this.history.record(m,v);if(m.setMask(v,next))changed++;}
    if(this.history.end(m)){this.lastAffected=changed;this.changed();this.request();}
  }
  undo(){if(this.input.state==='sculpt'||this.input.state==='move'||this.busy)return;if(this.history.undo()){this.sync();this.changed();}}
  redo(){if(this.input.state==='sculpt'||this.input.state==='move'||this.busy)return;if(this.history.redo()){this.sync();this.changed();}}
  exportProject(){exportScene(this.scene);}
  exportOBJ(){exportSceneOBJ(this.scene);}
  async importProject(file){try{const scene=await importScene(file);this.input.finish();this.scene=scene;this.history.scene=scene;this.history.clear();this.sync();this.changed();}catch(e){this.notify(e.message);}}
  notify(msg,persist=false){const e=$('error');e.textContent=msg;e.hidden=false;if(!persist)setTimeout(()=>e.hidden=true,4500);}
}
async function boot(){
  let scene,loaded=false;
  try{const p=await loadLocal();if(p){scene=normalizeScene(p);loaded=true;}}catch(e){console.warn('local project:',e);}
  try{
    const app=new SculptApp(scene);$('save-status').textContent=loaded?'로컬 작업 복원됨':'로컬 작업 · 미저장';
    if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js?v=5',{scope:'./',updateViaCache:'none'}).catch(e=>console.warn('offline cache:',e));
  }catch(e){$('error').textContent=e.message;$('error').hidden=false;console.error(e);}
}
boot();
