package com.localp2pcall.service

import android.content.Intent
import android.view.WindowManager
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.localp2pcall.specs.NativeCallServiceSpec

class CallServiceModule(private val reactContext: ReactApplicationContext) :
  NativeCallServiceSpec(reactContext) {

  override fun getName(): String = NAME

  override fun start(title: String, body: String, promise: Promise) {
    try {
      ContextCompat.startForegroundService(
        reactContext,
        CallForegroundService.intent(reactContext, title, body),
      )
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("E_CALL_SERVICE", error.message, error)
    }
  }

  override fun stop() {
    reactContext.stopService(Intent(reactContext, CallForegroundService::class.java))
  }

  override fun setKeepScreenOn(enabled: Boolean) {
    val activity = reactContext.currentActivity ?: return
    activity.runOnUiThread {
      if (enabled) {
        activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      } else {
        activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      }
    }
  }

  override fun invalidate() {
    stop()
    setKeepScreenOn(false)
    super.invalidate()
  }

  companion object {
    const val NAME = "CallService"
  }
}
