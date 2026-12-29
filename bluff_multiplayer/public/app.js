const socket = io();
const $ = id => document.getElementById(id);
let state = null, selected = new Set(), roomCode = "";
function show(id){["home","lobby","game","finished"].forEach(x=>$(x).classList.toggle("hidden",x!==id));}
function error(msg){$("error").textContent=msg;}
function name(){return $("name").value.trim();}
$("create").onclick=()=>{error("");socket.emit("createRoom",{name:name()});};
$("join").onclick=()=>{error("");socket.emit("joinRoom",{name:name(),code:$("code").value.trim()});};
$("start").onclick=()=>socket.emit("startGame");
$("copy").onclick=async()=>{const url=location.origin+"/?room="+roomCode;try{await navigator.clipboard.writeText(url);$("copy").textContent="Kopierad!";}catch{$("copy").textContent=url;}};
$("play").onclick=()=>{if(!selected.size)return error("Välj minst ett kort.");if(selected.size>4)return error("Du får lägga högst fyra kort.");socket.emit("playCards",{cards:[...selected]});selected.clear();};
$("pass").onclick=()=>socket.emit("passChallenge");
$("challenge").onclick=()=>socket.emit("challenge");
socket.on("errorMessage",error);
socket.on("eliminated",data=>{alert(data.message);show("finished");$("winner").textContent="Du har åkt ut ur spelet.";});
socket.on("state",s=>{
 state=s;roomCode=s.code;error("");
 if(s.status==="lobby"){show("lobby");$("roomCode").textContent=s.code;$("lobbyPlayers").innerHTML=s.players.map(p=>`<span class="player ${p.isYou?'you':''}">${escapeHtml(p.name)}${p.isYou?' · DU':''}</span>`).join("");$("start").style.display=s.players[0]?.isYou?"block":"none";}
 else if(s.status==="finished"){show("finished");$("winner").textContent=s.loser?`🏁 ${s.loser} är sist kvar och förlorar!`:"Spelet avslutades."; }
 else {show("game");renderGame();}
});
function renderGame(){
 const me=state.players.find(p=>p.isYou), myTurn=state.turn===me?.id;
 $("turnText").textContent=myTurn?"Din tur":`Väntar på ${state.turnName}`;
 $("rank").textContent=state.specialAceMode?"A":(state.rank||"Välj kort");$("pileCount").textContent=state.pileCount;
 $("lastPlay").textContent=state.lastPlay?`${state.lastPlay.playerName} lade ${state.lastPlay.count} kort och säger ${state.lastPlay.claimedRank}.`:"Ingen har lagt kort ännu.";
 $("message").textContent=state.message||"";
 $("players").innerHTML=state.players.map(p=>`<span class="player ${p.isYou?'you':''}">${escapeHtml(p.name)} · ${p.cardCount} kort${p.isYou?' · DU':''}</span>`).join("");
 $("handCount").textContent=`${state.hand.length} kort`;
 $("hand").innerHTML=state.hand.map((c,i)=>`<button class="card ${["♥","♦"].includes(c.suit)?"red":""} ${selected.has(i)?"selected":""}" data-index="${i}"><span>${c.rank}</span><span>${c.suit}</span></button>`).join("");
 document.querySelectorAll(".card").forEach(el=>el.onclick=()=>{const i=Number(el.dataset.index);if(selected.has(i)){selected.delete(i);}else{if(selected.size>=4){error("Du får välja högst fyra kort.");return;}selected.add(i);}error("");renderGame();});
 $("play").disabled=!myTurn||!!state.lastPlay||selected.size===0||selected.size>4;
 $("pass").disabled=!myTurn||!state.lastPlay;
 $("challenge").disabled=!state.lastPlay||myTurn;
 ["play","pass","challenge"].forEach(id=>$(id).style.opacity=$(id).disabled?".4":"1");
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
const params=new URLSearchParams(location.search);
if(params.get("room")){$("code").value=params.get("room");$("name").focus();}
