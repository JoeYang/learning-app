package lowlatency.network;

import static java.net.StandardSocketOptions.TCP_NODELAY;

import java.io.IOException;
import java.nio.channels.ClosedChannelException;
import java.nio.channels.SocketChannel;

/** Runs every behaviour that the slides of session 11 claim. A failure throws, so the JVM exits 1. */
public final class Check {
  private Check() {}

  static void expect(boolean ok, String message) {
    if (!ok) {
      throw new AssertionError(message);
    }
  }

  public static void main(String[] args) throws IOException {
    noDelayBeforeConnecting();
    noDelayOnAClosedChannelFails();
    aFeedInOrderHasNoGap();
    aJumpIsAGap();
    aHeartbeatShowsLossOnAQuietFeed();
    anOldPacketChangesNothing();
    anOverlappingPacketMovesOnlyTheNewPart();
    badInputIsRefused();
    System.out.println("network: ok");
  }

  /** Case 1: the option is set on a channel that is open and not yet connected. No network is used. */
  static void noDelayBeforeConnecting() throws IOException {
    try (SocketChannel c = SocketChannel.open()) {
      expect(!c.isConnected(), "the channel is not connected");
      expect(!c.getOption(TCP_NODELAY), "the delay is on by default");
      NoDelay.noDelay(c);
      expect(c.getOption(TCP_NODELAY), "the delay is off after the call");
      expect(!c.isConnected(), "setting it connected nothing");
    }
  }

  static void noDelayOnAClosedChannelFails() throws IOException {
    SocketChannel c = SocketChannel.open();
    c.close();
    try {
      NoDelay.noDelay(c);
    } catch (ClosedChannelException e) {
      return;
    }
    throw new AssertionError("a closed channel refuses the option");
  }

  static void aFeedInOrderHasNoGap() {
    GapDetector d = new GapDetector();
    expect(d.next() == 1, "numbers start at 1");
    expect(d.onPacket(1, 3) == 0, "1 to 3: nothing missing");
    expect(d.onPacket(4, 1) == 0, "4: nothing missing");
    expect(d.next() == 5, "5 is next");
  }

  /** Rules, sequence numbers: packet 7,000 and then 7,003 means that 7,001 and 7,002 are missing. */
  static void aJumpIsAGap() {
    GapDetector d = new GapDetector();
    d.onPacket(1, 6999);
    expect(d.onPacket(7000, 1) == 0, "7,000 follows 6,999");
    expect(d.onPacket(7003, 1) == 2, "7,001 and 7,002 are missing");
    expect(d.next() == 7004, "the feed moves on");
    expect(d.onPacket(7004, 1) == 0, "and the gap is reported once");
  }

  /** A quiet feed: the last message was 7,005 and the heartbeat says 7,009: three are missing. */
  static void aHeartbeatShowsLossOnAQuietFeed() {
    GapDetector d = new GapDetector();
    d.onPacket(1, 7005);
    expect(d.next() == 7006, "7,006 is next");
    expect(d.onPacket(7009, 0) == 3, "7,006 to 7,008 are missing");
    expect(d.onPacket(7009, 0) == 0, "a second heartbeat adds nothing");
  }

  static void anOldPacketChangesNothing() {
    GapDetector d = new GapDetector();
    d.onPacket(1, 10);
    expect(d.onPacket(3, 2) == 0, "a repeat is not a gap");
    expect(d.next() == 11, "and it does not move the number back");
  }

  static void anOverlappingPacketMovesOnlyTheNewPart() {
    GapDetector d = new GapDetector();
    d.onPacket(1, 10);
    expect(d.onPacket(8, 6) == 0, "8 to 13 overlaps 8 to 10");
    expect(d.next() == 14, "14 is next");
  }

  static void badInputIsRefused() {
    GapDetector d = new GapDetector();
    for (long[] bad : new long[][] {{0, 1}, {-5, 1}, {1, -1}}) {
      try {
        d.onPacket(bad[0], (int) bad[1]);
      } catch (IllegalArgumentException e) {
        continue;
      }
      throw new AssertionError("refused: " + bad[0] + ", " + bad[1]);
    }
    expect(d.next() == 1, "bad input changed nothing");
  }
}
