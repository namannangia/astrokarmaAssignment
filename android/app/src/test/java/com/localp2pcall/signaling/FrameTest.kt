package com.localp2pcall.signaling

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.IOException

class FrameTest {

  private fun roundTrip(vararg frames: Frame): List<Frame> {
    val buffer = ByteArrayOutputStream()
    DataOutputStream(buffer).use { out -> frames.forEach { Frame.write(out, it) } }
    val input = DataInputStream(ByteArrayInputStream(buffer.toByteArray()))
    return frames.map { Frame.read(input) }
  }

  @Test
  fun `round-trips data and control frames in order`() {
    val sdp = "v=0\r\no=- 46117 2 IN IP4 127.0.0.1\r\n".repeat(200) + "ünïcødé ✓"
    val frames = arrayOf(Frame.Data(sdp), Frame.Ping, Frame.Data(""), Frame.Pong)
    assertEquals(frames.toList(), roundTrip(*frames))
  }

  @Test
  fun `rejects oversized payloads on write`() {
    val tooBig = "x".repeat(Frame.MAX_PAYLOAD_BYTES + 1)
    assertThrows(IllegalArgumentException::class.java) {
      Frame.write(DataOutputStream(ByteArrayOutputStream()), Frame.Data(tooBig))
    }
  }

  @Test
  fun `rejects a hostile length prefix without allocating it`() {
    val bytes = ByteArrayOutputStream().also {
      DataOutputStream(it).apply {
        writeByte(0x01)
        writeInt(Int.MAX_VALUE)
      }
    }.toByteArray()
    assertThrows(IOException::class.java) {
      Frame.read(DataInputStream(ByteArrayInputStream(bytes)))
    }
  }

  @Test
  fun `rejects unknown frame types`() {
    val bytes = byteArrayOf(0x7F, 0, 0, 0, 0)
    assertThrows(IOException::class.java) {
      Frame.read(DataInputStream(ByteArrayInputStream(bytes)))
    }
  }
}
