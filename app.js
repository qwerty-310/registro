import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore, doc, getDoc, collection, setDoc, updateDoc, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { cloudinaryConfig } from "./cloudinary-config.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const $ = s=>document.querySelector(s);

const MAX_VIDEO=50*1024*1024, MAX_IMG=10*1024*1024, MAX_GAL=6;
const files={logo:null,portada:null,galeria:[]};
const state={ codigo:null, horario:"no", promo:"no", etiquetas:"cliente", palabras:[], color:"#0759ED" };
const FB_URL = "https://www.facebook.com/people/Digital-Connect/61592910173323/";
// Modo demo local: se activa SOLO si Firebase no está configurado (para revisar sin backend).
// En cuanto pegues tu config real, se apaga automáticamente.
const DEMO = firebaseConfig.apiKey === "PEGA_AQUI";

/* ============ CÓDIGO + BLUR ============ */
const gate=$("#gate"), codeInput=$("#code"), codeBtn=$("#codeBtn"), codeErr=$("#codeErr");
async function validarCodigo(){
  const raw=codeInput.value.replace(/\D/g,"").slice(0,4);
  codeInput.value=raw;
  codeErr.hidden=true; codeErr.classList.remove("code-ok");
  if(raw.length<4){ showCodeErr("Escribe los 4 dígitos de tu código."); return; }
  if(DEMO){ // revisión local sin Firebase
    state.codigo=raw; unlockGate("");
    return;
  }
  codeBtn.disabled=true; codeBtn.textContent="…";
  try{
    const snap=await getDoc(doc(db,"codigos",raw));
    if(!snap.exists()){
      showCodeErr("Ese código no es válido. Pídenos uno nuevo.");
    }else if(snap.data().usado===true){
      showCodeErr("Este código ya ha sido utilizado.");
    }else if(snap.data().activo===false){
      showCodeErr("Ese código ya no está activo. Pídenos uno nuevo.");
    }else{
      state.codigo=raw; unlockGate(snap.data().nota||"");
    }
  }catch(e){ console.error(e); showCodeErr("No se pudo validar. Revisa tu conexión."); }
  finally{ if(!state.codigo){ codeBtn.disabled=false; codeBtn.textContent="Entrar"; } }
}
function unlockGate(nombre){
  const n=(nombre||"").trim();
  const g=$("#heroGreet");
  if(g){ g.textContent = n ? `¡Hola, ${n}!` : "¡Hola!"; g.hidden=false; }
  document.body.classList.remove("locked");
  gate.classList.add("hide");
  setTimeout(()=>{ gate.hidden=true; window.scrollTo({top:0,behavior:"smooth"}); },450);
}
function showCodeErr(m){ codeErr.hidden=false; codeErr.classList.remove("code-ok"); codeErr.textContent=m; }
codeBtn.addEventListener("click",validarCodigo);
codeInput.addEventListener("keydown",e=>{ if(e.key==="Enter"){e.preventDefault();validarCodigo();} });

