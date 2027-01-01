(()=> {
 const token=sessionStorage.getItem('cmp_session');
 const nav=document.querySelector('.side');
 if(!nav||!token)return;
 const apiBase=window.APP_CONFIG?.API_BASE_URL;
 if(!apiBase)return;

 fetch(apiBase+'/api/me',{headers:{Authorization:'Bearer '+token}})
  .then(r=>r.ok?r.json():null)
  .then(data=>{
   if(!data)return;
   const user=data.user||{};
   const perms=data.permissions||[];
   const main=user.role==='MAIN_ADMIN';
   const can=(key)=>perms.some(p=>p.module_key===key&&(p.can_view||p.can_create||p.can_edit||p.can_delete));
   const canView=(key)=>perms.some(p=>p.module_key===key&&p.can_view);
   const canEdit=(key)=>perms.some(p=>p.module_key===key&&p.can_edit);
   const canUse=(key)=>perms.some(p=>p.module_key===key&&(p.can_view||p.can_create));
   const anyContent=['songs','quotes','verses','quizzes','tests','events','notifications','finance','groups','reports','media','prayer_requests'].some(canUse);
   const access={
    'dashboard.html':main,
    'churches.html':main,
    'admins.html':main,
    'members.html':main||canUse('members'),
    'attendance.html':main||canUse('attendance'),
    'modules.html':main||anyContent,
    'approvals.html':main||(canView('members')&&canEdit('members')),
    'quiz-builder.html':main||canUse('quizzes'),
    'bible-import.html':main,
    'donations.html':main
   };

   const extra=nav.querySelector('#navlinks');
   if(extra){
    const items=[
     ['quiz-builder.html','?','Multi-question quizzes'],
     ['bible-import.html','✝','Bible translation import'],
     ['donations.html','₹','UPI donations']
    ];
    for(const [file,icon,label] of items){
     let link=nav.querySelector('[data-nav="'+file+'"]');
     if(!link){
      link=document.createElement('a');
      link.href=file;
      link.dataset.nav=file;
      const marker=document.createElement('span');
      marker.className='nav-icon';
      marker.textContent=icon;
      link.append(marker,document.createTextNode(label));
      extra.append(link);
     }
     link.hidden=!access[file];
    }
   }

   const links=[...nav.querySelectorAll('[data-nav]')];
   const path=(location.pathname.split('/').pop()||'dashboard.html').toLowerCase();
   links.forEach(a=>{
    const key=a.dataset.nav;
    if(key in access)a.hidden=!access[key];
    if(a.dataset.nav===path)a.classList.add('active');
   });

   const top=document.querySelector('.main>header,.main>.topbar');
   if(top&&!top.querySelector('.shell-identity')){
    const name=document.createElement('span');
    name.className='shell-identity';
    name.textContent=user.name||user.email||'Signed in';
    name.style.cssText='margin-left:auto;margin-right:16px;color:#758096;font-size:12px;font-weight:650';
    const signout=top.querySelector('button');
    if(signout)top.insertBefore(name,signout);else top.append(name);
   }
  }).catch(error=>console.error('Admin navigation could not load permissions:',error));
})();
