package lowlatency.pauses;

import java.nio.ByteBuffer;

/** Work for start-up, before the open: initialise the hot path's classes, touch its memory. */
public final class Startup {
  private final int page;

  /** The page size of the machine, in bytes, as the caller knows it. */
  public Startup(int page) {
    this.page = page;
  }

  // snippet:preload
  static void preload(String... names)
      throws ClassNotFoundException {
    for (String n : names) {
      Class.forName(n);
    }
  }
  // end-snippet:preload

  /**
   * Touches one byte in every page and writes back what it read, so the data is unharmed. The
   * memory must start on a page boundary: map a file from position 0.
   */
  // snippet:touch
  int touch(ByteBuffer mem) {
    int pages = 0;
    int i = 0;
    while (i < mem.capacity()) {
      mem.put(i, mem.get(i));
      i += page;
      pages++;
    }
    return pages;
  }
  // end-snippet:touch
}
