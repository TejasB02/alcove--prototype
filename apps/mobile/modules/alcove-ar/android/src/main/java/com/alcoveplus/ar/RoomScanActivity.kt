package com.alcoveplus.ar

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.google.ar.core.Anchor
import com.google.ar.core.Config
import com.google.ar.core.Frame
import com.google.ar.core.HitResult
import com.google.ar.core.Plane
import com.google.ar.core.TrackingState
import io.github.sceneview.ar.ARSceneView
import io.github.sceneview.rememberEngine
import io.github.sceneview.rememberMaterialLoader
import kotlin.math.abs

private const val MIN_CORNERS = 3
/** Hits further than this above or below the first corner are tabletops, not floor. */
private const val FLOOR_TOLERANCE_METRES = 0.15f

/** The shopper aims at each corner of the floor in turn and marks it. */
class RoomScanActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    setContent { RoomScanScreen(onFinish = ::finishWith, onCancel = ::finish) }
  }

  private fun finishWith(corners: List<Anchor>) {
    // Read the positions now: ARCore keeps improving them while the shopper walks round.
    val positions = corners.flatMap { listOf(it.pose.tx(), it.pose.tz()) }.toFloatArray()
    setResult(Activity.RESULT_OK, Intent().putExtra(EXTRA_CORNERS, positions))
    finish()
  }

  companion object {
    const val EXTRA_CORNERS = "corners"
  }
}

private fun Frame.floorAt(x: Float, y: Float, floorHeight: Float?): HitResult? {
  if (camera.trackingState != TrackingState.TRACKING) return null
  return hitTest(x, y).firstOrNull { hit ->
    val plane = hit.trackable as? Plane
    plane?.type == Plane.Type.HORIZONTAL_UPWARD_FACING &&
      (floorHeight == null || abs(hit.hitPose.ty() - floorHeight) < FLOOR_TOLERANCE_METRES)
  }
}

@Composable
private fun RoomScanScreen(onFinish: (List<Anchor>) -> Unit, onCancel: () -> Unit) {
  val engine = rememberEngine()
  val materialLoader = rememberMaterialLoader(engine)
  val markerMaterial = remember(materialLoader) { materialLoader.createColorInstance(Color(0xFF2B74D1)) }
  val corners = remember { mutableStateListOf<Anchor>() }
  var frame by remember { mutableStateOf<Frame?>(null) }
  var viewSize by remember { mutableStateOf(IntSize.Zero) }
  var missed by remember { mutableStateOf(false) }

  fun markCorner() {
    val hit = frame?.floorAt(viewSize.width / 2f, viewSize.height / 2f, corners.firstOrNull()?.pose?.ty())
    missed = hit == null
    if (hit != null) corners += hit.createAnchor()
  }

  Box(Modifier.fillMaxSize().onSizeChanged { viewSize = it }) {
    ARSceneView(
      modifier = Modifier.fillMaxSize(),
      engine = engine,
      materialLoader = materialLoader,
      planeFindingMode = Config.PlaneFindingMode.HORIZONTAL,
      onSessionUpdated = { _, updated -> frame = updated },
    ) {
      corners.forEach { corner ->
        key(corner) {
          AnchorNode(anchor = corner) { SphereNode(radius = 0.03f, materialInstance = markerMaterial) }
        }
      }
    }

    Box(Modifier.align(Alignment.Center).size(14.dp).background(Color.White, CircleShape))

    Column(
      Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp),
      verticalArrangement = Arrangement.SpaceBetween,
    ) {
      Text(
        text = when {
          missed -> "Can't see the floor there. Move the phone slowly and try again."
          corners.isEmpty() -> "Aim the dot where two walls meet the floor, then mark the corner."
          else -> "${corners.size} marked. Go round the room in order."
        },
        color = Color.White,
        modifier = Modifier.background(Color(0xB3000000), RoundedCornerShape(12.dp)).padding(12.dp),
      )
      Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (corners.isEmpty()) {
          Button(onClick = onCancel) { Text("Cancel") }
        } else {
          Button(onClick = { corners.removeAt(corners.lastIndex).detach() }) { Text("Undo") }
        }
        Button(onClick = ::markCorner, modifier = Modifier.weight(1f)) { Text("Mark corner") }
        Button(onClick = { onFinish(corners) }, enabled = corners.size >= MIN_CORNERS) { Text("Finish") }
      }
    }
  }
}
