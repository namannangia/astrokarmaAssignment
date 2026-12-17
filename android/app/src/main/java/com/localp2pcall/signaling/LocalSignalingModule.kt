package com.localp2pcall.signaling

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.localp2pcall.network.LocalNetworkResolver
import com.localp2pcall.specs.NativeLocalSignalingSpec
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class LocalSignalingModule(reactContext: ReactApplicationContext) :
  NativeLocalSignalingSpec(reactContext), SignalingTransport.Listener {

  private val transport = SignalingTransport(this)
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

  override fun getName(): String = NAME

  override fun startLocalServer(preferredPort: Double, promise: Promise) {
    scope.launch {
      try {
        val handle = transport.startServer(preferredPort.toInt())
        val ip = LocalNetworkResolver.currentAddress()?.address
        promise.resolve(
          Arguments.createMap().apply {
            putString("roomId", handle.roomId)
            putInt("port", handle.port)
            if (ip != null) putString("ipAddress", ip) else putNull("ipAddress")
          },
        )
      } catch (error: Exception) {
        promise.reject("E_SERVER_START", error.message, error)
      }
    }
  }

  override fun stopLocalServer(promise: Promise) {
    scope.launch {
      transport.stopServer()
      promise.resolve(null)
    }
  }

  override fun connectToHost(host: String, port: Double, timeoutMs: Double, promise: Promise) {
    scope.launch {
      try {
        promise.resolve(transport.connect(host, port.toInt(), timeoutMs.toInt()))
      } catch (error: Exception) {
        promise.reject("E_CONNECT", error.message ?: error.javaClass.simpleName, error)
      }
    }
  }

  override fun send(connectionId: String, payload: String) {
    transport.send(connectionId, payload)
  }

  override fun closeConnection(connectionId: String) {
    transport.close(connectionId)
  }

  override fun onConnectionOpened(connectionId: String, remoteAddress: String, inbound: Boolean) {
    emitOnConnectionOpened(
      Arguments.createMap().apply {
        putString("connectionId", connectionId)
        putString("remoteAddress", remoteAddress)
        putBoolean("inbound", inbound)
      },
    )
  }

  override fun onFrame(connectionId: String, payload: String) {
    emitOnFrameReceived(
      Arguments.createMap().apply {
        putString("connectionId", connectionId)
        putString("payload", payload)
      },
    )
  }

  override fun onConnectionClosed(connectionId: String, reason: String) {
    emitOnConnectionClosed(
      Arguments.createMap().apply {
        putString("connectionId", connectionId)
        putString("reason", reason)
      },
    )
  }

  override fun invalidate() {
    transport.shutdown()
    scope.cancel()
    super.invalidate()
  }

  companion object {
    const val NAME = "LocalSignaling"
  }
}
