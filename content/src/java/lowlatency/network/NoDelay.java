package lowlatency.network;

import static java.net.StandardSocketOptions.TCP_NODELAY;

import java.io.IOException;
import java.nio.channels.SocketChannel;

/** Turns off the delay that a default TCP socket adds to a small message. */
public final class NoDelay {
  private NoDelay() {}

  // snippet:nodelay
  static void noDelay(SocketChannel c)
      throws IOException {
    c.setOption(TCP_NODELAY, true);
  }
  // end-snippet:nodelay
}