/* ============ ARCHIVOS ============ */
function bytes(n){ return n>=1048576?(n/1048576).toFixed(1)+" MB":Math.round(n/1024)+" KB"; }
function renderSingle(kind){
  const box=document.querySelector(`[data-preview="${kind}"]`); box.innerHTML="";
  const f=files[kind]; if(!f) return;
  const isVid=f.type.startsWith("video/");
  const wrap=document.createElement("div"); wrap.className="pv";
  const media=isVid?document.createElement("video"):document.createElement("img");
  media.src=URL.createObjectURL(f);
  if(isVid){ media.controls=true; media.playsInline=true; }
  const rm=document.createElement("button"); rm.type="button"; rm.className="rm"; rm.textContent="×";
  rm.addEventListener("click",e=>{e.stopPropagation();files[kind]=null;box.innerHTML="";});
  const name=document.createElement("div"); name.className="name"; name.textContent=`${f.name} · ${bytes(f.size)}`;
  wrap.append(media,rm,name); box.appendChild(wrap);
}
function renderGallery(){
  const box=document.querySelector('[data-preview="galeria"]'); box.innerHTML="";
  files.galeria.forEach((f,idx)=>{
    const t=document.createElement("div"); t.className="thumb pv";
    const img=document.createElement("img"); img.src=URL.createObjectURL(f);
    const rm=document.createElement("button"); rm.type="button"; rm.className="rm"; rm.textContent="×";
    rm.addEventListener("click",e=>{e.stopPropagation();files.galeria.splice(idx,1);renderGallery();});
    t.append(img,rm); box.appendChild(t);
  });
}
function handle(kind,accept,list){
  const arr=[...list];
  document.querySelector(`[data-drop="${kind}"]`).classList.remove("err");
  if(kind==="galeria"){
    for(const f of arr){
      if(!f.type.startsWith("image/")) continue;
      if(f.size>MAX_IMG){ alert(`"${f.name}" pesa más de 10 MB.`); continue; }
      if(files.galeria.length>=MAX_GAL){ alert(`Máximo ${MAX_GAL} fotos.`); break; }
      files.galeria.push(f);
    }
    renderGallery(); return;
  }
  const f=arr[0]; if(!f) return;
  const isImg=f.type.startsWith("image/"), isVid=f.type.startsWith("video/");
  if(accept==="media"){
    if(!isImg && !isVid){ alert("Sube una imagen o un video."); return; }
    if(isVid && f.size>MAX_VIDEO){ alert("El video pesa más de 50 MB."); return; }
    if(isImg && f.size>MAX_IMG){ alert("La imagen pesa más de 10 MB."); return; }
  }else{
    if(!isImg){ alert("Ese archivo no es una imagen."); return; }
    if(f.size>MAX_IMG){ alert("La imagen pesa más de 10 MB."); return; }
  }
  files[kind]=f; renderSingle(kind);
}
document.querySelectorAll("[data-drop]").forEach(drop=>{
  const kind=drop.dataset.drop, accept=drop.dataset.accept, input=drop.querySelector("input[type=file]");
  drop.addEventListener("click",()=>input.click());
  drop.addEventListener("dragover",e=>{e.preventDefault();drop.classList.add("hot");});
  drop.addEventListener("dragleave",()=>drop.classList.remove("hot"));
  drop.addEventListener("drop",e=>{e.preventDefault();drop.classList.remove("hot");handle(kind,accept,e.dataTransfer.files);});
  input.addEventListener("change",()=>handle(kind,accept,input.files));
});

/* ============ TOGGLES ============ */
document.querySelectorAll("[data-toggle]").forEach(t=>{
  t.querySelectorAll("button").forEach(b=>{
    b.addEventListener("click",()=>{
      t.querySelectorAll("button").forEach(x=>x.classList.remove("on"));
      b.classList.add("on");
      const val=b.dataset.val, key=t.dataset.toggle; state[key]=val;
      if(key==="horario")   $("#horarioBox").hidden = val!=="si";
      if(key==="promo")     $("#promoBox").hidden   = val!=="si";
      if(key==="etiquetas") $("#etqBox").hidden     = val!=="cliente";
    });
  });
});

