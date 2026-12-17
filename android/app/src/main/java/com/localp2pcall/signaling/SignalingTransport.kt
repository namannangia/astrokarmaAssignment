package com.localp2pcall.signaling

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketException
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

internal class SignalingTransport(private val listener: Listener) : FramedConnection.Listener {

  interface Listener {
    fun onConnectionOpened(connectionId: String, remoteAddress: String, inbound: Boolean)
    fun onFrame(connectionId: String, payload: String)
    fun onConnectionClosed(connectionId: String, reason: String)
  }

  data class ServerHandle(val roomId: String, val port: Int)

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val connections = ConcurrentHashMap<String, FramedConnection>()
  private val inboundIds = ConcurrentHashMap.newKeySet<String>()

  @Volatile private var serverSocket: ServerSocket? = null
  @Volatile private var acceptJob: Job? = null

  @Synchronized
  fun startServer(preferredPort: Int): ServerHandle {
    stopServer()
    val socket = bind(preferredPort)
    serverSocket = socket
    acceptJob = scope.launch { acceptLoop(socket) }
    return ServerHandle(RoomIdGenerator.next(), socket.localPort)
  }

  @Synchronized
  fun stopServer() {
    acceptJob?.cancel()
    acceptJob = null
    runCatching { serverSocket?.close() }
    serverSocket = null
    inboundIds.toList().forEach { connections[it]?.close(FramedConnection.REASON_SERVER_STOPPED) }
  }

  suspend fun connect(host: String, port: Int, timeoutMs: Int): String = withContext(Dispatchers.IO) {
    val socket = Socket()
    try {
      socket.connect(InetSocketAddress(host, port), timeoutMs)
    } catch (error: Exception) {
      runCatching { socket.close() }
      throw error
    }
    register(socket, inbound = false)
  }

  fun send(connectionId: String, payload: String): Boolean =
    connections[connectionId]?.send(payload) ?: false

  fun close(connectionId: String) {
    connections[connectionId]?.closeGracefully()
  }

  fun shutdown() {
    stopServer()
    connections.values.toList().forEach { it.close(FramedConnection.REASON_LOCAL) }
    scope.cancel()
  }

  override fun onFrame(connectionId: String, payload: String) {
    listener.onFrame(connectionId, payload)
  }

  override fun onClosed(connectionId: String, reason: String) {
    connections.remove(connectionId)
    inboundIds.remove(connectionId)
    listener.onConnectionClosed(connectionId, reason)
  }

  private fun bind(preferredPort: Int): ServerSocket {
    fun open(port: Int) = ServerSocket().apply {
      reuseAddress = true
      bind(InetSocketAddress(port))
    }
    return try {
      open(preferredPort)
    } catch (error: SocketException) {
      if (preferredPort == 0) throw error
      open(0)
    }
  }

  private fun acceptLoop(server: ServerSocket) {
    while (scope.isActive && !server.isClosed) {
      val socket = try {
        server.accept()
      } catch (_: SocketException) {
        return
      }
      register(socket, inbound = true)
    }
  }

  private fun register(socket: Socket, inbound: Boolean): String {
    val connection = FramedConnection(UUID.randomUUID().toString(), socket, scope, this)
    connections[connection.id] = connection
    if (inbound) inboundIds += connection.id
    listener.onConnectionOpened(connection.id, connection.remoteAddress, inbound)
    connection.start()
    return connection.id
  }
}
