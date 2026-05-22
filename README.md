# MERN Real-Time Chat

A production-ready MERN chat app with Socket.io rooms, live messaging, room member counts, typing indicators, and MongoDB-backed chat history.

## Features

- Join any chat room with a display name
- Send and receive real-time messages with Socket.io
- Persist chat history in MongoDB
- Load recent room history when joining
- See room occupancy and typing state
- Single deployable Node server that serves the React build in production

## Local Setup

1. Install dependencies:

   ```bash
   npm.cmd install
   ```

2. Create environment files:

   ```bash
   copy .env.example server\.env
   copy .env.example client\.env
   ```

3. Update `server/.env` with your MongoDB connection string.

4. Run the app:

   ```bash
   npm.cmd run dev
   ```

The client runs on `http://localhost:5500` and the API/socket server runs on `http://localhost:5000`.

Do not open `client/index.html` directly in the browser. React JSX is compiled by Vite, so the app must be opened from the Vite URL above.

## Production Build

```bash
npm.cmd install
npm.cmd run build
npm.cmd start
```

In production, the Express server serves the compiled React app from `client/dist`.

## Deploy

The repository includes `render.yaml` and a `Dockerfile`.

For Render:

1. Create a MongoDB Atlas cluster.
2. Create a Render Blueprint from this repo.
3. Add `MONGO_URI` as a secret environment variable.
4. Deploy. Render will build the React app and start the Node server.

For any Node host:

- Build command: `npm install && npm run build`
- Start command: `npm start`
- Required env vars: `MONGO_URI`, `PORT`
- Optional env var: `CLIENT_ORIGIN`
