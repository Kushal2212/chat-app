const express = require("express");
const app = express();
const http = require("http").createServer(app);
const io = require("socket.io")(http);
const mongoose = require("mongoose");

// Serve static files
app.use(express.static("public"));

// ----- MONGODB ATLAS CONNECTION -----
// Replace YOUR_PASSWORD with your encoded password
const mongoURL = "mongodb+srv://dahalkushal2212:kushaldahal%40%23cluster0.olgacoq.mongodb.net/chatapp?retryWrites=true&w=majority";

mongoose.connect(mongoURL)
  .then(() => console.log("MongoDB connected"))
  .catch(err => console.log(err));

// ----- MESSAGE SCHEMA -----
const messageSchema = new mongoose.Schema({
  username: String,
  message: String,
  timestamp: { type: Date, default: Date.now }
});

const Message = mongoose.model("Message", messageSchema);

// ----- SOCKET.IO -----
io.on("connection", (socket) => {
  console.log("A user connected");

  // Send last 100 messages to new user
  Message.find().sort({ timestamp: 1 }).limit(100)
    .then(messages => {
      messages.forEach(msg => socket.emit("chat message", msg));
    })
    .catch(err => console.log(err));

  // User joined
  socket.on("user joined", (username) => {
    socket.username = username;
    io.emit("chat message", { username: "System", message: `${username} joined the chat.`, timestamp: new Date() });
  });

  // Chat message
  socket.on("chat message", async (data) => {
    // Save to DB
    const msg = new Message({ username: data.username, message: data.message });
    await msg.save();
    io.emit("chat message", { username: data.username, message: data.message, timestamp: msg.timestamp });
  });

  // User disconnect
  socket.on("disconnect", () => {
    if (socket.username) {
      io.emit("chat message", { username: "System", message: `${socket.username} left the chat.`, timestamp: new Date() });
    }
    console.log("A user disconnected");
  });
});

// Start server
http.listen(3000, () => {
  console.log("Server running on http://localhost:3000");
});
