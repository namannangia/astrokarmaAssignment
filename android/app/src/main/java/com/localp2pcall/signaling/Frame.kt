package com.localp2pcall.signaling

import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.IOException

// Wire format: [type:1][length:4 BE][UTF-8 payload]. Bounded length so a bad peer can't exhaust memory.
internal sealed class Frame {
  data class Data(val payload: String) : Frame()
  data object Ping : Frame()
  data object Pong : Frame()

  companion object {
    const val MAX_PAYLOAD_BYTES = 512 * 1024

    private const val TYPE_DATA: Byte = 0x01
    private const val TYPE_PING: Byte = 0x02
    private const val TYPE_PONG: Byte = 0x03

    fun write(output: DataOutputStream, frame: Frame) {
      val bytes = (frame as? Data)?.payload?.toByteArray(Charsets.UTF_8) ?: ByteArray(0)
      require(bytes.size <= MAX_PAYLOAD_BYTES) { "Frame exceeds $MAX_PAYLOAD_BYTES bytes" }
      output.writeByte(
        when (frame) {
          is Data -> TYPE_DATA.toInt()
          Ping -> TYPE_PING.toInt()
          Pong -> TYPE_PONG.toInt()
        },
      )
      output.writeInt(bytes.size)
      output.write(bytes)
      output.flush()
    }

    fun read(input: DataInputStream): Frame {
      val type = input.readByte()
      val length = input.readInt()
      if (length < 0 || length > MAX_PAYLOAD_BYTES) {
        throw IOException("Invalid frame length $length")
      }
      val bytes = ByteArray(length)
      input.readFully(bytes)
      return when (type) {
        TYPE_DATA -> Data(String(bytes, Charsets.UTF_8))
        TYPE_PING -> Ping
        TYPE_PONG -> Pong
        else -> throw IOException("Unknown frame type $type")
      }
    }
  }
}
