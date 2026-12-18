export const $=id=>document.getElementById(id);
const names={clay:'돌출',dig:'함몰',grab:'당기기',smooth:'부드럽게',orbit:'회전'};
export function connectUI(a){
  for(const b of document.querySelectorAll('[data-mode]'))b.addEventListener('click',()=>{
    a.settings.mode=b.dataset.mode;
    for(const t of document.querySelectorAll('[data-mode]')){t.classList.toggle('active',t===b);t.setAttribute('aria-pressed',String(t===b));}
    $('mode-text').textContent=$('brush-label').textContent=names[a.settings.mode];a.showCursor(null);
  });
  for(const b of document.querySelectorAll('[data-view]'))b.addEventListener('click',()=>{a.camera.preset(b.dataset.view);a.prepareCamera();a.showCursor(null);a.request();});
  const sliders=[['radius','radius-value',v=>v.toFixed(2)],['strength','strength-value',v=>Math.round(v*100)+'%']];
  for(const [id,out,format] of sliders)$(id).addEventListener('input',()=>{const v=Number($(id).value);a.settings[id]=v;$(out).textContent=format(v);});
  $('front-only').addEventListener('change',()=>a.settings.frontOnly=$('front-only').checked);
  $('wire').addEventListener('change',()=>{a.renderer.wire=$('wire').checked;a.request();});
  for(const b of document.querySelectorAll('[data-color]'))b.addEventListener('click',()=>{a.renderer.color=b.dataset.color.split(',').map(Number);for(const s of document.querySelectorAll('[data-color]'))s.classList.toggle('selected',s===b);a.request();});
  $('quality').addEventListener('change',()=>{const q=$('quality').value;a.adaptive=q==='auto';a.renderer.scale=a.adaptive?Math.min(1.6,devicePixelRatio||1):Number(q);a.prepareCamera();a.request();});
  $('resolution').addEventListener('change',async()=>{
    const level=Number($('resolution').value);
    if(level<a.mesh.level&&!confirm('해상도를 낮추면 세밀한 조각이 일부 줄어들 수 있습니다. 계속할까요?')){$('resolution').value=String(a.mesh.level);return;}
    await a.changeResolution(level);
  });
  $('reset').addEventListener('click',()=>{if(confirm('현재 조각을 새 구체로 바꿀까요? 필요하면 먼저 프로젝트를 내보내세요.'))a.reset();});
  $('undo').addEventListener('click',()=>a.undo());$('redo').addEventListener('click',()=>a.redo());$('save').addEventListener('click',()=>a.save(true));
  const d=$('export-dialog');
  $('export').addEventListener('click',()=>d.showModal());$('close-export').addEventListener('click',()=>d.close());
  $('project-export').addEventListener('click',()=>{a.exportProject();d.close();});$('obj-export').addEventListener('click',()=>{a.exportOBJ();d.close();});
  $('project-import').addEventListener('click',()=>$('file-input').click());
  $('file-input').addEventListener('change',async e=>{const f=e.target.files[0];if(f&&confirm('현재 조각 대신 프로젝트를 열까요?')){d.close();await a.importProject(f);}e.target.value='';});
  window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey)a.redo();else a.undo();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();a.save(true);}});
}
export function stats(a){
  $('vertices').textContent=a.mesh.count.toLocaleString('ko-KR');$('triangles').textContent=(a.mesh.indices.length/3).toLocaleString('ko-KR');
  $('fps').textContent=a.metrics.fps===null?'대기 / 측정 중':a.metrics.fps+' fps';
  $('cpu').textContent=a.metrics.samples>0?a.metrics.cpu.toFixed(1)+' ms':'—';
  $('affected').textContent=a.lastAffected.toLocaleString('ko-KR');$('scale').textContent=a.renderer.scale.toFixed(2)+'×';
  $('undo').disabled=!a.history.undoStack.length;$('redo').disabled=!a.history.redoStack.length;
  $('resolution').value=String(a.mesh.level);$('surface-text').textContent='Sphere · '+a.renderer.mode;
}
