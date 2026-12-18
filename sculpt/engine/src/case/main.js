import SculptGL from 'SculptGL';
import {restoreProject,LocalProject} from './project';
import {connect} from './controls';

async function boot(){
  const startup=document.getElementById('startup'),status=document.getElementById('project-status');
  try{
    const app=new SculptGL();app.start();
    if(!app._gl){document.getElementById('quick-tools').hidden=true;return;}
    // Restore before enabling editing or writing new data. Previous local database is read-only.
    let restoreFailed=false;try{status.textContent=await restoreProject(app);}catch(e){restoreFailed=true;console.error('Project restore',e);status.textContent='복원 실패 · 기존 저장 파일은 그대로 유지';}
    const local=new LocalProject(app,status);if(restoreFailed)local.enabled=false;
    connect(app,local);
    startup.hidden=true;
    document.getElementById('case-chrome').hidden=false;
    // The browser-only test harness can inspect state without changing normal user behavior.
    if(location.search.includes('test=1')&&['localhost','127.0.0.1'].includes(location.hostname))window.caseTest={app,local};
    if(navigator.serviceWorker)navigator.serviceWorker.register('sw.js?v=6',{scope:'./',updateViaCache:'none'}).catch(e=>console.warn('오프라인 캐시',e));
  }catch(e){console.error(e);startup.textContent='시작 오류: '+e.message;startup.hidden=false;}
}
window.addEventListener('DOMContentLoaded',boot,{once:true});
