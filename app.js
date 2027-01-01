/* Replace with your deployed HTTPS Node server URL before publishing.
   Local test: http://localhost:3000 */
const SERVER_URL = "https://checkmate-arena-ujg9.onrender.com";
const $ = id => document.getElementById(id);
const lobby=$("lobby"), gamePanel=$("game"), boardEl=$("board");
let socket=null, room="", color="w", chess=null, selected=null, legal=[], soloBlade=false;
const glyph={wp:"♙",wr:"♖",wn:"♘",wb:"♗",wq:"♕",wk:"♔",bp:"♟",br:"♜",bn:"♞",bb:"♝",bq:"♛",bk:"♚"};
function status(t){$("lobbyStatus").textContent=t}
function connect(){
 if(socket?.connected)return Promise.resolve(true);
 if(typeof io==="undefined"){status("온라인 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.");return Promise.resolve(false)}
 socket = io(SERVER_URL, {
  transports: ["polling", "websocket"],
  reconnection: true,
  timeout: 20000
});
 return new Promise(resolve=>{
  let settled=false;const done=v=>{if(!settled){settled=true;clearTimeout(timer);resolve(v)}};
  const timer=setTimeout(()=>{status("서버 연결 실패. 서버 배포 주소를 확인하세요.");done(false)},6000);
  socket.once("connect",()=>{status("서버 연결됨.");done(true)});
  socket.once("connect_error",()=>{status("서버 연결 실패. Node.js 서버를 실행하고 SERVER_URL을 확인하세요.");done(false)});
  socket.on("room-update",data=>{if(data.room!==room)return;color=data.color||color;chess=new Chess(data.fen);drawBoard();$("turnText").textContent=data.turn==="w"?"백 차례":"흑 차례";$("myState").textContent=data.turn===color?"당신의 차례":"상대의 차례";$("opponentState").textContent=data.players===1?"상대 대기 중":"온라인";if(data.lastMove){$("moveLog").textContent=data.lastMove;$("moveLog").scrollTop=$("moveLog").scrollHeight}});
  socket.on("message",m=>addChat(m.text,m.system));
  socket.on("game-over",d=>showCinematic(d.title||"CHECKMATE.",d.text||"대전 종료"));
  socket.on("room-error",m=>{status(m);addChat(m,true)});
 });
}
function enterRoom(code,create){room=code;$("roomCode").textContent=code;lobby.classList.add("hidden");gamePanel.classList.remove("hidden");chess=new Chess();drawBoard();$("turnText").textContent="상대 연결 대기 중";socket.emit(create?"create-room":"join-room",{room:code});addChat(create?"방을 만들었습니다. 친구에게 코드를 알려주세요.":"방에 참가했습니다.",true)}
$("createRoom").onclick=async()=>{if(await connect()){const code=Math.random().toString(36).slice(2,8).toUpperCase();enterRoom(code,true)}};
$("joinRoom").onclick=async()=>{const code=$("roomCodeInput").value.trim().toUpperCase();if(!/^[A-Z0-9]{4,6}$/.test(code)){status("방 코드를 4~6자리로 입력하세요.");return}if(await connect())enterRoom(code,false)};
function drawBoard(){
 boardEl.innerHTML="";if(!chess)return;const board=chess.board();const rows=color==="w"?[0,1,2,3,4,5,6,7]:[7,6,5,4,3,2,1,0];
 rows.forEach(r=>{const cols=color==="w"?[0,1,2,3,4,5,6,7]:[7,6,5,4,3,2,1,0];cols.forEach(c=>{const sq=String.fromCharCode(97+c)+(8-r),p=board[r][c],b=document.createElement("button");b.type="button";b.className="square "+((r+c)%2===0?"light":"dark");b.dataset.square=sq;b.setAttribute("aria-label",sq);if(p)b.textContent=glyph[p.color+p.type];if(selected===sq)b.classList.add("selected");if(legal.some(m=>m.to===sq))b.classList.add(p?"capture":"legal");b.onclick=()=>tapSquare(sq);boardEl.appendChild(b)})})
}
function tapSquare(sq){
 if(!chess||chess.game_over())return;
 const piece=chess.get(sq);
 if(selected&&legal.some(m=>m.to===sq)){
  if(chess.turn()!==color){addChat("상대의 차례입니다.",true);return}
  const from=selected,move=chess.move({from,to:sq,promotion:"q"});selected=null;legal=[];
  if(move){drawBoard();socket.emit("move",{room,move:{from:move.from,to:move.to,promotion:move.promotion}});if(chess.in_checkmate()){socket.emit("game-over",{room,title:"CHECKMATE.",text:soloBlade?"SOLO BLADE FINISHER":"체크메이트"});showCinematic("CHECKMATE.",soloBlade?"SOLO BLADE FINISHER":"체크메이트!")}else if(chess.in_draw()){showCinematic("DRAW.","무승부입니다.");socket.emit("game-over",{room,title:"DRAW.",text:"무승부"})}}
  return
 }
 if(piece&&piece.color===color&&chess.turn()===color){selected=sq;legal=chess.moves({square:sq,verbose:true});drawBoard()}else{selected=null;legal=[];drawBoard()}
}
function addChat(t,system=false){const p=document.createElement("p");p.textContent=t;if(system)p.className="system";$("chatLog").appendChild(p);$("chatLog").scrollTop=$("chatLog").scrollHeight}
$("chatForm").onsubmit=e=>{e.preventDefault();const t=$("chatInput").value.trim();if(!t)return;if(socket?.connected)socket.emit("chat",{room,text:t});else addChat("서버 연결 전입니다.",true);$("chatInput").value=""};
$("copyCode").onclick=()=>{if(navigator.clipboard?.writeText)navigator.clipboard.writeText(room).then(()=>addChat("방 코드를 복사했습니다.",true)).catch(()=>addChat("방 코드: "+room,true));else addChat("방 코드: "+room,true)};
$("soloBlade").onclick=()=>{soloBlade=!soloBlade;$("soloBlade").textContent=soloBlade?"SOLO BLADE 장착됨":"SOLO BLADE 장착";$("abilityStatus").textContent=soloBlade?"체크메이트 연출 활성화":"장착되지 않음"};
$("resign").onclick=()=>{if(socket?.connected)socket.emit("resign",{room});showCinematic("RESIGNED.","기권했습니다.")};
$("backLobby").onclick=()=>{const old=room;gamePanel.classList.add("hidden");lobby.classList.remove("hidden");room="";selected=null;legal=[];if(socket?.connected)socket.emit("leave-room",{room:old})};
$("cinematicClose").onclick=()=>$("cinematic").classList.add("hidden");
function showCinematic(title,text){$("cinematicTitle").textContent=title;$("cinematicText").textContent=text;$("cinematic").classList.remove("hidden")}
