const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

let streamerSocket = null;

// Viewer page
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html>
<head>
  <title>Live Stream</title>
  <style>
    body { margin: 0; background: #111; display: flex; flex-direction: column;
           align-items: center; justify-content: center; min-height: 100vh; }
    h2 { color: #fff; font-family: monospace; margin-bottom: 16px; }
    canvas { border-radius: 10px; max-width: 90vw; }
    #status { color: #aaa; font-family: monospace; margin-top: 12px; font-size: 14px; }
  </style>
</head>
<body>
  <h2>📡 Live Stream</h2>
  <canvas id="canvas" width="640" height="480"></canvas>
  <div id="status">Waiting for stream...</div>

  <script src="/socket.io/socket.io.js"></script>
  <script>
    const socket = io();
    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d');
    const status = document.getElementById('status');

    socket.on('frame', (dataUrl) => {
      status.textContent = '🔴 Live';
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      img.src = dataUrl;
    });

    socket.on('streamer-disconnected', () => {
      status.textContent = '⚫ Stream ended';
      ctx.fillStyle = '#222';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    });
  </script>
</body>
</html>`);
});

// Streamer page (you open this on your laptop)
app.get('/stream', (req, res) => {
  res.send(`<!DOCTYPE html>
<html>
<head>
  <title>Streamer</title>
  <style>
    body { margin: 0; background: #111; display: flex; flex-direction: column;
           align-items: center; justify-content: center; min-height: 100vh; }
    h2 { color: #0f0; font-family: monospace; }
    video { border-radius: 10px; max-width: 90vw; }
    #status { color: #aaa; font-family: monospace; margin-top: 12px; }
    button { margin-top: 16px; padding: 10px 28px; font-size: 16px;
             background: #e53e3e; color: #fff; border: none; border-radius: 6px; cursor: pointer; }
  </style>
</head>
<body>
  <h2>🎥 Your Camera Preview</h2>
  <video id="video" autoplay muted playsinline></video>
  <div id="status">Starting camera...</div>
  <button onclick="stopStream()">Stop Stream</button>

  <canvas id="canvas" style="display:none" width="640" height="480"></canvas>

  <script src="/socket.io/socket.io.js"></script>
  <script>
    const socket = io();
    const video = document.getElementById('video');
    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d');
    const status = document.getElementById('status');
    let interval;

    socket.emit('streamer-join');

    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        video.srcObject = stream;
        status.textContent = '🔴 Streaming live...';

        // Send frames to server every 100ms (10 FPS)
        interval = setInterval(() => {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
          socket.emit('frame', dataUrl);
        }, 100);
      } catch (err) {
        status.textContent = 'Camera error: ' + err.message;
      }
    }

    function stopStream() {
      clearInterval(interval);
      video.srcObject?.getTracks().forEach(t => t.stop());
      status.textContent = 'Stream stopped.';
    }

    startCamera();
  </script>
</body>
</html>`);
});

// Socket.io logic
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('streamer-join', () => {
    streamerSocket = socket.id;
    console.log('Streamer joined:', socket.id);
  });

  socket.on('frame', (dataUrl) => {
    // Broadcast frame to all viewers (everyone except streamer)
    socket.broadcast.emit('frame', dataUrl);
  });

  socket.on('disconnect', () => {
    if (socket.id === streamerSocket) {
      streamerSocket = null;
      io.emit('streamer-disconnected');
      console.log('Streamer disconnected');
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));