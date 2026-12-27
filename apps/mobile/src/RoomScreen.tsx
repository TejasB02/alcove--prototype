import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Asset } from "expo-asset";
import { describeFit, doorwayCm, doorwayWidth, formatPounds, palette, parseCm, products } from "@alcove/core";
import { doorwayChecks, extent, fitOf, productOf, useRoom } from "@alcove/core/store";
import { canPlaceInRoom, placeInRoom } from "../modules/alcove-ar";
import { FloorPlan } from "./FloorPlan";
import { models } from "./models";
import { Button, fonts, LogoMark, ON_CLARET, ProductSymbol, shared } from "./ui";

const VERDICT_MARK = { fits: "✓", tight: "!", "too-big": "✕" };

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
      <View style={styles.head}>
        <LogoMark size={44} />
        <View style={styles.grow}>
          <Text style={styles.eyebrow}>Your room</Text>
          <Text accessibilityRole="header" style={styles.size}>
            {Math.round(width / 10)} × {Math.round(depth / 10)} cm
          </Text>
        </View>
        <Button onClaret label="Measure again" onPress={onStartAgain} />
      </View>

      <View style={styles.checks}>
        {notice && <Text style={[shared.text, styles.notice]}>{notice}</Text>}
        <View style={styles.doorway}>
          <Text style={[shared.text, styles.grow]}>Narrowest doorway on the way in</Text>
          <TextInput
            accessibilityLabel="Narrowest doorway on the way in, in centimetres"
            placeholder={doorway ? `${Math.round(doorway / 10)} cm` : "cm"}
            placeholderTextColor={palette.muted}
            keyboardType="decimal-pad"
            value={doorwayText}
            onChangeText={(text) => {
              setDoorwayText(text);
              setAccessWidth(parseCm(text, doorwayCm));
            }}
            style={[shared.input, styles.input]}
          />
        </View>
        <Text accessibilityLiveRegion="polite" style={[shared.text, placements.length > 0 && (allFit ? shared.fits : shared.warning)]}>
          {placements.length === 0 ? "Add a piece to see if it fits" : allFit ? "✓ Everything fits the room" : "✕ Something doesn't fit the room"}
        </Text>
        {deliveries.map((d) => (
          <Text key={d.productId} accessibilityLiveRegion="polite" style={[shared.text, d.verdict === "fits" ? shared.fits : shared.warning]}>
            {VERDICT_MARK[d.verdict]} {d.message}
          </Text>
        ))}
      </View>

      <FloorPlan selectedId={selectedId} onSelect={setSelectedId} />
      {error && <Text accessibilityRole="alert" style={[shared.text, shared.warning, styles.error]}>{error}</Text>}

      <View style={styles.tray}>
        {selected ? (
          <View style={styles.selected}>
            <View style={styles.selectedHead}>
              <View style={styles.grow}>
                <Text style={styles.pieceName}>{productOf(selected).name}</Text>
                <Text style={styles.pieceDetail}>{describeFit(fitOf(room, selected, placements))}</Text>
              </View>
              <Button onClaret label="Done" onPress={() => setSelectedId(null)} />
            </View>
            <View style={styles.actions}>
              {canPlace && model !== undefined && (
                <Button primary onClaret label="See it in your room" onPress={() => seeInRoom(model, productOf(selected).name)} />
              )}
              <Button onClaret label="Turn" onPress={() => rotate(selected.id)} />
              <Button onClaret label="Remove" onPress={() => remove(selected.id)} />
            </View>
          </View>
        ) : (
          <>
            <Text style={[styles.eyebrow, styles.trayTitle]}>The collection</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
              {products.map((p) => (
                <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Add ${p.name}, ${formatPounds(p.pricePence)}`} onPress={() => add(p.id)} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
                  <ProductSymbol product={p} />
                  <View>
                    <Text style={styles.pieceName}>{p.name}</Text>
                    <Text style={styles.pieceDetail}>{formatPounds(p.pricePence)}</Text>
                  </View>
                  <Text style={styles.plus}>+</Text>
                </Pressable>
              ))}
            </ScrollView>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  grow: { flex: 1 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14, backgroundColor: palette.claret },
  eyebrow: { fontFamily: fonts.serifItalic, fontSize: 14, lineHeight: 20, color: ON_CLARET },
  size: { fontFamily: fonts.serif, fontSize: 21, lineHeight: 28, color: palette.ivory },
  checks: { gap: 8, paddingHorizontal: 16, paddingVertical: 14 },
  notice: { color: palette.muted },
  doorway: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: { width: 90 },
  error: { paddingHorizontal: 16, paddingBottom: 12 },
  tray: { paddingVertical: 14, backgroundColor: palette.claret },
  trayTitle: { paddingHorizontal: 16, paddingBottom: 8 },
  shelf: { gap: 10, paddingHorizontal: 16 },
  card: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 68, paddingHorizontal: 14, borderWidth: 1, borderColor: palette.brass, borderRadius: 2 },
  pressed: { backgroundColor: palette.claretDeep },
  plus: { fontFamily: fonts.bold, fontSize: 24, color: palette.brass },
  pieceName: { fontFamily: fonts.serif, fontSize: 17, lineHeight: 24, color: palette.ivory },
  pieceDetail: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 21, color: ON_CLARET },
  selected: { gap: 12, paddingHorizontal: 16 },
  selectedHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
