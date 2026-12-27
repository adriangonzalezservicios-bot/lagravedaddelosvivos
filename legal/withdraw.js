import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import { getFirestore, collection, addDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const form = document.getElementById('withdrawForm');
const submit = document.getElementById('submitWithdraw');
const result = document.getElementById('receipt');
function status(text, kind='') { result.textContent = text; result.dataset.kind=kind; }
let db;
try {
  let cfg;
  for (const path of ['/firebase-applet-config.json','/api/firebase-config']) {
    try {
      const r=await fetch(path,{cache:'no-store'});
      if(!r.ok) continue;
      const c=await r.json();
      if(c?.apiKey && c?.firestoreDatabaseId && c?.projectId) { cfg=c; break; }
    } catch {}
  }
  if(!cfg) throw Error('config');
  db=getFirestore(getApps().length?getApp():initializeApp(cfg),cfg.firestoreDatabaseId);
  submit.disabled=false;
} catch { status('No se pudo conectar en este momento. Usá el enlace de correo electrónico o WhatsApp indicado debajo.','error'); }
form.addEventListener('submit',async e=>{
  e.preventDefault();
  if (!db || submit.disabled || !form.reportValidity()) return;
  const data=new FormData(form), name=String(data.get('name')).trim(), email=String(data.get('email')).trim();
  if(!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || String(data.get('website')).trim()) {
    status('Revisá el nombre y el correo de contacto e intentá nuevamente.','error'); return;
  }
  submit.disabled=true;status('Registrando tu solicitud…');
  const code= 'GRV-REV-'+crypto.randomUUID().toUpperCase();
  const order=String(data.get('order')||'').trim().slice(0,120);
  const detail=String(data.get('detail')||'').trim().slice(0,1200);
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
  const day=[parts.year,parts.month,parts.day].join('-');
  try {
    await addDoc(collection(db,'contactMessages'),{
      name,email,subject:'ARREPENTIMIENTO '+code,
      message:'Solicitud de revocación de compra GRAVEDAD.\nCódigo: '+code+'\nPedido: '+(order||'No informado')+'\nDatos adicionales: '+(detail||'No informados'),
      status:'unread',day,createdAt:serverTimestamp()
    });
    form.reset();
    status('Solicitud registrada. Código: '+code+'\nGuardá esta constancia. Atención al Cliente gestionará tu solicitud.','ok');
  } catch {
    status('No pudimos confirmar el registro. Intentá otra vez o comunicate por correo electrónico o WhatsApp. No se ha confirmado la recepción.','error');
  } finally { submit.disabled=false; }
});
