import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Asset } from "expo-asset";
import { products } from "@alcove/core";
import { extent, fitOf, productOf, useRoom } from "@alcove/core/store";
import { canPlaceInRoom, placeInRoom } from "../modules/alcove-ar";
import { FloorPlan } from "./FloorPlan";
import { models } from "./models";
import { Button, colours } from "./ui";

export function RoomScreen({ notice, onStartAgain }: { notice: string | null; onStartAgain: () => void }) {
  const { room, placements, add, rotate, remove } = useRoom();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [canPlace, setCanPlace] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    canPlaceInRoom().then(setCanPlace, () => setCanPlace(false));
  }, []);

  const selected = placements.find((p) => p.id === selectedId);
  const model = selected && models[selected.productId];
  const allFit = placements.every((p) => fitOf(room, p, placements).fits);
  const { width, depth } = extent(room);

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
        {placements.length === 0 ? "Add a piece to see if it fits" : allFit ? "Everything fits" : "Something doesn't fit"}
      </Text>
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
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  shelf: { flexGrow: 0 },
  shelfContent: { gap: 8 },
});
