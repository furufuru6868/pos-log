
import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";

import {
  getAuth,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";

import {
  getDatabase,
  ref,
  set,
  remove,
  onValue
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyCDmG-7nNjfpYccsytUgLzV89D7VR109m4",
  authDomain: "pos-log-93448.firebaseapp.com",
  databaseURL: "https://pos-log-93448-default-rtdb.asia-southeast1.firebasedatabase.app/",
  projectId: "pos-log-93448",
  storageBucket: "pos-log-93448.firebasestorage.app",
  messagingSenderId: "149555471822",
  appId: "1:149555471822:web:9621aaa705406c5180779f"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

let connected = false;
let roomId = null;
let owner = null;
let expiresAt = 0;
let unsubscribe = null;

onValue(ref(db, ".info/connected"), snapshot => {
  connected = snapshot.val() === true;
});

async function login() {
  await auth.authStateReady();

  if (auth.currentUser) {
    return auth.currentUser;
  }

  const result = await signInAnonymously(auth);
  return result.user;
}

function generateRoomId() {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(16)),
    b => b.toString(16).padStart(2, "0")
  ).join("");
}

async function createRoom() {
  if (!navigator.onLine) {
    throw new Error("ネット接続が必要です");
  }

  const user = await login();

  if (!connected) {
    throw new Error("通信準備中です。再度お試しください");
  }

  if (roomId) await closeRoom();

  const id = generateRoomId();
  const expiry = Date.now() + 8 * 60 * 60 * 1000;

  await set(ref(db, "rooms/" + id), {
    owner: user.uid,
    expiresAt: expiry,
    display: JSON.stringify({
      items: [],
      total: 0,
      received: null,
      change: null,
      updatedAt: Date.now()
    })
  });

  roomId = id;
  owner = user.uid;
  expiresAt = expiry;

  const url = new URL(
    "./customer.html",
    import.meta.url
  );

  url.hash = id;

  return url.href;
}

async function sendDisplay(data) {
  if (!roomId || !connected ||
      Date.now() >= expiresAt) {
    return false;
  }

  const display = JSON.stringify({
    ...data,
    updatedAt: Date.now()
  });

  if (display.length > 20000) {
    throw new Error("送信データが大きすぎます");
  }

  await set(ref(db, "rooms/" + roomId), {
    owner,
    expiresAt,
    display
  });

  return true;
}

async function joinRoom(id, callback, onError) {
  if (!/^[a-f0-9]{32}$/.test(id)) {
    throw new Error("接続用リンクが正しくありません");
  }

  await login();

  if (unsubscribe) unsubscribe();

  unsubscribe = onValue(
    ref(db, "rooms/" + id),
    snapshot => {
      const room = snapshot.val();

      if (!room || room.expiresAt <= Date.now()) {
        callback(null);
        return;
      }

      try {
        callback({
          ...JSON.parse(room.display),
          expiresAt: room.expiresAt
        });
      } catch {
        callback(null);
      }
    },
    error => {
      if (onError) onError(error);
    }
  );
}

async function closeRoom() {
  if (!roomId) return;

  if (!connected) {
    throw new Error("ネット接続後に終了してください");
  }

  await remove(ref(db, "rooms/" + roomId));

  roomId = null;
  owner = null;
  expiresAt = 0;
}

window.POSLink = {
  createRoom,
  sendDisplay,
  joinRoom,
  closeRoom,
  isConnected: () => connected,
  hasRoom: () => roomId !== null,
  getExpiry: () => expiresAt
};
