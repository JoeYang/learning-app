package lowlatency.pauses;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ReadOnlyBufferException;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Runs every behaviour that the slides of session 10 claim of the code. A failure throws, so the
 * JVM exits 1. How long a pause lasts is never tested: it is not stable on a test machine. This
 * file tests only what the code does, and the order in which it does it.
 */
public final class Check {
  private Check() {}

  static final int PAGE = 4096;
  static final Startup STARTUP = new Startup(PAGE);

  /** Counts how often the static initialiser of Cold ran. It lives here so that reading it does not initialise Cold. */
  static int coldInits;

  /** A class that is used for the first time at the open, unless a start-up step has used it before. */
  static final class Cold {
    static {
      coldInits++;
    }
  }

  static void expect(boolean ok, String message) {
    if (!ok) {
      throw new AssertionError(message);
    }
  }

  public static void main(String[] args) throws Exception {
    preloadRunsTheInitialiserBeforeTheFirstUse();
    preloadOfAMissingClassFailsAtStartUp();
    touchVisitsOneByteInEveryPage();
    touchKeepsWhatIsThere();
    touchReallyWrites();
    theHotLogDoesNoWriteOnTheCallingThread();
    aFullHotLogDropsAndCountsInsteadOfWaiting();
    twoThreadsLoseNothingButWhatIsCounted();
    System.out.println("pauses: ok");
  }

  static void preloadRunsTheInitialiserBeforeTheFirstUse() throws ClassNotFoundException {
    expect(coldInits == 0, "nothing has used Cold yet");
    Startup.preload("lowlatency.pauses.Check$Cold");
    expect(coldInits == 1, "start-up ran the initialiser, before any order");
    new Cold();
    expect(coldInits == 1, "the first real use found it ready");
    Startup.preload("lowlatency.pauses.Check$Cold");
    expect(coldInits == 1, "an initialiser runs once");
  }

  static void preloadOfAMissingClassFailsAtStartUp() {
    try {
      Startup.preload("lowlatency.pauses.NoSuchClass");
    } catch (ClassNotFoundException e) {
      expect(e.getMessage().contains("NoSuchClass"), "the message names the class: " + e.getMessage());
      return;
    }
    throw new AssertionError("a missing class must fail at start-up, not at the open");
  }

  static void touchVisitsOneByteInEveryPage() {
    int page = PAGE;
    expect(STARTUP.touch(ByteBuffer.allocate(0)) == 0, "no memory, no pages");
    expect(STARTUP.touch(ByteBuffer.allocate(page)) == 1, "one page");
    expect(STARTUP.touch(ByteBuffer.allocate(page + 1)) == 2, "one byte over is another page");
    expect(STARTUP.touch(ByteBuffer.allocate(10 * page)) == 10, "ten pages");
  }

  static void touchKeepsWhatIsThere() throws IOException {
    Path file = Files.createTempFile("pauses-check", ".dat");
    try (FileChannel ch = FileChannel.open(file, StandardOpenOption.READ, StandardOpenOption.WRITE)) {
      int size = 3 * PAGE;
      ByteBuffer map = ch.map(FileChannel.MapMode.READ_WRITE, 0, size);
      for (int i = 0; i < size; i++) {
        map.put(i, (byte) (i % 251));
      }
      expect(STARTUP.touch(map) == 3, "three pages of a mapped file");
      for (int i = 0; i < size; i++) {
        expect(map.get(i) == (byte) (i % 251), "byte " + i + " is unchanged");
      }
    } finally {
      Files.deleteIfExists(file);
    }
  }

  /** A read alone may not be enough for a page of a file, so touch writes: on read-only memory it fails. */
  static void touchReallyWrites() {
    try {
      STARTUP.touch(ByteBuffer.allocate(PAGE).asReadOnlyBuffer());
    } catch (ReadOnlyBufferException e) {
      return;
    }
    throw new AssertionError("touch did not write");
  }

  static final class Recorder implements HotLog.Sink {
    final List<long[]> written = new ArrayList<>();

    @Override
    public void write(long a, long b) {
      written.add(new long[] {a, b});
    }
  }

  static void theHotLogDoesNoWriteOnTheCallingThread() {
    HotLog log = new HotLog(4);
    Recorder sink = new Recorder();
    expect(log.log(1, 10) && log.log(2, 20), "room for two");
    expect(sink.written.isEmpty(), "logging wrote nothing: it only copied into memory");
    expect(log.drain(sink) == 2, "the drain wrote two records");
    expect(sink.written.get(0)[0] == 1 && sink.written.get(1)[1] == 20, "in the order they were logged");
    expect(log.drain(sink) == 0, "nothing is written twice");
  }

  static void aFullHotLogDropsAndCountsInsteadOfWaiting() {
    HotLog log = new HotLog(2);
    expect(log.log(1, 1) && log.log(2, 2), "two records fit");
    expect(!log.log(3, 3), "the third finds the log full and returns at once");
    expect(!log.log(4, 4), "so does the fourth");
    expect(log.dropped() == 2, "the drops are counted, not silent");
    Recorder sink = new Recorder();
    log.drain(sink);
    expect(sink.written.size() == 2, "only what fitted was kept");
    expect(log.log(5, 5), "after a drain there is room again");
  }

  /** One thread logs while another drains: every record arrives whole and in order, or is counted. */
  static void twoThreadsLoseNothingButWhatIsCounted() throws InterruptedException {
    int total = 500_000;
    HotLog log = new HotLog(64);
    AtomicBoolean done = new AtomicBoolean();
    long[] seen = {0, -1, 0}; // records written, the last one, broken ones
    Thread writer = new Thread(() -> {
      HotLog.Sink sink = (a, b) -> {
        if (b != a * 3 || a <= seen[1]) {
          seen[2]++;
        }
        seen[0]++;
        seen[1] = a;
      };
      while (!done.get()) {
        log.drain(sink);
      }
      log.drain(sink);
    });
    writer.start();
    for (long i = 0; i < total; i++) {
      log.log(i, i * 3);
    }
    done.set(true);
    writer.join();
    expect(seen[2] == 0, "records that were torn or out of order: " + seen[2]);
    expect(seen[0] + log.dropped() == total, "written " + seen[0] + ", dropped " + log.dropped());
    expect(seen[0] > 0, "the writer thread wrote something");
  }
}
