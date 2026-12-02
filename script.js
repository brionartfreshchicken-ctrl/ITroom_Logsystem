(function(){
  var KEY='it-room-logbook-v1', logs=[], memOnly=false;
  function load(){try{var r=localStorage.getItem(KEY);logs=r?JSON.parse(r):[]}catch(e){logs=[];memOnly=true}}
  function save(){try{localStorage.setItem(KEY,JSON.stringify(logs))}catch(e){memOnly=true;render()}}
  var $=function(i){return document.getElementById(i)};
  var cv=$('sig'),cx=cv.getContext('2d'),drawing=false,signed=false;

  function sizeCanvas(){
    var r=cv.getBoundingClientRect(),d=window.devicePixelRatio||1;
    cv.width=r.width*d;cv.height=r.height*d;cx.scale(d,d);
    cx.lineWidth=2;cx.lineCap='round';cx.strokeStyle='#14212e';signed=false;
  }
  function pt(e){var r=cv.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]}
  cv.addEventListener('pointerdown',function(e){drawing=true;cv.setPointerCapture(e.pointerId);var p=pt(e);cx.beginPath();cx.moveTo(p[0],p[1])});
  cv.addEventListener('pointermove',function(e){if(!drawing)return;var p=pt(e);cx.lineTo(p[0],p[1]);cx.stroke();signed=true});
  ['pointerup','pointercancel'].forEach(function(n){cv.addEventListener(n,function(){drawing=false})});
  $('clr').onclick=function(){cx.clearRect(0,0,cv.width,cv.height);signed=false};

  function pad(n){return String(n).padStart(2,'0')}
  function fmtT(ts){var d=new Date(ts);return d.toLocaleDateString(undefined,{month:'short',day:'numeric'})+', '+d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}
  function dur(a,b){var m=Math.max(0,Math.round((b-a)/60000)),h=Math.floor(m/60);return h?h+' h '+(m%60)+' min':m+' min'}
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function visible(l){return !l.tout||Date.now()-l.tin<864e5}
  function sameDay(ts){var a=new Date(ts),b=new Date();return a.toDateString()===b.toDateString()}

  $('form').addEventListener('submit',function(e){
    e.preventDefault();
    var n=$('name').value.trim(),d=$('dept').value,p=$('purpose').value.trim(),er=$('err');
    if(!n){er.textContent='Enter your full name.';$('name').focus();return}
    if(!d){er.textContent='Choose your department.';$('dept').focus();return}
    if(d==='Other'){d=$('deptOther').value.trim();if(!d){er.textContent='Type your department.';$('deptOther').focus();return}}
    if(!p){er.textContent='Enter the purpose of your visit.';$('purpose').focus();return}
    er.textContent='';
    logs.unshift({id:Date.now(),name:n,dept:d,purpose:p,tin:Date.now(),tout:null,sig:signed?cv.toDataURL('image/png'):''});
    save();render();
    $('form').reset();$('deptOther').hidden=true;cx.clearRect(0,0,cv.width,cv.height);signed=false;
  });

  $('rows').addEventListener('click',function(e){
    var b=e.target.closest('[data-out]');if(!b)return;
    var id=+b.getAttribute('data-out');
    logs.forEach(function(l){if(l.id===id&&!l.tout)l.tout=Date.now()});
    save();render();
  });

  $('dept').addEventListener('change',function(){var o=this.value==='Other';$('deptOther').hidden=!o;if(o)$('deptOther').focus()});
  ['q','flt'].forEach(function(i){$(i).addEventListener('input',render)});
  $('print').onclick=function(){window.print()};

  function render(){
    var q=$('q').value.trim().toLowerCase(),f=$('flt').value;
    var list=logs.filter(function(l){
      if(!visible(l))return false;
      if(f==='today'&&!sameDay(l.tin))return false;
      if(f==='inside'&&l.tout)return false;
      return !q||(l.name+' '+l.dept+' '+l.purpose).toLowerCase().indexOf(q)>-1;
    });
    $('nIn').textContent=logs.filter(function(l){return !l.tout}).length;
    $('nToday').textContent=logs.filter(function(l){return sameDay(l.tin)}).length;
    $('rows').innerHTML=list.length?list.map(function(l){
      return '<tr><td><b>'+esc(l.name)+'</b></td><td>'+esc(l.dept)+'</td><td>'+esc(l.purpose)+'</td><td>'+fmtT(l.tin)+'</td><td>'+
        (l.tout?fmtT(l.tout)+'<div class="muted">'+dur(l.tin,l.tout)+'</div>':'<button class="sm" data-out="'+l.id+'">Sign out</button>')+
        '</td><td>'+(l.sig?'<img alt="Signature of '+esc(l.name)+'" src="'+l.sig+'">':'<span class="muted">None</span>')+'</td><td><span class="pill '+(l.tout?'out':'in')+'">'+(l.tout?'Left':'Inside')+'</span></td></tr>';
    }).join(''):'<tr><td colspan="7" class="empty">No entries yet. Sign in using the form to add the first record.</td></tr>';
    $('note').textContent=memOnly?'Storage is unavailable in this browser. Records will be lost when you close the page.':'Entries leave this list 24 hours after time in and stay in the admin history. Records are saved in this browser only.';
  }

  /* ---- Admin: basic login / sign up + date-filtered CSV report ---- */
  var AKEY='it-room-admins-v1',SKEY='it-room-admin-session',admins=[],cur=null,mode='login',dl=null;
  try{admins=JSON.parse(localStorage.getItem(AKEY)||'[]')}catch(e){admins=[]}
  try{cur=sessionStorage.getItem(SKEY)}catch(e){}
  if(window.claude&&claude.use){claude.use('downloads').then(function(d){dl=d},function(){})}
  function norm(s){return s.trim().toLowerCase()}
  function saveA(){try{localStorage.setItem(AKEY,JSON.stringify(admins))}catch(e){}}
  function hx(pw,salt){
    var s=salt+':'+pw;
    if(!(window.crypto&&crypto.subtle))return Promise.resolve(btoa(unescape(encodeURIComponent(s))));
    return crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)).then(function(b){
      return Array.prototype.map.call(new Uint8Array(b),function(x){return pad(x.toString(16))}).join('');
    });
  }
  function view(v){
    $('logView').hidden=v!=='log';$('admin').hidden=v==='log';
    $('authBox').hidden=v!=='auth';$('panelBox').hidden=v!=='panel';
    if(v==='panel'){$('whoami').textContent='Signed in as '+cur+'.';dash();count()}
  }
  function setMode(m){
    mode=m;$('tLogin').setAttribute('aria-pressed',m==='login');$('tSign').setAttribute('aria-pressed',m==='sign');
    $('cfWrap').hidden=m==='login';$('rcWrap').hidden=m==='login';$('forgot').hidden=m!=='login';$('asub').textContent=m==='sign'?'Create admin account':m==='reset'?'Reset password':'Log in';$('apL').textContent=m==='reset'?'New password':'Password';
    $('ap').setAttribute('autocomplete',m==='login'?'current-password':'new-password');$('aerr').textContent='';
  }
  function enter(n){cur=n;try{sessionStorage.setItem(SKEY,n)}catch(e){}$('authForm').reset();$('aerr').textContent='';view('panel')}
  function route(){view(location.hash==='#admin'?(cur?'panel':'auth'):'log')}
  window.addEventListener('hashchange',route);
  $('adminBtn').onclick=function(){location.hash='#admin';route()};
  Array.prototype.forEach.call(document.querySelectorAll('[data-back]'),function(b){b.onclick=function(){location.hash='';view('log')}});
  $('tLogin').onclick=function(){setMode('login')};
  $('tSign').onclick=function(){setMode('sign')};
  $('forgot').onclick=function(){setMode('reset')};
  $('lo').onclick=function(){cur=null;try{sessionStorage.removeItem(SKEY)}catch(e){}location.hash='';view('log')};
  $('authForm').addEventListener('submit',function(e){
    e.preventDefault();
    var u=$('au').value.trim(),p=$('ap').value,er=$('aerr'),key=u.toLowerCase();er.style.color='';
    if(!u||!p){er.textContent='Enter a username and password.';return}
    var acc=admins.filter(function(a){return a.u===key})[0];
    if(mode==='sign'){
      if(u.length<3){er.textContent='Use a username of at least 3 characters.';return}
      if(p.length<6){er.textContent='Use a password of at least 6 characters.';return}
      if(p!==$('ap2').value){er.textContent='Passwords do not match.';return}
      if(acc){er.textContent='That username is taken. Log in instead.';return}
      var salt=String(Date.now())+Math.random().toString(36).slice(2);
      var rw=norm($('ar').value);
      if(rw.length<3){er.textContent='Enter a recovery word of at least 3 characters.';return}
      Promise.all([hx(p,salt),hx(rw,salt)]).then(function(r){admins.push({u:key,name:u,salt:salt,h:r[0],r:r[1]});saveA();enter(u)});
    }else if(mode==='reset'){
      if(!acc){er.textContent='No admin account with that username.';return}
      if(!acc.r){er.textContent='This account has no recovery word, so it cannot be reset. Create a new account.';return}
      if(p.length<6){er.textContent='Use a password of at least 6 characters.';return}
      if(p!==$('ap2').value){er.textContent='Passwords do not match.';return}
      hx(norm($('ar').value),acc.salt).then(function(rh){
        if(rh!==acc.r){er.textContent='Recovery word is incorrect.';return}
        return hx(p,acc.salt).then(function(h){
          acc.h=h;saveA();$('ap').value='';$('ap2').value='';$('ar').value='';
          setMode('login');er.textContent='Password reset. Log in with your new password.';er.style.color='var(--in)';
        });
      });
    }else{
      if(!acc){er.textContent='No admin account with that username. Sign up first.';return}
      hx(p,acc.salt).then(function(h){if(h!==acc.h){er.textContent='Wrong password.';return}enter(acc.name)});
    }
  });
  function range(){
    function p(s,end){if(!s)return null;var a=s.split('-');return new Date(+a[0],a[1]-1,+a[2]+(end?1:0)).getTime()}
    return{a:p($('df').value),b:p($('dt').value,1)};
  }
  function nDl(){try{return +localStorage.getItem('it-room-dl-count')||0}catch(e){return 0}}
  function dash(){
    var now=new Date(),d0=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime(),m0=new Date(now.getFullYear(),now.getMonth(),1).getTime(),w0=d0-6*864e5;
    function c(t){return logs.filter(function(l){return l.tin>=t}).length}
    $('dTotal').textContent=logs.length;$('dToday').textContent=c(d0);$('dWeek').textContent=c(w0);$('dMonth').textContent=c(m0);
    $('dInside').textContent=logs.filter(function(l){return !l.tout}).length;$('dDl').textContent=nDl();
    var by={};logs.forEach(function(l){by[l.dept]=(by[l.dept]||0)+1});
    var k=Object.keys(by).sort(function(a,b){return by[b]-by[a]}),mx=k.length?by[k[0]]:1;
    $('dDept').innerHTML=k.length?k.map(function(n){return '<div class="dr"><span>'+esc(n)+'</span><i style="width:'+Math.round(by[n]/mx*100)+'%"></i><b>'+by[n]+'</b></div>'}).join(''):'<p class="muted">No visits recorded yet.</p>';
  }
  function bad(r){return r.a!==null&&r.b!==null&&r.a>=r.b}
  function pick(){
    var r=range();
    return logs.filter(function(l){return(r.a===null||l.tin>=r.a)&&(r.b===null||l.tin<r.b)}).sort(function(x,y){return x.tin-y.tin});
  }
  function count(){
    $('derr').textContent=bad(range())?'"From" must be on or before "To".':'';
    $('cnt').textContent=bad(range())?'':pick().length+' records in this range. Leave both dates empty for all history.';
  }
  $('df').addEventListener('input',count);$('dt').addEventListener('input',count);
  function saveFile(o){
    if(dl)return dl.save(o);
    return new Promise(function(res,rej){
      try{var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([o.data],{type:'text/csv;charset=utf-8'}));a.download=o.filename;document.body.appendChild(a);a.click();a.remove();res()}catch(e){rej(e)}
    });
  }
  function cell(v){v=String(v==null?'':v);if(/^[=+\-@\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'}
  function ts(t){var d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+pad(d.getHours())+':'+pad(d.getMinutes())}
  $('dl').onclick=function(){
    var er=$('derr');
    if(!cur){view('auth');return}
    if(bad(range())){count();return}
    var rows=pick();
    if(!rows.length){er.textContent='No records in this date range.';return}
    var out=[['Name','Department','Purpose of visit','Time in','Time out','Minutes inside','Status'].map(cell).join(',')];
    rows.forEach(function(l){
      out.push([l.name,l.dept,l.purpose,ts(l.tin),l.tout?ts(l.tout):'',l.tout?Math.round((l.tout-l.tin)/60000):'',l.tout?'Left':'Inside'].map(cell).join(','));
    });
    er.textContent='';
    saveFile({filename:'it-room-visitor-history_'+($('df').value||'start')+'_to_'+($('dt').value||'latest')+'.csv',data:'\ufeff'+out.join('\r\n')})
      .then(function(){try{localStorage.setItem('it-room-dl-count',String(nDl()+1))}catch(e){}dash();$('cnt').textContent='Report saved ('+rows.length+' records).'},
            function(err){if(!err||err.code!=='declined')er.textContent='Could not save the report. Try again.'});
  };

  /* ---- History retention: auto-delete old history ---- */
  var RKEY='it-room-retention-days',ret=0,pend=null;
  try{ret=+localStorage.getItem(RKEY)||0}catch(e){}
  function old(d){var c=Date.now()-d*864e5;return logs.filter(function(l){return l.tin<c}).length}
  function purge(){if(!ret)return;var c=Date.now()-ret*864e5,n=logs.length;logs=logs.filter(function(l){return l.tin>=c});if(logs.length!==n)save()}
  function retUI(){
    var s=$('ret'),pre=['0','30','90','180','365'];
    $('retNow').textContent=ret?'Visitor history older than '+ret+' days is deleted automatically.':'History is kept forever. Nothing is deleted automatically.';
    if(pre.indexOf(String(ret))>-1){s.value=String(ret);$('retC').hidden=true}else{s.value='custom';$('retC').hidden=false;$('retD').value=ret}
    pend=null;$('retSave').textContent='Save retention';
  }
  function retReset(){pend=null;$('retSave').textContent='Save retention';$('rerr').textContent=''}
  $('ret').addEventListener('change',function(){$('retC').hidden=this.value!=='custom';retReset()});
  $('retD').addEventListener('input',retReset);
  $('retSave').onclick=function(){
    var er=$('rerr'),v=$('ret').value,d;er.style.color='';
    if(v==='custom'){d=parseInt($('retD').value,10);if(!(d>=1&&d<=3650)){er.textContent='Enter a number of days from 1 to 3650.';return}}else d=+v;
    var n=d?old(d):0;
    if(n&&pend!==d){pend=d;er.textContent=n+' records older than '+d+' days will be permanently deleted.';$('retSave').textContent='Confirm and delete '+n+' records';return}
    ret=d;try{localStorage.setItem(RKEY,String(d))}catch(e){}
    purge();retUI();dash();count();render();
    er.textContent='Retention saved.';er.style.color='var(--in)';
  };

  load();purge();sizeCanvas();render();retUI();
  setInterval(function(){purge();render();if(cur&&!$('panelBox').hidden){dash();count()}},60000);
  if(cur)setMode('login');
  route();
  window.addEventListener('resize',function(){if(!signed)sizeCanvas()});
})();
