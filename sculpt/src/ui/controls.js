import {SHAPE_NAMES} from '../mesh/primitives.js?v=5';
export const $=id=>document.getElementById(id);
const names={clay:'돌출',dig:'함몰',grab:'당기기',smooth:'부드럽게',flatten:'평탄화',mask:'마스크',unmask:'마스크 해제',orbit:'회전',move:'이동'};
export function connectUI(a){
  sceneUI(a);
  for(const b of document.querySelectorAll('[data-mode]'))b.addEventListener('click',()=>{
    a.input.finish();a.settings.mode=b.dataset.mode;
    for(const t of document.querySelectorAll('[data-mode]')){t.classList.toggle('active',t===b);t.setAttribute('aria-pressed',String(t===b));}
    $('mode-text').textContent=$('brush-label').textContent=names[a.settings.mode];a.showCursor(null);
  });
  for(const b of document.querySelectorAll('[data-view]'))b.addEventListener('click',()=>{a.camera.preset(b.dataset.view);a.prepareCamera();a.showCursor(null);a.request();});
  const sliders=[['radius','radius-value',v=>v.toFixed(2)],['strength','strength-value',v=>Math.round(v*100)+'%']];
  for(const [id,out,format] of sliders)$(id).addEventListener('input',()=>{const v=Number($(id).value);a.settings[id]=v;$(out).textContent=format(v);});
  $('front-only').addEventListener('change',()=>a.settings.frontOnly=$('front-only').checked);
  $('symmetry').addEventListener('change',()=>{a.settings.symmetry=$('symmetry').value;const el=$('symmetry-badge');el.hidden=a.settings.symmetry==='none';$('seam-repair').disabled=el.hidden;el.textContent=a.settings.symmetry.toUpperCase()+' 대칭';a.showCursor(null);a.request();});
  $('seam-repair').addEventListener('click',()=>a.repairSeam());
  $('guide-visible').addEventListener('change',()=>{a.settings.guide=$('guide-visible').checked;a.request();});
  $('mask-visible').addEventListener('change',()=>{a.renderer.showMask=$('mask-visible').checked;a.request();});
  $('mask-clear').addEventListener('click',()=>a.maskAll(false));$('mask-invert').addEventListener('click',()=>a.maskAll(true));
  $('wire').addEventListener('change',()=>{a.renderer.wire=$('wire').checked;a.request();});
  for(const b of document.querySelectorAll('[data-color]'))b.addEventListener('click',()=>{a.renderer.color=b.dataset.color.split(',').map(Number);for(const s of document.querySelectorAll('[data-color]'))s.classList.toggle('selected',s===b);a.request();});
  $('quality').addEventListener('change',()=>{const q=$('quality').value;a.adaptive=q==='auto';a.renderer.scale=a.adaptive?Math.min(1.6,devicePixelRatio||1):Number(q);a.prepareCamera();a.request();});
  $('resolution').addEventListener('change',async()=>{
    const level=Number($('resolution').value);
    if(level<a.mesh.level&&!confirm('해상도를 낮추면 세밀한 조각이 일부 줄어들 수 있습니다. 계속할까요?')){$('resolution').value=String(a.mesh.level);return;}
    await a.changeResolution(level);
  });
  $('reset').addEventListener('click',()=>a.add($('primitive').value));
  $('remove-object').addEventListener('click',()=>{if(confirm('선택한 오브젝트를 삭제할까요? 실행 취소할 수 있어요.'))a.remove();});
  $('join-objects').addEventListener('click',()=>{if(confirm('모든 오브젝트를 하나의 메쉬로 묶을까요? 내부 겹침은 유지되며 실행 취소할 수 있습니다.'))a.join();});
  for(const key of ['position','rotation'])for(let k=0;k<3;k++)$(key+'-'+k).addEventListener('change',e=>a.transform(key,k,e.target.valueAsNumber));
  $('object-scale').addEventListener('change',e=>a.transform('scale',0,e.target.valueAsNumber));
  $('focus-object').addEventListener('click',()=>{a.camera.target.set(a.scene.active.position);a.camera.distance=4.1*a.scene.active.scale;a.request();});
  $('undo').addEventListener('click',()=>a.undo());$('redo').addEventListener('click',()=>a.redo());$('save').addEventListener('click',()=>a.save(true));
  const d=$('export-dialog');
  $('export').addEventListener('click',()=>d.showModal());$('close-export').addEventListener('click',()=>d.close());
  $('project-export').addEventListener('click',()=>{a.exportProject();d.close();});$('obj-export').addEventListener('click',()=>{a.exportOBJ();d.close();});
  $('project-import').addEventListener('click',()=>$('file-input').click());
  $('file-input').addEventListener('change',async e=>{const f=e.target.files[0];if(f&&confirm('현재 조각 대신 프로젝트를 열까요?')){d.close();await a.importProject(f);}e.target.value='';});
  window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey)a.redo();else a.undo();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();a.save(true);}});
}
export function stats(a){
  $('vertices').textContent=a.scene.count.toLocaleString('ko-KR');$('triangles').textContent=(a.scene.objects.reduce((n,o)=>n+o.mesh.indices.length,0)/3).toLocaleString('ko-KR');
  $('fps').textContent=a.metrics.fps===null?'대기 / 측정 중':(a.metrics.samples>1?'':'최근 ')+a.metrics.fps+' fps';
  $('cpu').textContent=a.metrics.lastActiveCpu===null?'—':a.metrics.lastActiveCpu.toFixed(1)+' ms';
  $('affected').textContent=a.lastAffected.toLocaleString('ko-KR');$('scale').textContent=a.renderer.scale.toFixed(2)+'×';
  $('undo').disabled=!a.history.undoStack.length;$('redo').disabled=!a.history.redoStack.length;
  $('resolution').disabled=a.mesh.shape==='joined'||a.busy;$('resolution').value=String(a.mesh.level);$('shape-name').textContent=SHAPE_NAMES[a.mesh.shape]||'결합 메쉬';$('surface-text').textContent=a.scene.active.name+' · '+a.renderer.mode;$('mask-count').textContent=a.mesh.maskedCount.toLocaleString('ko-KR')+'점';$('mask-clear').disabled=!a.mesh.maskedCount;
}

export function sceneUI(a){
  const list=$('object-list'),active=a.scene.active;list.replaceChildren();
  for(const [i,o] of a.scene.objects.entries()){const b=document.createElement('button');b.classList.toggle('active',o===active);b.setAttribute('aria-pressed',String(o===active));b.textContent=(i+1)+'. '+o.name;const small=document.createElement('small');small.textContent=o.mesh.count.toLocaleString('ko-KR')+'점';b.append(small);b.addEventListener('click',()=>{a.input.finish();a.select(o);});list.append(b);}
  $('object-count').textContent=a.scene.objects.length+'개';$('remove-object').disabled=a.scene.objects.length<=1;$('join-objects').disabled=a.scene.objects.length<=1;$('reset').disabled=a.scene.objects.length>=12;
  for(const key of ['position','rotation'])for(let k=0;k<3;k++)$(key+'-'+k).value=Number(active[key][k].toFixed(3));
  $('object-scale').value=Number(active.scale.toFixed(3));
}
