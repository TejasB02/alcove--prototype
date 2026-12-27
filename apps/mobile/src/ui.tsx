import { Pressable, StyleSheet, Text } from "react-native";

interface ButtonProps { label: string; onPress: () => void; primary?: boolean; disabled?: boolean }

export function Button({ label, onPress, primary = false, disabled = false }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, primary && styles.primary, disabled && styles.disabled]}
    >
      <Text style={[styles.label, primary && styles.primaryLabel]}>{label}</Text>
    </Pressable>
  );
}

export const colours = { ink: "#1a1a1a", line: "#c4c4bc", floor: "#f6f5f1", fits: "#14711f", warning: "#a3270f" };

const styles = StyleSheet.create({
  button: { minHeight: 48, paddingHorizontal: 16, justifyContent: "center", alignItems: "center", borderRadius: 24, borderWidth: 1, borderColor: colours.line, backgroundColor: "#fff" },
  primary: { backgroundColor: colours.ink, borderColor: colours.ink },
  disabled: { opacity: 0.4 },
  label: { fontSize: 16, color: colours.ink },
  primaryLabel: { color: "#fff", fontWeight: "600" },
});
