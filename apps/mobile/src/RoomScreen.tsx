import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { describeFit, doorwayCm, doorwayWidth, formatPounds, palette, parseCm, products } from "@alcove/core";
import { doorwayChecks, extent, fitOf, productOf, useRoom } from "@alcove/core/store";
import { undo, useUndo } from "@alcove/core/undo";
import { canPlaceInRoom } from "../modules/alcove-ar";
import { FloorPlan } from "./FloorPlan";
import { ProductSheet } from "./ProductSheet";
import { Button, fonts, ON_CLARET, ProductPicture, shared } from "./ui";

const VERDICT_MARK = { fits: "✓", tight: "!", "too-big": "!" };
/** The narrowest a card can be and still hold its words. */
const CARD_WIDTH = 150;
const GAP = 12;
const PADDING = 16;

export function RoomScreen({ notice, onBack }: { notice: string | null; onBack: () => void }) {
  const { room, placements, accessWidth, setAccessWidth, add, rotate, remove } = useRoom();
  const canUndo = useUndo((s) => s.past.length > 0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewedId, setViewedId] = useState<string | null>(null);
  const [doorwayText, setDoorwayText] = useState(accessWidth ? String(accessWidth / 10) : "");
  const [canPlace, setCanPlace] = useState(false);
  const [listWidth, setListWidth] = useState(0);
  const window = useWindowDimensions();
  // Tablets, and phones on their side, have the plan beside everything else instead of above it.
  const isWide = window.width > window.height || window.width >= 700;

  useEffect(() => {
    canPlaceInRoom().then(setCanPlace, () => setCanPlace(false));
  }, []);

  const selected = placements.find((p) => p.id === selectedId);
  const viewed = products.find((p) => p.id === viewedId);
  const allFit = placements.every((p) => fitOf(room, p, placements).fits);
  const { width, depth } = extent(room);
  const deliveries = doorwayChecks(placements, room, accessWidth);
  const doorway = doorwayWidth(room, null);
  const isWrong = doorwayText.trim() !== "" && parseCm(doorwayText, doorwayCm) === null;
  const columns = Math.max(2, Math.floor((listWidth - 2 * PADDING + GAP) / (CARD_WIDTH + GAP)));
  const cardWidth = Math.floor((listWidth - 2 * PADDING - (columns - 1) * GAP) / columns);

  function addPiece(id: string) {
    add(id);
    setSelectedId(useRoom.getState().placements.at(-1)!.id);
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <View style={styles.head}>
        <Button onClaret label="Back" onPress={onBack} />
        <View style={styles.grow}>
          <Text style={styles.eyebrow}>Your room</Text>
          <Text accessibilityRole="header" style={styles.size}>{Math.round(width / 10)} × {Math.round(depth / 10)} cm</Text>
        </View>
        <Button onClaret label="Undo" onPress={undo} disabled={!canUndo} />
      </View>

      <View style={[styles.body, isWide && styles.side]}>
        {/* A share of the screen of its own, so a long list can't squeeze it, and dragging never scrolls the page. */}
        <View style={isWide ? styles.planBeside : styles.planAbove}>
          <FloorPlan selectedId={selectedId} onSelect={setSelectedId} />
          {selected && (
            <View style={styles.selected}>
              <View style={styles.grow}>
                <Text numberOfLines={1} style={styles.pieceName}>{productOf(selected).name}</Text>
                <Text numberOfLines={1} style={styles.pieceDetail}>{describeFit(fitOf(room, selected, placements))}</Text>
              </View>
              <Button label="Turn" onPress={() => rotate(selected.id)} />
              <Button label="Remove" onPress={() => remove(selected.id)} />
            </View>
          )}
        </View>

        <ScrollView style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled" onLayout={(e) => setListWidth(e.nativeEvent.layout.width)}>
          {notice && <Text style={[shared.text, styles.notice]}>{notice}</Text>}
          <Text accessibilityLiveRegion="polite" style={[shared.text, placements.length > 0 && (allFit ? shared.fits : shared.warning)]}>
            {placements.length === 0 ? "Add a piece to see if it fits." : allFit ? "✓ Everything fits the room" : "! Something doesn't fit the room"}
          </Text>
          {deliveries.map((d) => (
            <Text key={d.productId} style={[shared.text, d.verdict === "fits" ? shared.fits : shared.warning]}>{VERDICT_MARK[d.verdict]} {d.message}</Text>
          ))}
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
          {isWrong && <Text accessibilityRole="alert" style={[shared.text, shared.warning]}>Enter a width between {doorwayCm.min} and {doorwayCm.max} cm.</Text>}

          <Text accessibilityRole="header" style={styles.heading}>Furniture</Text>
          <View style={styles.cards}>
            {listWidth > 0 && products.map((p) => (
              <View key={p.id} style={[styles.card, { width: cardWidth }]}>
                <Pressable accessibilityRole="button" accessibilityLabel={`View ${p.name}, ${formatPounds(p.pricePence)}`} onPress={() => setViewedId(p.id)} style={({ pressed }) => pressed && styles.pressed}>
                  <View style={{ height: cardWidth * 0.75 }}><ProductPicture product={p} /></View>
                  <Text style={styles.cardName}>{p.name}</Text>
                </Pressable>
                <View style={styles.cardFoot}>
                  <Text style={styles.price}>{formatPounds(p.pricePence)}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Add ${p.name}`} onPress={() => addPiece(p.id)} style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
                    <Text style={styles.plus}>+</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>

      {viewed && (
        <ProductSheet
          product={viewed}
          canPlace={canPlace}
          onClose={() => setViewedId(null)}
          onAdd={() => {
            addPiece(viewed.id);
            setViewedId(null);
          }}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10, backgroundColor: palette.claret },
  eyebrow: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 18, color: ON_CLARET },
  size: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 26, color: palette.ivory },
  body: { flex: 1 },
  side: { flexDirection: "row" },
  planAbove: { height: "44%" },
  planBeside: { flex: 1 },
  selected: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: 1, borderTopColor: palette.line, backgroundColor: palette.paper },
  pieceName: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: palette.navy },
  pieceDetail: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: palette.muted },
  list: { flex: 1, backgroundColor: palette.paper },
  listContent: { gap: 8, padding: PADDING, paddingBottom: 28 },
  notice: { color: palette.muted },
  doorway: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: { width: 90 },
  heading: { marginTop: 10, fontFamily: fonts.bold, fontSize: 19, lineHeight: 26, color: palette.navy },
  cards: { flexDirection: "row", flexWrap: "wrap", gap: GAP },
  card: { overflow: "hidden", borderWidth: 1, borderColor: palette.line, borderRadius: 12, backgroundColor: "#ffffff" },
  cardName: { paddingHorizontal: 12, paddingTop: 8, fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: palette.navy },
  cardFoot: { flex: 1, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingLeft: 12, paddingRight: 6, paddingBottom: 6 },
  price: { paddingBottom: 13, fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: palette.navy },
  add: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 24, backgroundColor: "#f7ecec" },
  plus: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 28, color: palette.claret },
  pressed: { opacity: 0.6 },
});
