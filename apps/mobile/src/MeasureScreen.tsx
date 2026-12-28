import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { IncompleteScan, palette, parseCm, roomCm, roomFromMeasurements, roomFromScan, type Room } from "@alcove/core";
import { canScanRoom, scanRoom } from "../modules/alcove-ar";
import { PlanScreen, type PlanImage } from "./PlanScreen";
import { Button, fonts, LogoMark, ON_CLARET, shared, Wordmark } from "./ui";

const CHECK_SIZES = "Check these sizes with a tape measure before you buy.";
const NO_DOORS = "No doors are shown, so leave space for them yourself.";

function notesFor(room: Room, needsChecking: boolean): string | null {
  return [needsChecking && CHECK_SIZES, room.keepClear.length === 0 && NO_DOORS].filter(Boolean).join(" ") || null;
}

interface Props {
  onRoom: (room: Room, notice: string | null) => void;
  /** Goes back to the room already measured, if there is one. */
  onReturn: (() => void) | null;
}

export function MeasureScreen({ onRoom, onReturn }: Props) {
  const window = useWindowDimensions();
  const isWide = window.width > window.height;
  const [canScan, setCanScan] = useState(false);
  const [plan, setPlan] = useState<PlanImage | null>(null);
  const [width, setWidth] = useState("");
  const [depth, setDepth] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    canScanRoom().then(setCanScan, () => setCanScan(false));
  }, []);

  async function scan() {
    setError(null);
    try {
      const result = await scanRoom();
      if (!result) return; // The shopper closed the scanner.
      const { room, needsChecking } = roomFromScan(result);
      onRoom(room, notesFor(room, needsChecking));
    } catch (e) {
      setError(e instanceof IncompleteScan ? `${e.message} Try again, or use another way below.` : "The scan didn't work. Try again, or use another way below.");
    }
  }

  async function choosePlan() {
    setError(null);
    try {
      const { assets } = await ImagePicker.launchImageLibraryAsync({ mediaTypes: "images" });
      const image = assets?.[0];
      if (image) setPlan({ uri: image.uri, width: image.width, height: image.height });
    } catch {
      setError("Couldn't open that image. Try another one.");
    }
  }

  function useTypedSize() {
    const [w, d] = [parseCm(width, roomCm), parseCm(depth, roomCm)];
    if (w === null || d === null) {
      setError(`Enter a width and length between ${roomCm.min} and ${roomCm.max} cm.`);
      return;
    }
    onRoom(roomFromMeasurements(w, d), NO_DOORS);
  }

  if (plan) {
    return <PlanScreen image={plan} onCancel={() => setPlan(null)} onRoom={(room) => onRoom(room, notesFor(room, true))} />;
  }

  return (
    <ScrollView contentContainerStyle={[styles.page, isWide && styles.side]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View style={[styles.brand, isWide && styles.brandSide]}>
        <LogoMark size={window.height < 500 ? 120 : 168} />
        <Wordmark width={190} />
        <Text style={styles.tagline}>Independent furniture, true to scale</Text>
      </View>
      <View style={[styles.content, isWide && styles.contentSide]}>
        <Text accessibilityRole="header" style={styles.title}>Measure your room</Text>
        {onReturn && <Button label="Go back to your room" onPress={onReturn} />}
        {canScan ? (
          <Button primary label="Scan with the camera" onPress={scan} />
        ) : (
          <Text style={shared.text}>This phone can't scan rooms. Use a floor plan or type the size instead.</Text>
        )}
        <Button primary={!canScan} label="Use a floor plan image" onPress={choosePlan} />
        <View style={styles.typed}>
          <Text style={shared.text}>Or type the size in centimetres</Text>
          <View style={styles.row}>
            <TextInput accessibilityLabel="Room width in centimetres" placeholder="Width" placeholderTextColor={palette.muted} keyboardType="decimal-pad" value={width} onChangeText={setWidth} style={[shared.input, styles.input]} />
            <TextInput accessibilityLabel="Room length in centimetres" placeholder="Length" placeholderTextColor={palette.muted} keyboardType="decimal-pad" value={depth} onChangeText={setDepth} style={[shared.input, styles.input]} />
          </View>
          <Button label="Use this size" onPress={useTypedSize} />
        </View>
        {error && <Text accessibilityRole="alert" style={[shared.text, shared.warning]}>{error}</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  brand: { alignItems: "center", gap: 12, paddingTop: 20, paddingBottom: 28, backgroundColor: palette.claret },
  tagline: { fontFamily: fonts.sans, fontSize: 15, color: ON_CLARET },
  side: { flexDirection: "row" },
  brandSide: { flex: 2, justifyContent: "center" },
  content: { padding: 24, gap: 16, width: "100%", maxWidth: 560, alignSelf: "center" },
  contentSide: { flex: 3, width: "auto", maxWidth: 640 },
  title: { ...shared.title, fontSize: 28, lineHeight: 38 },
  typed: { gap: 12, marginTop: 8, paddingTop: 20, borderTopWidth: 1, borderTopColor: palette.line },
  row: { flexDirection: "row", gap: 12 },
  input: { flex: 1, minWidth: 0 },
});
