import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Hash,
  LogIn,
  LogOut,
  MessageCircle,
  Send,
  UsersRound,
  Wifi,
  WifiOff
} from "lucide-react";
import { API_URL, socket } from "./socket";

const initialForm = {
  user: "",
  room: "general"
};

const formatTime = (value) =>
  new Intl.DateTimeFormat([], {
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));

function App() {
  const [joinForm, setJoinForm] = useState(initialForm);
  const [session, setSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState("");
  const [status, setStatus] = useState("disconnected");
  const [notice, setNotice] = useState("");
  const [roomCount, setRoomCount] = useState(0);
  const [typingUsers, setTypingUsers] = useState([]);
  const messagesEndRef = useRef(null);
  const typingTimerRef = useRef(null);

  const typingLabel = useMemo(() => {
    const visibleUsers = typingUsers.filter((name) => name !== session?.user);

    if (visibleUsers.length === 0) {
      return "";
    }

    if (visibleUsers.length === 1) {
      return `${visibleUsers[0]} is typing`;
    }

    return `${visibleUsers.slice(0, 2).join(", ")} are typing`;
  }, [session?.user, typingUsers]);

  useEffect(() => {
    const onConnect = () => setStatus("connected");
    const onDisconnect = () => setStatus("disconnected");
    const onMessage = (message) => setMessages((current) => [...current, message]);
    const onJoined = ({ user }) => setNotice(`${user} joined the room`);
    const onLeft = ({ user }) => setNotice(`${user} left the room`);
    const onRoomCount = ({ count }) => setRoomCount(count);
    const onTypingStart = ({ user }) => {
      setTypingUsers((current) => (current.includes(user) ? current : [...current, user]));
    };
    const onTypingStop = ({ user }) => {
      setTypingUsers((current) => current.filter((name) => name !== user));
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("message:new", onMessage);
    socket.on("user:joined", onJoined);
    socket.on("user:left", onLeft);
    socket.on("room:count", onRoomCount);
    socket.on("typing:start", onTypingStart);
    socket.on("typing:stop", onTypingStop);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("message:new", onMessage);
      socket.off("user:joined", onJoined);
      socket.off("user:left", onLeft);
      socket.off("room:count", onRoomCount);
      socket.off("typing:start", onTypingStart);
      socket.off("typing:stop", onTypingStop);
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!notice) {
      return undefined;
    }

    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const handleJoinChange = (event) => {
    const { name, value } = event.target;
    setJoinForm((current) => ({ ...current, [name]: value }));
  };

  const joinRoom = (event) => {
    event.preventDefault();

    const user = joinForm.user.trim();
    const room = joinForm.room.trim();

    if (!user || !room) {
      setNotice("Enter your name and room");
      return;
    }

    if (!socket.connected) {
      socket.connect();
    }

    socket.emit("room:join", { user, room }, (response) => {
      if (!response?.ok) {
        setNotice(response?.error || "Could not join room");
        return;
      }

      setSession({ user, room });
      setMessages(response.messages || []);
      setTypingUsers([]);
      setNotice(`Joined #${room}`);
    });
  };

  const leaveRoom = () => {
    socket.disconnect();
    setSession(null);
    setMessages([]);
    setMessageText("");
    setTypingUsers([]);
    setRoomCount(0);
    setNotice("You left the room");
  };

  const sendMessage = (event) => {
    event.preventDefault();
    const text = messageText.trim();

    if (!text) {
      return;
    }

    socket.emit("message:send", { text }, (response) => {
      if (!response?.ok) {
        setNotice(response?.error || "Message failed");
      }
    });

    socket.emit("typing:stop");
    setMessageText("");
  };

  const handleMessageChange = (event) => {
    setMessageText(event.target.value);

    if (!session) {
      return;
    }

    socket.emit("typing:start");
    window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      socket.emit("typing:stop");
    }, 900);
  };

  return (
    <main className="app-shell">
      <section className="chat-layout" aria-label="Realtime chat">
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-mark">
              <MessageCircle size={24} aria-hidden="true" />
            </div>
            <div>
              <h1>Live Chat</h1>
              <p>MERN + Socket.io</p>
            </div>
          </div>

          <form className="join-form" onSubmit={joinRoom}>
            <label>
              Display name
              <input
                autoComplete="name"
                name="user"
                maxLength={40}
                onChange={handleJoinChange}
                placeholder="Ada"
                value={joinForm.user}
              />
            </label>

            <label>
              Room
              <span className="input-with-icon">
                <Hash size={16} aria-hidden="true" />
                <input
                  autoComplete="off"
                  name="room"
                  maxLength={60}
                  onChange={handleJoinChange}
                  placeholder="general"
                  value={joinForm.room}
                />
              </span>
            </label>

            <button className="primary-button" type="submit">
              <LogIn size={18} aria-hidden="true" />
              Join room
            </button>
          </form>

          <div className="room-panel">
            <div className="metric">
              <UsersRound size={18} aria-hidden="true" />
              <span>{roomCount}</span>
              <small>online</small>
            </div>
            <div className={`status-pill ${status}`}>
              {status === "connected" ? (
                <Wifi size={16} aria-hidden="true" />
              ) : (
                <WifiOff size={16} aria-hidden="true" />
              )}
              {status}
            </div>
          </div>

          <p className="server-url">{API_URL}</p>
        </aside>

        <section className="chat-window">
          <header className="chat-header">
            <div>
              <span className="eyebrow">Room</span>
              <h2>{session ? `#${session.room}` : "Join a room"}</h2>
            </div>

            {session && (
              <button className="ghost-button" type="button" onClick={leaveRoom}>
                <LogOut size={18} aria-hidden="true" />
                Leave
              </button>
            )}
          </header>

          <div className="messages" role="log" aria-live="polite">
            {!session && (
              <div className="empty-state">
                <MessageCircle size={36} aria-hidden="true" />
                <h3>Pick a room and start chatting.</h3>
                <p>Messages are delivered in real time and saved to MongoDB.</p>
              </div>
            )}

            {session &&
              messages.map((message) => {
                const mine = message.user === session.user;
                return (
                  <article
                    className={`message ${mine ? "mine" : ""}`}
                    key={message._id || `${message.user}-${message.createdAt}-${message.text}`}
                  >
                    <div className="message-meta">
                      <strong>{message.user}</strong>
                      <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
                    </div>
                    <p>{message.text}</p>
                  </article>
                );
              })}

            <div ref={messagesEndRef} />
          </div>

          <div className="activity-row">
            <span>{typingLabel}</span>
            <span>{notice}</span>
          </div>

          <form className="composer" onSubmit={sendMessage}>
            <input
              aria-label="Message"
              disabled={!session}
              maxLength={1000}
              onChange={handleMessageChange}
              placeholder={session ? "Write a message" : "Join a room to send messages"}
              value={messageText}
            />
            <button
              aria-label="Send message"
              className="send-button"
              disabled={!session || !messageText.trim()}
              type="submit"
            >
              <Send size={20} aria-hidden="true" />
            </button>
          </form>
        </section>
      </section>
    </main>
  );
}

export default App;
