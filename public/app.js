let cfg;
const app=document.querySelector("#app");
async function init(){cfg=await fetch("/api/config").then(r=>r.json());login();}
function login(){
 app.innerHTML=`<h1>${cfg.title}</h1><p class="muted">Identifique-se usando seu nome/apelido e sua unidade.</p>
 <label>Nome ou apelido</label><input id="name" placeholder="Como você está cadastrado no grupo">
 <label>Unidade</label><select id="unit">${cfg.candidates.map(c=>`<option value="${c.unit}">${c.unit}</option>`).join("")}</select>
 <button onclick="auth()">CONTINUAR</button><div id="msg" class="msg"></div>`;
}
async function auth(){
 const msg=document.querySelector("#msg");msg.textContent="Verificando...";
 const r=await fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:document.querySelector("#name").value,unit:document.querySelector("#unit").value})});
 const d=await r.json();if(!r.ok){msg.textContent=d.error;return;}vote(d.token);
}
function vote(token){
 app.innerHTML=`<h1>Escolha seu candidato</h1><p class="muted">Selecione apenas uma unidade.</p>
 <input id="search" placeholder="Pesquisar candidato..." oninput="filter()">
 <div id="list">${cfg.candidates.map((c,i)=>`<label class="option" data-text="${(c.unit+" "+c.name).toLowerCase()}"><input type="radio" name="cand" value="${i}"> <b>${c.unit}</b> — ${c.name}</label>`).join("")}</div>
 <button onclick="submitVote('${token}')">CONFIRMAR VOTO</button><div id="msg" class="msg"></div>`;
}
function filter(){const q=document.querySelector("#search").value.toLowerCase();document.querySelectorAll(".option").forEach(x=>x.style.display=x.dataset.text.includes(q)?"block":"none");}
async function submitVote(token){
 const s=document.querySelector('input[name="cand"]:checked'),msg=document.querySelector("#msg");
 if(!s){msg.textContent="Selecione um candidato.";return;}
 if(!confirm("Confirma este voto? Depois da confirmação não será possível alterá-lo."))return;
 const r=await fetch("/api/vote",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,optionIndex:Number(s.value)})});
 const d=await r.json();if(!r.ok){msg.textContent=d.error;return;}
 app.innerHTML=`<div class="success"><h1>✅ Voto registrado!</h1><p>Obrigado por participar da eleição.</p><p class="muted">Sua escolha não é exibida junto ao seu nome ou unidade.</p></div>`;
}
init();