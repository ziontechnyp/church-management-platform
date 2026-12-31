/// <reference types="@capacitor-firebase/messaging" />
import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.ziontechnyp.churchplatform",
  appName: "Zion Church",
  webDir: "docs/user",
  backgroundColor: "#f5f7f3",
  server: {
    androidScheme: "https",
    iosScheme: "capacitor"
  },
  plugins: {
    FirebaseMessaging: {
      presentationOptions: ["alert", "badge", "sound"]
    },
    StatusBar: {
      style: "LIGHT",
      backgroundColor: "#142d36",
      overlaysWebView: false
    },
    SplashScreen: {
      launchShowDuration: 1100,
      launchAutoHide: true,
      backgroundColor: "#f5f7f3",
      showSpinner: false,
      androidScaleType: "CENTER_INSIDE"
    }
  }
};

export default config;
