package com.alcoveplus.ar

import android.content.Context
import com.google.ar.core.ArCoreApk
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

class AlcoveArModule : Module() {
  private lateinit var roomScanner: AppContextActivityResultLauncher<NoInput, Map<String, Any?>?>

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("AlcoveAr")

    RegisterActivityContracts {
      roomScanner = registerForActivityResult(RoomScanContract())
    }

    // Both features need ARCore; the AR screens offer to install it if it's missing.
    AsyncFunction("canScanRoom") Coroutine { -> supportsArCore() }
    AsyncFunction("canPlaceInRoom") Coroutine { -> supportsArCore() }

    AsyncFunction("scanRoom") Coroutine { -> roomScanner.launch(NoInput) }

    AsyncFunction("placeInRoom") { modelUri: String, name: String ->
      val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      activity.startActivity(PlacementActivity.intent(activity, modelUri, name))
    }
  }

  private suspend fun supportsArCore(): Boolean = suspendCancellableCoroutine { continuation ->
    ArCoreApk.getInstance().checkAvailabilityAsync(context) { availability ->
      if (continuation.isActive) continuation.resume(availability.isSupported)
    }
  }
}
