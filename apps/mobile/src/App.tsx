import { useEffect, useState } from "react";
import { BackHandler, StyleSheet, View } from "react-native";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Cabin_400Regular } from "@expo-google-fonts/cabin/400Regular";
import { Cabin_600SemiBold } from "@expo-google-fonts/cabin/600SemiBold";
import { LibreCaslonText_400Regular } from "@expo-google-fonts/libre-caslon-text/400Regular";
import { LibreCaslonText_400Regular_Italic } from "@expo-google-fonts/libre-caslon-text/400Regular_Italic";
import { useRoom } from "@alcove/core/store";
import { trackUndo } from "@alcove/core/undo";
import { palette, type Room } from "@alcove/core";
import { MeasureScreen } from "./MeasureScreen";
import { RoomScreen } from "./RoomScreen";
import { fonts } from "./ui";

export default function App() {
  const setRoom = useRoom((s) => s.setRoom);
  const [notice, setNotice] = useState<string | null>(null);
  const [inRoom, setInRoom] = useState(false);
  const hasRoom = useRoom((s) => s.isOwnRoom);
  const [fontsLoaded, fontError] = useFonts({
    [fonts.sans]: Cabin_400Regular,
    [fonts.bold]: Cabin_600SemiBold,
    [fonts.serif]: LibreCaslonText_400Regular,
    [fonts.serifItalic]: LibreCaslonText_400Regular_Italic,
  });

  function start(room: Room, message: string | null) {
    setRoom(room);
    setNotice(message);
    setInRoom(true);
  }

  useEffect(trackUndo, []);

  // Android's Back goes from the room to measuring, instead of closing the app.
  useEffect(() => {
    if (!inRoom) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      setInRoom(false);
      return true;
    });
    return () => back.remove();
  }, [inRoom]);

  // The fonts ship with the app, so this lasts a moment. If they fail, the phone's own font is used.
  if (!fontsLoaded && !fontError) return <View style={styles.top} />;

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {/* Claret behind the status bar, ivory behind the home bar. */}
      <SafeAreaView edges={["top", "left", "right"]} style={styles.top}>
        <SafeAreaView edges={["bottom"]} style={styles.screen}>
          {inRoom ? <RoomScreen notice={notice} onBack={() => setInRoom(false)} /> : <MeasureScreen onRoom={start} onReturn={hasRoom ? () => setInRoom(true) : null} />}
        </SafeAreaView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  top: { flex: 1, backgroundColor: palette.claret },
  screen: { flex: 1, backgroundColor: palette.ivory },
});
