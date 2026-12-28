import { useEffect, useState } from "react";
import { BackHandler, Image, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Line, Polygon } from "react-native-svg";
import { palette, parseCm, roomCm, type Point, type Room, type Segment } from "@alcove/core";
import { planSteps, usePlanTrace, type PlanStep } from "@alcove/core/plan-trace";
import { Button, fonts, ON_CLARET, shared } from "./ui";

export interface PlanImage { uri: string; width: number; height: number }

const steps = Object.keys(planSteps) as PlanStep[];

export function PlanScreen({ image, onRoom, onCancel }: { image: PlanImage; onRoom: (room: Room) => void; onCancel: () => void }) {
  const trace = usePlanTrace();
  const [view, setView] = useState({ width: 0, height: 0 });
  const [length, setLength] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const { title, help } = planSteps[trace.step];
  const window = useWindowDimensions();
  // On its side, a phone has no height to spare, so the steps go beside the plan.
  const isWide = window.width > window.height;

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      onCancel();
      return true;
    });
    return () => back.remove();
  }, [onCancel]);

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

  const controls = (
    <>
      <View style={styles.head}>
        <Text style={styles.help}>Step {steps.indexOf(trace.step) + 1} of {steps.length}</Text>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Text style={styles.help}>{help}</Text>
      </View>
      {/* Above the plan, so the keyboard doesn't cover it. */}
      <View style={styles.controls}>
        {trace.step === "length" && (
          <TextInput autoFocus accessibilityLabel="Length of the highlighted wall in centimetres" placeholder="Length, cm" placeholderTextColor={palette.muted} keyboardType="decimal-pad" value={length} onChangeText={setLength} style={shared.input} />
        )}
        {problem && <Text accessibilityRole="alert" style={[shared.text, shared.warning]}>{problem}</Text>}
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
      </View>
    </>
  );

  return (
    <View style={[styles.screen, isWide && styles.side]}>
      {isWide ? <ScrollView style={styles.beside} keyboardShouldPersistTaps="handled">{controls}</ScrollView> : controls}
      <View style={styles.body}>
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
                {/* Amber marks what's being worked on now. */}
                <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
                  <Polygon points={trace.corners.map((c) => `${c.x * scale},${c.y * scale}`).join(" ")} fill={palette.brass} fillOpacity={0.22} stroke={palette.coral} strokeWidth={2} />
                  {trace.corners.map((c, i) => <Circle key={i} {...at(c)} r={5} fill={palette.coral} />)}
                  {trace.doors.map((d, i) => <Line key={i} {...line(d)} stroke={trace.step === "length" ? palette.ivory : palette.amber} strokeWidth={6} />)}
                  {trace.halfDoor && <Circle {...at(trace.halfDoor)} r={5} fill={palette.amber} />}
                  {trace.scaleWall && <Line {...line(trace.scaleWall)} stroke={palette.amber} strokeWidth={6} />}
                </Svg>
              </View>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  head: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, gap: 2, backgroundColor: palette.claret },
  title: { ...shared.title, color: palette.ivory },
  help: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 21, color: ON_CLARET },
  side: { flexDirection: "row" },
  beside: { flexGrow: 0, width: 320 },
  controls: { gap: 12, paddingHorizontal: 16, paddingTop: 16 },
  body: { flex: 1, padding: 16 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  plan: { flex: 1, alignItems: "center" },
});
