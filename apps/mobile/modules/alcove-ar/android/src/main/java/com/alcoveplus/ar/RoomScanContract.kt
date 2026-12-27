package com.alcoveplus.ar

import android.app.Activity
import android.content.Context
import android.content.Intent
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import java.io.Serializable
import kotlin.math.roundToInt

object NoInput : Serializable {
  private fun readResolve(): Any = NoInput
}

/** Opens the scanner and returns the `RoomScan` shape in packages/core/src/scan.ts, or null if cancelled. */
class RoomScanContract : AppContextActivityResultContract<NoInput, Map<String, Any?>?> {
  override fun createIntent(context: Context, input: NoInput) = Intent(context, RoomScanActivity::class.java)

  override fun parseResult(input: NoInput, resultCode: Int, intent: Intent?): Map<String, Any?>? {
    val corners = intent?.getFloatArrayExtra(RoomScanActivity.EXTRA_CORNERS)
    if (resultCode != Activity.RESULT_OK || corners == null) return null
    return roomScan(corners)
  }
}

/** [corners] holds x and z for each corner, in metres. Its x and z become the plan's x and y. */
internal fun roomScan(corners: FloatArray): Map<String, Any?> {
  val points = corners.toList().chunked(2) { (x, z) -> (x * 1000).roundToInt() to (z * 1000).roundToInt() }
  val walls = points.mapIndexed { i, (x1, y1) ->
    val (x2, y2) = points[(i + 1) % points.size]
    // Corners are marked by eye, so the app always asks the shopper to check them.
    mapOf("x1" to x1, "y1" to y1, "x2" to x2, "y2" to y2, "confident" to false)
  }
  return mapOf("walls" to walls, "doors" to emptyList<Any>(), "height" to null)
}
