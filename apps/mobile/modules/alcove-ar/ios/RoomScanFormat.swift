import RoomPlan
import simd

/// Converts RoomPlan's result to the `RoomScan` shape in packages/core/src/scan.ts.
/// RoomPlan uses metres with y pointing up, so its x and z become the plan's x and y.
enum RoomScanFormat {
  static func dictionary(_ room: CapturedRoom) -> [String: Any] {
    let walls = room.walls.map { wall -> [String: Any] in
      var line: [String: Any] = floorLine(wall)
      line["confident"] = wall.confidence != .low
      return line
    }
    let tallest = room.walls.map(\.dimensions.y).max()
    return [
      "walls": walls,
      "doors": room.doors.map(floorLine),
      "height": tallest.map { millimetres($0) as Any } ?? NSNull(),
    ]
  }

  private static func floorLine(_ surface: CapturedRoom.Surface) -> [String: Any] {
    // A surface is centred on its transform and its width runs along its own x axis.
    let centre = surface.transform.columns.3
    let half = surface.transform.columns.0 * (surface.dimensions.x / 2)
    return [
      "x1": millimetres(centre.x - half.x),
      "y1": millimetres(centre.z - half.z),
      "x2": millimetres(centre.x + half.x),
      "y2": millimetres(centre.z + half.z),
    ]
  }

  private static func millimetres(_ metres: Float) -> Double {
    Double(metres * 1000).rounded()
  }
}
