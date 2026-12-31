import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Share } from "@capacitor/share";
import { StatusBar, Style } from "@capacitor/status-bar";
import { SplashScreen } from "@capacitor/splash-screen";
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

function localNotificationId(value) {
  let hash = 2166136261;
  for (const character of String(value || "")) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2147483646 + 1;
}

async function scheduleEventReminder(options = {}) {
  if (!native) throw new Error("Event reminders are available in the installed Zion Church app.");
  const eventId = String(options.eventId || "");
  const startAt = new Date(options.startAt || "");
  if (!eventId || Number.isNaN(startAt.getTime())) throw new Error("This event does not have a valid start time.");
  if (startAt.getTime() <= Date.now()) throw new Error("This event has already started.");
  const permission = await LocalNotifications.checkPermissions();
  if (permission.display !== "granted") {
    const requested = await LocalNotifications.requestPermissions();
    if (requested.display !== "granted") throw new Error("Notification permission was not granted for event reminders.");
  }
  if (Capacitor.getPlatform() === "android") {
    await LocalNotifications.createChannel({
      id: "zion_announcements",
      name: "Church announcements",
      description: "Church announcements and event reminders",
      importance: 4,
      visibility: 1,
      sound: "default"
    });
  }
  const reminderAt = new Date(Math.max(Date.now() + 5000, startAt.getTime() - 30 * 60 * 1000));
  const link = new URL("https://ziontechnyp.github.io/church-management-platform/user/");
  if (options.churchId) link.searchParams.set("church_id", String(options.churchId));
  link.searchParams.set("tab", "events");
  link.searchParams.set("item_id", eventId);
  const when = startAt.toLocaleString();
  await LocalNotifications.schedule({
    notifications: [{
      id: localNotificationId(eventId),
      title: "Coming up: " + String(options.title || "Church event"),
      body: "Starts at " + when + (options.venue ? " · " + String(options.venue) : ""),
      channelId: "zion_announcements",
      schedule: { at: reminderAt },
      sound: "default",
      extra: { link: link.href, eventId }
    }]
  });
  return { ok: true, reminderAt: reminderAt.toISOString() };
}

async function cancelEventReminder(eventId) {
  if (!native) return { ok: false, reason: "not_native" };
  await LocalNotifications.cancel({ notifications: [{ id: localNotificationId(eventId) }] });
  return { ok: true };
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

async function initializeNativeExperience() {
  if (!native) return;
  try {
    await StatusBar.setStyle({ style: Style.Light });
    if (Capacitor.getPlatform() === "android") {
      await StatusBar.setBackgroundColor({ color: "#142d36" });
    }
  } catch (error) {
    console.warn("Native status bar setup could not be applied.", error);
  }
  try { await SplashScreen.hide(); } catch (error) {
    console.warn("Splash screen was already hidden.", error);
  }
  try {
    await App.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack) window.history.back();
      else App.exitApp();
    });
  } catch (error) {
    console.warn("Native back-button listener could not be registered.", error);
  }
}

async function openExternal(url) {
  const safe = new URL(String(url || ""));
  if (safe.protocol !== "https:" && safe.protocol !== "http:") {
    throw new Error("Only secure web links can be opened.");
  }
  if (native) return Browser.open({ url: safe.href });
  window.open(safe.href, "_blank", "noopener,noreferrer");
  return { ok: true };
}

async function shareContent(options = {}) {
  const payload = {
    title: String(options.title || "Zion Church"),
    text: String(options.text || ""),
    url: String(options.url || "")
  };
  if (native) return Share.share(payload);
  if (navigator.share) return navigator.share(payload);
  const copyText = [payload.text, payload.url].filter(Boolean).join("\n");
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(copyText);
    return { ok: true, copied: true };
  }
  throw new Error("Sharing is not supported by this browser.");
}

if (native) {
  setupListeners().catch(error => console.error("Native push listeners could not start.", error));
  initializeNativeExperience().catch(error => console.error("Native app setup failed.", error));
}

window.ZionNativePush = {
  isNative: () => native,
  enable,
  disable,
  isEnabled: () => Boolean(cachedToken),
  refresh,
  openExternal,
  share: shareContent,
  scheduleEventReminder,
  cancelEventReminder
};
