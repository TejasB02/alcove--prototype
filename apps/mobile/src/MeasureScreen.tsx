import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { IncompleteScan, roomFromMeasurements, roomFromScan, type Room } from "@alcove/core";
import { canScanRoom, scanRoom } from "../modules/alcove-ar";
import { Button, colours } from "./ui";

const SMALLEST_CM = 100;
const LARGEST_CM = 2000;

function toMillimetres(text: string): number | null {
  const cm = Number(text.replace(",", "."));
  return cm >= SMALLEST_CM && cm <= LARGEST_CM ? Math.round(cm * 10) : null;
}

export function MeasureScreen({ onRoom }: { onRoom: (room: Room, notice: string | null) => void }) {
  const [canScan, setCanScan] = useState(false);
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
      const notes = [
        needsChecking && "Check these sizes with a tape measure before you buy.",
        room.keepClear.length === 0 && "No doors were found, so leave space for them yourself.",
      ].filter(Boolean);
      onRoom(room, notes.join(" ") || null);
    } catch (e) {
      setError(e instanceof IncompleteScan ? `${e.message} Try again, or type the size in.` : "The scan didn't work. Try again, or type the size in.");
    }
  }

  function useTypedSize() {
    const [w, d] = [toMillimetres(width), toMillimetres(depth)];
    if (w === null || d === null) {
      setError(`Enter a width and length between ${SMALLEST_CM} and ${LARGEST_CM} cm.`);
      return;
    }
    onRoom(roomFromMeasurements(w, d), "Doors aren't shown, so leave space for them yourself.");
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={styles.title}>Measure your room</Text>
      {canScan ? (
        <Button primary label="Scan with the camera" onPress={scan} />
      ) : (
        <Text style={styles.text}>This phone can't scan rooms, so type the size in.</Text>
      )}
      <Text style={styles.text}>{canScan ? "Or type the size in centimetres" : "Size in centimetres"}</Text>
      <View style={styles.row}>
        <TextInput accessibilityLabel="Room width in centimetres" placeholder="Width" keyboardType="decimal-pad" value={width} onChangeText={setWidth} style={styles.input} />
        <TextInput accessibilityLabel="Room length in centimetres" placeholder="Length" keyboardType="decimal-pad" value={depth} onChangeText={setDepth} style={styles.input} />
      </View>
      <Button primary={!canScan} label="Use this size" onPress={useTypedSize} />
      {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 24, gap: 16 },
  title: { fontSize: 28, fontWeight: "600", color: colours.ink },
  text: { fontSize: 16, color: colours.ink },
  row: { flexDirection: "row", gap: 12 },
  input: { flex: 1, minWidth: 0, minHeight: 48, borderWidth: 1, borderColor: colours.line, borderRadius: 8, paddingHorizontal: 12, fontSize: 16, color: colours.ink },
  error: { fontSize: 16, color: colours.warning },
});
