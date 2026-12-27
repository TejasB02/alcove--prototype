import { useState } from "react";
import { StyleSheet } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useRoom } from "@alcove/core/store";
import type { Room } from "@alcove/core";
import { MeasureScreen } from "./MeasureScreen";
import { RoomScreen } from "./RoomScreen";

export default function App() {
  const setRoom = useRoom((s) => s.setRoom);
  const [notice, setNotice] = useState<string | null>(null);
  const [measured, setMeasured] = useState(false);

  function start(room: Room, message: string | null) {
    setRoom(room);
    setNotice(message);
    setMeasured(true);
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.screen}>
        {measured ? <RoomScreen notice={notice} onStartAgain={() => setMeasured(false)} /> : <MeasureScreen onRoom={start} />}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: "#fff" } });
