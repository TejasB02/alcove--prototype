import { useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Asset } from "expo-asset";
import { checkDoorway, formatPounds, freeSpot, palette, type Product } from "@alcove/core";
import { productOf, useRoom } from "@alcove/core/store";
import { placeInRoom } from "../modules/alcove-ar";
import { models } from "./models";
import { Button, fonts, ProductPicture, shared } from "./ui";

interface Props { product: Product; canPlace: boolean; onAdd: () => void; onClose: () => void }

/** One piece by itself: a large picture, its size, whether it will work, and the way to see it at full size. */
export function ProductSheet({ product, canPlace, onAdd, onClose }: Props) {
  const { room, placements, accessWidth } = useRoom();
  const [error, setError] = useState<string | null>(null);
  const window = useWindowDimensions();
  const isWide = window.width > window.height;
  const model = models[product.id];
  const door = checkDoorway(product, room, accessWidth);
  const hasSpace = freeSpot(room, product.size, placements.map((p) => ({ placement: p, size: productOf(p).size }))) !== null;
  const measures = [["Width", product.size.width], ["Depth", product.size.depth], ["Height", product.size.height]] as const;

  async function see(source: number) {
    setError(null);
    try {
      const asset = await Asset.fromModule(source).downloadAsync();
      if (!asset.localUri) throw new Error("The model was not saved.");
      await placeInRoom(asset.localUri, product.name);
    } catch {
      setError("Couldn't open the 3D view. Try again.");
    }
  }

  return (
    <Modal animationType="slide" onRequestClose={onClose} supportedOrientations={["portrait", "landscape"]}>
      {/* A modal is a separate window, so it measures its own safe area. */}
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen}>
          <View style={styles.head}><Button label="Close" onPress={onClose} /></View>
          <View style={[styles.body, isWide && styles.side]}>
            <View style={isWide ? styles.half : { height: window.height * 0.36 }}><ProductPicture product={product} /></View>
            <ScrollView style={styles.half} contentContainerStyle={styles.details}>
              <View>
                <Text accessibilityRole="header" style={shared.title}>{product.name}</Text>
                <Text style={styles.price}>{formatPounds(product.pricePence)}</Text>
              </View>
              <View style={styles.measures}>
                {measures.map(([name, mm]) => (
                  <View key={name} accessible style={styles.measure}>
                    <Text style={styles.measureName}>{name}</Text>
                    <Text style={styles.measureValue}>{Math.round(mm / 10)} cm</Text>
                  </View>
                ))}
              </View>
              <Text style={[shared.text, hasSpace ? shared.fits : shared.warning]}>{hasSpace ? "✓ There's space for it in your room." : "! There's no clear space for it now."}</Text>
              <Text style={[shared.text, door && (door.verdict === "fits" ? shared.fits : shared.warning)]}>
                {door ? `${door.verdict === "fits" ? "✓" : "!"} ${door.message}` : "Type your narrowest doorway to check delivery."}
              </Text>
              <Button primary label="Add to your room" onPress={onAdd} />
              {canPlace && model !== undefined && <Button label="See it in 3D in your room" onPress={() => see(model)} />}
              {error && <Text accessibilityRole="alert" style={[shared.text, shared.warning]}>{error}</Text>}
            </ScrollView>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.paper },
  head: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 16, paddingVertical: 8 },
  body: { flex: 1 },
  side: { flexDirection: "row" },
  half: { flex: 1 },
  details: { gap: 14, padding: 20, width: "100%", maxWidth: 560, alignSelf: "center" },
  price: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: palette.navy },
  measures: { flexDirection: "row", gap: 8 },
  measure: { flex: 1, padding: 12, borderRadius: 10, backgroundColor: palette.ivory },
  measureName: { fontFamily: fonts.sans, fontSize: 14, color: palette.muted },
  measureValue: { fontFamily: fonts.bold, fontSize: 16, color: palette.navy },
});
