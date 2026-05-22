import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { Message } from "./models/Message.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const isProduction = process.env.NODE_ENV === "production";

if (!MONGO_URI) {
  console.error("Missing MONGO_URI. Add it to server/.env or your deployment environment.");
  process.exit(1);
}

const app = express();
const server = createServer(app);

app.use(
  cors({
    origin: CLIENT_ORIGIN === "*" ? true : CLIENT_ORIGIN,
    credentials: true
  })
);
app.use(express.json());

const io = new Server(server, {
  cors: {
    origin: CLIENT_ORIGIN === "*" ? true : CLIENT_ORIGIN,
    methods: ["GET", "POST"]
  }
});

const normalizeRoom = (room) => String(room || "").trim().slice(0, 60);
const normalizeUser = (user) => String(user || "").trim().slice(0, 40);
const normalizeText = (text) => String(text || "").trim().slice(0, 1000);

const getRoomCount = async (room) => {
  const sockets = await io.in(room).fetchSockets();
  return sockets.length;
};

const emitRoomCount = async (room) => {
  io.to(room).emit("room:count", {
    room,
    count: await getRoomCount(room)
  });
};

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    mongo: mongoose.connection.readyState === 1 ? "connected" : "connecting"
  });
});

app.get("/api/rooms/:room/messages", async (req, res, next) => {
  try {
    const room = normalizeRoom(req.params.room);

    if (!room) {
      return res.status(400).json({ error: "Room is required." });
    }

    const messages = await Message.find({ room })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json(messages.reverse());
  } catch (error) {
    next(error);
  }
});

io.on("connection", (socket) => {
  socket.on("room:join", async ({ room, user }, callback) => {
    try {
      const nextRoom = normalizeRoom(room);
      const nextUser = normalizeUser(user);

      if (!nextRoom || !nextUser) {
        callback?.({ ok: false, error: "Name and room are required." });
        return;
      }

      if (socket.data.room) {
        socket.leave(socket.data.room);
        socket.to(socket.data.room).emit("user:left", {
          user: socket.data.user,
          room: socket.data.room
        });
        await emitRoomCount(socket.data.room);
      }

      socket.data.room = nextRoom;
      socket.data.user = nextUser;
      socket.join(nextRoom);

      const messages = await Message.find({ room: nextRoom })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();

      callback?.({ ok: true, messages: messages.reverse() });
      socket.to(nextRoom).emit("user:joined", { user: nextUser, room: nextRoom });
      await emitRoomCount(nextRoom);
    } catch (error) {
      callback?.({ ok: false, error: "Unable to join room." });
    }
  });

  socket.on("message:send", async ({ text }, callback) => {
    try {
      const room = socket.data.room;
      const user = socket.data.user;
      const cleanText = normalizeText(text);

      if (!room || !user) {
        callback?.({ ok: false, error: "Join a room before sending messages." });
        return;
      }

      if (!cleanText) {
        callback?.({ ok: false, error: "Message cannot be empty." });
        return;
      }

      const message = await Message.create({
        room,
        user,
        text: cleanText
      });

      io.to(room).emit("message:new", message.toObject());
      callback?.({ ok: true });
    } catch (error) {
      callback?.({ ok: false, error: "Unable to send message." });
    }
  });

  socket.on("typing:start", () => {
    if (socket.data.room && socket.data.user) {
      socket.to(socket.data.room).emit("typing:start", { user: socket.data.user });
    }
  });

  socket.on("typing:stop", () => {
    if (socket.data.room && socket.data.user) {
      socket.to(socket.data.room).emit("typing:stop", { user: socket.data.user });
    }
  });

  socket.on("disconnect", async () => {
    const { room, user } = socket.data;

    if (room && user) {
      socket.to(room).emit("user:left", { user, room });
      await emitRoomCount(room);
    }
  });
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "Something went wrong." });
});

if (isProduction) {
  const clientDist = path.resolve(__dirname, "../../client/dist");
  app.use(express.static(clientDist));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

await mongoose.connect(MONGO_URI);

server.listen(PORT, () => {
  console.log(`Chat server listening on port ${PORT}`);
});
