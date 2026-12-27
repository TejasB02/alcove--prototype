import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Asset } from "expo-asset";
import { doorwayCm, doorwayWidth, parseCm, products } from "@alcove/core";
import { doorwayChecks, extent, fitOf, productOf, useRoom } from "@alcove/core/store";
import { canPlaceInRoom, placeInRoom } from "../modules/alcove-ar";
import { FloorPlan } from "./FloorPlan";
import { models } from "./models";
import { Button, colours } from "./ui";

export function RoomScreen({ notice, onStartAgain }: { notice: string | null; onStartAgain: () => void }) {
  const { room, placements, accessWidth, setAccessWidth, add, rotate, remove } = useRoom();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [doorwayText, setDoorwayText] = useState(accessWidth ? String(accessWidth / 10) : "");
  const [canPlace, setCanPlace] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    canPlaceInRoom().then(setCanPlace, () => setCanPlace(false));
  }, []);

  const selected = placements.find((p) => p.id === selectedId);
  const model = selected && models[selected.productId];
  const allFit = placements.every((p) => fitOf(room, p, placements).fits);
  const { width, depth } = extent(room);
  const deliveries = doorwayChecks(placements, room, accessWidth);
  const doorway = doorwayWidth(room, null);

  async function seeInRoom(source: number, name: string) {
    setError(null);
    try {
      const asset = await Asset.fromModule(source).downloadAsync();
      if (!asset.localUri) throw new Error("The model was not saved.");
      await placeInRoom(asset.localUri, name);
    } catch {
      setError("Couldn't open the camera view. Try again.");
    }
  }

  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.size}>
        {Math.round(width / 10)} × {Math.round(depth / 10)} cm
      </Text>
      {notice && <Text style={styles.text}>{notice}</Text>}
      <Text accessibilityLiveRegion="polite" style={[styles.text, { color: allFit ? colours.fits : colours.warning }]}>
        {placements.length === 0 ? "Add a piece to see if it fits" : allFit ? "Everything fits the room" : "Something doesn't fit the room"}
      </Text>
      <View style={styles.doorway}>
        <Text style={[styles.text, styles.grow]}>Narrowest doorway on the way in</Text>
        <TextInput
          accessibilityLabel="Narrowest doorway on the way in, in centimetres"
          placeholder={doorway ? `${Math.round(doorway / 10)} cm` : "cm"}
          keyboardType="decimal-pad"
          value={doorwayText}
          onChangeText={(text) => {
            setDoorwayText(text);
            setAccessWidth(parseCm(text, doorwayCm));
          }}
          style={styles.input}
        />
      </View>
      {deliveries.map((d) => (
        <Text key={d.productId} accessibilityLiveRegion="polite" style={[styles.text, { color: d.verdict === "fits" ? colours.fits : colours.warning }]}>
          {d.message}
        </Text>
      ))}
      <FloorPlan selectedId={selectedId} onSelect={setSelectedId} />
      {error && <Text accessibilityRole="alert" style={[styles.text, { color: colours.warning }]}>{error}</Text>}
      {selected ? (
        <View style={styles.actions}>
          {canPlace && model !== undefined && (
            <Button primary label="See it in your room" onPress={() => seeInRoom(model, productOf(selected).name)} />
          )}
          <Button label="Turn" onPress={() => rotate(selected.id)} />
          <Button label="Remove" onPress={() => remove(selected.id)} />
          <Button label="Done" onPress={() => setSelectedId(null)} />
        </View>
      ) : (
        <ScrollView horizontal style={styles.shelf} contentContainerStyle={styles.shelfContent}>
          {products.map((p) => (
            <Button key={p.id} label={`${p.name} · £${p.pricePence / 100}`} onPress={() => add(p.id)} />
          ))}
          <Button label="Measure again" onPress={onStartAgain} />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16, gap: 8 },
  size: { fontSize: 22, fontWeight: "600", color: colours.ink },
  text: { fontSize: 16, color: colours.ink },
  doorway: { flexDirection: "row", alignItems: "center", gap: 8 },
  grow: { flex: 1 },
  input: { width: 90, minHeight: 44, borderWidth: 1, borderColor: colours.line, borderRadius: 8, paddingHorizontal: 12, fontSize: 16, color: colours.ink },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  shelf: { flexGrow: 0 },
  shelfContent: { gap: 8 },
});
