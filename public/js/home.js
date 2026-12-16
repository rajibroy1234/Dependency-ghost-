(()=>{
 const $=selector=>document.querySelector(selector),form=$('#register-form'),error=$('#register-error'),result=$('#register-result'),submit=form.querySelector('[type="submit"]');
 form.addEventListener('submit',async event=>{
  event.preventDefault();error.textContent='';result.replaceChildren();
  const name=$('#shop-name').value.trim(),pin=$('#shop-pin').value,confirmPin=$('#shop-pin-confirm').value;
  if(pin!==confirmPin){error.textContent='The PINs do not match. Please check both entries.';$('#shop-pin-confirm').focus();return;}
  submit.disabled=true;submit.textContent='Creating your counter…';
  try{
   const response=await fetch('/api/shop/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,pin})});
   const data=await response.json();if(!response.ok)throw Error(data.error||'Registration failed. Please try again.');
   localStorage.setItem('printdrop-last-shop-id',data.shopId);const done=document.createElement('strong');done.textContent=`${data.name} is ready.`;result.append(done);const shopIdNote=document.createElement('span');shopIdNote.className='register-result-copy';shopIdNote.textContent=`Your Shop ID: ${data.shopId}. You can sign in later with this ID or your exact shop name and PIN.`;result.append(document.createElement('br'),shopIdNote);
   const details=document.createElement('span');details.className='register-result-copy';details.textContent='Keep this customer link to share with your customers: ';result.append(document.createElement('br'),details);
   const customer=document.createElement('a');customer.href=data.customerUrl;customer.textContent=data.customerUrl;result.append(customer);
   const actions=document.createElement('div');actions.className='register-actions';const copy=document.createElement('button');copy.type='button';copy.className='button outline';copy.textContent='Copy customer link';copy.onclick=async()=>{try{await navigator.clipboard.writeText(data.customerUrl);copy.textContent='Link copied'}catch{copy.textContent='Copy unavailable'}};
   const dashboard=document.createElement('a');dashboard.className='button primary';dashboard.href=data.adminUrl;dashboard.textContent='Open my dashboard →';actions.append(copy,dashboard);result.append(actions);
   form.reset();
  }catch(exception){error.textContent=exception.message;}
  finally{submit.disabled=false;submit.innerHTML='Create shop counter <span>→</span>';}
 });
})();
