package com.localp2pcall.signaling

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.EOFException
import java.net.Socket
import java.util.concurrent.atomic.AtomicBoolean

// Single writer loop keeps frames from interleaving; the heartbeat catches half-open sockets TCP would miss for minutes.
internal class FramedConnection(
  val id: String,
  private val socket: Socket,
  private val scope: CoroutineScope,
  private val listener: Listener,
) {
  interface Listener {
    fun onFrame(connectionId: String, payload: String)
    fun onClosed(connectionId: String, reason: String)
  }

  val remoteAddress: String = socket.inetAddress?.hostAddress ?: "unknown"

  private val closed = AtomicBoolean(false)
  private val draining = AtomicBoolean(false)
  private val outbox = Channel<Frame>(capacity = OUTBOX_CAPACITY)
  private val jobs = mutableListOf<Job>()

  @Volatile private var lastInboundAt = System.currentTimeMillis()

  fun start() {
    socket.tcpNoDelay = true
    socket.keepAlive = true
    val input = DataInputStream(BufferedInputStream(socket.getInputStream()))
    val output = DataOutputStream(BufferedOutputStream(socket.getOutputStream()))
    jobs += scope.launch { readLoop(input) }
    jobs += scope.launch { writeLoop(output) }
    jobs += scope.launch { heartbeatLoop() }
  }

  fun send(payload: String): Boolean {
    if (closed.get() || draining.get()) return false
    if (outbox.trySend(Frame.Data(payload)).isFailure) {
      close(REASON_BACKPRESSURE)
      return false
    }
    return true
  }

  // Flushes frames already queued (e.g. a hangup sent right before closing), then closes.
  fun closeGracefully() {
    if (closed.get() || !draining.compareAndSet(false, true)) return
    outbox.close()
    scope.launch {
      delay(DRAIN_TIMEOUT_MS)
      close(REASON_LOCAL)
    }
  }

  fun close(reason: String) {
    if (!closed.compareAndSet(false, true)) return
    outbox.close()
    jobs.forEach { it.cancel() }
    runCatching { socket.close() }
    listener.onClosed(id, reason)
  }

  private suspend fun readLoop(input: DataInputStream) {
    try {
      while (scope.isActive && !closed.get()) {
        val frame = Frame.read(input)
        lastInboundAt = System.currentTimeMillis()
        when (frame) {
          is Frame.Data -> listener.onFrame(id, frame.payload)
          Frame.Ping -> if (!draining.get()) outbox.trySend(Frame.Pong)
          Frame.Pong -> Unit
        }
      }
    } catch (_: EOFException) {
      close(REASON_PEER_CLOSED)
    } catch (error: Exception) {
      close(errorReason(error))
    }
  }

  private suspend fun writeLoop(output: DataOutputStream) {
    try {
      for (frame in outbox) {
        Frame.write(output, frame)
      }
      close(REASON_LOCAL)
    } catch (error: Exception) {
      close(errorReason(error))
    }
  }

  private suspend fun heartbeatLoop() {
    while (scope.isActive && !closed.get()) {
      delay(HEARTBEAT_INTERVAL_MS)
      if (System.currentTimeMillis() - lastInboundAt > HEARTBEAT_TIMEOUT_MS) {
        close(REASON_TIMEOUT)
        return
      }
      if (!draining.get()) outbox.trySend(Frame.Ping)
    }
  }

  private fun errorReason(error: Exception): String =
    if (closed.get()) REASON_LOCAL else "error:${error.javaClass.simpleName}"

  companion object {
    const val REASON_PEER_CLOSED = "peer-closed"
    const val REASON_LOCAL = "local"
    const val REASON_TIMEOUT = "timeout"
    const val REASON_SERVER_STOPPED = "server-stopped"
    const val REASON_BACKPRESSURE = "backpressure"

    private const val HEARTBEAT_INTERVAL_MS = 2_000L
    private const val HEARTBEAT_TIMEOUT_MS = 7_000L
    private const val OUTBOX_CAPACITY = 256
    private const val DRAIN_TIMEOUT_MS = 1_000L
  }
}
