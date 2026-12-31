(()=> {
 const token=sessionStorage.getItem('cmp_session');
 const nav=document.querySelector('.side');
 if(!nav||!token)return;
 const links=[...nav.querySelectorAll('[data-nav]')];
 const path=(location.pathname.split('/').pop()||'dashboard.html').toLowerCase();
 links.forEach(a=>{if(a.dataset.nav===path)a.classList.add('active')});
 const apiBase=window.APP_CONFIG?.API_BASE_URL;
 if(!apiBase)return;
 fetch(apiBase+'/api/me',{headers:{Authorization:'Bearer '+token}})
  .then(r=>r.ok?r.json():null)
  .then(data=>{
   if(!data)return;
   const user=data.user||{};
   const perms=data.permissions||[];
   const main=user.role==='MAIN_ADMIN';
   const can=key=>perms.some(p=>p.module_key===key&&(p.can_view||p.can_create||p.can_edit));
   const anyContent=['songs','quotes','verses','quizzes','tests','events','notifications','finance','groups','reports'].some(can);
   const access={
    'churches.html':main,
    'admins.html':main,
    'members.html':main||can('members'),
    'attendance.html':main||can('attendance'),
    'modules.html':main||anyContent||['members','attendance'].some(can),
    'approvals.html':main
   };
   links.forEach(a=>{const key=a.dataset.nav;if(key in access)a.hidden=!access[key]});
   const top=document.querySelector('.main>header,.main>.topbar');
   if(top&&!top.querySelector('.shell-identity')){
    const name=document.createElement('span');name.className='shell-identity';name.textContent=user.name||user.email||'Signed in';
    name.style.cssText='margin-left:auto;margin-right:16px;color:#758096;font-size:12px;font-weight:650';
    const signout=top.querySelector('button');if(signout)top.insertBefore(name,signout);else top.append(name);
   }
  }).catch(()=>{});
})();
