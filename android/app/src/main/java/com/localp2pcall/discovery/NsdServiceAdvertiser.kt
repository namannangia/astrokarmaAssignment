package com.localp2pcall.discovery

import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo

internal class NsdServiceAdvertiser(private val nsdManager: NsdManager) {

  private var registration: NsdManager.RegistrationListener? = null

  @Synchronized
  fun advertise(
    serviceName: String,
    port: Int,
    attributes: Map<String, String>,
    onRegistered: (String) -> Unit,
    onFailed: (Int) -> Unit,
  ) {
    stop()
    val info = NsdServiceInfo().apply {
      this.serviceName = serviceName
      serviceType = NsdConstants.SERVICE_TYPE
      this.port = port
      attributes.forEach { (key, value) -> setAttribute(key, value) }
    }
    val listener = object : NsdManager.RegistrationListener {
      override fun onServiceRegistered(info: NsdServiceInfo) = onRegistered(info.serviceName)
      override fun onRegistrationFailed(info: NsdServiceInfo, errorCode: Int) {
        clear(this)
        onFailed(errorCode)
      }
      override fun onServiceUnregistered(info: NsdServiceInfo) = Unit
      override fun onUnregistrationFailed(info: NsdServiceInfo, errorCode: Int) = Unit
    }
    registration = listener
    nsdManager.registerService(info, NsdManager.PROTOCOL_DNS_SD, listener)
  }

  @Synchronized
  fun stop() {
    registration?.let { runCatching { nsdManager.unregisterService(it) } }
    registration = null
  }

  @Synchronized
  private fun clear(listener: NsdManager.RegistrationListener) {
    if (registration === listener) registration = null
  }
}
