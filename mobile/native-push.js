import { Capacitor } from "@capacitor/core";
import { FirebaseMessaging } from "@capacitor-firebase/messaging";
import { LocalNotifications } from "@capacitor/local-notifications";

const native = Capacitor.isNativePlatform();
let currentChurch = "";
let currentApi = "";
let cachedToken = "";
let listenerSetup;

function emit(name, detail) {
  if (name === "zion:push-open") window.__ZION_PENDING_PUSH = detail || {};
  window.dispatchEvent(new CustomEvent(name, { detail: detail || {} }));
}

async function setupListeners() {
  if (!native) return;
  if (listenerSetup) return listenerSetup;
  listenerSetup = Promise.all([
    FirebaseMessaging.addListener("notificationActionPerformed", event => {
      emit("zion:push-open", event?.notification?.data || {});
    }),
    FirebaseMessaging.addListener("tokenReceived", event => {
      const token = event?.token || "";
      if (token && currentChurch && currentApi) {
        cachedToken = token;
        saveToken(currentChurch, currentApi, token).catch(error => console.warn("Could not refresh the push token.", error));
      }
    }),
    FirebaseMessaging.addListener("notificationReceived", async event => {
      const notification = event?.notification || {};
      emit("zion:push-received", notification);
      if (Capacitor.getPlatform() === "android" && (notification.title || notification.body)) {
        try {
          await LocalNotifications.schedule({
            notifications: [{
              id: Math.max(1, Date.now() % 2147483647),
              title: notification.title || "Zion Church",
              body: notification.body || "",
              channelId: "zion_announcements",
              schedule: { at: new Date(Date.now() + 300) },
              extra: notification.data || {}
            }]
          });
        } catch (error) {
          console.warn("Could not show the foreground notification.", error);
        }
      }
    }),
    LocalNotifications.addListener("localNotificationActionPerformed", event => {
      emit("zion:push-open", event?.notification?.extra || {});
    })
  ]);
  return listenerSetup;
}

async function saveToken(churchId, apiBaseUrl, token) {
  const response = await fetch(apiBaseUrl + "/api/push/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({
      church_id: churchId,
      token,
      platform: Capacitor.getPlatform()
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The app could not register this device for notifications.");
  return data;
}

async function enable(options = {}) {
  if (!native) return { ok: false, reason: "not_native" };
  currentChurch = options.churchId || currentChurch;
  currentApi = options.apiBaseUrl || currentApi;
  if (!currentChurch) throw new Error("Choose your church first.");
  if (!currentApi) throw new Error("The Zion API address is missing.");

  await setupListeners();

  let permission = await FirebaseMessaging.checkPermissions();
  if (permission.receive !== "granted") {
    if (options.requestPermission === false) return { ok: false, reason: "permission_not_granted" };
    permission = await FirebaseMessaging.requestPermissions();
  }
  if (permission.receive !== "granted") {
    throw new Error("Notification permission was not granted. Enable notifications in your device settings.");
  }

  if (Capacitor.getPlatform() === "android") {
    try {
      const localPermission = await LocalNotifications.checkPermissions();
      if (localPermission.display !== "granted") await LocalNotifications.requestPermissions();
      await LocalNotifications.createChannel({
        id: "zion_announcements",
        name: "Church announcements",
        description: "Updates and announcements from your church",
        importance: 4,
        visibility: 1,
        sound: "default"
      });
    } catch (error) {
      console.warn("Android notification channel setup warning.", error);
    }
  }

  const result = await FirebaseMessaging.getToken();
  const token = result?.token || "";
  if (!token) throw new Error("Firebase did not return a native FCM token. Check the Firebase Android/iOS setup.");
  cachedToken = token;
  const saved = await saveToken(currentChurch, currentApi, cachedToken);
  return saved;
}

async function disable() {
  if (!native) return { ok: false, reason: "not_native" };
  if (cachedToken && currentApi) {
    const response = await fetch(currentApi + "/api/push/unregister", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ token: cachedToken })
    });
    if (!response.ok) throw new Error("Could not remove this device from the church notification list.");
  }
  try { await FirebaseMessaging.deleteToken(); } catch (error) {
    console.warn("The device token could not be deleted locally.", error);
  }
  cachedToken = "";
  return { ok: true };
}

async function refresh(options = {}) {
  if (!native) return { ok: false, reason: "not_native" };
  currentChurch = options.churchId || currentChurch;
  currentApi = options.apiBaseUrl || currentApi;
  if (!currentChurch || !currentApi) return { ok: false, reason: "missing_context" };
  return enable({ ...options, requestPermission: false });
}

if (native) setupListeners().catch(error => console.error("Native push listeners could not start.", error));

window.ZionNativePush = {
  isNative: () => native,
  enable,
  disable,
  isEnabled: () => Boolean(cachedToken),
  refresh
};
