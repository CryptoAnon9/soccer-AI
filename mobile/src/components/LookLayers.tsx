import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "@/lib/constants";
import { lookById, type ClipEdits } from "@/lib/edits";

/** Tint + haze + vignette + text label. Same recipe as the website's LookLayers. */
export default function LookLayers({ edits, labelBottom = 120, labelSize = 34 }: { edits: ClipEdits; labelBottom?: number; labelSize?: number }) {
  const look = lookById(edits.look);
  const v = look.vignette ?? 0;
  const edge = `rgba(0,0,0,${v})`;
  return (
    <>
      {look.tint ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: look.tint.color, opacity: look.tint.opacity }]} /> : null}
      {look.haze ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#fff", opacity: look.haze }]} /> : null}
      {v > 0 ? (
        <>
          <LinearGradient pointerEvents="none" colors={[edge, "transparent"]} style={[styles.edgeV, { top: 0 }]} />
          <LinearGradient pointerEvents="none" colors={["transparent", edge]} style={[styles.edgeV, { bottom: 0 }]} />
          <LinearGradient pointerEvents="none" colors={[edge, "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.edgeH, { left: 0 }]} />
          <LinearGradient pointerEvents="none" colors={["transparent", edge]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.edgeH, { right: 0 }]} />
        </>
      ) : null}
      {edits.labelText ? (
        <View
          pointerEvents="none"
          style={[
            styles.labelWrap,
            edits.labelPos === "top" ? { top: "10%" } : edits.labelPos === "center" ? { top: "45%" } : { bottom: labelBottom },
          ]}
        >
          <View style={styles.label}>
            <Text style={{ fontFamily: fonts.display, fontSize: labelSize, lineHeight: labelSize * 1.05, color: colors.ink }}>{edits.labelText}</Text>
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  edgeV: { position: "absolute", left: 0, right: 0, height: "30%" },
  edgeH: { position: "absolute", top: 0, bottom: 0, width: "28%" },
  labelWrap: { position: "absolute", left: 0, right: 0, alignItems: "center", paddingHorizontal: 16 },
  label: {
    backgroundColor: colors.yellow, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4, transform: [{ rotate: "-2deg" }],
    shadowColor: colors.ink, shadowOpacity: 0.9, shadowRadius: 0, shadowOffset: { width: 0, height: 4 }, elevation: 4,
  },
});
