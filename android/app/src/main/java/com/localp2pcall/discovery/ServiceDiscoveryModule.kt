package com.localp2pcall.discovery

import android.content.Context
import android.net.nsd.NsdManager
import android.net.wifi.WifiManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.localp2pcall.specs.NativeServiceDiscoverySpec

class ServiceDiscoveryModule(reactContext: ReactApplicationContext) :
  NativeServiceDiscoverySpec(reactContext) {

  private val nsdManager = reactContext.getSystemService(Context.NSD_SERVICE) as NsdManager
  private val advertiser = NsdServiceAdvertiser(nsdManager)
  private val browser = NsdServiceBrowser(
    nsdManager,
    object : NsdServiceBrowser.Callbacks {
      override fun onResolved(service: NsdServiceBrowser.ResolvedService) = emitResolved(service)
      override fun onLost(serviceName: String) = emitLost(serviceName)
      override fun onError(operation: String, code: Int) = emitError(operation, code)
    },
  )

  // Some OEM Wi-Fi drivers drop inbound multicast (mDNS) unless a lock is held.
  private val multicastLock =
    (reactContext.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager)
      .createMulticastLock("LocalP2PCall:discovery")
      .apply { setReferenceCounted(false) }

  override fun getName(): String = NAME

  override fun advertise(serviceName: String, port: Double, roomId: String, promise: Promise) {
    advertiser.advertise(
      serviceName = serviceName,
      port = port.toInt(),
      attributes = mapOf(
        NsdConstants.ATTR_ROOM_ID to roomId,
        NsdConstants.ATTR_PROTOCOL_VERSION to PROTOCOL_VERSION.toString(),
      ),
      onRegistered = { promise.resolve(it) },
      onFailed = { promise.reject("E_NSD_REGISTER", "NSD registration failed ($it)") },
    )
  }

  override fun stopAdvertising(promise: Promise) {
    advertiser.stop()
    promise.resolve(null)
  }

  override fun startDiscovery(promise: Promise) {
    multicastLock.acquire()
    browser.start()
    promise.resolve(null)
  }

  override fun stopDiscovery(promise: Promise) {
    browser.stop()
    if (multicastLock.isHeld) multicastLock.release()
    promise.resolve(null)
  }

  private fun emitResolved(service: NsdServiceBrowser.ResolvedService) {
    emitOnServiceResolved(
      Arguments.createMap().apply {
        putString("serviceName", service.serviceName)
        putString("host", service.host)
        putInt("port", service.port)
        putString("roomId", service.roomId)
        putInt("protocolVersion", service.protocolVersion)
      },
    )
  }

  private fun emitLost(serviceName: String) {
    emitOnServiceLost(Arguments.createMap().apply { putString("serviceName", serviceName) })
  }

  private fun emitError(operation: String, code: Int) {
    emitOnDiscoveryError(
      Arguments.createMap().apply {
        putString("operation", operation)
        putInt("code", code)
      },
    )
  }

  override fun invalidate() {
    advertiser.stop()
    browser.release()
    if (multicastLock.isHeld) multicastLock.release()
    super.invalidate()
  }

  companion object {
    const val NAME = "ServiceDiscovery"
    private const val PROTOCOL_VERSION = 1
  }
}
