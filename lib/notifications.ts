import firestore from "@react-native-firebase/firestore";
import messaging from "@react-native-firebase/messaging";
import { PermissionsAndroid, Platform } from "react-native";

export type PriceAlert = {
  symbol: string;
  high?: number;
  low?: number;
  enabled: boolean;
};

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === "android") {
    if (Platform.Version >= 33) {
      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
      );
      return result === PermissionsAndroid.RESULTS.GRANTED;
    }
    return true;
  }
  const status = await messaging().requestPermission();
  return (
    status === messaging.AuthorizationStatus.AUTHORIZED ||
    status === messaging.AuthorizationStatus.PROVISIONAL
  );
}

export async function saveFcmToken(uid: string): Promise<void> {
  const token = await messaging().getToken();
  await firestore().doc(`users/${uid}/config/fcmToken`).set({ token });
}

export async function saveAlert(uid: string, alert: PriceAlert): Promise<void> {
  await firestore()
    .doc(`users/${uid}/alerts/${alert.symbol}`)
    .set(alert, { merge: true });
}

export async function getAlert(
  uid: string,
  symbol: string
): Promise<PriceAlert | null> {
  const snap = await firestore().doc(`users/${uid}/alerts/${symbol}`).get();
  return snap.exists() ? (snap.data() as PriceAlert) : null;
}

export async function deleteAlert(uid: string, symbol: string): Promise<void> {
  await firestore().doc(`users/${uid}/alerts/${symbol}`).delete();
}