const express=require("express");
const http=require("http");
const {Server}=require("socket.io");
const {Chess}=require("chess.js");
const cors=require("cors");
const app=express();app.use(cors({origin:"*"}));app.get("/",(_,res)=>res.send("CHECKMATE ARENA server online"));
const server=http.createServer(app),io=new Server(server,{cors:{origin:"*",methods:["GET","POST"]}});
const rooms=new Map();
const valid=s=>typeof s==="string"&&/^[A-Z0-9]{4,6}$/.test(s);
function sendState(room){const r=rooms.get(room);if(!r)return;for(const id of r.players)io.to(id).emit("room-update",{room,fen:r.chess.fen(),turn:r.chess.turn(),lastMove:r.lastMove,color:r.colors.get(id),players:r.players.length})}
function removePlayer(room,socket){const r=rooms.get(room);if(!r)return;r.players=r.players.filter(id=>id!==socket.id);r.colors.delete(socket.id);socket.leave(room);if(!r.players.length)rooms.delete(room);else{io.to(room).emit("message",{text:"상대 연결이 끊겼습니다.",system:true});sendState(room)}}
io.on("connection",socket=>{
 socket.on("create-room",({room}={})=>{if(!valid(room))return socket.emit("room-error","잘못된 방 코드입니다.");if(rooms.has(room))return socket.emit("room-error","이미 존재하는 방 코드입니다.");rooms.set(room,{players:[socket.id],colors:new Map([[socket.id,"w"]]),chess:new Chess(),lastMove:""});socket.join(room);socket.data.room=room;socket.emit("message",{text:"방 생성 완료. 상대를 기다리는 중...",system:true});sendState(room)});
 socket.on("join-room",({room}={})=>{const r=rooms.get(room);if(!r)return socket.emit("room-error","방을 찾을 수 없습니다. 코드를 확인하세요.");if(r.players.length>=2)return socket.emit("room-error","방이 가득 찼습니다.");r.players.push(socket.id);r.colors.set(socket.id,"b");socket.join(room);socket.data.room=room;io.to(room).emit("message",{text:"상대 플레이어가 참가했습니다.",system:true});sendState(room)});
 socket.on("move",({room,move}={})=>{const r=rooms.get(room);if(!r||!r.players.includes(socket.id))return;const color=r.colors.get(socket.id);if(r.chess.turn()!==color)return socket.emit("room-error","지금은 당신의 차례가 아닙니다.");const result=r.chess.move(move);if(!result)return socket.emit("room-error","불가능한 이동입니다.");r.lastMove=`${result.color==="w"?"백":"흑"}: ${result.san}`;sendState(room);if(r.chess.game_over())io.to(room).emit("game-over",{title:r.chess.in_checkmate()?"CHECKMATE.":"DRAW.",text:r.chess.in_checkmate()?"체크메이트!":"무승부입니다."})});
 socket.on("chat",({room,text}={})=>{const r=rooms.get(room);if(!r||!r.players.includes(socket.id))return;io.to(room).emit("message",{text:String(text||"").slice(0,180),system:false})});
 socket.on("game-over",({room,title,text}={})=>{if(rooms.has(room))io.to(room).emit("message",{text:`${title||"대전 종료"} ${text||""}`,system:true})});
 socket.on("resign",({room}={})=>{if(rooms.has(room))io.to(room).emit("game-over",{title:"RESIGNED.",text:"플레이어가 기권했습니다."})});
 socket.on("leave-room",({room}={})=>{const key=room||socket.data.room;if(key)removePlayer(key,socket)});
 socket.on("disconnect",()=>{if(socket.data.room)removePlayer(socket.data.room,socket)});
});
const port=process.env.PORT||3000;server.listen(port,()=>console.log(`CHECKMATE ARENA server listening on ${port}`));
