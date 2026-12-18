import Enums from 'misc/Enums';
import ShaderBase from 'render/shaders/ShaderBase';
import GuiTools from 'gui/GuiSculptingTools';
import {importLegacy} from './project';
const el=id=>document.getElementById(id);
const tools=Enums.Tools;
export function connect(app,local){
  const gui=app.getGui(), sculpt=gui._ctrlSculpting, scene=gui._ctrlScene, state=gui._ctrlStates;
  const toolbar=el('quick-tools'), picker=el('objects'), size=el('brush-size'), strength=el('brush-strength'), axis=el('axis');
  let ids='',lastTool=-1;
  const sync=()=>{
    const mesh=app.getMesh(), all=app.getMeshes(), manager=app.getSculptManager(), id=manager.getToolIndex(), tool=manager.getCurrentTool();
    if(id!==lastTool){for(const b of toolbar.querySelectorAll('[data-tool]'))b.classList.toggle('active',Number(b.dataset.tool)===id);lastTool=id;}
    const list=all.map(m=>m.getID()).join(',');
    if(ids!==list){ids=list;picker.replaceChildren();all.forEach((m,i)=>{const o=document.createElement('option');o.value=m.getID();o.textContent='오브젝트 '+(i+1)+' · '+m.getNbVertices().toLocaleString()+'점';picker.append(o);});}
    if(mesh){picker.value=mesh.getID();const n=mesh.getSymmetryNormal();axis.value=!manager.getSymmetry()?'off':Math.abs(n[0])>.5?'x':Math.abs(n[1])>.5?'y':'z';}
    else{picker.selectedIndex=-1;axis.value='off';}
    el('guide').checked=ShaderBase.showSymmetryLine;
    size.disabled=!tool._radius;strength.disabled=tool._intensity===undefined;if(document.activeElement!==size)size.value=tool._radius||50;if(document.activeElement!==strength)strength.value=tool._intensity??.5;el('negative').classList.toggle('active',!!tool._negative);
    const info=all.reduce((n,m)=>n+m.getNbVertices(),0).toLocaleString()+' 정점 · '+all.length+'개';if(el('vertex-info').textContent!==info)el('vertex-info').textContent=info;
    el('undo').disabled=app.getStateManager()._curUndoIndex<0;
    el('redo').disabled=!app.getStateManager()._redos.length;
  };
  // Update on actual render/selection, not a permanent animation loop.
  const original=gui.updateMesh.bind(gui);gui.updateMesh=()=>{original();sync();};
  const render=app.applyRender.bind(app);app.applyRender=(...args)=>{render(...args);sync();};
  toolbar.addEventListener('click',e=>{const b=e.target.closest('[data-tool]');if(!b)return;app._focusGui=false;sculpt._ctrlSculpt.setValue(Number(b.dataset.tool));sync();app.render();});
  size.addEventListener('input',()=>{const ctrl=GuiTools.tools[app.getSculptManager().getToolIndex()]?._ctrlRadius;if(ctrl)ctrl.setValue(Number(size.value));});
  strength.addEventListener('input',()=>{const ctrl=GuiTools.tools[app.getSculptManager().getToolIndex()]?._ctrlIntensity;if(ctrl)ctrl.setValue(Number(strength.value)*100);});
  el('negative').addEventListener('click',()=>{const t=GuiTools.tools[app.getSculptManager().getToolIndex()];if(t?.toggleNegative)t.toggleNegative();else{const b=app.getSculptManager().getTool(tools.BRUSH);b._negative=!b._negative;sculpt._ctrlSculpt.setValue(tools.BRUSH);}el('negative').classList.toggle('active',!!app.getSculptManager().getCurrentTool()._negative);});
  axis.addEventListener('change',()=>{const m=app.getMesh();if(!m)return;sculpt._ctrlSymmetry.setValue(axis.value!=='off');if(axis.value!=='off'){let n=m.getSymmetryNormal();n[0]=axis.value==='x'?1:0;n[1]=axis.value==='y'?1:0;n[2]=axis.value==='z'?1:0;m.setSymmetryOffset(0);}local.changed();app.render();});
  el('guide').addEventListener('change',()=>{scene.onShowSymmetryLine(el('guide').checked);local.changed();});
  picker.addEventListener('change',()=>{const m=app.getMeshes().find(m=>String(m.getID())===picker.value);if(m)app.setOrUnsetMesh(m,el('multi').checked);});
  el('select-all').addEventListener('click',()=>{const meshes=app.getMeshes();if(!meshes.length)return;app.setMesh(meshes[0]);for(let i=1;i<meshes.length;i++)app.setOrUnsetMesh(meshes[i],true);});
  el('add-shape').addEventListener('click',()=>{const before=app.getMeshes().length;const previous=app.getMesh();const pick=el('primitive').value;
    if(before>=12){local.status.textContent='장면 오브젝트는 최대 12개를 권장합니다';return;}
    const m=({sphere:()=>app.addSphere(),cube:()=>app.addCube(),cylinder:()=>app.addCylinder(),torus:()=>{app.addTorus();return app.getMesh();}})[pick]();
    if(m&&previous){const matrix=m.getMatrix(),old=previous.getMatrix();matrix[12]=old[12]+48;matrix[13]=old[13];matrix[14]=old[14];app.resetCameraMeshes();}
    local.changed();app.render();sync();
  });
  el('undo').onclick=()=>{state.onUndo();sync();};el('redo').onclick=()=>{state.onRedo();sync();};
  el('local-save').onclick=()=>{if(!local.enabled){if(!confirm('기존 저장을 복원하지 못했습니다. 현재 장면으로 새 저장할까요?'))return;local.enabled=true;}local.save();};el('sgl-save').onclick=()=>gui._ctrlFiles.saveFileAsSGL();el('open-file').onclick=()=>el('fileopen').click();
  el('legacy-open').onclick=()=>el('legacy-file').click();
  el('legacy-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>15*1024*1024)throw Error('이전 파일 크기가 너무 큽니다');const p=JSON.parse(await file.text());importLegacy(app,p,false);local.changed();sync();}catch(err){local.status.textContent=err.message;}e.target.value='';};
  el('view-reset').onclick=()=>app.resetCameraMeshes();el('view-front').onclick=()=>gui._ctrlCamera.resetFront();el('view-side').onclick=()=>gui._ctrlCamera.resetLeft();
  el('panel-toggle').onclick=()=>{const main=gui._guiMain;const hide=main.rightSidebar.domSidebar.hidden;main.rightSidebar.domSidebar.hidden=!hide;main.rightSidebar.domResize.hidden=!hide;main._onWindowResize();el('panel-toggle').textContent=hide?'패널 숨김':'편집 패널';};
  // Yagui uses mouse hover for its menus; add explicit click/tap for iOS.
  const menus=gui._topbar.domUl.querySelectorAll(':scope > li');
  for(const li of menus){li.removeAttribute('onclick');li.addEventListener('click',e=>{if(e.target!==li)return;const was=li.classList.contains('case-open');for(const t of menus)t.classList.remove('case-open');if(!was)li.classList.add('case-open');});}
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.gui-topbar'))for(const li of menus)li.classList.remove('case-open');});
  if(innerWidth<680){gui._guiMain.rightSidebar.domSidebar.hidden=true;gui._guiMain.rightSidebar.domResize.hidden=true;gui._guiMain._onWindowResize();el('panel-toggle').textContent='편집 패널';}
  document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();local.save();}});
  sync();
}
