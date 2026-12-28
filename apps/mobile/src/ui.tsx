import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { G, Path, Rect } from "react-native-svg";
import { logoCrosses, logoShapes, palette, products, seatOf, wordmark, type Product } from "@alcove/core";
import { photos } from "./photos";

/** Font names as loaded in App.tsx. */
export const fonts = { serif: "LibreCaslon", serifItalic: "LibreCaslonItalic", sans: "Cabin", bold: "CabinBold" };

export const ON_CLARET = "#dccabb";

interface ButtonProps { label: string; onPress: () => void; primary?: boolean; disabled?: boolean; onClaret?: boolean }

export function Button({ label, onPress, primary = false, disabled = false, onClaret = false }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, onClaret && styles.onClaret, primary && styles.primary, primary && onClaret && styles.amber, disabled && styles.disabled, pressed && styles.pressed]}
    >
      <Text style={[styles.label, (primary || onClaret) && styles.pale, primary && onClaret && styles.dark]}>{label}</Text>
    </Pressable>
  );
}

/** Small marks leave out the crosses, which blur into specks. */
export function LogoMark({ size }: { size: number }) {
  const small = size < 100;
  return (
    <Svg width={size} height={size} viewBox={small ? "24 22 280 283" : "0 0 328 328"}>
      {logoShapes.map(({ colour, d }) => <Path key={d} fill={palette[colour]} d={d} />)}
      {!small && <Path fill={palette.brass} d={logoCrosses} />}
    </Svg>
  );
}

export function Wordmark({ width }: { width: number }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Alcove+">
      <Svg width={width} height={(width * 103) / 508} viewBox="0 0 508 103">
        <Path fill={palette.ivory} d={wordmark.letters} />
        <Path fill={palette.brass} d={wordmark.plus} />
      </Svg>
    </View>
  );
}

const widest = Math.max(...products.map((p) => p.size.width));
const deepest = Math.max(...products.map((p) => p.size.depth));

/** The piece seen from above. All of them share one scale, so their sizes can be compared at a glance. */
export function ProductSymbol({ product }: { product: Product }) {
  const { width, depth } = product.size;
  const seat = seatOf(product);
  const line = { fill: "none", stroke: palette.brass, strokeWidth: 34 };
  return (
    <Svg width={72} height={(72 * (deepest + 40)) / (widest + 40)} viewBox={`-20 -20 ${widest + 40} ${deepest + 40}`}>
      <G x={(widest - width) / 2} y={(deepest - depth) / 2}>
        <Rect width={width} height={depth} rx={50} {...line} />
        {seat && <Rect x={seat.x} y={seat.y} width={seat.width} height={seat.depth} rx={30} {...line} />}
      </G>
    </Svg>
  );
}

/** A picture of the piece, or its outline from above if it has no picture yet. */
export function ProductPicture({ product }: { product: Product }) {
  const photo = photos[product.id];
  return (
    <View style={styles.picture}>
      {photo === undefined ? <ProductSymbol product={product} /> : <Image source={photo} resizeMode="contain" style={styles.photo} />}
    </View>
  );
}

/** Text and field styles used on more than one screen. */
export const shared = StyleSheet.create({
  title: { fontFamily: fonts.serif, fontSize: 24, lineHeight: 32, color: palette.navy },
  text: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 22, color: palette.navy },
  input: { minHeight: 48, borderWidth: 1, borderColor: palette.muted, borderRadius: 10, backgroundColor: palette.paper, paddingHorizontal: 12, fontFamily: fonts.sans, fontSize: 16, color: palette.navy },
  fits: { color: palette.fits },
  warning: { color: palette.warning },
});

const styles = StyleSheet.create({
  button: { minHeight: 48, paddingHorizontal: 18, justifyContent: "center", alignItems: "center", borderRadius: 10, borderWidth: 1, borderColor: palette.navy },
  primary: { backgroundColor: palette.claret, borderColor: palette.claret },
  onClaret: { borderColor: palette.brass },
  amber: { backgroundColor: palette.amber, borderColor: palette.amber },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  label: { fontFamily: fonts.bold, fontSize: 16, color: palette.navy },
  pale: { color: palette.ivory },
  dark: { color: palette.navy },
  picture: { flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: "#efedea" },
  photo: { width: "100%", height: "100%" },
});
