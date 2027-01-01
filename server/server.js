const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const app = express();
app.use(cors({ origin: "*" }));
app.get("/", (_req,res)=>res.send("CHECKMATE ARENA server online"));
app.get("/health", (_req,res)=>res.json({ok:true,service:"CHECKMATE ARENA"}));
const server = http.createServer(app);
const io = new Server(server,{cors:{origin:"*",methods:["GET","POST"]}, transports:["websocket","polling"]});
const rooms = new Map();
function publicPlayers(room){return [...room.players.values()].map(p=>({id:p.id,name:p.name,color:p.color}));}
function sendRoom(code){const room=rooms.get(code);if(room)io.to(code).emit("room:update",{code,players:publicPlayers(room),started:room.started});}
io.on("connection",socket=>{
 socket.on("room:create",(data,cb)=>{
  const code=String(data?.code||"").toUpperCase().slice(0,8);
  if(!code)return cb?.({ok:false,error:"방 코드가 비어 있어."});
  if(rooms.has(code))return cb?.({ok:false,error:"이미 존재하는 방 코드야. 다시 만들어 줘."});
  const room={players:new Map(),started:false,fen:null};
  room.players.set(socket.id,{id:socket.id,name:String(data?.name||"Player").slice(0,20),color:"white"});
  rooms.set(code,room);socket.join(code);socket.data.room=code;
  cb?.({ok:true,code,color:"white"});sendRoom(code);
 });
 socket.on("room:join",(data,cb)=>{
  const code=String(data?.code||"").toUpperCase().slice(0,8),room=rooms.get(code);
  if(!room)return cb?.({ok:false,error:"그 방을 찾을 수 없어."});
  if(room.started)return cb?.({ok:false,error:"이미 시작한 방이야."});
  if(room.players.size>=2)return cb?.({ok:false,error:"방이 가득 찼어."});
  const color=room.players.size===0?"white":"black";
  room.players.set(socket.id,{id:socket.id,name:String(data?.name||"Player").slice(0,20),color});
  socket.join(code);socket.data.room=code;cb?.({ok:true,code,color});sendRoom(code);
 });
 socket.on("game:start",(data,cb)=>{
  const code=String(data?.code||""),room=rooms.get(code);
  if(!room)return cb?.({ok:false,error:"방을 찾을 수 없어."});
  if(room.players.size<2)return cb?.({ok:false,error:"친구가 참가해야 시작할 수 있어."});
  if(room.players.values().next().value?.id!==socket.id)return cb?.({ok:false,error:"방장만 시작할 수 있어."});
  room.started=true;room.fen=null;
  for(const p of room.players.values())io.to(p.id).emit("game:start",{color:p.color});
  sendRoom(code);cb?.({ok:true});
 });
 socket.on("game:move",data=>{
  const code=String(data?.code||""),room=rooms.get(code);
  if(!room||!room.started||!room.players.has(socket.id))return;
  room.fen=String(data?.fen||"").slice(0,200);
  socket.to(code).emit("game:move",{fen:room.fen,move:data?.move||null});
 });
 socket.on("ability:use",data=>{const code=String(data?.code||""),room=rooms.get(code);if(room&&room.players.has(socket.id))socket.to(code).emit("ability:opponent",{ability:String(data?.ability||"")});});
 socket.on("room:leave",data=>{leaveRoom(socket,String(data?.code||socket.data.room||""));});
 socket.on("disconnect",()=>leaveRoom(socket,String(socket.data.room||"")));
});
function leaveRoom(socket,code){const room=rooms.get(code);if(!room)return;room.players.delete(socket.id);socket.leave(code);if(room.players.size===0)rooms.delete(code);else{room.started=false;sendRoom(code);}socket.data.room=null;}
const port=process.env.PORT||3000;server.listen(port,"0.0.0.0",()=>console.log("CHECKMATE ARENA listening on "+port));
