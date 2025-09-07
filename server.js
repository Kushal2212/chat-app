const express = require("express");
const app = express();
const http = require("http").createServer(app);
const io = require("socket.io")(http);
const mongoose = require("mongoose");

// Serve static files
app.use(express.static("public"));

// ----- MongoDB connection -----
const mongoURL =
  "mongodb+srv://dahalkushal2212:kushal123@cluster0.olgacoq.mongodb.net/chatapp?retryWrites=true&w=majority";

mongoose
  .connect(mongoURL)
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.log("MongoDB connection error:", err));

// ----- Message schema -----
const messageSchema = new mongoose.Schema({
  username: String,
  message: String,
  room: String,
  timestamp: { type: Date, default: Date.now },
});

const Message = mongoose.model("Message", messageSchema);

// Track users per room
const usersInRoom = {};

io.on("connection", (socket) => {
  console.log("A user connected");

  // ----- Join room -----
  socket.on("join room", async ({ username, room }) => {
    socket.username = username;
    socket.room = room;
    socket.join(room);

    if (!usersInRoom[room]) usersInRoom[room] = [];
    if (!usersInRoom[room].includes(username)) usersInRoom[room].push(username);

    // Broadcast system message
    io.to(room).emit("chat message", {
      username: "System",
      message: `${username} joined ${room}`,
      timestamp: new Date(),
    });

    // Send online users list
    io.to(room).emit("online users", usersInRoom[room]);

    // Send last 100 messages in room
    try {
      const messages = await Message.find({ room })
        .sort({ timestamp: 1 })
        .limit(100);
      messages.forEach((msg) => socket.emit("chat message", msg));
    } catch (err) {
      console.error(err);
    }
  });

  socket.on("online users", (users) => {
    onlineUsersList.innerHTML = "";
    users.forEach((u) => {
      const li = document.createElement("li");

      const avatar = document.createElement("div");
      avatar.classList.add("user-avatar");
      avatar.style.backgroundColor = getColorForName(u);
      avatar.textContent = u.charAt(0).toUpperCase();

      const nameSpan = document.createElement("span");
      nameSpan.textContent = u;

      li.appendChild(avatar);
      li.appendChild(nameSpan);

      li.onclick = () => {
        const privateMsg = prompt(`Send private message to ${u}:`);
        if (privateMsg)
          socket.emit("private message", {
            toUsername: u,
            message: privateMsg,
          });
      };

      onlineUsersList.appendChild(li);
    });
  });

  // ----- Chat message -----
  socket.on("chat message", (data) => {
    const li = document.createElement("li");

    if (data.username === "System") {
      li.textContent = `[${formatTime(data.timestamp)}] ${data.message}`;
      li.classList.add("system");
    } else {
      const avatar = document.createElement("div");
      avatar.classList.add("message-avatar");
      avatar.style.backgroundColor = getColorForName(data.username);
      avatar.textContent = data.username.charAt(0).toUpperCase();

      const messageContent = document.createElement("div");
      messageContent.classList.add("message-content");

      const usernameSpan = document.createElement("span");
      usernameSpan.textContent = `${data.username}: `;
      usernameSpan.classList.add("username");
      usernameSpan.style.color = getColorForName(data.username);

      messageContent.appendChild(usernameSpan);
      messageContent.appendChild(document.createTextNode(data.message));

      li.appendChild(avatar);
      li.appendChild(messageContent);
    }

    messages.appendChild(li);
    messages.scrollTop = messages.scrollHeight;
  });

  // ----- Typing indicator -----
  socket.on("typing", () => {
    if (socket.room) socket.to(socket.room).emit("typing", socket.username);
  });

  socket.on("stop typing", () => {
    if (socket.room)
      socket.to(socket.room).emit("stop typing", socket.username);
  });

  // ----- Private messages -----
  socket.on("private message", ({ toUsername, message }) => {
    if (!socket.room) return;
    const clients = Array.from(io.sockets.adapter.rooms.get(socket.room) || []);
    clients.forEach((clientId) => {
      const clientSocket = io.sockets.sockets.get(clientId);
      if (clientSocket.username === toUsername) {
        clientSocket.emit("private message", {
          from: socket.username,
          message,
          timestamp: new Date(),
        });
      }
    });
  });

  // ----- Disconnect -----
  socket.on("disconnect", () => {
    if (socket.username && socket.room) {
      usersInRoom[socket.room] = usersInRoom[socket.room].filter(
        (u) => u !== socket.username
      );

      io.to(socket.room).emit("chat message", {
        username: "System",
        message: `${socket.username} left ${socket.room}`,
        timestamp: new Date(),
      });
      io.to(socket.room).emit("online users", usersInRoom[socket.room]);
    }
    console.log("A user disconnected");
  });
});

// Start server
http.listen(3000, () => {
  console.log("Server running on http://localhost:3000");
});