/* ============ HORARIO ============ */
const DIAS=[["lunes","Lun"],["martes","Mar"],["miercoles","Mié"],["jueves","Jue"],["viernes","Vie"],["sabado","Sáb"],["domingo","Dom"]];
const DFULL={lunes:"Lunes",martes:"Martes",miercoles:"Miércoles",jueves:"Jueves",viernes:"Viernes",sabado:"Sábado",domingo:"Domingo"};
function timeOptions(sel){
  let o="";
  for(let h=0;h<24;h++) for(const m of [0,30]){
    const v=String(h).padStart(2,"0")+":"+String(m).padStart(2,"0");
    const ap=h<12?"a.m.":"p.m."; let hh=h%12||12;
    o+=`<option value="${v}"${v===sel?" selected":""}>${hh}:${String(m).padStart(2,"0")} ${ap}</option>`;
  }
  return o;
}
$("#qAbre").innerHTML=timeOptions("09:00");
$("#qCierra").innerHTML=timeOptions("18:00");
// chips de días para horario rápido
const qDays=$("#qDays");
DIAS.forEach(([id,short])=>{
  const b=document.createElement("button"); b.type="button"; b.className="qd on"; b.dataset.day=id; b.textContent=short;
  if(id==="domingo") b.classList.remove("on");
  b.addEventListener("click",()=>b.classList.toggle("on"));
  qDays.appendChild(b);
});
// filas por día
function buildDays(){
  const box=$("#days"); box.innerHTML="";
  DIAS.forEach(([id])=>{
    const cerrado=id==="domingo";
    const row=document.createElement("div"); row.className="day"+(cerrado?" closed":""); row.dataset.day=id;
    row.innerHTML=`<div class="dname">${DFULL[id]}</div>
      <div class="times"><select class="abre">${timeOptions("09:00")}</select><span>a</span><select class="cierra">${timeOptions("18:00")}</select></div>
      <label class="cls"><input type="checkbox" class="cerrado"${cerrado?" checked":""}> Cerrado</label>`;
    row.querySelector(".cerrado").addEventListener("change",e=>row.classList.toggle("closed",e.target.checked));
    box.appendChild(row);
  });
}
buildDays();
$("#qApply").addEventListener("click",()=>{
  const a=$("#qAbre").value, c=$("#qCierra").value;
  const marcados=[...qDays.querySelectorAll(".qd.on")].map(b=>b.dataset.day);
  document.querySelectorAll(".day").forEach(r=>{
    if(marcados.includes(r.dataset.day)){
      r.querySelector(".abre").value=a; r.querySelector(".cierra").value=c;
      r.querySelector(".cerrado").checked=false; r.classList.remove("closed");
    }else{
      r.querySelector(".cerrado").checked=true; r.classList.add("closed");
    }
  });
});
function collectHorario(){
  if(state.horario!=="si") return { mostrar:false };
  const dias={};
  document.querySelectorAll(".day").forEach(r=>{
    const cerrado=r.querySelector(".cerrado").checked;
    dias[r.dataset.day]= cerrado?{cerrado:true}:{cerrado:false,abre:r.querySelector(".abre").value,cierra:r.querySelector(".cierra").value};
  });
  return { mostrar:true, dias };
}

/* ============ SERVICIOS ============ */
const svcList=$("#svcList");
function addSvc(){
  const row=document.createElement("div"); row.className="svc";
  row.innerHTML=`<input class="nombre" placeholder="Servicio o producto" maxlength="60">
    <input class="cost" placeholder="Costo" maxlength="20">
    <label class="cotz"><input type="checkbox" class="cotzChk"> A cotizar</label>
    <button type="button" class="rm" title="Quitar">×</button>`;
  const cost=row.querySelector(".cost"), cz=row.querySelector(".cotzChk");
  cz.addEventListener("change",()=>{ cost.disabled=cz.checked; cost.classList.toggle("off",cz.checked); if(cz.checked) cost.value=""; });
  row.querySelector(".rm").addEventListener("click",()=>{ row.remove(); if(!svcList.children.length) addSvc(); });
  svcList.appendChild(row);
}
addSvc(); addSvc();
$("#svcAdd").addEventListener("click",addSvc);
function collectServicios(){
  const out=[];
  svcList.querySelectorAll(".svc").forEach(r=>{
    const n=r.querySelector(".nombre").value.trim();
    const cz=r.querySelector(".cotzChk").checked;
    const c=cz ? "A cotizar" : r.querySelector(".cost").value.trim();
    if(n) out.push({nombre:n,costo:c});
  });
  return out;
}

/* ============ ETIQUETAS (chips) ============ */
const chipInput=$("#chipInput"), chipsBox=$("#chips");
function renderChips(){
  chipsBox.innerHTML="";
  state.palabras.forEach((p,i)=>{
    const c=document.createElement("span"); c.className="chip"; c.innerHTML=`${esc(p)} <b>×</b>`;
    c.querySelector("b").addEventListener("click",()=>{state.palabras.splice(i,1);renderChips();});
    chipsBox.appendChild(c);
  });
}
function addChip(){ const v=chipInput.value.trim(); if(v&&!state.palabras.includes(v)&&state.palabras.length<20){state.palabras.push(v);renderChips();} chipInput.value=""; }
$("#chipAdd").addEventListener("click",addChip);
chipInput.addEventListener("keydown",e=>{ if(e.key==="Enter"){e.preventDefault();addChip();} });

