package com.localp2pcall.network

import android.os.Build
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableMap
import com.localp2pcall.specs.NativeNetworkInfoSpec

class NetworkInfoModule(private val reactContext: ReactApplicationContext) :
  NativeNetworkInfoSpec(reactContext) {

  private val monitor = NetworkMonitor(reactContext) { emitOnNetworkChanged(snapshot()) }

  override fun getName(): String = NAME

  override fun getSnapshot(promise: Promise) {
    promise.resolve(snapshot())
  }

  override fun getDeviceName(): String =
    runCatching {
      Settings.Global.getString(reactContext.contentResolver, Settings.Global.DEVICE_NAME)
    }.getOrNull()?.takeIf { it.isNotBlank() } ?: "${Build.MANUFACTURER} ${Build.MODEL}"

  override fun startMonitoring() = monitor.start()

  override fun stopMonitoring() = monitor.stop()

  override fun invalidate() {
    monitor.stop()
    super.invalidate()
  }

  private fun snapshot(): WritableMap {
    val current = LocalNetworkResolver.currentAddress()
    return Arguments.createMap().apply {
      putBoolean("isConnected", current != null)
      if (current != null) {
        putString("ipAddress", current.address)
        putString("interfaceName", current.interfaceName)
      } else {
        putNull("ipAddress")
        putNull("interfaceName")
      }
    }
  }

  companion object {
    const val NAME = "NetworkInfo"
  }
}
