import { useState } from "react";
import { Image, StyleSheet, Text, TextInput, View } from "react-native";
import Svg, { Circle, Line, Polygon } from "react-native-svg";
import { parseCm, roomCm, type Point, type Room, type Segment } from "@alcove/core";
import { planSteps, usePlanTrace } from "@alcove/core/plan-trace";
import { Button, colours } from "./ui";

export interface PlanImage { uri: string; width: number; height: number }

const BLUE = "#2b74d1";
const RED = "#c23616";
const AMBER = "#e08a00";

export function PlanScreen({ image, onRoom, onCancel }: { image: PlanImage; onRoom: (room: Room) => void; onCancel: () => void }) {
  const trace = usePlanTrace();
  const [view, setView] = useState({ width: 0, height: 0 });
  const [length, setLength] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const { title, help } = planSteps[trace.step];

  // Marks are kept in image pixels, so they stay put if the layout changes.
  const scale = Math.min(view.width / image.width, view.height / image.height);
  const [width, height] = [image.width * scale, image.height * scale];
  const at = (p: Point) => ({ cx: p.x * scale, cy: p.y * scale });
  const line = (s: Segment) => ({ x1: s.x1 * scale, y1: s.y1 * scale, x2: s.x2 * scale, y2: s.y2 * scale });

  function finish() {
    const mm = parseCm(length, roomCm);
    if (mm === null) {
      setProblem(`Enter a length between ${roomCm.min} and ${roomCm.max} cm.`);
      return;
    }
    const result = trace.finish(mm);
    if ("room" in result) onRoom(result.room);
    else setProblem(result.problem);
  }

  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <Text style={styles.text}>{help}</Text>
      {/* Above the plan, so the keyboard doesn't cover it. */}
      {trace.step === "length" && (
        <TextInput autoFocus accessibilityLabel="Length of the highlighted wall in centimetres" placeholder="Length, cm" keyboardType="decimal-pad" value={length} onChangeText={setLength} style={styles.input} />
      )}
      {problem && <Text accessibilityRole="alert" style={[styles.text, { color: colours.warning }]}>{problem}</Text>}
      <View style={styles.actions}>
        {trace.step === "length" ? (
          <Button primary label="Use this room" onPress={finish} />
        ) : (
          <>
            <Button primary label="Next" onPress={trace.next} disabled={!trace.canContinue} />
            <Button label="Undo" onPress={trace.undo} disabled={!trace.canUndo} />
          </>
        )}
        <Button label="Start again" onPress={() => { trace.startAgain(); setProblem(null); }} />
        <Button label="Cancel" onPress={onCancel} />
      </View>
      <View style={styles.plan} onLayout={(e) => setView(e.nativeEvent.layout)}>
        {scale > 0 && (
          <View
            accessible
            accessibilityLabel={`Floor plan. ${help}`}
            testID="plan"
            style={{ width, height }}
            onStartShouldSetResponder={() => true}
            onResponderRelease={(e) => trace.tap({ x: e.nativeEvent.locationX / scale, y: e.nativeEvent.locationY / scale })}
          >
            <View pointerEvents="none">
              <Image source={{ uri: image.uri }} style={{ width, height }} />
              <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
                <Polygon points={trace.corners.map((c) => `${c.x * scale},${c.y * scale}`).join(" ")} fill={BLUE} fillOpacity={0.15} stroke={BLUE} strokeWidth={2} />
                {trace.corners.map((c, i) => <Circle key={i} {...at(c)} r={5} fill={BLUE} />)}
                {trace.doors.map((d, i) => <Line key={i} {...line(d)} stroke={RED} strokeWidth={6} />)}
                {trace.halfDoor && <Circle {...at(trace.halfDoor)} r={5} fill={RED} />}
                {trace.scaleWall && <Line {...line(trace.scaleWall)} stroke={AMBER} strokeWidth={6} />}
              </Svg>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: "600", color: colours.ink },
  text: { fontSize: 16, color: colours.ink },
  input: { minHeight: 48, borderWidth: 1, borderColor: colours.line, borderRadius: 8, paddingHorizontal: 12, fontSize: 16, color: colours.ink },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  plan: { flex: 1, alignItems: "center" },
});
