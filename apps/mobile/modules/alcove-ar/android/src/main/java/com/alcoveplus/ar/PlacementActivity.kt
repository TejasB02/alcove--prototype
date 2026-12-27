package com.alcoveplus.ar

import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import io.github.sceneview.ModelLoadState
import io.github.sceneview.ar.AutoPlacementModel
import io.github.sceneview.ar.AutoPlacementScene
import io.github.sceneview.ar.AutoPlacementState
import io.github.sceneview.ar.PlacementSize
import io.github.sceneview.rememberEngine
import io.github.sceneview.rememberModelLoadState
import io.github.sceneview.rememberModelLoader

/** Shows one piece at its real size on the shopper's floor. Drag to move it, twist to turn it. */
class PlacementActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val modelUri = requireNotNull(intent.getStringExtra(EXTRA_MODEL_URI))
    val name = intent.getStringExtra(EXTRA_NAME).orEmpty()
    setContent { PlacementScreen(modelUri, name, onClose = ::finish) }
  }

  companion object {
    private const val EXTRA_MODEL_URI = "modelUri"
    private const val EXTRA_NAME = "name"

    fun intent(context: Context, modelUri: String, name: String): Intent =
      Intent(context, PlacementActivity::class.java)
        .putExtra(EXTRA_MODEL_URI, modelUri)
        .putExtra(EXTRA_NAME, name)
  }
}

@Composable
private fun PlacementScreen(modelUri: String, name: String, onClose: () -> Unit) {
  val engine = rememberEngine()
  val modelLoader = rememberModelLoader(engine)
  val model = rememberModelLoadState(modelLoader, modelUri)
  // Resizing would defeat the point: the piece must appear at its true size.
  val state = remember { AutoPlacementState().apply { allowsScaling = false } }

  Box(Modifier.fillMaxSize()) {
    AutoPlacementScene(
      assetReady = model is ModelLoadState.Ready,
      modifier = Modifier.fillMaxSize(),
      state = state,
      engine = engine,
      modelLoader = modelLoader,
    ) { placement ->
      if (model is ModelLoadState.Ready) {
        AutoPlacementModel(placement, state, model.instance, size = PlacementSize.RealWorld)
      }
    }

    Row(
      Modifier.align(Alignment.BottomCenter).fillMaxWidth().safeDrawingPadding().padding(16.dp),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Text(
        text = if (model is ModelLoadState.Failed) "Couldn't load $name" else name,
        color = Color.White,
        modifier = Modifier.background(Color(0xB3000000), RoundedCornerShape(12.dp)).padding(12.dp),
      )
      Button(onClick = onClose) { Text("Close") }
    }
  }
}
