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
    }
  }
};

export default config;