/* ============ COLOR ============ */
const color=$("#color"), colorHex=$("#colorHex"), swBox=$("#swatches");
const SW=["#0759ED","#071326","#087CFF","#48C7FF","#17A673","#E0952B","#E5484D","#8B5CF6","#111827","#E11D8F"];
SW.forEach(c=>{ const s=document.createElement("div"); s.className="sw"; s.style.background=c; s.dataset.c=c;
  s.addEventListener("click",()=>setColor(c)); swBox.appendChild(s); });
function setColor(c){
  c=c.toUpperCase(); state.color=c; color.value=c; colorHex.value=c;
  document.querySelectorAll(".sw").forEach(s=>s.classList.toggle("on",s.dataset.c.toUpperCase()===c));
}
color.addEventListener("input",()=>setColor(color.value));
colorHex.addEventListener("input",()=>{ if(/^#[0-9a-fA-F]{6}$/.test(colorHex.value)) setColor(colorHex.value); });
setColor("#0759ED");

/* ============ VALIDACIÓN + RESUMEN ============ */
const form=$("#form");
function val(n){ const el=form.elements[n]; return el?el.value.trim():""; }
function setErr(el,msg){ el.classList.add("err");
  if(!el.parentElement.querySelector(".err-msg")){ const s=document.createElement("span"); s.className="err-msg"; s.textContent=msg; el.parentElement.appendChild(s);} }
function clearErrs(){ form.querySelectorAll(".err").forEach(e=>e.classList.remove("err")); form.querySelectorAll(".err-msg").forEach(e=>e.remove()); }
function validar(){
  clearErrs(); let ok=true, bad=null;
  form.querySelectorAll("input[required]").forEach(el=>{ if(!el.value.trim()){ setErr(el,"Este dato es necesario"); ok=false; bad=bad||el; } });
  const wa=form.elements["whatsapp"];
  if(wa.value.trim() && (wa.value.match(/\d/g)||[]).length<10){ setErr(wa,"Escribe el número a 10 dígitos"); ok=false; bad=bad||wa; }
  const dir=form.elements["direccion"];
  if(dir.value.trim() && !/^https?:\/\//i.test(dir.value.trim())){ setErr(dir,"Aquí va solo el LINK de Maps (empieza con https://)"); ok=false; bad=bad||dir; }
  if(!files.logo){ const d=document.querySelector('[data-drop="logo"]'); d.classList.add("err"); ok=false; bad=bad||d; }
  return {ok,bad};
}

const confirmSheet=$("#confirmSheet"), confirmPanel=$("#confirmPanel");
confirmSheet.addEventListener("click",e=>{ if(e.target.dataset.cfclose!=null) confirmSheet.hidden=true; });

form.addEventListener("submit",e=>{
  e.preventDefault();
  const {ok,bad}=validar();
  if(!ok){ (bad||form).scrollIntoView({behavior:"smooth",block:"center"}); return; }
  if(!state.codigo){ alert("Falta validar tu código de acceso."); return; }
  abrirResumen();
});

function cfRow(k,v){ return `<div class="cf-row"><span class="k">${k}</span><span class="v${v?"":" off"}">${v?esc(v):"—"}</span></div>`; }
function esc(v){ return String(v??"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m])); }
function h12(t){ if(!t)return""; const [H,M]=t.split(":").map(Number); const ap=H<12?"a.m.":"p.m."; let hh=H%12||12; return `${hh}:${String(M).padStart(2,"0")} ${ap}`; }

function abrirResumen(){
  const hor=collectHorario(), svc=collectServicios();
  let horHtml="";
  if(hor.mostrar){ horHtml=["lunes","martes","miercoles","jueves","viernes","sabado","domingo"].map(d=>{
    const v=hor.dias[d]; return cfRow(DFULL[d], v.cerrado?"Cerrado":`${h12(v.abre)} – ${h12(v.cierra)}`);}).join(""); }
  else horHtml=`<div class="cf-row"><span class="v off">No mostrar horario</span></div>`;

  const media=[]; if(files.logo)media.push("Logo"); if(files.portada)media.push(files.portada.type.startsWith("video")?"Portada (video)":"Portada"); if(files.galeria.length)media.push(`Galería (${files.galeria.length})`);

  confirmPanel.innerHTML=`
    <div class="cf-head"><h2>Revisa tu información</h2><p>Confirma que todo esté bien antes de enviar.</p></div>
    <div class="cf-body">
      <div class="cf-group"><h4>Datos principales</h4>
        ${cfRow("Tu nombre",val("llenadoPor"))}
        ${cfRow("WhatsApp",val("whatsapp"))}
        ${cfRow("Nombre del perfil",val("nombreVisible"))}
        ${cfRow("Giro",val("giro"))}
        ${cfRow("Empresa",val("razonSocial"))}
        ${cfRow("Descripción",val("frase"))}
      </div>
      <div class="cf-group"><h4>Archivos</h4>
        ${media.length?`<div class="cf-media">${media.map(m=>`<span class="m">${m}</span>`).join("")}</div>`:`<span class="v off">Sin archivos</span>`}
      </div>
      <div class="cf-group"><h4>Contacto y redes</h4>
        ${cfRow("Teléfono",val("telefono"))}${cfRow("Correo",val("correo"))}${cfRow("Sitio",val("sitio"))}
        ${cfRow("Maps (link)",val("direccion"))}${cfRow("Instagram",val("instagram"))}${cfRow("Facebook",val("facebook"))}${cfRow("TikTok",val("tiktok"))}${cfRow("Otra red",val("otraRed"))}
      </div>
      <div class="cf-group"><h4>Horario</h4>${horHtml}</div>
      <div class="cf-group"><h4>Promoción</h4>${state.promo==="si"?cfRow("Promo",val("promoTexto")||"(sin texto)"):`<span class="v off">Sin promoción</span>`}</div>
      <div class="cf-group"><h4>Servicios / productos</h4>
        ${svc.length?svc.map(s=>cfRow(s.nombre,s.costo||"—")).join(""):`<span class="v off">Ninguno</span>`}</div>
      <div class="cf-group"><h4>Etiquetas</h4>
        ${cfRow("Las elige",state.etiquetas==="connect"?"El equipo Connect":"El cliente")}
        ${state.etiquetas==="cliente" && state.palabras.length?`<div class="cf-media">${state.palabras.map(p=>`<span class="m">${esc(p)}</span>`).join("")}</div>`:""}</div>
      <div class="cf-group"><h4>Color</h4>
        <div class="cf-row"><span class="k">Color</span><span class="v"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:${esc(state.color)};vertical-align:-2px;margin-right:6px"></span>${esc(state.color)}</span></div></div>
      <div class="cf-acts">
        <button type="button" class="btn back" id="cfBack">← Corregir información</button>
        <button type="button" class="btn" id="cfSend">Enviar formulario</button>
      </div>
    </div>`;
  confirmSheet.hidden=false;
  confirmPanel.scrollTop=0;
  $("#cfBack").addEventListener("click",()=>confirmSheet.hidden=true);
  $("#cfSend").addEventListener("click",enviar);
}

/* ============ ENVÍO ============ */
const overlay=$("#overlay"), bar=$("#bar"), ovTitle=$("#ovTitle"), ovMsg=$("#ovMsg");
function safeName(n){ return n.replace(/[^\w.\-]+/g,"_").slice(-60); }
async function uploadFile(path,file,onProg){
  return new Promise((res,rej)=>{
    const { cloudName, uploadPreset } = cloudinaryConfig;
    const fd=new FormData();
    fd.append("file",file);
    fd.append("upload_preset",uploadPreset);
    const xhr=new XMLHttpRequest();
    // "auto" permite imagen y video con el mismo endpoint
    xhr.open("POST",`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`);
    xhr.upload.onprogress=e=>{ if(e.lengthComputable) onProg(e.loaded/e.total); };
    xhr.onload=()=>{
      if(xhr.status>=200 && xhr.status<300){
        const r=JSON.parse(xhr.responseText);
        res({ url:r.secure_url, publicId:r.public_id, nombre:file.name, tipo:file.type, peso:file.size });
      } else rej(new Error("Cloudinary "+xhr.status+": "+xhr.responseText));
    };
    xhr.onerror=()=>rej(new Error("No se pudo subir el archivo (Cloudinary)."));
    xhr.send(fd);
  });
}
function mostrarExito(){
  const done=$("#done"); done.hidden=false;
  $("#goNow").href=FB_URL;
  // ~5 s con DICO trabajando en la computadora, luego el contador
  setTimeout(()=>{
    $("#workTxt").textContent="¡Tu perfil va en camino!";
    $("#redir").hidden=false;
    let n=5; const cnt=$("#count"); cnt.textContent=n;
    const t=setInterval(()=>{ n--; if(cnt) cnt.textContent=Math.max(n,0); if(n<=0){ clearInterval(t); location.href=FB_URL; } },1000);
  },5000);
}

async function enviar(){
  confirmSheet.hidden=true; overlay.hidden=false;
  if(DEMO){ // revisión local: simula el envío sin Firebase
    for(let p=0;p<=100;p+=20){ bar.style.width=p+"%"; await new Promise(r=>setTimeout(r,160)); }
    ovTitle.textContent="Guardando…";
    await new Promise(r=>setTimeout(r,400));
    overlay.hidden=true; mostrarExito(); return;
  }
  try{
    const id=doc(collection(db,"solicitudes")).id, base=`solicitudes/${id}`;
    const jobs=[], media={logo:null,portada:null,galeria:[]};
    if(files.logo)    jobs.push(["logo",`${base}/logo-${safeName(files.logo.name)}`,files.logo]);
    if(files.portada) jobs.push(["portada",`${base}/portada-${safeName(files.portada.name)}`,files.portada]);
    files.galeria.forEach((f,k)=>jobs.push(["galeria",`${base}/galeria-${k}-${safeName(f.name)}`,f]));
    const total=jobs.length||1; let done=0;
    for(const [kind,path,file] of jobs){
      ovTitle.textContent=`Subiendo ${kind==="galeria"?"fotos":kind}…`;
      const info=await uploadFile(path,file,p=>bar.style.width=Math.round(((done+p)/total)*100)+"%");
      if(kind==="galeria") media.galeria.push(info); else media[kind]=info;
      done++; bar.style.width=Math.round((done/total)*100)+"%";
    }
    ovTitle.textContent="Guardando…"; ovMsg.textContent="Casi listo.";
    const data={
      creado:serverTimestamp(), estado:"nuevo", codigo:state.codigo, llenadoPor:val("llenadoPor"),
      negocio:{ nombreVisible:val("nombreVisible"), giro:val("giro"), razonSocial:val("razonSocial"), frase:val("frase") },
      contacto:{ whatsapp:val("whatsapp"), telefono:val("telefono"), correo:val("correo"), sitio:val("sitio"),
        direccion:val("direccion"), instagram:val("instagram"), facebook:val("facebook"), tiktok:val("tiktok"), otraRed:val("otraRed") },
      horario:collectHorario(),
      promocion:{ mostrar:state.promo==="si", texto:val("promoTexto") },
      servicios:collectServicios(),
      etiquetasDecide:state.etiquetas,
      etiquetas:state.etiquetas==="cliente"?state.palabras:[],
      color:state.color, media, origen:location.hostname||"formulario"
    };
    await setDoc(doc(db,"solicitudes",id),data);
    // Un código es de un solo uso: lo marcamos como usado para que no se pueda reenviar.
    try{ await updateDoc(doc(db,"codigos",state.codigo),{ usado:true, usadoEn:serverTimestamp() }); }
    catch(e){ console.warn("No se pudo marcar el código como usado:", e); }
    overlay.hidden=true; mostrarExito();
  }catch(err){
    console.error(err); overlay.hidden=true;
    alert("Hubo un problema al enviar. Revisa tu conexión e intenta de nuevo.\n\n"+(err?.message||err));
    confirmSheet.hidden=false;
  }
}
