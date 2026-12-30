(() => {
  const card=document.getElementById('dashboard-money-jar');if(!card)return;
  const balance=document.getElementById('money-jar-balance'),membersRoot=document.getElementById('money-jar-members'),liquid=document.getElementById('money-jar-liquid'),jar=document.getElementById('money-jar-art'),status=document.getElementById('money-jar-status'),modal=document.getElementById('money-jar-overlay'),modalStatus=document.getElementById('money-jar-modal-status');
  const amountGroup=document.getElementById('money-jar-amount'),digitInputs=[...card.querySelectorAll('[data-money-jar-digit]')],form=document.getElementById('money-jar-contribute-form'),mainButton=document.getElementById('money-jar-contribute-button');
  const generator=document.getElementById('money-jar-generator'),verifier=document.getElementById('money-jar-verifier'),generatorForm=document.getElementById('money-jar-generate-form'),generatorAmount=document.getElementById('money-jar-generator-amount'),generateButton=document.getElementById('money-jar-generate');
  const qrPanel=document.getElementById('money-jar-qr-panel'),qrImage=document.getElementById('money-jar-qr'),qrAmount=document.getElementById('money-jar-qr-amount'),qrExpiry=document.getElementById('money-jar-qr-expiry'),copy=document.getElementById('money-jar-copy-code');
  const camera=document.getElementById('money-jar-camera'),cameraStart=document.getElementById('money-jar-camera-start'),cameraStop=document.getElementById('money-jar-camera-stop'),codeForm=document.getElementById('money-jar-code-form'),codeInput=document.getElementById('money-jar-code'),review=document.getElementById('money-jar-review'),preview=document.getElementById('money-jar-preview'),previewAmount=document.getElementById('money-jar-preview-amount'),previewGenerator=document.getElementById('money-jar-preview-generator'),confirm=document.getElementById('money-jar-confirm');
  let role='',pendingToken='',manualCode='',qrUrl='',stream=null,barcodeDetector=null,jsQR=null,decoderPromise=null,scanTimer=null,scanBusy=false;
  const scanCanvas=document.createElement('canvas'),scanContext=scanCanvas.getContext('2d',{willReadFrequently:true});
  let expiresAt=0,lastBalance=0,hasLoadedSummary=false,refreshing=false,expiryTimer=null,jarAnimationTimer=null;
  const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(cents||0)/100);
  function parseAmount(value){const text=String(value||'').trim();if(!/^\d{1,3}$/.test(text))return null;const n=Number(text);return Number.isInteger(n)&&n>=1&&n<=999?n*100:null;}
  function readAmount(){return digitInputs.map(input=>input.value).join('');}
  function message(text,state='info',inModal=false){const el=inModal?modalStatus:status;el.textContent=text;el.dataset.state=state;}
  digitInputs.forEach((input,index)=>{
    input.addEventListener('input',()=>{
      input.value=String(input.value||'').replace(/\D/g,'').slice(-1);
      if(input.value&&index<digitInputs.length-1)digitInputs[index+1].focus();
    });
    input.addEventListener('keydown',event=>{
      if(event.key==='Backspace'&&!input.value&&index>0){event.preventDefault();digitInputs[index-1].focus();}
      else if(event.key==='ArrowLeft'&&index>0){event.preventDefault();digitInputs[index-1].focus();}
      else if(event.key==='ArrowRight'&&index<digitInputs.length-1){event.preventDefault();digitInputs[index+1].focus();}
    });
  });
  amountGroup.addEventListener('paste',event=>{
    const pasted=String(event.clipboardData?.getData('text')||'').replace(/\D/g,'').slice(0,3);
    if(!pasted)return;
    event.preventDefault();
    digitInputs.forEach((input,index)=>{input.value=pasted[index]||'';});
    digitInputs[Math.min(pasted.length,digitInputs.length-1)].focus();
  });
  async function post(path,payload){const r=await fetch(path,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},cache:'no-store',credentials:'include',body:JSON.stringify(payload)});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'MONEY_JAR_REQUEST_FAILED');return d;}
  function renderMembers(list){membersRoot.replaceChildren();const profiles=Array.isArray(list)?list.slice(0,4):[];for(let i=0;i<4;i++){const m=profiles[i]||null,row=document.createElement('div'),amountEl=document.createElement('span'),avatar=document.createElement('span');row.className='money-jar-member'+(m?'':' money-jar-member-empty');amountEl.className='money-jar-member-amount';amountEl.textContent=money(m?.amountCents||0);avatar.className='money-jar-member-avatar';avatar.title=m?.displayName||'Member';if(m?.avatarUrl){const img=document.createElement('img');img.src=m.avatarUrl;img.alt=m.displayName||'Member';img.loading='lazy';img.referrerPolicy='no-referrer';avatar.append(img);}else avatar.textContent=String(m?.displayName||'M').slice(0,1).toUpperCase();row.append(amountEl,avatar);membersRoot.append(row);}}
  function setJarFill(cents,animate=false,contributionCents=0){
    const parsedTotal=Number(cents||0),total=Number.isFinite(parsedTotal)?Math.max(0,parsedTotal):0;
    const height=total>0?Math.min(242,242*total/(total+25000)):0;
    liquid.style.transform='translateY('+(324-height).toFixed(2)+'px)';
    if(!animate)return;
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches){
      if(jarAnimationTimer!==null){window.clearTimeout(jarAnimationTimer);jarAnimationTimer=null;}
      jar.classList.remove('is-contributing');
      return;
    }
    if(jarAnimationTimer!==null)window.clearTimeout(jarAnimationTimer);
    const amount=Math.max(0,Number(contributionCents)||0);
    jar.style.setProperty('--jar-impact-duration',(1.02+Math.min(1,amount/99900)*.2).toFixed(2)+'s');
    jar.classList.remove('is-contributing');
    void jar.getBoundingClientRect().width;
    jar.classList.add('is-contributing');
    jarAnimationTimer=window.setTimeout(()=>{
      jar.classList.remove('is-contributing');
      jarAnimationTimer=null;
    },1350);
  }
  function configureNameReveal(button){
    const initial=String(button.dataset.jarNameInitial||'').toUpperCase(),tail=button.querySelector('.money-jar-title-tail');
    let firstName=initial,hovered=false,pinned=false,dismissedWhileHovered=false,timer=null,generation=0;
    function stopTyping(){if(timer!==null){window.clearTimeout(timer);timer=null;}generation+=1;}
    function collapse(){stopTyping();button.setAttribute('aria-expanded','false');tail.textContent='';tail.style.maxWidth='0';}
    function expand(){
      stopTyping();button.setAttribute('aria-expanded','true');
      const rest=firstName.slice(1);tail.textContent='';tail.style.maxWidth=Math.max(.1,rest.length*.72)+'em';
      const currentGeneration=generation;let index=0;
      const typeNext=()=>{if(currentGeneration!==generation||button.getAttribute('aria-expanded')!=='true')return;if(index<rest.length){tail.textContent+=rest[index++];timer=window.setTimeout(typeNext,75);}else timer=null;};
      typeNext();
    }
    button._setJarFirstName=value=>{
      const name=String(value||'').trim();firstName=name&&name[0].toUpperCase()===initial?name:initial;
      button.setAttribute('aria-label',firstName===initial?'Name unavailable':'Reveal '+firstName);
      if(button.getAttribute('aria-expanded')==='true')expand();
    };
    button.addEventListener('pointerenter',event=>{if(event.pointerType==='touch')return;hovered=true;if(!dismissedWhileHovered)expand();});
    button.addEventListener('pointerleave',()=>{hovered=false;dismissedWhileHovered=false;if(!pinned)collapse();});
    button.addEventListener('focus',()=>expand());
    button.addEventListener('blur',()=>{if(!pinned&&!hovered)collapse();});
    button.addEventListener('click',()=>{if(pinned){pinned=false;dismissedWhileHovered=hovered;collapse();}else{pinned=true;dismissedWhileHovered=false;expand();}});
    return button;
  }
  const titleNameButtons=[...card.querySelectorAll('[data-jar-name-initial]')].map(configureNameReveal);
  function renderJarNames(profiles){
    const members=Array.isArray(profiles)?profiles:[];
    for(const button of titleNameButtons){
      const initial=String(button.dataset.jarNameInitial||'').toUpperCase();
      const member=members.find(item=>String(item.initial||item.firstName?.slice(0,1)||'').toUpperCase()===initial);
      button._setJarFirstName?.(member?.firstName||initial);
    }
  }
  function renderSummary(s,animate=false,contributionCents=0){const total=Number(s.balanceCents||0);balance.textContent=money(total);renderMembers(s.members);renderJarNames(s.members);setJarFill(total,animate,contributionCents);lastBalance=total;}
  function openOverlay(){modal.hidden=false;modal.setAttribute('aria-hidden','false');document.documentElement.classList.add('money-jar-overlay-open');document.body.classList.add('money-jar-overlay-open');modal.querySelector('.money-jar-modal-close')?.focus();}
  function closeOverlay(){stopCamera();modal.hidden=true;modal.setAttribute('aria-hidden','true');document.documentElement.classList.remove('money-jar-overlay-open');document.body.classList.remove('money-jar-overlay-open');}
  modal.querySelectorAll('[data-money-jar-close]').forEach(el=>el.addEventListener('click',closeOverlay));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.hidden)closeOverlay();});
  async function refresh(){if(refreshing)return;refreshing=true;try{const r=await fetch('/api/money-jar',{headers:{Accept:'application/json'},cache:'no-store',credentials:'include'}),d=await r.json().catch(()=>({}));if(!r.ok||!d.ok){if(r.status!==401&&r.status!==403)message('Money Jar unavailable.','error');return;}role=d.role;generator.hidden=role!=='qr-generator';verifier.hidden=role!=='contributor';mainButton.textContent=role==='qr-generator'?'Generate QR':'Contribute';card.hidden=false;const nextBalance=Number(d.summary?.balanceCents||0),delta=hasLoadedSummary?Math.max(0,nextBalance-lastBalance):0;renderSummary(d.summary||{},delta>0,delta);hasLoadedSummary=true;}finally{refreshing=false;}}
  async function createQr(cents,button){button.disabled=true;try{const d=await post('/api/money-jar/qr',{amount:String(cents/100)});manualCode=d.manualCode;expiresAt=Number(d.expiresAtMs);qrAmount.textContent=money(d.amountCents);if(qrUrl)URL.revokeObjectURL(qrUrl);qrUrl=URL.createObjectURL(new Blob([d.qrSvg],{type:'image/svg+xml'}));qrImage.src=qrUrl;qrPanel.hidden=false;message('QR code ready.','success',true);updateExpiry();}catch(e){message(e.message==='QR_RENDERER_UNAVAILABLE'?'QR generation unavailable.':'Could not generate QR code.','error',true);}finally{button.disabled=false;}}
  form.addEventListener('submit',async e=>{e.preventDefault();const cents=parseAmount(readAmount());if(cents===null){message('Enter an amount','error');digitInputs[0]?.focus();return;}openOverlay();qrPanel.hidden=true;preview.hidden=true;pendingToken='';if(role==='qr-generator'){generatorAmount.value=String(cents/100);await createQr(cents,generateButton);}else if(role==='contributor'){modal.dataset.expectedAmountCents=String(cents);codeInput.value='';message('Scan or enter the verification code.','info',true);stopCamera();}});
  generatorForm.addEventListener('submit',async e=>{e.preventDefault();if(role!=='qr-generator')return;const cents=parseAmount(generatorAmount.value);if(cents===null){message('Enter an amount','error',true);return;}await createQr(cents,generateButton);});
  function updateExpiry(){if(!expiresAt||qrPanel.hidden)return;if(expiryTimer)clearTimeout(expiryTimer);const remaining=Math.max(0,Math.ceil((expiresAt-Date.now())/1000));if(!remaining){qrExpiry.textContent='Expired';qrImage.style.opacity='.3';return;}qrImage.style.opacity='1';qrExpiry.textContent='Expires in '+Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');expiryTimer=setTimeout(updateExpiry,1000);}
  copy.addEventListener('click',async()=>{if(!manualCode)return;try{await navigator.clipboard.writeText(manualCode);message('Code copied.','success',true);}catch{message('Unable to copy code.','error',true);}});
  async function loadDecoder(){if(typeof window.jsQR==='function')return window.jsQR;if(decoderPromise)return decoderPromise;decoderPromise=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';s.async=true;s.crossOrigin='anonymous';s.onload=()=>typeof window.jsQR==='function'?resolve(window.jsQR):reject(Error('DECODER'));s.onerror=()=>reject(Error('DECODER'));document.head.append(s);}).catch(e=>{decoderPromise=null;throw e;});return decoderPromise;}
  cameraStart.addEventListener('click',async()=>{if(role!=='contributor')return;try{barcodeDetector=null;if('BarcodeDetector'in window){try{barcodeDetector=new BarcodeDetector({formats:['qr_code']});}catch{barcodeDetector=null;}}if(!barcodeDetector)jsQR=await loadDecoder();stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'}}});camera.srcObject=stream;camera.hidden=false;cameraStart.hidden=true;cameraStop.hidden=false;await camera.play();scanTimer=setInterval(scanFrame,250);message('Camera active.','info',true);}catch{stopCamera();message('Camera unavailable. Enter the code manually.','error',true);}});
  async function verifyCode(raw){if(role!=='contributor')return;const token=String(raw||'').trim();if(!/^[A-Za-z0-9_-]{40,64}$/.test(token)){message('Invalid verification code.','error',true);return;}review.disabled=true;try{const d=await post('/api/money-jar/preview',{token}),cents=Number(d.preview.amountCents||0);if(cents!==Number(modal.dataset.expectedAmountCents||0)){pendingToken='';preview.hidden=true;message('QR amount does not match.','error',true);return;}pendingToken=token;previewAmount.textContent=money(cents);previewGenerator.textContent=d.preview.generatorDisplayName||d.preview.generatorUsername||'';preview.hidden=false;stopCamera();message('Amount verified.','success',true);}catch{pendingToken='';preview.hidden=true;message('Invalid or expired QR code.','error',true);}finally{review.disabled=false;}}
  codeForm.addEventListener('submit',e=>{e.preventDefault();void verifyCode(codeInput.value);});
  async function scanFrame(){if((!barcodeDetector&&!jsQR)||camera.readyState<HTMLMediaElement.HAVE_CURRENT_DATA||pendingToken||scanBusy)return;scanBusy=true;try{let decoded='';if(barcodeDetector){const rows=await barcodeDetector.detect(camera);decoded=rows?.[0]?.rawValue||'';}else if(scanContext){const w=camera.videoWidth,h=camera.videoHeight;if(w&&h){scanCanvas.width=w;scanCanvas.height=h;scanContext.drawImage(camera,0,0,w,h);const pix=scanContext.getImageData(0,0,w,h);decoded=jsQR(pix.data,w,h,{inversionAttempts:'attemptBoth'})?.data||'';}}if(decoded){stopCamera();codeInput.value=decoded;await verifyCode(decoded);}}catch{/* Wait for a clear frame. */}finally{scanBusy=false;}}
  function stopCamera(){if(scanTimer){clearInterval(scanTimer);scanTimer=null;}if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}camera.pause();camera.srcObject=null;camera.hidden=true;cameraStart.hidden=false;cameraStop.hidden=true;barcodeDetector=null;jsQR=null;}
  cameraStop.addEventListener('click',stopCamera);
  confirm.addEventListener('click',async()=>{if(!pendingToken||role!=='contributor')return;confirm.disabled=true;try{await post('/api/money-jar/approve',{token:pendingToken});pendingToken='';digitInputs.forEach(input=>{input.value='';});closeOverlay();await refresh();message('Contribution confirmed.','success');}catch{pendingToken='';message('Could not confirm contribution.','error',true);}finally{confirm.disabled=false;}});
  window.addEventListener('pagehide',()=>{stopCamera();if(qrUrl)URL.revokeObjectURL(qrUrl);if(expiryTimer)clearTimeout(expiryTimer);if(jarAnimationTimer!==null)clearTimeout(jarAnimationTimer);jarAnimationTimer=null;});
  void refresh().catch(()=>message('Money Jar unavailable.','error'));
  const timer=setInterval(()=>{if(!document.hidden)void refresh().catch(()=>{});},12000);window.addEventListener('focus',()=>void refresh().catch(()=>{}));document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh().catch(()=>{});});window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
})();